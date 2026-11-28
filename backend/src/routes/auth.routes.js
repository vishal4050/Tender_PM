
import { Router } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";

import { microsoftClient, microsoftScopes } from "../config/microsoft.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/requireAuth.js";

import {
  authenticateMicrosoftUser,
  createSessionToken,
} from "../services/auth.service.js";

const router = Router();

const SESSION_COOKIE_NAME = "tms_session";
const STATE_COOKIE_NAME = "tms_oauth_state";

const cookieOptions = {
  httpOnly: true,
  secure: env.nodeEnv === "production",
  sameSite: "lax",
  path: "/",
};

function safeCompare(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;

  const first = Buffer.from(a);
  const second = Buffer.from(b);

  return (
    first.length === second.length &&
    timingSafeEqual(first, second)
  );
}

// Start Microsoft sign-in
router.get("/microsoft", async (req, res, next) => {
  try {
    const state = randomBytes(32).toString("hex");

    res.cookie(STATE_COOKIE_NAME, state, {
      ...cookieOptions,
      maxAge: 10 * 60 * 1000,
    });

    const authUrl = await microsoftClient.getAuthCodeUrl({
      scopes: microsoftScopes,
      redirectUri: env.microsoft.redirectUri,
      responseMode: "query",
      state,
    });

    res.redirect(authUrl);
  } catch (error) {
    next(error);
  }
});

// Microsoft redirects the user here after sign-in

// Microsoft redirects the user here after sign-in
router.get("/microsoft/callback", async (req, res, next) => {
  try {
    const { code, state, error } = req.query;
    const savedState = req.cookies?.[STATE_COOKIE_NAME];

    res.clearCookie(STATE_COOKIE_NAME, cookieOptions);

    if (error) {
      console.error("Microsoft sign-in error:", error);

      return res.redirect(
        `${env.frontendOrigin}/login?error=microsoft_signin_failed`
      );
    }

    if (
      typeof code !== "string" ||
      !safeCompare(state, savedState)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid Microsoft authentication response.",
      });
    }

    // Exchange authorization code for Microsoft tokens
    const tokenResponse = await microsoftClient.acquireTokenByCode({
      code,
      scopes: microsoftScopes,
      redirectUri: env.microsoft.redirectUri,
    });

    // TEMPORARY DEBUGGING: inspect identity claims only
    const claims = tokenResponse.idTokenClaims;

    console.log("Microsoft identity received:", {
      tenantId: claims?.tid,
      objectId: claims?.oid,
      email: claims?.preferred_username,
    });

    // Find employee using Microsoft Tenant ID + Object ID
    const employee = await authenticateMicrosoftUser(claims);

    console.log(
      "Employee lookup:",
      employee ? "FOUND" : "NOT FOUND"
    );

    if (!employee) {
      return res.redirect(
        `${env.frontendOrigin}/login?error=employee_not_registered`
      );
    }

    // Create application session
    const sessionToken = await createSessionToken(employee);

    res.cookie(SESSION_COOKIE_NAME, sessionToken, {
      ...cookieOptions,
      maxAge: 8 * 60 * 60 * 1000,
    });

    console.log("Login successful:", employee.email);

    return res.redirect(`${env.frontendOrigin}/`);
  } catch (error) {
    console.error("Microsoft callback error:", error);
    next(error);
  }
});


// Get the currently authenticated employee
router.get("/me", requireAuth, (req, res) => {
  res.set("Cache-Control", "no-store");

  res.json({
    success: true,
    employee: {
      id: req.employee.id,
      email: req.employee.email,
      displayName: req.employee.display_name,
      role: req.employee.role,
    },
  });
});

// Sign out
router.post("/logout", (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, cookieOptions);

  res.json({
    success: true,
    message: "Signed out successfully.",
  });
});

export default router;
