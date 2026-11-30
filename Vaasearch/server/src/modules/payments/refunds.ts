import { logger } from "../../utils/logger.js";
import { Payment, Refund } from "./payment.model.js";
import { getProvider } from "./provider.js";

/**
 * Creates (at most one active) refund for a booking's paid payment and asks the provider to execute it.
 * The refund only becomes "processed" when the provider's signed webhook says so.
 * Imports no booking code, so booking.service can depend on it without a cycle.
 */
export async function requestRefund(bookingId: string, amountMinor: number, reason: string) {
  if (amountMinor <= 0) return null;
  const payment = await Payment.findOne({ booking: bookingId, status: "paid" });
  if (!payment || !payment.providerPaymentId) return null;

  const existing = await Refund.findOne({ payment: payment._id, status: { $in: ["pending", "processed"] } });
  if (existing) return existing;

  const refund = await Refund.create({
    payment: payment._id, booking: bookingId, reason, status: "pending",
    amountMinor: Math.min(amountMinor, payment.amountMinor),
  });
  try {
    const r = await getProvider().refund({ paymentId: payment.providerPaymentId, amountMinor: refund.amountMinor });
    refund.providerRefundId = r.refundId;
  } catch (err) {
    // Left as "failed" for the admin refund queue; the cancellation itself must still stand.
    logger.error({ err, bookingId }, "refund request failed");
    refund.status = "failed";
  }
  await refund.save();
  return refund;
}
