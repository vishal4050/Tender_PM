
import { findActiveEmployeeByMicrosoftIdentity } from "../services/employee.service.js";

export async function requireEmployee(req, res, next) {
  try {
    if (!req.identity?.tenantId || !req.identity?.objectId) {
      return res.status(401).json({
        message: "Authentication is required.",
      });
    }

    const employee = await findActiveEmployeeByMicrosoftIdentity(
      req.identity
    );

    if (!employee) {
      return res.status(403).json({
        message:
          "Your account is not registered as an active employee.",
      });
    }

    req.employee = employee;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.employee) {
      return res.status(401).json({
        message: "An authenticated employee is required.",
      });
    }

    if (!allowedRoles.includes(req.employee.role)) {
      return res.status(403).json({
        message: "You do not have permission to perform this action.",
      });
    }

    next();
  };
}
