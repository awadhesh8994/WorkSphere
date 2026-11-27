import path from "node:path";
import crypto from "node:crypto";
import { Attachment } from "../../models/index.js";
import { ApiError } from "../../utils/ApiError.js";
import { hmac, safeEqual } from "../../utils/crypto.js";
import { env } from "../../config/env.js";

export const MAX_BYTES = env.MAX_UPLOAD_MB * 1024 * 1024;

/** Allowed types: extension → { mime, check(buffer) }. We never trust the client's MIME type or file name. */
const isText = (buf) => { const s = buf.subarray(0, 4096); return !s.includes(0) && Buffer.from(s.toString("utf8"), "utf8").length >= s.length - 3; };
const startsWith = (buf, bytes) => bytes.every((b, i) => buf[i] === b);
const ZIP = (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]);
export const ALLOWED = {
  ".png": { mime: "image/png", check: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]) },
  ".jpg": { mime: "image/jpeg", check: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  ".jpeg": { mime: "image/jpeg", check: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  ".gif": { mime: "image/gif", check: (b) => startsWith(b, [0x47, 0x49, 0x46, 0x38]) },
  ".webp": { mime: "image/webp", check: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  ".pdf": { mime: "application/pdf", check: (b) => b.subarray(0, 5).toString() === "%PDF-" },
  ".zip": { mime: "application/zip", check: ZIP },
  ".docx": { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", check: ZIP },
  ".xlsx": { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", check: ZIP },
  ".pptx": { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", check: ZIP },
  ".txt": { mime: "text/plain", check: isText },
  ".md": { mime: "text/plain", check: isText },
  ".csv": { mime: "text/csv", check: isText },
};
export const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export const cleanName = (name) => path.basename(String(name)).replace(/[^\w.\- ()]/g, "_").slice(0, 120) || "file";
export const extOf = (name) => path.extname(name).toLowerCase();

export function validateDeclared(fileName, size) {
  const ext = extOf(fileName);
  if (!ALLOWED[ext]) throw ApiError.badRequest(`Files of type ${ext || "(none)"} are not allowed. Allowed: ${Object.keys(ALLOWED).join(", ")}`);
  if (!Number.isFinite(size) || size <= 0) throw ApiError.badRequest("The file is empty");
  if (size > MAX_BYTES) throw ApiError.badRequest(`Files can be up to ${env.MAX_UPLOAD_MB} MB`);
  return ext;
}

export function validateContent(ext, buffer) {
  if (!ALLOWED[ext].check(buffer)) throw ApiError.badRequest("The file content does not match its extension");
}

export const newStorageKey = (orgId) => `${orgId}/${crypto.randomUUID()}`;

/** Short-lived signed tokens bind a URL to one attachment, one action and an expiry. */
export function sign(action, attachmentId, expiresAt, extra = "") {
  return hmac(env.FILE_SIGNING_SECRET, `${action}:${attachmentId}:${expiresAt}:${extra}`);
}
export function verifySignature(action, attachmentId, exp, sig, extra = "") {
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sign(action, attachmentId, exp, extra), sig);
}
export function signedUrl(action, attachmentId, ttlMs, extra = "", base = "/api/v1/files") {
  const exp = Date.now() + ttlMs;
  const sig = sign(action, attachmentId, exp, extra);
  return { url: `${base}/${action}/${attachmentId}?exp=${exp}&sig=${sig}${extra ? `&inline=1` : ""}`, expiresAt: new Date(exp).toISOString() };
}

export const findAttachment = async (organizationId, taskId, id) => {
  const a = await Attachment.findOne({ _id: id, organizationId, taskId });
  if (!a) throw ApiError.notFound("Attachment not found");
  return a;
};
