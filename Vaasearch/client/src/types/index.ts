export type Division = "stay" | "rent" | "buy" | "lease";

export interface Property {
  _id: string;
  listingId: string;
  title: string;
  description?: string;
  division: Division;
  price: { amount: number; currency: string; period: string };
  bhk?: number;
  areaSqft?: number;
  furnishing?: string;
  amenities: string[];
  address?: { city?: string; locality?: string; state?: string; pincode?: string };
  photos: { url: string; alt?: string }[];
  attributes?: Record<string, unknown>;
  owner?: { name: string; role: string; verificationStatus: string };
  reraNumber?: string;
  status: string;
}

export interface Room {
  _id: string;
  name: string;
  quantity: number;
  maxGuests: number;
  rate: { amount: number; period: "night" | "month" };
}

export interface Booking {
  _id: string;
  ref: string;
  state: string;
  start: string;
  end: string;
  units: number;
  amountMinor: number;
  currency: string;
  expiresAt?: string | null;
  property?: { title: string; listingId: string } | string;
}

export interface Page<T> { items: T[]; total: number; page: number; limit: number }

export interface AttributeDef { key: string; label: string; type: "text" | "number" | "boolean" | "select" | "date"; options?: string[]; required?: boolean }
export interface Category { _id: string; slug: string; name: string; division: Division | "services"; attributeSchema: AttributeDef[] }
