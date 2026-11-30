import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/async-handler.js";
import { getQuery, validate } from "../../middleware/validate.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { AuditLog, audit } from "../../utils/audit.js";
import { conflict, notFound } from "../../utils/errors.js";
import { parseId } from "../../utils/ids.js";
import { paging, type Paging } from "../../validators/common.js";
import { User } from "../auth/user.model.js";
import { Booking } from "../bookings/booking.model.js";
import { notify } from "../notifications/notification.js";
import { Payment, Refund } from "../payments/payment.model.js";
import { Property } from "../properties/property.model.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("admin")); // every route below is admin-only

const statusQuery = paging.extend({ status: z.enum(["draft", "pending_review", "published", "rejected", "suspended"]).default("pending_review") });
adminRouter.get("/properties", validate({ query: statusQuery }), asyncHandler(async (req, res) => {
  const { page, limit, status } = getQuery<z.infer<typeof statusQuery>>(req);
  const [items, total] = await Promise.all([
    Property.find({ status }).sort({ createdAt: 1 }).skip((page - 1) * limit).limit(limit).populate("owner", "name email verificationStatus").lean(),
    Property.countDocuments({ status }),
  ]);
  res.json({ success: true, data: { items, total, page, limit } });
}));

const moderateBody = z.object({ decision: z.enum(["publish", "reject", "suspend"]), note: z.string().max(500).optional() });
adminRouter.post("/properties/:id/moderate", validate({ body: moderateBody }), asyncHandler(async (req, res) => {
  const { decision, note } = req.body as z.infer<typeof moderateBody>;
  if (decision !== "publish" && !note) throw conflict("A reason is required to reject or suspend");
  const status = decision === "publish" ? "published" : decision === "reject" ? "rejected" : "suspended";
  const p = await Property.findByIdAndUpdate(parseId(req.params.id), { $set: { status, moderationNote: note } }, { new: true });
  if (!p) throw notFound("Property not found");
  await audit(req.user!.id, `property.${decision}`, "Property", p.id, { note });
  await notify(p.owner, "listing.moderated", `Your listing was ${status.replace("_", " ")}`, note, "/properties/mine");
  res.json({ success: true, data: p });
}));

adminRouter.get("/users", validate({ query: paging }), asyncHandler(async (req, res) => {
  const { page, limit } = getQuery<Paging>(req);
  const [items, total] = await Promise.all([
    User.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("email name role isActive verificationStatus createdAt").lean(),
    User.countDocuments(),
  ]);
  res.json({ success: true, data: { items, total, page, limit } });
}));

adminRouter.post("/users/:id/active", validate({ body: z.object({ isActive: z.boolean() }) }), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (id === req.user!.id) throw conflict("You cannot deactivate your own account");
  const u = await User.findByIdAndUpdate(id, { $set: { isActive: req.body.isActive }, ...(req.body.isActive ? {} : { refreshTokenHashes: [] }) }, { new: true });
  if (!u) throw notFound("User not found");
  await audit(req.user!.id, req.body.isActive ? "user.activate" : "user.deactivate", "User", id);
  res.json({ success: true, data: { id: u.id, isActive: u.isActive } });
}));

// Identity-level status only. This is NOT legal title verification of any property.
adminRouter.post(
  "/users/:id/verification",
  validate({ body: z.object({ status: z.enum(["unverified", "pending", "verified_identity", "documents_submitted", "admin_reviewed", "rejected", "suspended"]) }) }),
  asyncHandler(async (req, res) => {
    const u = await User.findByIdAndUpdate(parseId(req.params.id), { $set: { verificationStatus: req.body.status } }, { new: true });
    if (!u) throw notFound("User not found");
    await audit(req.user!.id, "user.verification", "User", u.id, { status: req.body.status });
    res.json({ success: true, data: { id: u.id, verificationStatus: u.verificationStatus } });
  }),
);

adminRouter.get("/refunds", validate({ query: paging }), asyncHandler(async (req, res) => {
  const { page, limit } = getQuery<Paging>(req);
  const items = await Refund.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean();
  res.json({ success: true, data: { items, page, limit } });
}));

adminRouter.get("/audit", validate({ query: paging }), asyncHandler(async (req, res) => {
  const { page, limit } = getQuery<Paging>(req);
  const items = await AuditLog.find().sort({ at: -1 }).skip((page - 1) * limit).limit(limit).lean();
  res.json({ success: true, data: { items, page, limit } });
}));

/** Real counts straight from the database: no placeholder numbers. */
adminRouter.get("/stats", asyncHandler(async (_req, res) => {
  const [users, pendingListings, publishedListings, bookings, paidPayments] = await Promise.all([
    User.countDocuments(),
    Property.countDocuments({ status: "pending_review" }),
    Property.countDocuments({ status: "published" }),
    Booking.countDocuments(),
    Payment.countDocuments({ status: "paid" }),
  ]);
  res.json({ success: true, data: { users, pendingListings, publishedListings, bookings, paidPayments } });
}));
