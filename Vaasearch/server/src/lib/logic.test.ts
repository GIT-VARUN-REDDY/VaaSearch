import { describe, expect, it } from "vitest";
import { canTransition } from "../modules/bookings/booking-state.js";
import { nights, overlaps, unitsLeft } from "../modules/bookings/date-range.js";
import { signBody, verifySignature } from "../modules/payments/webhook-signature.js";
import { downPayment, emi, grossYieldPct, stampAndRegistration } from "./calculators.js";
import { listingQuality } from "./listing-quality.js";
import { compatibility, type RoommatePrefs } from "./roommate.js";

const d = (s: string) => new Date(s + "T00:00:00Z");

describe("booking state machine", () => {
  it("allows the happy path", () => {
    expect(canTransition("draft", "pending")).toBe(true);
    expect(canTransition("pending", "payment_pending")).toBe(true);
    expect(canTransition("payment_pending", "confirmed")).toBe(true);
    expect(canTransition("confirmed", "active")).toBe(true);
    expect(canTransition("active", "completed")).toBe(true);
  });
  it("blocks skipping payment and reviving terminal states", () => {
    expect(canTransition("pending", "confirmed")).toBe(false);
    expect(canTransition("completed", "active")).toBe(false);
    expect(canTransition("refunded", "confirmed")).toBe(false);
    expect(canTransition("confirmed", "refunded")).toBe(false); // must be cancelled first
  });
});

describe("date ranges / inventory", () => {
  const a = { start: d("2026-12-01"), end: d("2026-12-05") };
  it("treats checkout day as free", () => {
    expect(overlaps(a, { start: d("2026-12-05"), end: d("2026-12-07") })).toBe(false);
    expect(overlaps(a, { start: d("2026-12-04"), end: d("2026-12-07") })).toBe(true);
  });
  it("counts nights", () => expect(nights(a)).toBe(4));
  it("computes remaining units by peak concurrency", () => {
    const holds = [a, { start: d("2026-12-03"), end: d("2026-12-06") }];
    expect(unitsLeft(2, holds, { start: d("2026-12-01"), end: d("2026-12-08") })).toBe(0);
    expect(unitsLeft(3, holds, { start: d("2026-12-01"), end: d("2026-12-08") })).toBe(1);
    expect(unitsLeft(1, holds, { start: d("2026-12-06"), end: d("2026-12-08") })).toBe(1);
  });
  it("back-to-back bookings do not stack", () => {
    const holds = [a, { start: d("2026-12-05"), end: d("2026-12-08") }];
    expect(unitsLeft(1, holds, { start: d("2026-12-01"), end: d("2026-12-08") })).toBe(0);
    expect(unitsLeft(2, holds, { start: d("2026-12-01"), end: d("2026-12-08") })).toBe(1);
  });
});

describe("webhook signature", () => {
  const body = '{"event":"payment.captured"}';
  it("accepts a correct signature", () => expect(verifySignature(body, signBody(body, "s3cret"), "s3cret")).toBe(true));
  it("rejects tampered body, wrong secret, missing or malformed signature", () => {
    const sig = signBody(body, "s3cret");
    expect(verifySignature(body + " ", sig, "s3cret")).toBe(false);
    expect(verifySignature(body, sig, "other")).toBe(false);
    expect(verifySignature(body, undefined, "s3cret")).toBe(false);
    expect(verifySignature(body, "zz", "s3cret")).toBe(false);
  });
});

describe("calculators", () => {
  it("EMI matches the standard formula", () => expect(Math.round(emi(5_000_000, 8.5, 20))).toBe(43391));
  it("handles zero interest", () => expect(emi(120_000, 0, 1)).toBe(10_000));
  it("down payment / duty use supplied rates only", () => {
    expect(downPayment(5_000_000, 20)).toBe(1_000_000);
    expect(stampAndRegistration(1_000_000, 5, 1)).toEqual({ stampDuty: 50_000, registration: 10_000 });
  });
  it("gross yield", () => expect(grossYieldPct(20_000, 8_000_000)).toBeCloseTo(3, 5));
});

describe("roommate compatibility", () => {
  const base: RoommatePrefs = {
    budgetMin: 8000, budgetMax: 12000, city: "Bengaluru", smoking: "no", food: "veg",
    sleep: "early", sharing: "double", moveIn: d("2026-12-01"),
  };
  it("is 100 for identical prefs", () => expect(compatibility(base, base)).toBe(100));
  it("is 0 across cities", () => expect(compatibility(base, { ...base, city: "Pune" })).toBe(0));
  it("drops for smoking mismatch", () => {
    expect(compatibility(base, { ...base, smoking: "yes" })).toBeLessThan(90);
  });
});

describe("listing quality", () => {
  it("explains what is missing", () => {
    const r = listingQuality({ title: "Flat", description: "", photoCount: 0, hasFloorPlan: false, amenityCount: 0, hasLocation: true, hasPrice: true });
    expect(r.score).toBe(10);
    expect(r.suggestions).toContain("Add at least 5 photos");
  });
});
