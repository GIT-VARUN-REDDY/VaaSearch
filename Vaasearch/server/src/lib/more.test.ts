import { describe, expect, it } from "vitest";
import { validateAttributes, type AttrDef } from "./attributes.js";
import { refundableMinor } from "./refund-policy.js";

const t = (iso: string) => new Date(iso);

describe("refund policy", () => {
  const start = t("2026-12-10T12:00:00Z");
  it("full refund early, half in the middle, none late", () => {
    expect(refundableMinor(10_000, start, t("2026-12-01T00:00:00Z"), "guest")).toBe(10_000);
    expect(refundableMinor(10_000, start, t("2026-12-09T00:00:00Z"), "guest")).toBe(5_000);
    expect(refundableMinor(10_000, start, t("2026-12-10T06:00:00Z"), "guest")).toBe(0);
  });
  it("host cancellations are always refunded in full", () => {
    expect(refundableMinor(10_000, start, t("2026-12-10T06:00:00Z"), "owner")).toBe(10_000);
  });
});

describe("attribute validation", () => {
  const defs: AttrDef[] = [
    { key: "plotAreaSqft", label: "Plot area", type: "number", required: true },
    { key: "landClass", label: "Land classification", type: "select", options: ["residential", "agricultural"] },
  ];
  const fails = (v: Record<string, unknown>) => {
    try { validateAttributes(defs, v); return false; } catch { return true; }
  };
  it("accepts valid values", () => expect(fails({ plotAreaSqft: 1200, landClass: "residential" })).toBe(false));
  it("rejects missing required, wrong type, bad option and unknown keys", () => {
    expect(fails({})).toBe(true);
    expect(fails({ plotAreaSqft: "1200" })).toBe(true);
    expect(fails({ plotAreaSqft: 1, landClass: "moon" })).toBe(true);
    expect(fails({ plotAreaSqft: 1, extra: 1 })).toBe(true);
  });
});
