import crypto from "node:crypto";
import { Schema, model } from "mongoose";

const photoSchema = new Schema({ url: { type: String, required: true }, alt: String }, { _id: false });

const propertySchema = new Schema(
  {
    listingId: { type: String, unique: true, default: () => "NIV-" + crypto.randomBytes(4).toString("hex").toUpperCase() },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    category: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true },
    division: { type: String, enum: ["stay", "rent", "buy", "lease"], required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, maxlength: 5000, default: "" },
    price: {
      amount: { type: Number, required: true, min: 0 },
      currency: { type: String, default: "INR" },
      period: { type: String, enum: ["hour", "night", "week", "month", "year", "total"], required: true },
    },
    bhk: { type: Number, min: 0, max: 20 },
    areaSqft: { type: Number, min: 0 },
    furnishing: { type: String, enum: ["unfurnished", "semi", "furnished"] },
    amenities: { type: [String], default: [] },
    address: {
      city: { type: String, index: true },
      state: String,
      country: { type: String, default: "IN" },
      locality: String,
      pincode: String,
    },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], required: true },
    },
    attributes: { type: Schema.Types.Mixed, default: {} },
    photos: { type: [photoSchema], default: [] },
    floorPlanUrl: String,
    // When false, public responses round coordinates (~1 km) and hide the PIN code.
    showExactAddress: { type: Boolean, default: false },
    // Owner-SUBMITTED. Never displayed as "verified" unless an admin reviews it.
    reraNumber: String,
    status: { type: String, enum: ["draft", "pending_review", "published", "rejected", "suspended"], default: "pending_review", index: true },
    moderationNote: String,
  },
  { timestamps: true },
);

propertySchema.index({ location: "2dsphere" });
propertySchema.index({ status: 1, division: 1, "price.amount": 1 });
propertySchema.index({ title: "text", description: "text", "address.locality": "text" });
propertySchema.index({ createdAt: -1 });

export const Property = model("Property", propertySchema);
