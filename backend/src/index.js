
import { env } from "./config/env.js";
import { pool } from "./config/database.js";
import app from "./app.js";

const server = app.listen(env.port, env.host, () => {
  console.log(
    `Tender backend running at http://${env.host}:${env.port}`
  );
});

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down...`);

  server.close(async () => {
    try {
      await pool.end();
      process.exit(0);
    } catch (error) {
      console.error("Shutdown failed:", error.message);
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
