/**
 * Rule-based natural-language -> filters parser. This is the deterministic fallback used
 * when no LLM is configured. It only extracts what it can recognise; it never guesses.
 * Output is labelled `source: "rules"` so the UI can say so.
 */
export interface ParsedQuery {
  source: "rules";
  division?: "stay" | "rent" | "buy" | "lease";
  bhk?: number;
  furnishing?: "unfurnished" | "semi" | "furnished";
  maxPrice?: number;
  amenities: string[];
  locationText?: string;
}

const AMENITIES = ["parking", "gym", "pool", "wifi", "lift", "balcony", "security", "power backup"];

function parseAmount(raw: string, unit?: string): number {
  const n = Number(raw.replace(/,/g, ""));
  const u = unit?.toLowerCase();
  if (u === "k") return n * 1_000;
  if (u === "l" || u === "lakh" || u === "lac" || u === "lakhs") return n * 100_000;
  if (u === "cr" || u === "crore") return n * 10_000_000;
  return n;
}

export function parseQuery(text: string): ParsedQuery {
  const q = text.toLowerCase();
  const out: ParsedQuery = { source: "rules", amenities: [] };

  if (/\b(per month|monthly|rent|rental)\b/.test(q)) out.division = "rent";
  else if (/\b(buy|purchase|for sale)\b/.test(q)) out.division = "buy";
  else if (/\b(lease)\b/.test(q)) out.division = "lease";
  else if (/\b(hotel|stay|night|pg|hostel)\b/.test(q)) out.division = "stay";

  const bhk = q.match(/(\d+)\s*bhk/);
  if (bhk?.[1]) out.bhk = Number(bhk[1]);

  if (/semi[- ]?furnished/.test(q)) out.furnishing = "semi";
  else if (/unfurnished/.test(q)) out.furnishing = "unfurnished";
  else if (/furnished/.test(q)) out.furnishing = "furnished";

  const price = q.match(/(?:under|below|upto|up to|max|within)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k|lakhs?|lacs?|l|cr|crore)?/);
  if (price?.[1]) out.maxPrice = parseAmount(price[1], price[2]);

  out.amenities = AMENITIES.filter((a) => q.includes(a));

  const loc = q.match(/\b(?:near|in|at|around)\s+([a-z][a-z\s]{1,40}?)(?=\s+(?:under|below|upto|up to|with|for|within|per)\b|$|[,.])/);
  if (loc?.[1]) out.locationText = loc[1].trim();

  return out;
}
