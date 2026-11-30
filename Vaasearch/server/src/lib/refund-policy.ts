export interface RefundPolicy {
  fullHours: number; // cancel at least this many hours before start → full refund
  partialHours: number; // cancel at least this many hours before start → partial
  partialPct: number;
}

/** Default only. Must be shown to guests before payment and be editable by operators. */
export const DEFAULT_POLICY: RefundPolicy = { fullHours: 48, partialHours: 24, partialPct: 50 };

export function refundableMinor(
  paidMinor: number,
  start: Date,
  now: Date,
  cancelledBy: "guest" | "owner" | "admin",
  policy: RefundPolicy = DEFAULT_POLICY,
): number {
  if (cancelledBy !== "guest") return paidMinor; // host/platform cancellations: always full
  const hours = (start.getTime() - now.getTime()) / 3_600_000;
  if (hours >= policy.fullHours) return paidMinor;
  if (hours >= policy.partialHours) return Math.floor((paidMinor * policy.partialPct) / 100);
  return 0;
}
