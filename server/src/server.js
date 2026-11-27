import http from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";
import { bootstrapInfrastructure, startBackgroundJobs } from "./bootstrap.js";
import { initSocketServer, closeSocketServer } from "./realtime/socketServer.js";
import { startOutboxDispatcher, stopOutboxDispatcher } from "./modules/notifications/outbox.service.js";
import { stopJobs } from "./jobs/queues.js";
import { disconnectDatabase } from "./config/database.js";
import { disconnectRedis } from "./config/redis.js";

await bootstrapInfrastructure();

const server = http.createServer(app);
initSocketServer(server);
startOutboxDispatcher();           // publishes transactional outbox events (realtime + notifications)
if (env.runWorkers) await startBackgroundJobs();

server.listen(env.PORT, () => logger.info(`WorkSphere API listening on port ${env.PORT}`, { env: env.NODE_ENV }));

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  logger.info(`${signal} received, shutting down`);
  stopOutboxDispatcher();
  closeSocketServer();
  server.close(async () => {
    await stopJobs().catch(() => {});
    await disconnectRedis();
    await disconnectDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => logger.error("unhandled rejection", { reason: String(reason) }));
