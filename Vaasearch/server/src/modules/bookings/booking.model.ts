import crypto from "node:crypto";
import { Schema, model } from "mongoose";
import { BOOKING_STATES } from "./booking-state.js";

const bookingSchema = new Schema(
  {
    ref: { type: String, unique: true, default: () => "BK-" + crypto.randomBytes(5).toString("hex").toUpperCase() },
    property: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    room: { type: Schema.Types.ObjectId, ref: "Room", required: true },
    guest: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // instant: hotels/PG (pay right away). owner_approval: rentals (owner must accept first).
    workflow: { type: String, enum: ["instant", "owner_approval"], required: true },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    units: { type: Number, required: true, min: 1 },
    guests: { type: Number, required: true, min: 1 },
    state: { type: String, enum: BOOKING_STATES, default: "pending", index: true },
    amountMinor: { type: Number, required: true, min: 0 }, // paise
    currency: { type: String, default: "INR" },
    expiresAt: { type: Date, default: null },
    idempotencyKey: String,
    cancelledBy: String,
    cancelReason: String,
    history: [{ _id: false, state: String, at: Date, by: String }],
  },
  { timestamps: true },
);

bookingSchema.index({ room: 1, state: 1, start: 1, end: 1 });
bookingSchema.index({ state: 1, expiresAt: 1 });
bookingSchema.index(
  { guest: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
);

export const Booking = model("Booking", bookingSchema);
