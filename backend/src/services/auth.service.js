
import { SignJWT } from "jose";
import { env } from "../config/env.js";
import { findActiveEmployeeByMicrosoftIdentity } from "./employee.service.js";

const sessionSecret = new TextEncoder().encode(env.sessionSecret);

if (!env.sessionSecret || env.sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 characters.");
}

export async function authenticateMicrosoftUser(idTokenClaims) {
  const tenantId = idTokenClaims?.tid;
  const objectId = idTokenClaims?.oid;

  if (
    !tenantId ||
    !objectId ||
    tenantId.toLowerCase() !== env.microsoft.tenantId.toLowerCase()
  ) {
    return null;
  }

  return findActiveEmployeeByMicrosoftIdentity({
    tenantId,
    objectId,
  });
}

export async function createSessionToken(employee) {
  return new SignJWT({
    email: employee.email,
    role: employee.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(employee.id)
    .setIssuer("tender-management-api")
    .setAudience("tender-management-client")
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(sessionSecret);
}
