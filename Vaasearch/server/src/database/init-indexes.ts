import mongoose from "mongoose";
import { env } from "../config/env.js";
import "../modules/admin/admin.routes.js"; // pulls in User, Property, Booking, Payment, Audit models
import "../modules/enquiries/deals.js";
import "../modules/notifications/notification.js";
import "../modules/inventory/room.model.js";
import "../modules/categories/category.model.js";

/** Creates every index declared on the schemas (2dsphere, text, unique, partial). Run after deploys. */
await mongoose.connect(env.MONGODB_URI);
for (const name of mongoose.modelNames()) {
  await mongoose.model(name).syncIndexes();
  console.log("indexes synced:", name);
}
await mongoose.disconnect();
