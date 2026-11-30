import mongoose from "mongoose";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { expireStale } from "./modules/bookings/booking.service.js";
import { logger } from "./utils/logger.js";

async function connectWithRetry(uri: string, retries = 10, delayMs = 1500) {
  for (let i = 0; i < retries; i++) {
    try {
      await mongoose.connect(uri);
      return;
    } catch (err) {
      if (i === retries - 1) throw err;
      logger.info(`Waiting for MongoDB (${i + 1}/${retries})...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

async function main() {
  await connectWithRetry(env.MONGODB_URI);
  const server = createApp().listen(env.PORT, () => logger.info(`API listening on :${env.PORT}`));

  // Releases inventory held by unpaid / unanswered bookings. Idempotent, so multiple instances are safe.
  const timer = setInterval(() => {
    expireStale().catch((err) => logger.error({ err }, "expireStale failed"));
  }, 60_000);

  const shutdown = async () => {
    clearInterval(timer);
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  logger.error({ err }, "Failed to start");
  process.exit(1);
});
