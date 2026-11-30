import type { FilterQuery } from "mongoose";
import { Property } from "../properties/property.model.js";

export interface SearchParams {
  q?: string;
  division?: string;
  category?: string;
  city?: string;
  bhk?: number;
  furnishing?: string;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
  lat?: number;
  lng?: number;
  radiusKm?: number;
  bbox?: [number, number, number, number]; // west, south, east, north
  sort: "newest" | "price_asc" | "price_desc";
  page: number;
  limit: number;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function searchProperties(p: SearchParams) {
  // Only moderated, published listings are ever searchable.
  const filter: FilterQuery<unknown> = { status: "published" };
  if (p.division) filter.division = p.division;
  if (p.category) filter.category = p.category;
  if (p.city) filter["address.city"] = new RegExp(`^${escapeRegex(p.city)}$`, "i");
  if (p.bhk !== undefined) filter.bhk = p.bhk;
  if (p.furnishing) filter.furnishing = p.furnishing;
  if (p.minPrice !== undefined || p.maxPrice !== undefined) {
    filter["price.amount"] = {
      ...(p.minPrice !== undefined && { $gte: p.minPrice }),
      ...(p.maxPrice !== undefined && { $lte: p.maxPrice }),
    };
  }
  if (p.amenities?.length) filter.amenities = { $all: p.amenities };
  if (p.q) filter.$text = { $search: p.q };

  if (p.bbox) {
    const [w, s, e, n] = p.bbox;
    filter.location = { $geoWithin: { $box: [[w, s], [e, n]] } };
  } else if (p.lat !== undefined && p.lng !== undefined) {
    filter.location = {
      $geoWithin: { $centerSphere: [[p.lng, p.lat], (p.radiusKm ?? 5) / 6378.1] },
    };
  }

  const sort: Record<string, 1 | -1> =
    p.sort === "price_asc" ? { "price.amount": 1 }
      : p.sort === "price_desc" ? { "price.amount": -1 }
        : { createdAt: -1 };

  const skip = (p.page - 1) * p.limit;
  const [items, total] = await Promise.all([
    Property.find(filter).sort(sort).skip(skip).limit(p.limit).select("-attributes -owner").lean(),
    Property.countDocuments(filter),
  ]);
  return { items, page: p.page, limit: p.limit, total, hasMore: skip + items.length < total };
}
