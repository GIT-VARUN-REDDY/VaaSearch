import net from "node:net";
import path from "node:path";
import fs from "node:fs";
import { MongoMemoryReplSet } from "mongodb-memory-server";

function isPortOpen(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => {
      resolve(false);
    });
    socket.connect(port, host);
  });
}

async function start() {
  const open = await isPortOpen(27017);
  if (open) {
    console.log("MongoDB is already running on port 27017. Using existing instance.");
    return new Promise(() => {});
  }

  const dbPath = path.resolve(process.cwd(), ".data/mongo");
  fs.mkdirSync(dbPath, { recursive: true });
  console.log(`Starting local MongoDB replica set on port 27017 (storage: ${dbPath})...`);

  const repl = await MongoMemoryReplSet.create({
    replSet: { count: 1, name: "rs0", dbPath },
    instanceOpts: [{ port: 27017, dbPath }],
  });

  console.log(`Local MongoDB replica set ready on 127.0.0.1:27017`);

  const shutdown = async () => {
    console.log("Stopping local MongoDB...");
    await repl.stop();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  return new Promise(() => {});
}

start().catch((err) => {
  console.error("Failed to start local MongoDB:", err);
  process.exit(1);
});

