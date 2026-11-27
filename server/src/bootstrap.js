import { connectDatabase } from "./config/database.js";
import { connectRedis } from "./config/redis.js";
import "./models/index.js";
import "./jobs/workers/index.js";
import { startJobs } from "./jobs/queues.js";
import { RECURRING } from "./jobs/workers/index.js";

export async function bootstrapInfrastructure() {
  await connectDatabase();
  await connectRedis();
}
export const startBackgroundJobs = () => startJobs(RECURRING);
