/** Booking lifecycle: Draft → Pending → Payment Pending → Confirmed → Active → Completed / Cancelled / Refunded. */
export const BOOKING_STATES = [
  "draft",
  "pending",
  "payment_pending",
  "confirmed",
  "active",
  "completed",
  "cancelled",
  "refunded",
] as const;
export type BookingState = (typeof BOOKING_STATES)[number];

const TRANSITIONS: Record<BookingState, BookingState[]> = {
  draft: ["pending", "cancelled"],
  pending: ["payment_pending", "cancelled"], // owner accepts → payment; or rejects/expires → cancelled
  payment_pending: ["confirmed", "cancelled"],
  confirmed: ["active", "cancelled"],
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: ["refunded"],
  refunded: [],
};

export const canTransition = (from: BookingState, to: BookingState) => TRANSITIONS[from].includes(to);

/** States that hold inventory. Cancelled/refunded/completed release it. */
export const HOLDS_INVENTORY: BookingState[] = ["pending", "payment_pending", "confirmed", "active"];
