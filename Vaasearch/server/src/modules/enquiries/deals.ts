import { Router } from "express";
import { Schema, model } from "mongoose";
import { z } from "zod";
import { asyncHandler } from "../../utils/async-handler.js";
import { getQuery, validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { audit } from "../../utils/audit.js";
import { badRequest, conflict, forbidden, notFound } from "../../utils/errors.js";
import { parseId } from "../../utils/ids.js";
import { paging, type Paging } from "../../validators/common.js";
import { notify } from "../notifications/notification.js";
import { Property } from "../properties/property.model.js";

/* ---------------- Enquiries (all divisions) and visit requests ---------------- */
const enquirySchema = new Schema(
  {
    property: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    from: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    to: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    kind: { type: String, enum: ["enquiry", "visit_request"], default: "enquiry" },
    message: { type: String, required: true, maxlength: 1500 },
    preferredTime: Date,
    status: { type: String, enum: ["open", "responded", "closed"], default: "open" },
    reply: String,
  },
  { timestamps: true },
);
export const Enquiry = model("Enquiry", enquirySchema);

/* ---------------- Offers (buy / lease): turn-based negotiation ---------------- */
const offerSchema = new Schema(
  {
    property: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    buyer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    seller: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    amount: { type: Number, required: true, min: 1 }, // rupees, current proposal
    status: { type: String, enum: ["open", "accepted", "rejected", "withdrawn"], default: "open", index: true },
    turn: { type: String, enum: ["seller", "buyer"], default: "seller" },
    history: [{ _id: false, by: String, action: String, amount: Number, note: String, at: Date }],
  },
  { timestamps: true },
);
export const Offer = model("Offer", offerSchema);

export const NOTICE =
  "An accepted offer is a record of agreed intent on this platform. It is NOT a legal transfer of property. " +
  "Title checks, agreements and registration must be completed with qualified professionals.";

async function publishedProperty(id: string) {
  const p = await Property.findOne({ _id: id, status: "published" }).lean();
  if (!p) throw notFound("Property not found");
  return p;
}

export const dealsRouter = Router();
dealsRouter.use(requireAuth);

const enquiryBody = z.object({
  kind: z.enum(["enquiry", "visit_request"]).default("enquiry"),
  message: z.string().trim().min(5).max(1500),
  preferredTime: z.coerce.date().optional(),
});
dealsRouter.post("/properties/:id/enquiries", validate({ body: enquiryBody }), asyncHandler(async (req, res) => {
  const p = await publishedProperty(parseId(req.params.id));
  if (p.owner.toString() === req.user!.id) throw forbidden("You cannot enquire on your own listing");
  if (req.body.kind === "visit_request" && req.body.preferredTime && req.body.preferredTime < new Date()) {
    throw badRequest("Preferred time is in the past");
  }
  const e = await Enquiry.create({ ...req.body, property: p._id, from: req.user!.id, to: p.owner });
  await notify(p.owner, "enquiry.new", req.body.kind === "visit_request" ? "New visit request" : "New enquiry", p.title, "/enquiries/received");
  res.status(201).json({ success: true, data: e });
}));

const list = (Model: typeof Enquiry | typeof Offer, field: string) =>
  asyncHandler(async (req, res) => {
    const { page, limit } = getQuery<Paging>(req);
    const filter = { [field]: req.user!.id };
    const query = Model === Enquiry ? Enquiry.find(filter) : Offer.find(filter);
    const count = Model === Enquiry ? Enquiry.countDocuments(filter) : Offer.countDocuments(filter);
    const [items, total] = await Promise.all([
      query.sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("property", "title listingId").lean(),
      count,
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  });
dealsRouter.get("/enquiries/mine", validate({ query: paging }), list(Enquiry, "from"));
dealsRouter.get("/enquiries/received", validate({ query: paging }), list(Enquiry, "to"));

dealsRouter.post(
  "/enquiries/:id/respond",
  validate({ body: z.object({ reply: z.string().trim().min(1).max(1500) }) }),
  asyncHandler(async (req, res) => {
    const e = await Enquiry.findOneAndUpdate(
      { _id: parseId(req.params.id), to: req.user!.id },
      { $set: { reply: req.body.reply, status: "responded" } },
      { new: true },
    );
    if (!e) throw notFound("Enquiry not found");
    await notify(e.from, "enquiry.reply", "The owner replied to your enquiry", req.body.reply.slice(0, 120), "/enquiries/mine");
    res.json({ success: true, data: e });
  }),
);

/* ---- offers ---- */
dealsRouter.post(
  "/properties/:id/offers",
  validate({ body: z.object({ amount: z.number().positive().max(1e12), note: z.string().max(500).optional() }) }),
  asyncHandler(async (req, res) => {
    const p = await publishedProperty(parseId(req.params.id));
    if (p.division !== "buy" && p.division !== "lease") throw badRequest("Offers apply to buy and lease listings only");
    if (p.owner.toString() === req.user!.id) throw forbidden("You cannot make an offer on your own listing");
    const o = await Offer.create({
      property: p._id, buyer: req.user!.id, seller: p.owner, amount: req.body.amount, turn: "seller",
      history: [{ by: "buyer", action: "offer", amount: req.body.amount, note: req.body.note, at: new Date() }],
    });
    await notify(p.owner, "offer.new", "New offer received", p.title, "/offers/received");
    res.status(201).json({ success: true, data: { offer: o, notice: NOTICE } });
  }),
);
dealsRouter.get("/offers/mine", validate({ query: paging }), list(Offer, "buyer"));
dealsRouter.get("/offers/received", validate({ query: paging }), list(Offer, "seller"));

const actBody = z.object({
  action: z.enum(["accept", "reject", "counter", "withdraw"]),
  amount: z.number().positive().max(1e12).optional(),
  note: z.string().max(500).optional(),
});
dealsRouter.post("/offers/:id/act", validate({ body: actBody }), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const o = await Offer.findById(id);
  if (!o) throw notFound("Offer not found");
  const side = o.seller.toString() === req.user!.id ? "seller" : o.buyer.toString() === req.user!.id ? "buyer" : null;
  if (!side) throw notFound("Offer not found");
  const { action, amount, note } = req.body as z.infer<typeof actBody>;
  const entry = { by: side, action, amount, note, at: new Date() };

  // Compare-and-set on status+turn: two simultaneous responses cannot both win.
  let update: Record<string, unknown>;
  let guard: Record<string, unknown> = { _id: id, status: "open" };
  if (action === "withdraw") {
    if (side !== "buyer") throw forbidden("Only the buyer can withdraw");
    update = { $set: { status: "withdrawn" } };
  } else {
    guard = { ...guard, turn: side };
    if (action === "counter") {
      if (!amount) throw badRequest("Counter offers need an amount");
      update = { $set: { amount, turn: side === "seller" ? "buyer" : "seller" } };
    } else {
      update = { $set: { status: action === "accept" ? "accepted" : "rejected" } };
    }
  }
  const out = await Offer.findOneAndUpdate(guard, { ...update, $push: { history: entry } }, { new: true });
  if (!out) throw conflict("It is not your turn, or the offer is already closed");
  await notify(side === "seller" ? o.buyer : o.seller, `offer.${action}`, `Offer ${action}ed`, undefined, side === "seller" ? "/offers/mine" : "/offers/received");
  await audit(req.user!.id, `offer.${action}`, "Offer", id);
  res.json({ success: true, data: { offer: out, notice: action === "accept" ? NOTICE : undefined } });
}));
