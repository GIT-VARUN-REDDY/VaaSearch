import { Router } from "express";
import { Schema, model } from "mongoose";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireAuth } from "../../middleware/auth.js";
import { parseId } from "../../utils/ids.js";
import { logger } from "../../utils/logger.js";

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: String,
    link: String,
    readAt: Date,
  },
  { timestamps: true },
);
schema.index({ user: 1, createdAt: -1 });
export const Notification = model("Notification", schema);

/** In-app only. Email and push adapters are not implemented. Never throws. */
export async function notify(user: unknown, type: string, title: string, body?: string, link?: string) {
  try {
    await Notification.create({ user, type, title, body, link });
  } catch (err) {
    logger.error({ err }, "notify failed");
  }
}

export const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get("/", asyncHandler(async (req, res) => {
  const uid = req.user!.id;
  const [items, unread] = await Promise.all([
    Notification.find({ user: uid }).sort({ createdAt: -1 }).limit(50).lean(),
    Notification.countDocuments({ user: uid, readAt: { $exists: false } }),
  ]);
  res.json({ success: true, data: { items, unread } });
}));

notificationRouter.post("/read-all", asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user!.id, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
  res.json({ success: true, data: null });
}));

notificationRouter.post("/:id/read", asyncHandler(async (req, res) => {
  await Notification.updateOne({ _id: parseId(req.params.id), user: req.user!.id }, { $set: { readAt: new Date() } });
  res.json({ success: true, data: null });
}));
