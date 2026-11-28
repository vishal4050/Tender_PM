
import { Router } from "express";
import { pool } from "../config/database.js";

const router = Router();

if (process.env.NODE_ENV === "production") {
  throw new Error("Development routes must never run in production.");
}

router.post("/", async (req, res, next) => {
  try {
    const { tender_number, description, manager_id } = req.body;

    if (
      typeof description !== "string" ||
      !description.trim() ||
      typeof manager_id !== "string"
    ) {
      return res.status(400).json({
        message: "description and manager_id are required.",
      });
    }

    const manager = await pool.query(
      `SELECT id
       FROM employees
       WHERE id = $1
         AND role = 'MANAGER'
         AND is_active = TRUE`,
      [manager_id]
    );

    if (manager.rowCount === 0) {
      return res.status(400).json({
        message: "Active manager not found.",
      });
    }

    const result = await pool.query(
      `INSERT INTO tenders
         (tender_number, description, manager_id, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, tender_number, description, manager_id,
                 created_by, status, created_at`,
      [
        tender_number?.trim() || null,
        description.trim(),
        manager_id,
        manager_id,
      ]
    );

    res.status(201).json({ tender: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

export default router;
