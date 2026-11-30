import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import mongoose from "mongoose";
import { pinoHttp } from "pino-http";
import { env, integrations } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { bookingRouter } from "./modules/bookings/booking.routes.js";
import { categoryRouter } from "./modules/categories/category.routes.js";
import { dealsRouter } from "./modules/enquiries/deals.js";
import { notificationRouter } from "./modules/notifications/notification.js";
import { paymentRouter, webhookHandler } from "./modules/payments/payment.routes.js";
import { propertyRouter } from "./modules/properties/property.routes.js";
import { searchRouter } from "./modules/search/search.routes.js";
import { logger } from "./utils/logger.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(pinoHttp({ logger }));
  app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  // Webhook first, with the RAW body: the provider signature is computed over the exact bytes.
  app.post("/api/v1/payments/webhook", express.raw({ type: "application/json", limit: "1mb" }), webhookHandler);

  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/health", (_req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ status: dbUp ? "ok" : "degraded", db: dbUp });
  });

  // "configured_untested" = keys present, never verified against the live provider by this codebase.
  app.get("/api/v1/integrations", (_req, res) => {
    res.json({
      success: true,
      data: {
        ...Object.fromEntries(Object.entries(integrations).map(([k, v]) => [k, v ? "configured_untested" : "not_configured"])),
        paymentsMode: integrations.payments ? "live" : "demo",
      },
    });
  });

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/categories", categoryRouter);
  app.use("/api/v1/search", searchRouter);
  app.use("/api/v1/properties", propertyRouter);
  app.use("/api/v1/bookings", bookingRouter);
  app.use("/api/v1/payments", paymentRouter);
  app.use("/api/v1/notifications", notificationRouter);
  app.use("/api/v1/admin", adminRouter);
  app.use("/api/v1", dealsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
