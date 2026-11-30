export function formatINR(amount: number): string {
  return "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount);
}

const PERIOD: Record<string, string> = { hour: "hour", night: "night", week: "week", month: "month", year: "year" };

export function formatPrice(p: { amount: number; period: string }): string {
  const per = PERIOD[p.period];
  return per ? `${formatINR(p.amount)} / ${per}` : formatINR(p.amount);
}

export function formatMinor(minor: number): string {
  return formatINR(minor / 100);
}

export const stateLabel = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** "plotAreaSqft" → "Plot area sqft" */
export const prettyKey = (k: string) => k.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (c) => c.toUpperCase());
