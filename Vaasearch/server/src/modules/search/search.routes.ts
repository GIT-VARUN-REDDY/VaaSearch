import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/async-handler.js";
import { getQuery, validate } from "../../middleware/validate.js";
import { parseQuery } from "./nl-parser.js";
import { searchProperties, type SearchParams } from "./search.service.js";

const num = z.coerce.number().finite();

const searchQuery = z.object({
  q: z.string().max(200).optional(),
  division: z.enum(["stay", "rent", "buy", "lease"]).optional(),
  category: z.string().regex(/^[a-f0-9]{24}$/).optional(),
  city: z.string().max(80).optional(),
  bhk: num.int().min(0).max(20).optional(),
  furnishing: z.enum(["unfurnished", "semi", "furnished"]).optional(),
  minPrice: num.min(0).optional(),
  maxPrice: num.min(0).optional(),
  amenities: z.string().max(200).transform((s) => s.split(",").map((a) => a.trim()).filter(Boolean)).optional(),
  lat: num.min(-90).max(90).optional(),
  lng: num.min(-180).max(180).optional(),
  radiusKm: num.min(0.1).max(100).optional(),
  bbox: z.string().transform((s) => s.split(",").map(Number)).pipe(z.tuple([num, num, num, num])).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
  page: num.int().min(1).max(1000).default(1),
  limit: num.int().min(1).max(50).default(20), // bounded: no unbounded scans
});

export const searchRouter = Router();

searchRouter.get("/", validate({ query: searchQuery }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await searchProperties(getQuery<SearchParams>(req)) });
}));

// Natural language -> structured filters. Rule-based fallback; reports its source.
const nlBody = z.object({ text: z.string().min(1).max(300) });
searchRouter.post("/parse", validate({ body: nlBody }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: parseQuery(req.body.text) });
}));
