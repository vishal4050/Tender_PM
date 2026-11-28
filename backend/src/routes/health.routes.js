
import { Router } from "express";
import { pool } from "../config/database.js";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      api: "running",
      database: "connected",
    });
  } catch {
    res.status(503).json({
      status: "error",
      api: "running",
      database: "unavailable",
    });
  }
});

export default router;
