
import { jwtVerify } from "jose";
import { env } from "../config/env.js";
import { findActiveEmployeeById } from "../services/employee.service.js";

const SESSION_COOKIE_NAME = "tms_session";

const sessionSecret = new TextEncoder().encode(
  env.sessionSecret
);

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const { payload } = await jwtVerify(token, sessionSecret, {
      algorithms: ["HS256"],
      issuer: "tender-management-api",
      audience: "tender-management-client",
    });

    if (!payload.sub) {
      return res.status(401).json({
        success: false,
        message: "Invalid session.",
      });
    }

    const employee = await findActiveEmployeeById(payload.sub);

    if (!employee) {
      return res.status(403).json({
        success: false,
        message: "Employee account is inactive or not registered.",
      });
    }

    req.employee = employee;

    next();
  } catch (error) {
    if (
      error.code === "ERR_JWT_EXPIRED" ||
      error.code === "ERR_JWS_INVALID" ||
      error.code === "ERR_JWT_INVALID"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session. Please sign in again.",
      });
    }

    next(error);
  }
}
