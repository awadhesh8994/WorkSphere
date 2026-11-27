// Standalone background worker (run with RUN_WORKERS=false on the API). Requires REDIS_URL so jobs are shared.
import { bootstrapInfrastructure, startBackgroundJobs } from "./bootstrap.js";
import { stopJobs } from "./jobs/queues.js";
import { logger } from "./utils/logger.js";
import { isRedisAvailable } from "./config/redis.js";

await bootstrapInfrastructure();
if (!isRedisAvailable()) { logger.error("Worker needs REDIS_URL; without Redis jobs run inside the API process."); process.exit(1); }
await startBackgroundJobs();
logger.info("WorkSphere worker running");
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => { await stopJobs(); process.exit(0); });
