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
          c.email AS created_by_email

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
       manager_id: "UUID" // optional
   }
================================================== */

router.post(
  "/",
  requireRole("LEADER", "MANAGER", "SUPPORT_STAFF"),
  async (req, res, next) => {
    const {
      group_number,
      group_data,
      tender_number,
    } = req.body || {};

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
       RESPONSIBLE MANAGER

       OPTIONAL.

       No mandatory manager validation.

       If the frontend sends manager_id:
           Save it.

       If frontend sends no manager_id:
           Save NULL.

       The authenticated creator is always saved
       separately in created_by.
    ------------------------------------------ */

    const managerId = req.body.manager_id || null;

    let client;

    try {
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
          tender_number?.trim() || null,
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

            managerId: managerId,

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
        tender,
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

      let allowed = false;

      if (role === "LEADER") {
        allowed = true;
      }

      if (role === "MANAGER") {
        allowed =
          tender.manager_id === req.employee.id ||
          (
            tender.manager_id === null &&
            tender.created_by === req.employee.id
          );
      }

      if (role === "SUPPORT_STAFF") {
        if (tender.manager_id === null) {
          allowed = tender.created_by === req.employee.id;
        } else {
          const assignmentResult = await client.query(
            `SELECT 1
             FROM manager_support_assignments
             WHERE manager_id = $1
               AND support_staff_id = $2`,
            [
              tender.manager_id,
              req.employee.id,
            ]
          );

          allowed = assignmentResult.rowCount > 0;
        }
      }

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

      let allowed = false;

      if (role === "LEADER") {
        allowed = true;
      }

      if (role === "MANAGER") {
        allowed =
          tender.manager_id === req.employee.id ||
          (
            tender.manager_id === null &&
            tender.created_by === req.employee.id
          );
      }

      if (role === "SUPPORT_STAFF") {
        if (tender.manager_id === null) {
          allowed = tender.created_by === req.employee.id;
        } else {
          const assignmentResult = await pool.query(
            `SELECT 1
             FROM manager_support_assignments
             WHERE manager_id = $1
               AND support_staff_id = $2`,
            [
              tender.manager_id,
              req.employee.id,
            ]
          );

          allowed = assignmentResult.rowCount > 0;
        }
      }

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

/* ==================================================
   EXPORT ROUTER
================================================== */

export default router;