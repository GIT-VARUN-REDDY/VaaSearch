import type { AuthUser } from "../../middleware/auth.js";
import { validateAttributes, type AttrDef } from "../../lib/attributes.js";
import { listingQuality } from "../../lib/listing-quality.js";
import { forbidden, notFound, badRequest } from "../../utils/errors.js";
import { audit } from "../../utils/audit.js";
import { Category } from "../categories/category.model.js";
import { Room } from "../inventory/room.model.js";
import { Property } from "./property.model.js";
import type { z } from "zod";
import type { createPropertyBody, createRoomBody, updatePropertyBody } from "./property.schemas.js";

type CreateInput = z.infer<typeof createPropertyBody>;
type UpdateInput = z.infer<typeof updatePropertyBody>;
type RoomInput = z.infer<typeof createRoomBody>;

interface Presentable {
  location: { type?: string; coordinates: number[] };
  address?: { pincode?: string } & Record<string, unknown>;
  showExactAddress?: boolean;
}

/** Applies address-visibility rules to anything leaving the API for a non-privileged viewer. */
export function present<T extends Presentable>(o: T, privileged: boolean): T {
  if (privileged || o.showExactAddress) return o;
  const out = { ...o };
  out.location = { type: "Point", coordinates: o.location.coordinates.map((c) => Math.round(c * 100) / 100) };
  if (o.address) out.address = { ...o.address, pincode: undefined };
  return out;
}

async function loadCategory(id: string, division: string) {
  const cat = await Category.findById(id).lean();
  if (!cat || !cat.isActive) throw badRequest("Unknown category");
  if (cat.division !== division) throw badRequest(`Category belongs to "${cat.division}", not "${division}"`);
  return cat;
}

export async function createProperty(user: AuthUser, input: CreateInput) {
  const cat = await loadCategory(input.category, input.division);
  validateAttributes(cat.attributeSchema as AttrDef[], input.attributes ?? {});
  const { location, ...rest } = input;
  const doc = await Property.create({
    ...rest,
    owner: user.id,
    location: { type: "Point", coordinates: [location.lng, location.lat] },
    price: { ...input.price, currency: "INR" },
    status: user.role === "admin" ? "published" : "pending_review",
  });
  await audit(user.id, "property.create", "Property", doc.id);
  return doc;
}

export async function getOwned(user: AuthUser, id: string) {
  const p = await Property.findById(id);
  if (!p) throw notFound("Property not found");
  if (p.owner.toString() !== user.id && user.role !== "admin") throw forbidden();
  return p;
}

export async function updateProperty(user: AuthUser, id: string, patch: UpdateInput) {
  const p = await getOwned(user, id);
  const { location, category, division, ...rest } = patch;
  const nextDivision = division ?? p.division;
  const nextCategory = category ?? p.category.toString();
  if (category || division || patch.attributes) {
    const cat = await loadCategory(nextCategory, nextDivision);
    validateAttributes(cat.attributeSchema as AttrDef[], (patch.attributes ?? p.attributes ?? {}) as Record<string, unknown>);
  }
  p.set({ ...rest, category: nextCategory, division: nextDivision });
  if (rest.price) p.set("price.currency", "INR");
  if (location) p.set("location", { type: "Point", coordinates: [location.lng, location.lat] });
  // Any edit by a non-admin sends a live/rejected listing back through moderation.
  if (user.role !== "admin" && (p.status === "published" || p.status === "rejected")) p.status = "pending_review";
  await p.save();
  await audit(user.id, "property.update", "Property", p.id, { fields: Object.keys(patch) });
  return p;
}

export async function createRoom(user: AuthUser, propertyId: string, input: RoomInput) {
  const p = await getOwned(user, propertyId);
  if (p.division !== "stay" && p.division !== "rent") throw badRequest("Only stay and rent listings have bookable rooms");
  return Room.create({ ...input, property: p._id });
}

export async function qualityFor(user: AuthUser, id: string) {
  const p = await getOwned(user, id);
  return listingQuality({
    title: p.title,
    description: p.description ?? "",
    photoCount: p.photos.length,
    hasFloorPlan: Boolean(p.floorPlanUrl),
    amenityCount: p.amenities.length,
    hasLocation: Boolean(p.location?.coordinates && p.location.coordinates.length === 2),
    hasPrice: Boolean(p.price?.amount && p.price.amount > 0),
  });
}
