
import { ConfidentialClientApplication } from "@azure/msal-node";
import { env } from "./env.js";

if (
  !env.microsoft.clientId ||
  !env.microsoft.tenantId ||
  !env.microsoft.clientSecret ||
  !env.microsoft.redirectUri
) {
  throw new Error("Microsoft authentication environment variables are missing.");
}

export const microsoftClient = new ConfidentialClientApplication({
  auth: {
    clientId: env.microsoft.clientId,
    authority: `https://login.microsoftonline.com/${env.microsoft.tenantId}`,
    clientSecret: env.microsoft.clientSecret,
  },
});

export const microsoftScopes = [
  "openid",
  "profile",
  "email",
];
