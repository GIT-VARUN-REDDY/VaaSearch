/**
 * DEVELOPMENT SEED. Refuses to run in production.
 * Demo accounts use a documented dev-only password; listings are fictional and marked "[DEMO]".
 * No images are seeded, so the UI shows its own placeholder instead of broken/third-party images.
 */
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { User } from "../modules/auth/user.model.js";
import { Category } from "../modules/categories/category.model.js";
import { Room } from "../modules/inventory/room.model.js";
import { Property } from "../modules/properties/property.model.js";

if (env.NODE_ENV === "production") {
  console.error("Refusing to seed a production database.");
  process.exit(1);
}

const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "DemoPass#2026";
const ACCOUNTS = [
  ["customer", "Demo Customer"], ["owner", "Demo Owner"], ["agent", "Demo Agent"],
  ["builder", "Demo Builder"], ["service_provider", "Demo Service Pro"], ["admin", "Demo Admin"],
] as const;

type Attr = { key: string; label: string; type: "text" | "number" | "boolean" | "select" | "date"; options?: string[]; required?: boolean };
const CATS: Array<[string, string, "stay" | "rent" | "buy" | "lease", Attr[]]> = [
  ["hotel", "Hotel", "stay", [{ key: "checkIn", label: "Check-in time", type: "text" }, { key: "checkOut", label: "Check-out time", type: "text" }, { key: "meals", label: "Meals", type: "select", options: ["none", "breakfast", "half_board", "full_board"] }]],
  ["pg", "PG accommodation", "stay", [{ key: "sharing", label: "Sharing", type: "select", options: ["single", "double", "triple"] }]],
  ["homestay", "Homestay", "stay", []], ["resort", "Resort", "stay", []], ["hostel", "Hostel", "stay", []],
  ["apartment-rent", "Apartment", "rent", [{ key: "deposit", label: "Security deposit (₹)", type: "number" }, { key: "maintenance", label: "Monthly maintenance (₹)", type: "number" }, { key: "minStayMonths", label: "Minimum stay (months)", type: "number" }, { key: "availableFrom", label: "Available from", type: "date" }]],
  ["house-rent", "Independent house", "rent", []], ["villa-rent", "Villa", "rent", []],
  ["apartment-sale", "Apartment", "buy", [{ key: "possession", label: "Possession", type: "select", options: ["ready_to_move", "under_construction"] }]],
  ["villa-sale", "Villa", "buy", []],
  ["plot", "Residential plot", "buy", [
    { key: "plotAreaSqft", label: "Plot area (sq ft)", type: "number", required: true },
    { key: "surveyNumber", label: "Survey number", type: "text" },
    { key: "roadAccessFt", label: "Road access width (ft)", type: "number" },
    { key: "landClassification", label: "Land classification", type: "select", options: ["residential", "agricultural", "commercial", "industrial"] },
    { key: "conversionStatus", label: "Conversion status", type: "select", options: ["converted", "not_required", "pending", "unknown"] },
    { key: "layoutApproval", label: "Layout approval", type: "text" }]],
  ["agricultural-land", "Agricultural land", "buy", []], ["commercial-sale", "Commercial property", "buy", []],
  ["office-lease", "Office space", "lease", [{ key: "leaseYears", label: "Lease term (years)", type: "number" }]],
  ["shop-lease", "Shop", "lease", []], ["warehouse-lease", "Warehouse", "lease", []],
];

async function connectWithRetry(uri: string, retries = 10, delayMs = 1500) {
  for (let i = 0; i < retries; i++) {
    try {
      await mongoose.connect(uri);
      return;
    } catch (err) {
      if (i === retries - 1) throw err;
      console.log(`Waiting for MongoDB (${i + 1}/${retries})...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

await connectWithRetry(env.MONGODB_URI);

const hash = await bcrypt.hash(PASSWORD, 12);
const users: Record<string, string> = {};
for (const [role, name] of ACCOUNTS) {
  const email = `${role}@demo.nivaas.test`;
  const u = await User.findOneAndUpdate(
    { email },
    { $setOnInsert: { email, passwordHash: hash, name, role, emailVerified: true } },
    { upsert: true, new: true },
  );
  users[role] = u.id;
}

const cats: Record<string, string> = {};
for (const [slug, name, division, attributeSchema] of CATS) {
  const c = await Category.findOneAndUpdate({ slug }, { $setOnInsert: { slug, name, division, attributeSchema } }, { upsert: true, new: true });
  cats[slug] = c.id;
}

type Seed = { cat: string; division: "stay" | "rent" | "buy" | "lease"; title: string; amount: number; period: "night" | "month" | "total"; city: string; locality: string; lat: number; lng: number; bhk?: number; area?: number; furn?: "furnished" | "semi" | "unfurnished"; am?: string[]; attrs?: Record<string, unknown>; room?: { name: string; qty: number; guests: number } };
const SEEDS: Seed[] = [
  { cat: "hotel", division: "stay", title: "[DEMO] Lakeview Business Hotel", amount: 4200, period: "night", city: "Bengaluru", locality: "Whitefield", lat: 12.9698, lng: 77.75, am: ["wifi", "parking", "gym"], room: { name: "Deluxe room", qty: 12, guests: 2 } },
  { cat: "pg", division: "stay", title: "[DEMO] Greenfield PG for Working Professionals", amount: 9500, period: "month", city: "Bengaluru", locality: "Koramangala", lat: 12.9352, lng: 77.6245, am: ["wifi", "security"], attrs: { sharing: "double" }, room: { name: "Double sharing bed", qty: 8, guests: 1 } },
  { cat: "resort", division: "stay", title: "[DEMO] Candolim Beach Resort", amount: 7800, period: "night", city: "Goa", locality: "Candolim", lat: 15.518, lng: 73.7626, am: ["pool", "wifi", "parking"], room: { name: "Garden villa", qty: 6, guests: 4 } },
  { cat: "apartment-rent", division: "rent", title: "[DEMO] Furnished 2 BHK near Whitefield with parking", amount: 24000, period: "month", city: "Bengaluru", locality: "Whitefield", lat: 12.9716, lng: 77.7499, bhk: 2, area: 1100, furn: "furnished", am: ["parking", "lift", "security"], attrs: { deposit: 100000, maintenance: 2000, minStayMonths: 11 }, room: { name: "Entire apartment", qty: 1, guests: 4 } },
  { cat: "apartment-rent", division: "rent", title: "[DEMO] Semi-furnished 1 BHK, Hinjewadi", amount: 16000, period: "month", city: "Pune", locality: "Hinjewadi", lat: 18.5912, lng: 73.7389, bhk: 1, area: 620, furn: "semi", am: ["lift", "power backup"], room: { name: "Entire apartment", qty: 1, guests: 2 } },
  { cat: "apartment-sale", division: "buy", title: "[DEMO] 3 BHK ready-to-move apartment, Bandra", amount: 52000000, period: "total", city: "Mumbai", locality: "Bandra West", lat: 19.0596, lng: 72.8295, bhk: 3, area: 1450, furn: "semi", am: ["lift", "parking", "gym"], attrs: { possession: "ready_to_move" } },
  { cat: "plot", division: "buy", title: "[DEMO] 1200 sq ft residential plot, Jaipur", amount: 3600000, period: "total", city: "Jaipur", locality: "Mansarovar", lat: 26.8505, lng: 75.7609, area: 1200, attrs: { plotAreaSqft: 1200, landClassification: "residential", conversionStatus: "unknown" } },
  { cat: "office-lease", division: "lease", title: "[DEMO] 3,000 sq ft office floor, Gachibowli", amount: 210000, period: "month", city: "Hyderabad", locality: "Gachibowli", lat: 17.4401, lng: 78.3489, area: 3000, am: ["parking", "power backup", "lift"], attrs: { leaseYears: 3 } },
];

const owner = users["owner"]!;
for (const s of SEEDS) {
  if (await Property.exists({ title: s.title })) continue;
  const p = await Property.create({
    owner, category: cats[s.cat], division: s.division, title: s.title,
    description: "Fictional demo listing created by the development seed. Not a real property, price or availability.",
    price: { amount: s.amount, currency: "INR", period: s.period }, bhk: s.bhk, areaSqft: s.area, furnishing: s.furn, amenities: s.am ?? [],
    address: { city: s.city, state: "", country: "IN", locality: s.locality },
    location: { type: "Point", coordinates: [s.lng, s.lat] }, attributes: s.attrs ?? {}, status: "published",
  });
  if (s.room) {
    await Room.create({ property: p._id, name: s.room.name, quantity: s.room.qty, maxGuests: s.room.guests, rate: { amount: s.amount, period: s.period === "night" ? "night" : "month" } });
  }
}

console.log(`Seeded. Dev-only demo logins (password: ${PASSWORD}):`);
for (const [role] of ACCOUNTS) console.log(`  ${role}@demo.nivaas.test`);
await mongoose.disconnect();
