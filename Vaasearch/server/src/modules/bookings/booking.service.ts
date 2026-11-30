import mongoose, { type ClientSession } from "mongoose";
import type { AuthUser } from "../../middleware/auth.js";
import { refundableMinor } from "../../lib/refund-policy.js";
import { audit } from "../../utils/audit.js";
import { badRequest, conflict, forbidden, notFound } from "../../utils/errors.js";
import { Room } from "../inventory/room.model.js";
import { notify } from "../notifications/notification.js";
import { requestRefund } from "../payments/refunds.js";
import { Property } from "../properties/property.model.js";
import { BOOKING_STATES, HOLDS_INVENTORY, canTransition, type BookingState } from "./booking-state.js";
import { Booking } from "./booking.model.js";
import { isValidRange, nights, unitsLeft, type Range } from "./date-range.js";

export const TTL_MS = { instant: 15 * 60_000, approval: 48 * 3_600_000, payment: 30 * 60_000 };

const holdFilter = (roomId: unknown, r: Range, now: Date) => ({
  room: roomId,
  state: { $in: HOLDS_INVENTORY },
  start: { $lt: r.end },
  end: { $gt: r.start },
  $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
});

async function remainingUnits(roomId: unknown, quantity: number, r: Range, session?: ClientSession) {
  const holds = await Booking.find(holdFilter(roomId, r, new Date()), { start: 1, end: 1, units: 1 }, { session }).lean();
  const ranges: Range[] = holds.flatMap((h) => Array.from({ length: h.units }, () => ({ start: h.start, end: h.end })));
  return unitsLeft(quantity, ranges, r);
}

export async function availability(roomId: string, r: Range) {
  if (!isValidRange(r)) throw badRequest("Invalid date range");
  const room = await Room.findById(roomId).lean();
  if (!room) throw notFound("Room not found");
  return { roomId, quantity: room.quantity, unitsLeft: await remainingUnits(room._id, room.quantity, r) };
}

export interface CreateBookingInput {
  roomId: string;
  start: Date;
  end: Date;
  units: number;
  guests: number;
}

export async function createBooking(user: AuthUser, input: CreateBookingInput, idempotencyKey?: string) {
  if (idempotencyKey) {
    const prior = await Booking.findOne({ guest: user.id, idempotencyKey });
    if (prior) return { booking: prior, replay: true };
  }
  const range = { start: input.start, end: input.end };
  if (!isValidRange(range)) throw badRequest("Check-out must be after check-in");
  if (input.start.getTime() < Date.now() - 86_400_000) throw badRequest("Start date is in the past");
  const n = nights(range);
  if (n > 365) throw badRequest("Maximum booking length is 365 nights");

  const room = await Room.findById(input.roomId).lean();
  if (!room) throw notFound("Room not found");
  if (!room.rate) throw badRequest("Room rate is missing");
  const property = await Property.findOne({ _id: room.property, status: "published" }).lean();
  if (!property) throw notFound("Property not available");
  if (property.owner.toString() === user.id) throw forbidden("You cannot book your own property");
  if (input.units > room.quantity) throw badRequest("Not enough units exist");
  if (input.guests > room.maxGuests * input.units) throw badRequest("Too many guests for this room");

  const periods = room.rate.period === "night" ? n : Math.ceil(n / 30);
  const amountMinor = Math.round(room.rate.amount * 100) * periods * input.units;
  const workflow = property.division === "stay" ? "instant" : "owner_approval";
  const now = Date.now();

  const session = await mongoose.startSession();
  try {
    let created: InstanceType<typeof Booking> | undefined;
    await session.withTransaction(async () => {
      // Touching the room document inside the transaction serialises concurrent bookings of the same room:
      // the loser hits a WriteConflict and withTransaction retries it, so it re-reads the winner's hold.
      const locked = await Room.findOneAndUpdate({ _id: room._id }, { $inc: { bookingSeq: 1 } }, { session, new: true });
      if (!locked) throw notFound("Room not found");
      if ((await remainingUnits(room._id, locked.quantity, range, session)) < input.units) {
        throw conflict("No availability for the selected dates");
      }
      const state: BookingState = workflow === "instant" ? "payment_pending" : "pending";
      const ttl = workflow === "instant" ? TTL_MS.instant : TTL_MS.approval;
      const [b] = await Booking.create(
        [{
          property: property._id, room: room._id, guest: user.id, owner: property.owner, workflow,
          start: input.start, end: input.end, units: input.units, guests: input.guests,
          state, amountMinor, expiresAt: new Date(now + ttl), idempotencyKey,
          history: [{ state, at: new Date(now), by: user.id }],
        }],
        { session },
      );
      created = b;
    });
    if (!created) throw conflict("Booking could not be created");
    await notify(property.owner, "booking.new", "New booking request", `${property.title}`, "/bookings/received");
    await audit(user.id, "booking.create", "Booking", created.id);
    return { booking: created, replay: false };
  } catch (e) {
    // Duplicate idempotency key from a concurrent identical request → return the winner.
    if ((e as { code?: number }).code === 11000 && idempotencyKey) {
      const prior = await Booking.findOne({ guest: user.id, idempotencyKey });
      if (prior) return { booking: prior, replay: true };
    }
    throw e;
  } finally {
    await session.endSession();
  }
}

export async function transition(
  id: string, from: BookingState, to: BookingState, by: string,
  extra: Record<string, unknown> = {}, session?: ClientSession,
) {
  if (!canTransition(from, to)) throw conflict(`Cannot move a booking from ${from} to ${to}`);
  const updated = await Booking.findOneAndUpdate(
    { _id: id, state: from },
    { $set: { state: to, ...extra }, $push: { history: { state: to, at: new Date(), by } } },
    { new: true, session },
  );
  if (!updated) throw conflict("Booking changed state; reload and try again");
  return updated;
}

async function loadFor(user: AuthUser, id: string, as: "guest" | "owner" | "either") {
  const b = await Booking.findById(id);
  if (!b) throw notFound("Booking not found");
  const isGuest = b.guest.toString() === user.id;
  const isOwner = b.owner.toString() === user.id;
  const admin = user.role === "admin";
  const ok = admin || (as === "guest" ? isGuest : as === "owner" ? isOwner : isGuest || isOwner);
  if (!ok) throw notFound("Booking not found"); // don't reveal existence
  return { b, isGuest, isOwner, admin };
}

export async function getBooking(user: AuthUser, id: string) {
  return (await loadFor(user, id, "either")).b;
}

export async function acceptBooking(user: AuthUser, id: string) {
  const { b } = await loadFor(user, id, "owner");
  if (b.state !== "pending") throw conflict("Only pending bookings can be accepted");
  if (b.expiresAt && b.expiresAt < new Date()) throw conflict("This request has expired");
  const out = await transition(id, "pending", "payment_pending", user.id, { expiresAt: new Date(Date.now() + TTL_MS.payment) });
  await notify(b.guest, "booking.accepted", "Booking accepted: please pay to confirm", undefined, "/bookings");
  return out;
}

export async function rejectBooking(user: AuthUser, id: string, reason?: string) {
  const { b } = await loadFor(user, id, "owner");
  if (b.state !== "pending") throw conflict("Only pending bookings can be rejected");
  const out = await transition(id, "pending", "cancelled", user.id, { cancelledBy: "owner", cancelReason: reason ?? "rejected" });
  await notify(b.guest, "booking.rejected", "Booking request declined", reason, "/bookings");
  return out;
}

export async function cancelBooking(user: AuthUser, id: string, reason?: string) {
  const { b, isOwner, admin } = await loadFor(user, id, "either");
  const from = b.state as BookingState;
  if (!["pending", "payment_pending", "confirmed"].includes(from)) throw conflict(`A ${from} booking cannot be cancelled`);
  const by = admin ? "admin" : isOwner ? "owner" : "guest";
  const out = await transition(id, from, "cancelled", user.id, { cancelledBy: by, cancelReason: reason ?? "cancelled", expiresAt: null });
  // Only confirmed bookings can have a captured payment; refund per the cancellation policy.
  let refund = null;
  if (from === "confirmed") {
    refund = await requestRefund(id, refundableMinor(b.amountMinor, b.start, new Date(), by), `cancelled_by_${by}`);
  }
  const other = by === "guest" ? b.owner : b.guest;
  await notify(other, "booking.cancelled", "A booking was cancelled", reason, "/bookings");
  await audit(user.id, "booking.cancel", "Booking", id, { by, from });
  return { booking: out, refund };
}

export async function checkIn(user: AuthUser, id: string) {
  await loadFor(user, id, "owner");
  return transition(id, "confirmed", "active", user.id);
}
export async function complete(user: AuthUser, id: string) {
  await loadFor(user, id, "owner");
  return transition(id, "active", "completed", user.id);
}

/** Releases inventory held by unpaid/unanswered bookings. Run on an interval and safe to run concurrently. */
export async function expireStale() {
  const res = await Booking.updateMany(
    { state: { $in: ["pending", "payment_pending"] }, expiresAt: { $lt: new Date() } },
    { $set: { state: "cancelled", cancelReason: "expired", cancelledBy: "system" }, $push: { history: { state: "cancelled", at: new Date(), by: "system" } } },
  );
  return res.modifiedCount;
}

export const isBookingState = (s: string): s is BookingState => (BOOKING_STATES as readonly string[]).includes(s);
