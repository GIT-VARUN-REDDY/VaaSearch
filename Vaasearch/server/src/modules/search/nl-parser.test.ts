import { describe, expect, it } from "vitest";
import { parseQuery } from "./nl-parser.js";

describe("parseQuery", () => {
  it("parses the flagship example", () => {
    const r = parseQuery("Find a furnished 2 BHK near Whitefield under ₹25,000 per month with parking.");
    expect(r).toMatchObject({
      division: "rent",
      bhk: 2,
      furnishing: "furnished",
      maxPrice: 25000,
      amenities: ["parking"],
      locationText: "whitefield",
    });
  });

  it("distinguishes semi-furnished and unfurnished", () => {
    expect(parseQuery("semi furnished flat").furnishing).toBe("semi");
    expect(parseQuery("unfurnished flat").furnishing).toBe("unfurnished");
  });

  it("understands lakh and crore units", () => {
    expect(parseQuery("buy villa under 1.5 cr").maxPrice).toBe(15_000_000);
    expect(parseQuery("buy flat under 80 lakh").maxPrice).toBe(8_000_000);
  });

  it("does not invent filters from unrelated text", () => {
    const r = parseQuery("something nice");
    expect(r).toEqual({ source: "rules", amenities: [] });
  });
});
