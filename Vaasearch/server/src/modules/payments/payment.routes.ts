import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { notFound } from "../../utils/errors.js";
import { parseId } from "../../utils/ids.js";
import { Booking } from "../bookings/booking.model.js";
import { Payment, Refund } from "./payment.model.js";
import * as svc from "./payment.service.js";
import { getProvider } from "./provider.js";
import { signBody } from "./webhook-signature.js";

/** Mounted in app.ts with express.raw() BEFORE the JSON parser: the signature covers the raw bytes. */
export const webhookHandler = asyncHandler(async (req, res) => {
  const data = await svc.handleWebhook(
    req.body as Buffer,
    req.header("x-razorpay-signature"),
    req.header("x-razorpay-event-id"),
  );
  res.json({ success: true, data });
});

export const paymentRouter = Router();
paymentRouter.use(requireAuth);

paymentRouter.post("/initiate", validate({ body: z.object({ bookingId: z.string() }) }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.initiatePayment(req.user!.id, parseId(req.body.bookingId)) });
}));

paymentRouter.get("/mine", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.mine(req.user!.id) });
}));

/**
 * DEMO MODE ONLY. Builds a provider-shaped event, signs it with the demo secret and feeds it through the
 * exact same signed-webhook handler as a live provider. Disabled in production and whenever live keys exist.
 */
paymentRouter.post(
  "/demo/simulate",
  validate({ body: z.object({ bookingId: z.string(), event: z.enum(["payment.captured", "payment.failed", "refund.processed"]) }) }),
  asyncHandler(async (req, res) => {
    const provider = getProvider();
    svc.assertDemo(provider.mode, env.NODE_ENV);
    const bookingId = parseId(req.body.bookingId);
    const b = await Booking.findById(bookingId);
    if (!b || (b.guest.toString() !== req.user!.id && req.user!.role !== "admin")) throw notFound("Booking not found");

    let payload: unknown;
    if (req.body.event === "refund.processed") {
      const r = await Refund.findOne({ booking: bookingId, status: "pending" });
      if (!r?.providerRefundId) throw notFound("No pending refund");
      payload = { event: req.body.event, payload: { refund: { entity: { id: r.providerRefundId, payment_id: "demo" } } } };
    } else {
      const p = await Payment.findOne({ booking: bookingId, status: "created" });
      if (!p) throw notFound("No open payment. Initiate payment first.");
      payload = {
        event: req.body.event,
        payload: { payment: { entity: { id: "demo_pay_" + crypto.randomBytes(6).toString("hex"), order_id: p.providerOrderId, amount: p.amountMinor, currency: p.currency, error_description: "Simulated failure" } } },
      };
    }
    const raw = Buffer.from(JSON.stringify(payload));
    const result = await svc.handleWebhook(raw, signBody(raw, provider.webhookSecret()), "demo_evt_" + crypto.randomBytes(8).toString("hex"));
    res.json({ success: true, data: { ...result, mode: "demo" } });
  }),
);
