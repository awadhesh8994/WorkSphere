export const ok = (res, data, message = "OK", meta = null, status = 200) =>
  res.status(status).json({ success: true, message, data, meta });
export const created = (res, data, message = "Created") => ok(res, data, message, null, 201);
export const noContent = (res) => res.status(204).end();
