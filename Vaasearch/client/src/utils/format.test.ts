import { describe, expect, it } from "vitest";
import { formatINR, formatMinor, formatPrice, prettyKey, stateLabel } from "./format";

describe("format", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR(2500000)).toBe("₹25,00,000");
    expect(formatINR(24000)).toBe("₹24,000");
  });
  it("shows period only when it is recurring", () => {
    expect(formatPrice({ amount: 24000, period: "month" })).toBe("₹24,000 / month");
    expect(formatPrice({ amount: 5000000, period: "total" })).toBe("₹50,00,000");
  });
  it("converts paise", () => expect(formatMinor(1250000)).toBe("₹12,500"));
  it("humanises states", () => expect(stateLabel("payment_pending")).toBe("Payment pending"));
  it("prettifies attribute keys", () => expect(prettyKey("plotAreaSqft")).toBe("Plot area sqft"));
});
