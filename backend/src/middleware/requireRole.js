
const VALID_ROLES = [
  "LEADER",
  "MANAGER",
  "SUPPORT_STAFF",
];

export function requireRole(...allowedRoles) {
  // Validate roles when the middleware is configured.
  const invalidRoles = allowedRoles.filter(
    (role) => !VALID_ROLES.includes(role)
  );

  if (invalidRoles.length > 0) {
    throw new Error(
      `Invalid role configuration: ${invalidRoles.join(", ")}`
    );
  }

  return function roleMiddleware(req, res, next) {
    // Authentication middleware must run first.
    if (!req.employee) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const employeeRole = req.employee.role;

    // Leader has access to all role-protected operations.
    if (employeeRole === "LEADER") {
      return next();
    }

    if (!allowedRoles.includes(employeeRole)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
    }

    next();
  };
}
