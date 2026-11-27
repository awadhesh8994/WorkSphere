import { Queue, Worker } from "bullmq";
import { getRedis, isRedisAvailable } from "../config/redis.js";
import { logger } from "../utils/logger.js";

/**
 * Job abstraction. With Redis: BullMQ queues (retries, backoff, repeatable jobs).
 * Without Redis: an in-process runner with the same retry semantics, so local dev needs no extra service.
 */
const processors = new Map();
const queues = new Map();
const workers = [];
const timers = new Set();
const pendingIds = new Set();
export const failedJobs = [];

const ATTEMPTS = 4;
const backoffMs = (attempt) => Math.min(30_000, 1000 * 2 ** (attempt - 1));

export const registerProcessor = (name, fn) => processors.set(name, fn);

export async function enqueue(name, data = {}, { jobId, delay = 0 } = {}) {
  if (isRedisAvailable()) {
    let queue = queues.get(name);
    if (!queue) {
      queue = new Queue(name, {
        connection: getRedis(),
        defaultJobOptions: { attempts: ATTEMPTS, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: 500, removeOnFail: false },
      });
      queues.set(name, queue);
    }
    return queue.add(name, data, { jobId, delay });
  }
  if (jobId && pendingIds.has(jobId)) return null; // de-duplicate by job id
  if (jobId) pendingIds.add(jobId);
  runLocal(name, data, 1, delay, jobId);
  return { id: jobId };
}

function runLocal(name, data, attempt, delay, jobId) {
  const timer = setTimeout(async () => {
    timers.delete(timer);
    try {
      await processors.get(name)?.({ name, data, attemptsMade: attempt - 1 });
      if (jobId) pendingIds.delete(jobId);
    } catch (err) {
      if (attempt >= ATTEMPTS) {
        logger.error("job permanently failed", { job: name, attempts: attempt, error: err.message });
        failedJobs.push({ name, data, error: err.message, at: new Date() });
        if (jobId) pendingIds.delete(jobId);
      } else {
        logger.warn("job failed, will retry", { job: name, attempt, error: err.message });
        runLocal(name, data, attempt + 1, backoffMs(attempt), jobId);
      }
    }
  }, delay);
  timer.unref?.();
  timers.add(timer);
}

/** Start workers for every registered processor and schedule recurring jobs. */
export async function startJobs(recurring = []) {
  if (isRedisAvailable()) {
    for (const [name, fn] of processors) {
      const worker = new Worker(name, (job) => fn({ name, data: job.data, attemptsMade: job.attemptsMade }), { connection: getRedis(), concurrency: 5 });
      worker.on("failed", (job, err) => logger.warn("bullmq job failed", { job: name, attempts: job?.attemptsMade, error: err.message }));
      workers.push(worker);
    }
    for (const { name, everyMs } of recurring) {
      await enqueue(name, {}).catch(() => {});
      let queue = queues.get(name);
      await queue.upsertJobScheduler(`${name}-recurring`, { every: everyMs }, { name, data: {} });
    }
    logger.info("BullMQ workers started", { queues: [...processors.keys()] });
  } else {
    for (const { name, everyMs } of recurring) {
      const t = setInterval(() => enqueue(name, {}), everyMs);
      t.unref?.();
      timers.add(t);
      setTimeout(() => enqueue(name, {}), 5_000).unref?.();
    }
    logger.info("In-process job runner started", { queues: [...processors.keys()] });
  }
}

export async function stopJobs() {
  for (const t of timers) { clearTimeout(t); clearInterval(t); }
  timers.clear();
  await Promise.all(workers.map((w) => w.close()));
  await Promise.all([...queues.values()].map((q) => q.close()));
}
