import { Router } from "express";
import { z } from "zod";
import { Notification } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/response.js";
import { ApiError } from "../../utils/ApiError.js";
import { authenticate } from "../../middleware/authenticate.js";
import { parsePagination, pageMeta } from "../../utils/pagination.js";

const router = Router();
router.use(authenticate);

/** Notifications belong to the person, across organizations. Filter by ?organizationId= or ?unread=true. */
router.get("/", asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query, { defaultLimit: 20 });
  const filter = { recipientId: req.user.id };
  if (req.query.unread === "true") filter.readAt = null;
  if (req.query.organizationId && /^[a-f\d]{24}$/i.test(req.query.organizationId)) filter.organizationId = req.query.organizationId;
  const [items, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId: req.user.id, readAt: null }),
  ]);
  ok(res, items.map((n) => n.toJSON()), "OK", { ...pageMeta(pg, total), unread });
}));

router.post("/read-all", asyncHandler(async (req, res) => {
  await Notification.updateMany({ recipientId: req.user.id, readAt: null }, { $set: { readAt: new Date() } });
  ok(res, null, "All notifications marked as read");
}));

router.patch("/:notificationId/read", asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: z.string().regex(/^[a-f\d]{24}$/i).parse(req.params.notificationId), recipientId: req.user.id }, { $set: { readAt: new Date() } }, { returnDocument: "after" });
  if (!n) throw ApiError.notFound("Notification not found");
  ok(res, n.toJSON(), "Marked as read");
}));

export default router;
