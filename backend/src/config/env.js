
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

const envPath = fileURLToPath(
  new URL("../../.env", import.meta.url)
);

dotenv.config({ path: envPath });

const required = ["DATABASE_URL"];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5000),
  host: process.env.HOST || "127.0.0.1",

  frontendOrigin:
    process.env.FRONTEND_ORIGIN || "http://localhost:5173",

  databaseUrl: process.env.DATABASE_URL,

  microsoft: {
    clientId: process.env.MICROSOFT_CLIENT_ID || "",
    tenantId:
      process.env.MICROSOFT_TENANT_ID ||
      process.env.ENTRA_TENANT_ID ||
      "",
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET || "",
    redirectUri:
      process.env.MICROSOFT_REDIRECT_URI ||
      "http://localhost:5000/api/auth/microsoft/callback",
  },

  sessionSecret: process.env.SESSION_SECRET || "",
};
