
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env } from "./config/env.js";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import tenderRoutes from "./routes/tenders.routes.js";
import devTenderRoutes from "./routes/dev-tenders.routes.js";

import {
  notFoundHandler,
  errorHandler,
} from "./middleware/errorHandler.js";

import employeeRoutes from "./routes/employees.routes.js";

const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin: env.frontendOrigin,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/tenders", tenderRoutes);
app.use("/api/dev/tenders", devTenderRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
