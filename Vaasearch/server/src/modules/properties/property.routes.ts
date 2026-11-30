import { Router } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { getQuery, validate } from "../../middleware/validate.js";
import { optionalAuth, requireAuth, requireRole } from "../../middleware/auth.js";
import { notFound } from "../../utils/errors.js";
import { parseId } from "../../utils/ids.js";
import { paging, type Paging } from "../../validators/common.js";
import { Room } from "../inventory/room.model.js";
import { Property } from "./property.model.js";
import { createPropertyBody, createRoomBody, updatePropertyBody } from "./property.schemas.js";
import * as svc from "./property.service.js";

export const propertyRouter = Router();
const lister = requireRole("owner", "agent", "builder", "admin");

propertyRouter.post("/", requireAuth, lister, validate({ body: createPropertyBody }), asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await svc.createProperty(req.user!, req.body) });
}));

propertyRouter.get("/mine", requireAuth, validate({ query: paging }), asyncHandler(async (req, res) => {
  const { page, limit } = getQuery<Paging>(req);
  const filter = { owner: req.user!.id };
  const [items, total] = await Promise.all([
    Property.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Property.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, limit } });
}));

propertyRouter.get("/:id", optionalAuth, asyncHandler(async (req, res) => {
  const p = await Property.findById(parseId(req.params.id)).populate("owner", "name role verificationStatus").lean();
  if (!p) throw notFound("Property not found");
  const ownerId = (p.owner as unknown as { _id: { toString(): string } })._id.toString();
  const privileged = req.user?.role === "admin" || req.user?.id === ownerId;
  // Unpublished listings are invisible (404, not 403) to everyone but the owner and admins.
  if (p.status !== "published" && !privileged) throw notFound("Property not found");
  res.json({ success: true, data: svc.present(p as never, privileged) });
}));

propertyRouter.patch("/:id", requireAuth, validate({ body: updatePropertyBody }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.updateProperty(req.user!, parseId(req.params.id), req.body) });
}));

propertyRouter.get("/:id/quality", requireAuth, asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.qualityFor(req.user!, parseId(req.params.id)) });
}));

propertyRouter.get("/:id/rooms", optionalAuth, asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const p = await Property.findById(id).select("status owner").lean();
  const privileged = req.user?.role === "admin" || p?.owner.toString() === req.user?.id;
  if (!p || (p.status !== "published" && !privileged)) throw notFound("Property not found");
  res.json({ success: true, data: await Room.find({ property: id }).select("-bookingSeq").limit(100).lean() });
}));

propertyRouter.post("/:id/rooms", requireAuth, validate({ body: createRoomBody }), asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await svc.createRoom(req.user!, parseId(req.params.id), req.body) });
}));

propertyRouter.get("/:id/similar", asyncHandler(async (req, res) => {
  const p = await Property.findOne({ _id: parseId(req.params.id), status: "published" }).lean();
  if (!p) throw notFound("Property not found");
  const items = await Property.find({
    _id: { $ne: p._id },
    status: "published",
    division: p.division,
    "address.city": p.address?.city,
    ...(p.price ? { "price.amount": { $gte: p.price.amount * 0.7, $lte: p.price.amount * 1.3 } } : {}),
  })
    .limit(6)
    .select("listingId title price address photos division bhk")
    .lean();
  res.json({ success: true, data: items });
}));
