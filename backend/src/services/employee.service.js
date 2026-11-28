
import { pool } from "../config/database.js";
import { env } from "../config/env.js";

/**
 * Find an active employee using verified Microsoft Entra identity.
 */
export async function findActiveEmployeeByMicrosoftIdentity({
  tenantId,
  objectId,
}) {
  if (!tenantId || !objectId) {
    return null;
  }

  const query = `
    SELECT
      id,
      email,
      display_name,
      role,
      is_active
    FROM employees
    WHERE entra_tenant_id = $1
      AND entra_object_id = $2
      AND is_active = TRUE
    LIMIT 1
  `;

  const result = await pool.query(query, [tenantId, objectId]);

  return result.rows[0] ?? null;
}

/**
 * Find employee by official email.
 */
export async function findActiveEmployeeByEmail(email) {
  if (!email) {
    return null;
  }

  const query = `
    SELECT
      id,
      email,
      display_name,
      role,
      is_active
    FROM employees
    WHERE LOWER(email) = LOWER($1)
      AND is_active = TRUE
    LIMIT 1
  `;

  const result = await pool.query(query, [email.trim()]);

  return result.rows[0] ?? null;
}

/**
 * Find employee by database ID.
 */
export async function findActiveEmployeeById(employeeId) {
  if (!employeeId) {
    return null;
  }

  const query = `
    SELECT
      id,
      email,
      display_name,
      role,
      is_active
    FROM employees
    WHERE id = $1
      AND is_active = TRUE
    LIMIT 1
  `;

  const result = await pool.query(query, [employeeId]);

  return result.rows[0] ?? null;
}

/**
 * Get Microsoft Graph application access token.
 */
async function getMicrosoftGraphAccessToken() {
  const { clientId, tenantId, clientSecret } = env.microsoft;

  if (!clientId || !tenantId || !clientSecret) {
    throw new Error("Microsoft Graph configuration is incomplete.");
  }

  const tokenUrl =
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  });

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    console.error("Microsoft token error:", data.error);
    throw new Error("Unable to authenticate with Microsoft Graph.");
  }

  return data.access_token;
}

/**
 * Retrieve the Manager's actual Object ID from Microsoft Graph.
 */
async function getManagerObjectId(email) {
  const accessToken = await getMicrosoftGraphAccessToken();

  const safeEmail = email.replace(/'/g, "''");

  const filter =
    `mail eq '${safeEmail}' or userPrincipalName eq '${safeEmail}'`;

  const graphUrl = new URL(
    "https://graph.microsoft.com/v1.0/users"
  );

  graphUrl.searchParams.set("$filter", filter);
  graphUrl.searchParams.set(
    "$select",
    "id,displayName,mail,userPrincipalName,userType"
  );

  const response = await fetch(graphUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("Microsoft Graph error:", data.error?.message);
    throw new Error("Unable to find Manager in Microsoft Entra ID.");
  }

  const users = (data.value || []).filter((user) => {
    return (
      user.mail?.toLowerCase() === email.toLowerCase() ||
      user.userPrincipalName?.toLowerCase() === email.toLowerCase()
    );
  });

  if (users.length === 0) {
    throw new Error(
      "Manager not found in Microsoft Entra ID. Check that the account exists in your tenant."
    );
  }

  if (users.length > 1) {
    throw new Error(
      "Multiple Microsoft accounts matched this email."
    );
  }

  return users[0].id;
}

/**
 * Create Manager with Microsoft Entra identity.
 */
export async function createManager({ email, displayName }) {
  const normalizedEmail = email.trim().toLowerCase();

  // Get Manager's actual Object ID from Microsoft Graph.
  const objectId = await getManagerObjectId(normalizedEmail);

  const query = `
    INSERT INTO employees (
      id,
      email,
      display_name,
      role,
      is_active,
      entra_tenant_id,
      entra_object_id
    )
    VALUES (
      gen_random_uuid(),
      $1,
      $2,
      'MANAGER',
      TRUE,
      $3,
      $4
    )
    RETURNING
      id,
      email,
      display_name,
      role,
      is_active,
      entra_tenant_id,
      entra_object_id
  `;

  const result = await pool.query(query, [
    normalizedEmail,
    displayName.trim(),
    env.microsoft.tenantId,
    objectId,
  ]);

  return result.rows[0];
}

/**
 * Create Support Staff and assign them to the Manager.
 * Both operations happen in one database transaction.
 */
export async function createSupportStaff({
  email,
  displayName,
  managerId,
}) {
  const normalizedEmail = email.trim().toLowerCase();

  // Verify the employee exists in Microsoft Entra ID.
  const objectId = await getManagerObjectId(normalizedEmail);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Check whether this email is already registered.
    const existing = await client.query(
      `SELECT id, role, is_active
       FROM employees
       WHERE LOWER(email) = LOWER($1)
       LIMIT 1
       FOR UPDATE`,
      [normalizedEmail]
    );

    if (existing.rows.length > 0) {
      const employee = existing.rows[0];

      if (!employee.is_active) {
        const error = new Error(
          "This employee account is inactive."
        );
        error.code = "INACTIVE_EMPLOYEE";
        throw error;
      }

      if (employee.role !== "SUPPORT_STAFF") {
        const error = new Error(
          "This email is already registered with another role."
        );
        error.code = "ROLE_CONFLICT";
        throw error;
      }

      // Existing Support Staff can be assigned to another Manager.
      const assignment = await client.query(
        `INSERT INTO manager_support_assignments (
           manager_id,
           support_staff_id
         )
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING
         RETURNING manager_id, support_staff_id`,
        [managerId, employee.id]
      );

      await client.query("COMMIT");

      return {
        ...employee,
        email: normalizedEmail,
        assignmentCreated: assignment.rowCount > 0,
      };
    }

    // Create a new Support Staff employee.
    const result = await client.query(
      `INSERT INTO employees (
         id,
         email,
         display_name,
         role,
         is_active,
         entra_tenant_id,
         entra_object_id
       )
       VALUES (
         gen_random_uuid(),
         $1,
         $2,
         'SUPPORT_STAFF',
         TRUE,
         $3,
         $4
       )
       RETURNING id, email, display_name, role, is_active`,
      [
        normalizedEmail,
        displayName.trim(),
        env.microsoft.tenantId,
        objectId,
      ]
    );

    const supportStaff = result.rows[0];

    // Assign the newly created employee to the Manager.
    await client.query(
      `INSERT INTO manager_support_assignments (
         manager_id,
         support_staff_id
       )
       VALUES ($1, $2)`,
      [managerId, supportStaff.id]
    );

    await client.query("COMMIT");

    return {
      ...supportStaff,
      assignmentCreated: true,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
