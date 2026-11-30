/**
 * Integration tests against an in-memory MongoDB REPLICA SET (transactions need one).
 * WRITTEN BUT NOT YET EXECUTED: the authoring environment could not install dependencies.
 */
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let app: import("express").Express;
let repl: MongoMemoryReplSet;
let signBody: (b: Buffer, s: string) => string;

const PW = "CorrectHorse#99";
const reg = async (email: string, role = "customer") =>
  (await request(app).post("/api/v1/auth/register").send({ email, password: PW, name: "T", role })).body.data as { accessToken: string; user: { id: string } };
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

beforeAll(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    NODE_ENV: "test", MONGODB_URI: repl.getUri(),
    JWT_ACCESS_SECRET: "a".repeat(40), JWT_REFRESH_SECRET: "b".repeat(40),
  });
  await mongoose.connect(repl.getUri());
  app = (await import("../app.js")).createApp();
  signBody = (await import("../modules/payments/webhook-signature.js")).signBody;
});
afterAll(async () => { await mongoose.disconnect(); if (repl) await repl.stop(); });

describe("auth & permissions", () => {
  it("registers, logs in, rotates refresh tokens once, and blocks reuse", async () => {
    const r = await request(app).post("/api/v1/auth/register").send({ email: "a@t.test", password: PW, name: "A" });
    expect(r.status).toBe(201);
    const login = await request(app).post("/api/v1/auth/login").send({ email: "a@t.test", password: PW });
    expect(login.status).toBe(200);
    const rt = login.body.data.refreshToken;
    expect((await request(app).post("/api/v1/auth/refresh").send({ refreshToken: rt })).status).toBe(200);
    expect((await request(app).post("/api/v1/auth/refresh").send({ refreshToken: rt })).status).toBe(401);
  });
  it("rejects bad credentials identically and duplicate emails", async () => {
    expect((await request(app).post("/api/v1/auth/login").send({ email: "a@t.test", password: "wrong-password" })).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/login").send({ email: "nobody@t.test", password: "wrong-password" })).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/register").send({ email: "a@t.test", password: PW, name: "A" })).status).toBe(409);
  });
  it("cannot self-register as admin; customers cannot reach admin routes", async () => {
    const r = await request(app).post("/api/v1/auth/register").send({ email: "x@t.test", password: PW, name: "X", role: "admin" });
    expect(r.status).toBe(400);
    const c = await reg("cust@t.test");
    expect((await request(app).get("/api/v1/admin/stats").set(auth(c.accessToken))).status).toBe(403);
    expect((await request(app).get("/api/v1/admin/stats")).status).toBe(401);
  });
});

describe("listing → moderation → search → booking → payment", () => {
  let owner: { accessToken: string }, guest1: { accessToken: string }, guest2: { accessToken: string };
  let propertyId = "", roomId = "", bookingId = "";

  it("creates a pending listing that is invisible until an admin publishes it", async () => {
    const { User } = await import("../modules/auth/user.model.js");
    const { Category } = await import("../modules/categories/category.model.js");
    owner = await reg("owner@t.test", "owner");
    guest1 = await reg("g1@t.test");
    guest2 = await reg("g2@t.test");
    const adminReg = await reg("admin@t.test");
    await User.updateOne({ email: "admin@t.test" }, { role: "admin" });
    const adminLogin = await request(app).post("/api/v1/auth/login").send({ email: "admin@t.test", password: PW });
    const admin = adminLogin.body.data as { accessToken: string };
    void adminReg;

    const cat = await Category.create({ slug: "hotel-t", name: "Hotel", division: "stay" });
    const p = await request(app).post("/api/v1/properties").set(auth(owner.accessToken)).send({
      category: cat.id, division: "stay", title: "Test Hotel Whitefield", price: { amount: 3000, period: "night" },
      address: { city: "Bengaluru" }, location: { lat: 12.97, lng: 77.75 },
    });
    expect(p.status).toBe(201);
    propertyId = p.body.data._id;
    expect(p.body.data.status).toBe("pending_review");
    expect((await request(app).get("/api/v1/search?city=Bengaluru")).body.data.total).toBe(0);
    expect((await request(app).get(`/api/v1/properties/${propertyId}`)).status).toBe(404);

    expect((await request(app).post(`/api/v1/admin/properties/${propertyId}/moderate`).set(auth(owner.accessToken)).send({ decision: "publish" })).status).toBe(403);
    expect((await request(app).post(`/api/v1/admin/properties/${propertyId}/moderate`).set(auth(admin.accessToken)).send({ decision: "publish" })).status).toBe(200);
    expect((await request(app).get("/api/v1/search?city=Bengaluru")).body.data.total).toBe(1);

    const room = await request(app).post(`/api/v1/properties/${propertyId}/rooms`).set(auth(owner.accessToken)).send({ name: "Only room", quantity: 1, rate: { amount: 3000, period: "night" } });
    expect(room.status).toBe(201);
    roomId = room.body.data._id;
  });

  it("never double-books: concurrent requests for the last unit → exactly one wins", async () => {
    const body = { roomId, start: future(10), end: future(12), units: 1, guests: 1 };
    const [a, b] = await Promise.all([
      request(app).post("/api/v1/bookings").set(auth(guest1.accessToken)).send(body),
      request(app).post("/api/v1/bookings").set(auth(guest2.accessToken)).send(body),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    bookingId = (a.status === 201 ? a : b).body.data._id;
    expect((a.status === 201 ? a : b).body.data.state).toBe("payment_pending");
  });

  it("is idempotent for the same Idempotency-Key", async () => {
    const body = { roomId, start: future(30), end: future(31), units: 1, guests: 1 };
    const r1 = await request(app).post("/api/v1/bookings").set(auth(guest1.accessToken)).set("Idempotency-Key", "k1").send(body);
    const r2 = await request(app).post("/api/v1/bookings").set(auth(guest1.accessToken)).set("Idempotency-Key", "k1").send(body);
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(200);
    expect(r2.body.data._id).toBe(r1.body.data._id);
  });

  it("rejects forged or tampered webhooks and never trusts the client", async () => {
    const pay = await request(app).post("/api/v1/payments/initiate").set(auth(guest1.accessToken)).send({ bookingId });
    expect(pay.status).toBe(200);
    expect(pay.body.data.mode).toBe("demo");
    const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "p1", order_id: pay.body.data.orderId, amount: pay.body.data.amountMinor, currency: "INR" } } } });
    const bad = await request(app).post("/api/v1/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", "deadbeef").set("x-razorpay-event-id", "e1").send(raw);
    expect(bad.status).toBe(401);
    expect((await request(app).get(`/api/v1/bookings/${bookingId}`).set(auth(guest1.accessToken))).body.data.state).toBe("payment_pending");
  });

  it("confirms only via the signed path; duplicate events are harmless", async () => {
    const first = await request(app).post("/api/v1/payments/demo/simulate").set(auth(guest1.accessToken)).send({ bookingId, event: "payment.captured" });
    expect(first.status).toBe(200);
    expect((await request(app).get(`/api/v1/bookings/${bookingId}`).set(auth(guest1.accessToken))).body.data.state).toBe("confirmed");
    // Same webhook body + same event id sent again → duplicate, no state change.
    const { Payment } = await import("../modules/payments/payment.model.js");
    const p = await Payment.findOne({ booking: bookingId });
    const rawStr = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "dup", order_id: p!.providerOrderId, amount: p!.amountMinor, currency: "INR" } } } });
    const raw = Buffer.from(rawStr);
    const { getProvider } = await import("../modules/payments/provider.js");
    const sig = signBody(raw, getProvider().webhookSecret());
    const r1 = await request(app).post("/api/v1/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", sig).set("x-razorpay-event-id", "same").send(rawStr);
    const r2 = await request(app).post("/api/v1/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", sig).set("x-razorpay-event-id", "same").send(rawStr);
    expect(r1.status).toBe(200);
    expect(r2.body.data.duplicate).toBe(true);
  });

  it("refunds a cancelled confirmed booking via the policy and lands in 'refunded'", async () => {
    const c = await request(app).post(`/api/v1/bookings/${bookingId}/cancel`).set(auth(guest1.accessToken)).send({});
    expect(c.status).toBe(200);
    expect(c.body.data.booking.state).toBe("cancelled");
    expect(c.body.data.refund.amountMinor).toBeGreaterThan(0); // >48h out → full refund
    await request(app).post("/api/v1/payments/demo/simulate").set(auth(guest1.accessToken)).send({ bookingId, event: "refund.processed" });
    expect((await request(app).get(`/api/v1/bookings/${bookingId}`).set(auth(guest1.accessToken))).body.data.state).toBe("refunded");
  });
});

describe("offers", () => {
  it("enforces turn order and records an accepted offer with the legal notice", async () => {
    const { Category } = await import("../modules/categories/category.model.js");
    const seller = await reg("seller@t.test", "owner");
    const buyer = await reg("buyer@t.test");
    const { Property } = await import("../modules/properties/property.model.js");
    const cat = await Category.create({ slug: "apt-sale-t", name: "Apartment", division: "buy" });
    const p = await Property.create({ owner: seller.user.id, category: cat.id, division: "buy", title: "Sale flat", price: { amount: 5_000_000, period: "total" }, location: { type: "Point", coordinates: [77, 12] }, status: "published" });
    const o = await request(app).post(`/api/v1/properties/${p.id}/offers`).set(auth(buyer.accessToken)).send({ amount: 4_500_000 });
    expect(o.status).toBe(201);
    const id = o.body.data.offer._id;
    // buyer acting again out of turn
    expect((await request(app).post(`/api/v1/offers/${id}/act`).set(auth(buyer.accessToken)).send({ action: "accept" })).status).toBe(409);
    expect((await request(app).post(`/api/v1/offers/${id}/act`).set(auth(seller.accessToken)).send({ action: "counter", amount: 4_800_000 })).status).toBe(200);
    const acc = await request(app).post(`/api/v1/offers/${id}/act`).set(auth(buyer.accessToken)).send({ action: "accept" });
    expect(acc.body.data.offer.status).toBe("accepted");
    expect(acc.body.data.notice).toMatch(/NOT a legal transfer/);
  });
});
