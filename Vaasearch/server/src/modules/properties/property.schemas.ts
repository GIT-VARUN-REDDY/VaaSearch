import { z } from "zod";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const httpsUrl = z.string().url().max(500).refine((u) => u.startsWith("https://"), "Must be an https URL");

// No defaults here: PATCH uses .partial() and must not overwrite untouched fields.
const base = z.object({
  category: objectId,
  division: z.enum(["stay", "rent", "buy", "lease"]),
  title: z.string().trim().min(5).max(160),
  description: z.string().max(5000),
  price: z.object({ amount: z.number().min(0).max(1e11), period: z.enum(["hour", "night", "week", "month", "year", "total"]) }),
  bhk: z.number().int().min(0).max(20),
  areaSqft: z.number().min(0).max(1e7),
  furnishing: z.enum(["unfurnished", "semi", "furnished"]),
  amenities: z.array(z.string().trim().min(1).max(40)).max(40),
  address: z.object({
    city: z.string().trim().min(1).max(80),
    state: z.string().max(80).optional(),
    locality: z.string().max(120).optional(),
    pincode: z.string().regex(/^\d{6}$/).optional(),
    country: z.string().length(2).optional(),
  }),
  location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  attributes: z.record(z.unknown()),
  photos: z.array(z.object({ url: httpsUrl, alt: z.string().max(200).optional() })).max(30),
  floorPlanUrl: httpsUrl,
  showExactAddress: z.boolean(),
  reraNumber: z.string().max(60),
});

export const createPropertyBody = base
  .pick({ category: true, division: true, title: true, price: true, address: true, location: true })
  .merge(base.omit({ category: true, division: true, title: true, price: true, address: true, location: true }).partial());

export const updatePropertyBody = base.partial();

export const createRoomBody = z.object({
  name: z.string().trim().min(1).max(80),
  quantity: z.number().int().min(1).max(1000),
  maxGuests: z.number().int().min(1).max(50).default(2),
  rate: z.object({ amount: z.number().min(0).max(1e8), period: z.enum(["night", "month"]) }),
  amenities: z.array(z.string().max(40)).max(30).default([]),
});
