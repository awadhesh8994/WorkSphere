const SENSITIVE = /(password|token|secret|cookie|authorization)/i;

function clean(meta = {}) {
  const out = {};
  for (const [k, v] of Object.entries(meta)) out[k] = SENSITIVE.test(k) ? "[redacted]" : v;
  return out;
}

function write(level, msg, meta) {
  if (process.env.NODE_ENV === "test" && level !== "error") return;
  const line = JSON.stringify({ level, time: new Date().toISOString(), msg, ...clean(meta) });
  (level === "error" ? console.error : console.log)(line);
}

export const logger = {
  info: (msg, meta) => write("info", msg, meta),
  warn: (msg, meta) => write("warn", msg, meta),
  error: (msg, meta) => write("error", msg, meta),
};
