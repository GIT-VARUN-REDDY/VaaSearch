import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/async-handler.js";
import { getQuery, validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { parseId } from "../../utils/ids.js";
import { paging, type Paging } from "../../validators/common.js";
import { Booking } from "./booking.model.js";
import * as svc from "./booking.service.js";

export const bookingRouter = Router();
bookingRouter.use(requireAuth);

const createBody = z.object({
  roomId: z.string().regex(/^[a-f0-9]{24}$/i),
  start: z.coerce.date(),
  end: z.coerce.date(),
  units: z.number().int().min(1).max(50).default(1),
  guests: z.number().int().min(1).max(200).default(1),
});
const reasonBody = z.object({ reason: z.string().max(300).optional() });

bookingRouter.post("/", validate({ body: createBody }), asyncHandler(async (req, res) => {
  const key = req.header("idempotency-key")?.slice(0, 100);
  const { booking, replay } = await svc.createBooking(req.user!, req.body, key);
  res.status(replay ? 200 : 201).json({ success: true, data: booking });
}));

const list = (field: "guest" | "owner") =>
  asyncHandler(async (req, res) => {
    const { page, limit } = getQuery<Paging>(req);
    const filter = { [field]: req.user!.id };
    const [items, total] = await Promise.all([
      Booking.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("property", "title listingId address").lean(),
      Booking.countDocuments(filter),
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  });
bookingRouter.get("/mine", validate({ query: paging }), list("guest"));
bookingRouter.get("/received", validate({ query: paging }), list("owner"));

bookingRouter.get("/availability/:roomId", validate({ query: z.object({ start: z.coerce.date(), end: z.coerce.date() }) }), asyncHandler(async (req, res) => {
  const q = getQuery<{ start: Date; end: Date }>(req);
  res.json({ success: true, data: await svc.availability(parseId(req.params.roomId), q) });
}));

bookingRouter.get("/:id", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.getBooking(req.user!, parseId(req.params.id)) });
}));
bookingRouter.post("/:id/accept", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.acceptBooking(req.user!, parseId(req.params.id)) });
}));
bookingRouter.post("/:id/reject", validate({ body: reasonBody }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.rejectBooking(req.user!, parseId(req.params.id), req.body.reason) });
}));
bookingRouter.post("/:id/cancel", validate({ body: reasonBody }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.cancelBooking(req.user!, parseId(req.params.id), req.body.reason) });
}));
bookingRouter.post("/:id/check-in", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.checkIn(req.user!, parseId(req.params.id)) });
}));
bookingRouter.post("/:id/complete", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.complete(req.user!, parseId(req.params.id)) });
}));
