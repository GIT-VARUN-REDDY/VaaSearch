import { Schema, model } from "mongoose";

const paymentSchema = new Schema(
  {
    booking: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    payer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: String, required: true },
    mode: { type: String, enum: ["demo", "live"], required: true },
    providerOrderId: { type: String, required: true, unique: true },
    providerPaymentId: String,
    amountMinor: { type: Number, required: true },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ["created", "paid", "failed", "partially_refunded", "refunded"], default: "created", index: true },
    refundedMinor: { type: Number, default: 0 },
    failureReason: String,
    paidAt: Date,
  },
  { timestamps: true },
);
// One open order per booking: double-clicking "Pay" cannot create two orders.
paymentSchema.index({ booking: 1 }, { unique: true, partialFilterExpression: { status: "created" } });
export const Payment = model("Payment", paymentSchema);

const refundSchema = new Schema(
  {
    payment: { type: Schema.Types.ObjectId, ref: "Payment", required: true, index: true },
    booking: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    amountMinor: { type: Number, required: true },
    reason: String,
    status: { type: String, enum: ["pending", "processed", "failed"], default: "pending", index: true },
    providerRefundId: { type: String, index: true },
    processedAt: Date,
  },
  { timestamps: true },
);
export const Refund = model("Refund", refundSchema);

const webhookSchema = new Schema(
  {
    provider: { type: String, required: true },
    eventId: { type: String, required: true },
    type: String,
    payload: Schema.Types.Mixed,
    status: { type: String, enum: ["received", "processed", "failed"], default: "received" },
    attempts: { type: Number, default: 0 },
    error: String,
    processedAt: Date,
  },
  { timestamps: true },
);
webhookSchema.index({ provider: 1, eventId: 1 }, { unique: true }); // duplicate-event protection
export const WebhookEvent = model("WebhookEvent", webhookSchema);
