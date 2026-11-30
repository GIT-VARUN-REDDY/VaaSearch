/** Buyer tools. Outputs are ESTIMATES: the UI must label them so. */

export function emi(principal: number, annualRatePct: number, years: number): number {
  if (principal <= 0 || years <= 0) return 0;
  const n = Math.round(years * 12);
  const r = annualRatePct / 12 / 100;
  if (r === 0) return principal / n;
  const f = Math.pow(1 + r, n);
  return (principal * r * f) / (f - 1);
}

export function downPayment(price: number, pct: number): number {
  return Math.round((price * pct) / 100);
}

/**
 * Stamp duty and registration vary by state, gender, property type and change often.
 * Rates are supplied by the caller (admin-configurable); there are NO built-in rates
 * so nothing arbitrary is presented as fact.
 */
export function stampAndRegistration(price: number, stampPct: number, registrationPct: number) {
  return {
    stampDuty: Math.round((price * stampPct) / 100),
    registration: Math.round((price * registrationPct) / 100),
  };
}

/** Gross rental yield % = annual rent / price. */
export function grossYieldPct(monthlyRent: number, price: number): number {
  return price > 0 ? ((monthlyRent * 12) / price) * 100 : 0;
}
