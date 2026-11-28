
import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { createManager, createSupportStaff } from "../services/employee.service.js";

const router = Router();

// Only the Leader can register Managers
router.post("/managers", requireAuth, async (req, res, next) => {
  try {
    if (req.employee.role !== "LEADER") {
      return res.status(403).json({
        success: false,
        message: "Only the Leader can add Managers.",
      });
    }

    const { email, displayName } = req.body;

    if (
      typeof email !== "string" ||
      typeof displayName !== "string" ||
      !email.trim() ||
      !displayName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and display name are required.",
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    const manager = await createManager({ email, displayName });

    return res.status(201).json({
      success: true,
      message: "Manager registered successfully.",
      manager,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "An employee with this email already exists.",
      });
    }

    next(error);
  }
});


/**
 * Only Managers can register Support Staff.
 */
router.post("/support-staff", requireAuth, async (req, res, next) => {
  try {
    if (req.employee.role !== "MANAGER") {
      return res.status(403).json({
        success: false,
        message: "Only Managers can add Support Staff.",
      });
    }

    const { email, displayName } = req.body;

    if (
      typeof email !== "string" ||
      typeof displayName !== "string" ||
      !email.trim() ||
      !displayName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and display name are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    const supportStaff = await createSupportStaff({
      email: normalizedEmail,
      displayName: displayName.trim(),
      managerId: req.employee.id,
    });

    return res.status(201).json({
      success: true,
      message: "Support Staff registered and assigned successfully.",
      supportStaff,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This employee or assignment already exists.",
      });
    }

    if (error.code === "INACTIVE_EMPLOYEE") {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    if (error.code === "ROLE_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
});


export default router;
