import { Router } from "express";
import { pool } from "../config/database.js";

import { requireAuth } from "../middleware/requireAuth.js";

import { requireRole } from "../middleware/requireEmployee.js";
const router = Router();

router.use(requireAuth);

/* ==================================================
   HELPERS
================================================== */

function getRole(employee) {
  return String(employee?.role || "").toUpperCase();
}
const AUDIT_ENABLED = false; // set to true after audit_logs is fixed

async function writeAudit(db, actorId, action, entityId, details) {
  if (!AUDIT_ENABLED) return;

  await db.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, 'tender', $3, $4::jsonb)`,
    [actorId, action, entityId, JSON.stringify(details)]
  );
}
function isValidUUID(value) {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

function isValidObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

/* Shared access rule for a single tender.
   `db` can be the pool or a transaction client. */
async function canAccessTender(db, employee, tender) {
  const role = getRole(employee);

  if (role === "LEADER") return true;

  if (role === "MANAGER") {
    return (
      tender.manager_id === employee.id ||
      (tender.manager_id === null && tender.created_by === employee.id)
    );
  }

  if (role === "SUPPORT_STAFF") {
    if (tender.manager_id === null) {
      return tender.created_by === employee.id;
    }

    const result = await db.query(
      `SELECT 1
       FROM manager_support_assignments
       WHERE manager_id = $1
         AND support_staff_id = $2`,
      [tender.manager_id, employee.id]
    );

    return result.rowCount > 0;
  }

  return false;
}

/* ==================================================
   MATERIAL / SERVICE GROUP HELPERS
================================================== */

// Accepts ["w10","W01"] or "w10, w01". Returns { groups } or { error }.
function normalizeMaterialGroups(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return { groups: [] };
  }

  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
    ? raw.split(",")
    : null;

  if (!list) {
    return {
      error: "material_groups must be an array or comma-separated text.",
    };
  }

  const groups = [
    ...new Set(
      list
        .map((g) => String(g).trim().toUpperCase())
        .filter(Boolean)
    ),
  ];

  if (groups.length > 50) {
    return { error: "A maximum of 50 groups is allowed." };
  }

  const bad = groups.find((g) => !/^[A-Z0-9_-]{1,20}$/.test(g));

  if (bad) {
    return { error: `Invalid material/service group: ${bad}` };
  }

  return { groups };
}

// Replaces the tender's groups. Run inside an open transaction.
async function replaceMaterialGroups(client, tenderId, groups, employeeId) {
  await client.query(
    `DELETE FROM tender_material_groups WHERE tender_id = $1`,
    [tenderId]
  );

  if (groups.length === 0) return;

  await client.query(
    `INSERT INTO tender_material_groups (tender_id, group_code, created_by)
     SELECT $1, UNNEST($2::text[]), $3`,
    [tenderId, groups, employeeId]
  );
}

/* ==================================================
   GET AVAILABLE MANAGERS

   GET /api/tenders/manager-options

   LEADER:
       All active managers.

   MANAGER:
       Self.

   SUPPORT_STAFF:
       Assigned managers.

   Responsible Manager is OPTIONAL.
================================================== */

router.get("/manager-options", async (req, res, next) => {
  try {
    const role = getRole(req.employee);

    let result;

    if (role === "LEADER") {
      result = await pool.query(
        `SELECT id, display_name, email
         FROM employees
         WHERE role = 'MANAGER'
           AND is_active = TRUE
         ORDER BY display_name ASC`
      );
    } else if (role === "SUPPORT_STAFF") {
      result = await pool.query(
        `SELECT DISTINCT
            m.id,
            m.display_name,
            m.email
         FROM employees m
         INNER JOIN manager_support_assignments a
            ON a.manager_id = m.id
         WHERE a.support_staff_id = $1
           AND m.role = 'MANAGER'
           AND m.is_active = TRUE
         ORDER BY m.display_name ASC`,
        [req.employee.id]
      );
    } else if (role === "MANAGER") {
      result = await pool.query(
        `SELECT id, display_name, email
         FROM employees
         WHERE id = $1
           AND role = 'MANAGER'
           AND is_active = TRUE`,
        [req.employee.id]
      );
    } else {
      return res.status(403).json({
        success: false,
        message: "Your role cannot access manager options.",
      });
    }

    const managers = result.rows;

    return res.json({
      success: true,
      managers,

      // Optional convenience for frontend.
      // The frontend may preselect this manager,
      // but selecting a manager is NOT mandatory.
      autoManagerId:
        managers.length === 1
          ? managers[0].id
          : null,
    });
  } catch (error) {
    next(error);
  }
});

/* ==================================================
   GET TENDERS

   LEADER:
       All tenders.

   MANAGER:
       Tenders assigned to them.
       Also their own created unassigned tenders.

   SUPPORT_STAFF:
       Tenders belonging to their assigned managers.
       Also their own created unassigned tenders.
================================================== */

router.get("/", async (req, res, next) => {
  try {
    const role = getRole(req.employee);

    const result = await pool.query(
      `SELECT
          t.id,
          t.tender_number,
          t.description,
          t.manager_id,
          t.created_by,
          t.status,
          t.created_at,
          t.updated_at,

          m.display_name AS manager_name,
          m.email AS manager_email,

          c.display_name AS creator_name,
          c.email AS created_by_email,

          COALESCE(
            (
              SELECT ARRAY_AGG(g.group_code ORDER BY g.group_code)
              FROM tender_material_groups g
              WHERE g.tender_id = t.id
            ),
            ARRAY[]::text[]
          ) AS material_groups

       FROM tenders t

       LEFT JOIN employees m
          ON m.id = t.manager_id

       LEFT JOIN employees c
          ON c.id = t.created_by

       WHERE t.is_deleted = FALSE

         AND (
           $1 = 'LEADER'

           OR (
             $1 = 'MANAGER'
             AND (
               t.manager_id = $2
               OR (
                 t.manager_id IS NULL
                 AND t.created_by = $2
               )
             )
           )

           OR (
             $1 = 'SUPPORT_STAFF'
             AND (
               EXISTS (
                 SELECT 1
                 FROM manager_support_assignments a
                 WHERE a.manager_id = t.manager_id
                   AND a.support_staff_id = $2
               )

               OR (
                 t.manager_id IS NULL
                 AND t.created_by = $2
               )
             )
           )
         )

       ORDER BY t.created_at DESC`,
      [role, req.employee.id]
    );

    return res.json({
      success: true,
      tenders: result.rows,
    });
  } catch (error) {
    next(error);
  }
});

/* ==================================================
   CREATE TENDER

   POST /api/tenders

   All three roles may create tenders:

       LEADER
       MANAGER
       SUPPORT_STAFF

   Responsible Manager:

       OPTIONAL

       manager_id can be:
           UUID
           NULL

   Creator:

       Always authenticated employee.

   Frontend body:

   {
       group_number: 1,
       group_data: {},
       manager_id: "UUID",          // optional
       material_groups: ["W10"]     // optional
   }
================================================== */

router.post(
  "/",
  requireRole("LEADER", "MANAGER", "SUPPORT_STAFF"),
  async (req, res, next) => {
    const { group_number, group_data } = req.body || {};

    const role = getRole(req.employee);

    /* ------------------------------------------
       VALIDATE GROUP NUMBER
    ------------------------------------------ */

    if (group_number !== 1) {
      return res.status(400).json({
        success: false,
        message: "New tenders must be created using Group 1.",
      });
    }

    /* ------------------------------------------
       VALIDATE GROUP DATA
    ------------------------------------------ */

    if (!isValidObject(group_data)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Group 1 data.",
      });
    }

    /* ------------------------------------------
       VALIDATE DESCRIPTION
    ------------------------------------------ */

    if (
      typeof group_data.description !== "string" ||
      !group_data.description.trim() ||
      group_data.description.trim().length > 10000
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid tender description is required.",
      });
    }

    /* ------------------------------------------
       VALIDATE SAP PR NUMBER
    ------------------------------------------ */

    if (
      typeof group_data.prNo !== "string" ||
      !group_data.prNo.trim() ||
      group_data.prNo.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid SAP PR Number is required.",
      });
    }

    const tenderNumber = group_data.prNo.trim();

    /* ------------------------------------------
       VALIDATE MATERIAL / SERVICE GROUPS
       (optional, e.g. W10, W01)
    ------------------------------------------ */

    const { groups: materialGroups, error: groupsError } =
      normalizeMaterialGroups(req.body.material_groups);

    if (groupsError) {
      return res.status(400).json({
        success: false,
        message: groupsError,
      });
    }

    let client;

    try {
      /* ------------------------------------------
         RESPONSIBLE MANAGER (OPTIONAL)
      ------------------------------------------ */

      let managerId = req.body.manager_id || null;

      // Logged-in Manager is automatically assigned to himself.
      if (role === "MANAGER") {
        managerId = req.employee.id;
      }

      if (managerId && !isValidUUID(managerId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid manager.",
        });
      }

      // Validate selected manager.
      if (managerId) {
        const managerCheck = await pool.query(
          `SELECT id
           FROM employees
           WHERE id = $1
             AND role = 'MANAGER'
             AND is_active = TRUE`,
          [managerId]
        );

        if (managerCheck.rowCount === 0) {
          return res.status(400).json({
            success: false,
            message: "Invalid or inactive manager.",
          });
        }
      }

      // Support Staff can only select an assigned manager.
      if (role === "SUPPORT_STAFF" && managerId) {
        const assignmentCheck = await pool.query(
          `SELECT 1
           FROM manager_support_assignments
           WHERE manager_id = $1
             AND support_staff_id = $2`,
          [managerId, req.employee.id]
        );

        if (assignmentCheck.rowCount === 0) {
          return res.status(403).json({
            success: false,
            message: "You are not assigned to this manager.",
          });
        }
      }

      client = await pool.connect();

      await client.query("BEGIN");

      /* ------------------------------------------
         CREATE TENDER
      ------------------------------------------ */

      const tenderResult = await client.query(
        `INSERT INTO tenders (
            tender_number,
            description,
            manager_id,
            created_by,
            status
         )
         VALUES ($1, $2, $3, $4, 'DRAFT')

         RETURNING
            id,
            tender_number,
            description,
            manager_id,
            created_by,
            status,
            created_at,
            updated_at`,
        [
          tenderNumber,
          group_data.description.trim(),
          managerId,
          req.employee.id,
        ]
      );

      const tender = tenderResult.rows[0];

      /* ------------------------------------------
         SAVE GROUP 1
      ------------------------------------------ */

      await client.query(
        `INSERT INTO tender_group_data (
            tender_id,
            group_number,
            group_data,
            created_by,
            updated_by
         )
         VALUES ($1, 1, $2::jsonb, $3, $3)`,
        [
          tender.id,
          JSON.stringify(group_data),
          req.employee.id,
        ]
      );

      /* ------------------------------------------
         SAVE MATERIAL / SERVICE GROUPS
      ------------------------------------------ */

      await replaceMaterialGroups(
        client,
        tender.id,
        materialGroups,
        req.employee.id
      );

      /* ------------------------------------------
         AUDIT LOG
      ------------------------------------------ */

      await client.query(
        `INSERT INTO audit_logs (
            actor_id,
            action,
            entity_type,
            entity_id,
            details
         )
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          req.employee.id,
          "TENDER_CREATED",
          "tender",
          tender.id,
          JSON.stringify({
            creatorId: req.employee.id,
            creatorEmail: req.employee.email,
            creatorRole: role,

            managerId,
            materialGroups,

            groupNumber: 1,
          }),
        ]
      );

      /* ------------------------------------------
         COMMIT
      ------------------------------------------ */

      await client.query("COMMIT");

      return res.status(201).json({
        success: true,
        message: "Tender created successfully. Group 1 saved.",
        tender: { ...tender, material_groups: materialGroups },
        tenderId: tender.id,
      });
    } catch (error) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }

      if (error.code === "23505") {
        return res.status(409).json({
          success: false,
          message: "Tender number already exists.",
        });
      }

      if (error.code === "23503") {
        return res.status(400).json({
          success: false,
          message: "Invalid employee or manager reference.",
        });
      }

      next(error);
    } finally {
      client?.release();
    }
  }
);

/* ==================================================
   SAVE / UPDATE GROUP

   PUT /api/tenders/:id/groups/:groupNumber

   Allowed groups:
       1, 2, 3, 4, 5, 8

   Groups 6 and 7:
       Reserved.

   Group 1 may also carry:
       material_groups: ["W10", "W01"]

   Access:

       LEADER:
           All tenders.

       MANAGER:
           Their assigned tenders.
           Their own unassigned tenders.

       SUPPORT_STAFF:
           Tenders assigned to their managers.
           Their own unassigned tenders.
================================================== */

router.put(
  "/:id/groups/:groupNumber",
  requireRole("LEADER", "MANAGER", "SUPPORT_STAFF"),
  async (req, res, next) => {
    const tenderId = req.params.id;
    const groupNumber = Number(req.params.groupNumber);

    const { group_data } = req.body || {};

    const role = getRole(req.employee);

    const allowedGroups = [1, 2, 3, 4, 5, 8];

    /* ------------------------------------------
       VALIDATE TENDER UUID
    ------------------------------------------ */

    if (!isValidUUID(tenderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Tender ID.",
      });
    }

    /* ------------------------------------------
       VALIDATE GROUP
    ------------------------------------------ */

    if (!allowedGroups.includes(groupNumber)) {
      return res.status(400).json({
        success: false,
        message: "This group is not available for saving.",
      });
    }

    /* ------------------------------------------
       VALIDATE GROUP DATA
    ------------------------------------------ */

    if (!isValidObject(group_data)) {
      return res.status(400).json({
        success: false,
        message: "Invalid group data.",
      });
    }

    /* ------------------------------------------
       VALIDATE GROUP 1 DESCRIPTION
    ------------------------------------------ */

    if (
      groupNumber === 1 &&
      (
        typeof group_data.description !== "string" ||
        !group_data.description.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Tender description is required.",
      });
    }

    /* ------------------------------------------
       VALIDATE MATERIAL / SERVICE GROUPS
    ------------------------------------------ */

    let materialGroups;

    if (groupNumber === 1 && req.body.material_groups !== undefined) {
      const result = normalizeMaterialGroups(req.body.material_groups);

      if (result.error) {
        return res.status(400).json({
          success: false,
          message: result.error,
        });
      }

      materialGroups = result.groups;
    }

    let client;

    try {
      client = await pool.connect();

      await client.query("BEGIN");

      /* ------------------------------------------
         FIND TENDER
      ------------------------------------------ */

      const tenderResult = await client.query(
        `SELECT
            id,
            tender_number,
            description,
            manager_id,
            created_by,
            status
         FROM tenders
         WHERE id = $1
           AND is_deleted = FALSE
         FOR UPDATE`,
        [tenderId]
      );

      if (tenderResult.rowCount === 0) {
        await client.query("ROLLBACK");

        return res.status(404).json({
          success: false,
          message: "Tender not found.",
        });
      }

      const tender = tenderResult.rows[0];

      /* ------------------------------------------
         ACCESS CONTROL
      ------------------------------------------ */

      const allowed = await canAccessTender(client, req.employee, tender);

      if (!allowed) {
        await client.query("ROLLBACK");

        return res.status(403).json({
          success: false,
          message: "You do not have permission to update this tender.",
        });
      }

      /* ------------------------------------------
         UPDATE TENDER DESCRIPTION

         Group 1 description is also stored in
         the tenders main table.
      ------------------------------------------ */

      if (groupNumber === 1) {
        await client.query(
          `UPDATE tenders
           SET description = $1,
               updated_at = NOW()
           WHERE id = $2`,
          [
            group_data.description.trim(),
            tender.id,
          ]
        );
      }

      /* ------------------------------------------
         UPSERT GROUP DATA
      ------------------------------------------ */

      const groupResult = await client.query(
        `INSERT INTO tender_group_data (
            tender_id,
            group_number,
            group_data,
            created_by,
            updated_by
         )
         VALUES ($1, $2, $3::jsonb, $4, $4)

         ON CONFLICT (tender_id, group_number)

         DO UPDATE SET
            group_data = EXCLUDED.group_data,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()

         RETURNING
            id,
            tender_id,
            group_number,
            group_data,
            created_by,
            updated_by,
            created_at,
            updated_at`,
        [
          tender.id,
          groupNumber,
          JSON.stringify(group_data),
          req.employee.id,
        ]
      );

      /* ------------------------------------------
         SAVE MATERIAL / SERVICE GROUPS (Group 1)
      ------------------------------------------ */

      if (groupNumber === 1 && materialGroups !== undefined) {
        await replaceMaterialGroups(
          client,
          tender.id,
          materialGroups,
          req.employee.id
        );
      }

      /* ------------------------------------------
         AUDIT LOG
      ------------------------------------------ */

      await client.query(
        `INSERT INTO audit_logs (
            actor_id,
            action,
            entity_type,
            entity_id,
            details
         )
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          req.employee.id,
          "TENDER_GROUP_UPDATED",
          "tender",
          tender.id,
          JSON.stringify({
            employeeId: req.employee.id,
            employeeEmail: req.employee.email,
            employeeRole: role,
            groupNumber,
            ...(materialGroups !== undefined && { materialGroups }),
          }),
        ]
      );

      /* ------------------------------------------
         COMMIT
      ------------------------------------------ */

      await client.query("COMMIT");

      return res.json({
        success: true,
        message: `Group ${groupNumber} saved successfully.`,
        group: groupResult.rows[0],
        tenderId: tender.id,
      });
    } catch (error) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }

      next(error);
    } finally {
      client?.release();
    }
  }
);

/* ==================================================
   GET MATERIAL / SERVICE GROUPS OF A TENDER

   GET /api/tenders/:id/material-groups
================================================== */

/* ==================================================
   LIST / FILTER SUPPORT
================================================== */

// Same visibility rules as before, as one reusable fragment.
// Expects $1 = role, $2 = employee id, and the alias "t" for tenders.
const ACCESS_SQL = `
  (
    $1 = 'LEADER'
    OR (
      $1 = 'MANAGER'
      AND (
        t.manager_id = $2
        OR (t.manager_id IS NULL AND t.created_by = $2)
      )
    )
    OR (
      $1 = 'SUPPORT_STAFF'
      AND (
        EXISTS (
          SELECT 1 FROM manager_support_assignments a
          WHERE a.manager_id = t.manager_id
            AND a.support_staff_id = $2
        )
        OR (t.manager_id IS NULL AND t.created_by = $2)
      )
    )
  )`;

const SORTS = {
  newest: "t.created_at DESC",
  oldest: "t.created_at ASC",
  number: "t.tender_number ASC NULLS LAST, t.created_at DESC",
  manager: "m.display_name ASC NULLS LAST, t.created_at DESC",
  group: `(SELECT MIN(x.group_code)
           FROM tender_material_groups x
           WHERE x.tender_id = t.id) ASC NULLS LAST,
          t.created_at DESC`,
};

/* GET /api/tenders/filters  -> options for the filter dropdowns */
router.get("/filters", async (req, res, next) => {
  try {
    const params = [getRole(req.employee), req.employee.id];

    const [managers, groups] = await Promise.all([
      pool.query(
        `SELECT DISTINCT m.id, m.display_name
         FROM tenders t
         JOIN employees m ON m.id = t.manager_id
         WHERE t.is_deleted = FALSE AND ${ACCESS_SQL}
         ORDER BY m.display_name`,
        params
      ),
      pool.query(
        `SELECT DISTINCT g.group_code
         FROM tender_material_groups g
         JOIN tenders t ON t.id = g.tender_id
         WHERE t.is_deleted = FALSE AND ${ACCESS_SQL}
         ORDER BY g.group_code`,
        params
      ),
    ]);

    return res.json({
      success: true,
      managers: managers.rows,
      groups: groups.rows.map((r) => r.group_code),
    });
  } catch (error) {
    next(error);
  }
});

/* GET /api/tenders?manager_id=&group=&status=&tender_type=&q=&sort=&page=&page_size= */
// router.get("/", async (req, res, next) => {
//   try {
//     const role = getRole(req.employee);
//     const { manager_id, group, status, tender_type, q, sort } = req.query;

//     const params = [role, req.employee.id];
//     const filters = [];

//     if (manager_id === "none") {
//       filters.push("t.manager_id IS NULL");
//     } else if (manager_id) {
//       if (!isValidUUID(manager_id)) {
//         return res.status(400).json({ success: false, message: "Invalid manager." });
//       }
//       params.push(manager_id);
//       filters.push(`t.manager_id = $${params.length}`);
//     }

//     if (group) {
//       const code = String(group).trim().toUpperCase();
//       if (!/^[A-Z0-9_-]{1,20}$/.test(code)) {
//         return res.status(400).json({ success: false, message: "Invalid material group." });
//       }
//       params.push(code);
//       filters.push(
//         `EXISTS (SELECT 1 FROM tender_material_groups mg
//                  WHERE mg.tender_id = t.id AND mg.group_code = $${params.length})`
//       );
//     }

//     if (status) {
//       if (!["DRAFT", "PUBLISHED", "CLOSED"].includes(status)) {
//         return res.status(400).json({ success: false, message: "Invalid status." });
//       }
//       params.push(status);
//       filters.push(`t.status = $${params.length}`);
//     }

//     if (tender_type) {
//       params.push(String(tender_type));
//       filters.push(`g1.group_data ->> 'tenderType' = $${params.length}`);
//     }

//     if (q && String(q).trim()) {
//       const escaped = String(q).trim().replace(/[\\%_]/g, "\\$&");
//       params.push(`%${escaped}%`);
//       filters.push(
//         `(t.tender_number ILIKE $${params.length}
//           OR t.description ILIKE $${params.length})`
//       );
//     }

//     const orderBy = SORTS[sort] || SORTS.newest;

//     const pageSize = Math.min(Math.max(parseInt(req.query.page_size, 10) || 20, 1), 100);
//     const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

//     params.push(pageSize, (page - 1) * pageSize);
//     const limitParam = params.length - 1;
//     const offsetParam = params.length;

//     const result = await pool.query(
//       `SELECT
//           t.id,
//           t.tender_number,
//           t.description,
//           t.manager_id,
//           t.created_by,
//           t.status,
//           t.created_at,
//           t.updated_at,

//           m.display_name AS manager_name,
//           m.email AS manager_email,
//           c.display_name AS creator_name,
//           c.email AS created_by_email,

//           g1.group_data ->> 'tenderType' AS tender_type,
//           g1.group_data ->> 'department' AS department,

//           COALESCE(
//             (SELECT ARRAY_AGG(mg.group_code ORDER BY mg.group_code)
//              FROM tender_material_groups mg
//              WHERE mg.tender_id = t.id),
//             ARRAY[]::text[]
//           ) AS material_groups,

//           COUNT(*) OVER() AS total

//        FROM tenders t
//        LEFT JOIN employees m ON m.id = t.manager_id
//        LEFT JOIN employees c ON c.id = t.created_by
//        LEFT JOIN tender_group_data g1
//               ON g1.tender_id = t.id AND g1.group_number = 1

//        WHERE t.is_deleted = FALSE
//          AND ${ACCESS_SQL}
//          ${filters.map((f) => `AND ${f}`).join("\n")}

//        ORDER BY ${orderBy}
//        LIMIT $${limitParam} OFFSET $${offsetParam}`,
//       params
//     );

//     return res.json({
//       success: true,
//       tenders: result.rows.map(({ total, ...row }) => row),
//       total: result.rows.length ? Number(result.rows[0].total) : 0,
//       page,
//       pageSize,
//     });
//   } catch (error) {
//     next(error);
//   }
// });
/* ==================================================
   PATCH TENDER

   PATCH /api/tenders/:id

   Editable fields:
       tender_number
       description
       status

   Access:
       LEADER
       Responsible Manager
       Assigned Support Staff

       Creator of an unassigned tender.
================================================== */

router.patch(
  "/:id",
  requireRole("LEADER", "MANAGER", "SUPPORT_STAFF"),
  async (req, res, next) => {
    const {
      tender_number,
      description,
      status,
    } = req.body || {};

    const allowedFields = [
      "tender_number",
      "description",
      "status",
    ];

    /* ------------------------------------------
       VALIDATE BODY
    ------------------------------------------ */

    if (
      !isValidObject(req.body) ||
      Object.keys(req.body).length === 0 ||
      Object.keys(req.body).some(
        (key) => !allowedFields.includes(key)
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Provide only tender_number, description, or status.",
      });
    }

    /* ------------------------------------------
       VALIDATE TENDER ID
    ------------------------------------------ */

    if (!isValidUUID(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Tender ID.",
      });
    }

    /* ------------------------------------------
       VALIDATE DESCRIPTION
    ------------------------------------------ */

    if (
      description !== undefined &&
      (
        typeof description !== "string" ||
        !description.trim() ||
        description.trim().length > 10000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid tender description.",
      });
    }

    /* ------------------------------------------
       VALIDATE TENDER NUMBER
    ------------------------------------------ */

    if (
      tender_number !== undefined &&
      tender_number !== null &&
      (
        typeof tender_number !== "string" ||
        tender_number.trim().length > 100
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid tender number.",
      });
    }

    /* ------------------------------------------
       VALIDATE STATUS
    ------------------------------------------ */

    const allowedStatuses = [
      "DRAFT",
      "PUBLISHED",
      "CLOSED",
    ];

    if (
      status !== undefined &&
      !allowedStatuses.includes(status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid tender status.",
      });
    }

    try {
      /* ------------------------------------------
         FIND TENDER
      ------------------------------------------ */

      const found = await pool.query(
        `SELECT
            id,
            tender_number,
            description,
            manager_id,
            created_by,
            status
         FROM tenders
         WHERE id = $1
           AND is_deleted = FALSE`,
        [req.params.id]
      );

      if (found.rowCount === 0) {
        return res.status(404).json({
          success: false,
          message: "Tender not found.",
        });
      }

      const tender = found.rows[0];

      /* ------------------------------------------
         ACCESS CONTROL
      ------------------------------------------ */

      const role = getRole(req.employee);

      const allowed = await canAccessTender(pool, req.employee, tender);

      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to edit this tender.",
        });
      }

      /* ------------------------------------------
         UPDATE TENDER
      ------------------------------------------ */

      const updated = await pool.query(
        `UPDATE tenders
         SET tender_number = $1,
             description = $2,
             status = $3,
             updated_at = NOW()
         WHERE id = $4

         RETURNING
            id,
            tender_number,
            description,
            manager_id,
            created_by,
            status,
            created_at,
            updated_at`,
        [
          tender_number === undefined
            ? tender.tender_number
            : tender_number?.trim() || null,

          description === undefined
            ? tender.description
            : description.trim(),

          status === undefined
            ? tender.status
            : status,

          tender.id,
        ]
      );

      /* ------------------------------------------
         AUDIT LOG
      ------------------------------------------ */

      await pool.query(
        `INSERT INTO audit_logs (
            actor_id,
            action,
            entity_type,
            entity_id,
            details
         )
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          req.employee.id,
          "TENDER_UPDATED",
          "tender",
          tender.id,
          JSON.stringify({
            actorEmail: req.employee.email,
            actorRole: role,
            changedFields: Object.keys(req.body),
          }),
        ]
      );

      return res.json({
        success: true,
        tender: updated.rows[0],
      });
    } catch (error) {
      if (error.code === "23505") {
        return res.status(409).json({
          success: false,
          message: "Tender number already exists.",
        });
      }

      if (error.code === "22P02") {
        return res.status(400).json({
          success: false,
          message: "Invalid Tender ID.",
        });
      }

      next(error);
    }
  }
);
/* GET /api/tenders/:id  -> one tender with all section data */
router.get(
  "/:id",
  requireRole("LEADER", "MANAGER", "SUPPORT_STAFF"),
  async (req, res, next) => {
    try {
      if (!isValidUUID(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid Tender ID.",
        });
      }

      const tenderResult = await pool.query(
        `SELECT
            t.id,
            t.tender_number,
            t.description,
            t.manager_id,
            t.created_by,
            t.status,
            t.created_at,
            t.updated_at,

            m.display_name AS manager_name,
            m.email        AS manager_email,
            c.display_name AS creator_name,
            c.email        AS created_by_email

         FROM tenders t
         LEFT JOIN employees m ON m.id = t.manager_id
         LEFT JOIN employees c ON c.id = t.created_by

         WHERE t.id = $1
           AND t.is_deleted = FALSE`,
        [req.params.id]
      );

      if (tenderResult.rowCount === 0) {
        return res.status(404).json({
          success: false,
          message: "Tender not found.",
        });
      }

      const tender = tenderResult.rows[0];

      if (!(await canAccessTender(pool, req.employee, tender))) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to view this tender.",
        });
      }

      const [groupResult, materialResult] = await Promise.all([
        pool.query(
          `SELECT group_number, group_data
           FROM tender_group_data
           WHERE tender_id = $1
           ORDER BY group_number ASC`,
          [tender.id]
        ),
        pool.query(
          `SELECT group_code
           FROM tender_material_groups
           WHERE tender_id = $1
           ORDER BY group_code ASC`,
          [tender.id]
        ),
      ]);

      const groups = {};

      for (const row of groupResult.rows) {
        groups[row.group_number] = row.group_data;
      }

      return res.json({
        success: true,
        tender,
        materialGroups: materialResult.rows.map((r) => r.group_code),
        groups,
        savedGroupNumbers: groupResult.rows.map((r) => r.group_number),
      });
    } catch (error) {
      next(error);
    }
  }
);
/* ==================================================
   EXPORT ROUTER
================================================== */

export default router;