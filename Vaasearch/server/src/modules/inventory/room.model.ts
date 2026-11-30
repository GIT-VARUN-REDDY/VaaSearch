import { Schema, model } from "mongoose";

/**
 * A bookable inventory type under a property: "Deluxe room" (quantity 10), "PG bed" (quantity 24),
 * or an entire rental unit (quantity 1). `bookingSeq` is bumped inside every booking transaction so that
 * concurrent bookings for the same room conflict at the database level (write conflict → retry),
 * which is what prevents double booking.
 */
const roomSchema = new Schema(
  {
    property: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    name: { type: String, required: true, maxlength: 80 },
    quantity: { type: Number, required: true, min: 1, max: 1000 },
    maxGuests: { type: Number, default: 2, min: 1, max: 50 },
    rate: {
      amount: { type: Number, required: true, min: 0 }, // rupees
      period: { type: String, enum: ["night", "month"], required: true },
    },
    amenities: { type: [String], default: [] },
    bookingSeq: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Room = model("Room", roomSchema);
