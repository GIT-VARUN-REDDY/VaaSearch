import { audit } from "../../utils/audit.js";
import { badRequest, conflict, forbidden, notFound, unauthorized } from "../../utils/errors.js";
import { logger } from "../../utils/logger.js";
import { Booking } from "../bookings/booking.model.js";
import { transition } from "../bookings/booking.service.js";
import { notify } from "../notifications/notification.js";
import { Payment, Refund, WebhookEvent } from "./payment.model.js";
import { getProvider } from "./provider.js";
import { requestRefund } from "./refunds.js";
import { verifySignature } from "./webhook-signature.js";

export async function initiatePayment(userId: string, bookingId: string) {
  const b = await Booking.findById(bookingId);
  if (!b || b.guest.toString() !== userId) throw notFound("Booking not found");
  if (b.state !== "payment_pending") throw conflict("This booking is not awaiting payment");
  if (b.expiresAt && b.expiresAt < new Date()) throw conflict("Payment window expired. Please book again.");

  const provider = getProvider();
  const shape = (p: { id?: string; _id: unknown; providerOrderId: string; amountMinor: number; currency?: string | null }) => ({
    paymentId: p.id ?? String(p._id), orderId: p.providerOrderId, amountMinor: p.amountMinor, currency: p.currency ?? "INR",
    mode: provider.mode, keyId: provider.publicKey(), bookingRef: b.ref,
  });

  const open = await Payment.findOne({ booking: b._id, status: "created" });
  if (open) return shape(open);
  const { orderId } = await provider.createOrder({ amountMinor: b.amountMinor, currency: b.currency ?? "INR", receipt: b.ref });
  try {
    const p = await Payment.create({
      booking: b._id, payer: userId, provider: provider.name, mode: provider.mode,
      providerOrderId: orderId, amountMinor: b.amountMinor, currency: b.currency,
    });
    return shape(p);
  } catch (e) {
    if ((e as { code?: number }).code === 11000) {
      const raced = await Payment.findOne({ booking: b._id, status: "created" });
      if (raced) return shape(raced);
    }
    throw e;
  }
}

interface WebhookPayload {
  event: string;
  payload?: {
    payment?: { entity: { id: string; order_id: string; amount: number; currency?: string; error_description?: string } };
    refund?: { entity: { id: string; payment_id?: string } };
  };
}

/**
 * The ONLY place a payment becomes "paid". Verifies the HMAC over the raw body, de-duplicates by event id,
 * logs every event, and is idempotent so provider retries are harmless.
 */
export async function handleWebhook(raw: Buffer, signature: string | undefined, eventId: string | undefined) {
  const provider = getProvider();
  if (!verifySignature(raw, signature, provider.webhookSecret())) {
    await audit(null, "webhook.signature_rejected", "Webhook", eventId);
    throw unauthorized("Invalid webhook signature");
  }
  if (!eventId) throw badRequest("Missing event id");
  let evt: WebhookPayload;
  try {
    evt = JSON.parse(raw.toString("utf8")) as WebhookPayload;
  } catch {
    throw badRequest("Malformed JSON");
  }

  let rec = await WebhookEvent.findOne({ provider: provider.name, eventId });
  if (rec?.status === "processed") return { duplicate: true };
  if (!rec) {
    try {
      rec = await WebhookEvent.create({ provider: provider.name, eventId, type: evt.event, payload: evt });
    } catch (e) {
      if ((e as { code?: number }).code === 11000) return { duplicate: true };
      throw e;
    }
  }
  try {
    await processEvent(evt);
    await WebhookEvent.updateOne({ _id: rec._id }, { $set: { status: "processed", processedAt: new Date() }, $inc: { attempts: 1 } });
  } catch (err) {
    await WebhookEvent.updateOne({ _id: rec._id }, { $set: { status: "failed", error: String(err) }, $inc: { attempts: 1 } });
    throw err; // non-2xx → provider retries; processing is idempotent
  }
  return { duplicate: false };
}

async function processEvent(evt: WebhookPayload) {
  const pay = evt.payload?.payment?.entity;
  const ref = evt.payload?.refund?.entity;
  if (evt.event === "payment.captured" && pay) return onCaptured(pay);
  if (evt.event === "payment.failed" && pay) return onFailed(pay);
  if (evt.event === "refund.processed" && ref) return onRefundProcessed(ref);
  logger.info({ event: evt.event }, "webhook event ignored");
}

async function onCaptured(e: { id: string; order_id: string; amount: number; currency?: string }) {
  const payment = await Payment.findOne({ providerOrderId: e.order_id });
  if (!payment) return; // order not ours (shared provider account)
  if (e.amount !== payment.amountMinor || (e.currency && e.currency !== payment.currency)) {
    await Payment.updateOne({ _id: payment._id, status: "created" }, { $set: { status: "failed", failureReason: "amount_mismatch" } });
    await audit(null, "payment.amount_mismatch", "Payment", payment.id, { expected: payment.amountMinor, got: e.amount });
    return;
  }
  const paid = await Payment.findOneAndUpdate(
    { _id: payment._id, status: "created" },
    { $set: { status: "paid", providerPaymentId: e.id, paidAt: new Date() } },
    { new: true },
  );
  if (!paid) return; // already handled

  const b = await Booking.findById(payment.booking);
  if (!b) return;
  const live = b.state === "payment_pending" && (!b.expiresAt || b.expiresAt > new Date());
  if (live) {
    await transition(b.id, "payment_pending", "confirmed", "system", { expiresAt: null });
    await notify(b.guest, "payment.paid", "Payment received: booking confirmed", b.ref, "/bookings");
    await notify(b.owner, "booking.confirmed", "A booking was confirmed", b.ref, "/bookings/received");
  } else {
    // Paid after the hold lapsed (inventory may be gone): never confirm; refund in full.
    if (b.state === "payment_pending") await transition(b.id, "payment_pending", "cancelled", "system", { cancelReason: "expired", cancelledBy: "system" });
    await requestRefund(b.id, paid.amountMinor, "paid_after_expiry");
    await notify(b.guest, "payment.refund", "Payment arrived after the hold expired: refund initiated", b.ref, "/bookings");
  }
}

async function onFailed(e: { order_id: string; error_description?: string }) {
  const p = await Payment.findOneAndUpdate(
    { providerOrderId: e.order_id, status: "created" },
    { $set: { status: "failed", failureReason: e.error_description ?? "payment_failed" } },
  );
  if (p) await notify(p.payer, "payment.failed", "Payment failed", "You can retry from My Bookings.", "/bookings");
}

async function onRefundProcessed(e: { id: string }) {
  const r = await Refund.findOneAndUpdate(
    { providerRefundId: e.id, status: "pending" },
    { $set: { status: "processed", processedAt: new Date() } },
    { new: true },
  );
  if (!r) return;
  const p = await Payment.findById(r.payment);
  if (p) {
    p.refundedMinor += r.amountMinor;
    p.status = p.refundedMinor >= p.amountMinor ? "refunded" : "partially_refunded";
    await p.save();
  }
  const b = await Booking.findById(r.booking);
  if (b && b.state === "cancelled") await transition(b.id, "cancelled", "refunded", "system");
  if (b) await notify(b.guest, "refund.processed", "Refund processed", b.ref, "/bookings");
}

export async function mine(userId: string) {
  return Payment.find({ payer: userId }).sort({ createdAt: -1 }).limit(100).populate("booking", "ref state").lean();
}

export function assertDemo(mode: string, nodeEnv: string) {
  if (mode !== "demo" || nodeEnv === "production") throw forbidden("Demo payments are disabled");
}
