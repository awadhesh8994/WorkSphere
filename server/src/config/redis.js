import { Redis } from "ioredis";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

let client = null;
let available = false;

/** Redis is optional: when REDIS_URL is empty or unreachable, jobs fall back to in-process mode. */
export async function connectRedis() {
  if (!env.REDIS_URL) return null;
  const candidate = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: true, retryStrategy: () => null });
  try {
    await candidate.connect();
    await candidate.ping();
    client = candidate;
    available = true;
    logger.info("Redis connected");
  } catch (err) {
    candidate.disconnect();
    logger.warn("Redis unavailable; using in-process job runner", { reason: err.message });
  }
  return client;
}

export const getRedis = () => client;
export const isRedisAvailable = () => available;
export async function disconnectRedis() {
  if (client) await client.quit().catch(() => {});
}
