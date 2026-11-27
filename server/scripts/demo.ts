import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";

const startDemo = async () => {
  const dbPath = resolve(__dirname, "../.local-demo");
  await mkdir(dbPath, { recursive: true });
  const localBinary = resolve(dbPath, "mongod.exe");
  const database = await MongoMemoryServer.create({
    binary: { version: "8.2.6", ...(existsSync(localBinary) ? { systemBinary: localBinary } : {}) },
    instance: { dbPath, storageEngine: "wiredTiger", ip: "127.0.0.1" },
  });

  // Use an isolated local database and account even if a production .env exists.
  process.env.NODE_ENV = "development";
  process.env.MONGODB_URI = database.getUri("taba_demo");
  process.env.PORT = "5000";
  process.env.CLIENT_URL = "http://localhost:5173";
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.SUPERADMIN_NAME = "Demo Admin";
  process.env.SUPERADMIN_EMAIL = "demo@example.com";
  process.env.SUPERADMIN_PASSWORD = "Demo_2026!";
  process.env.SMTP_HOST = "";

  const { app } = await import("../src/app");
  const { connectDatabase } = await import("../src/config/database");
  const { ensureSuperAdminAccount } = await import("../src/services/user.service");
  const mongoose = (await import("mongoose")).default;

  try {
    await connectDatabase();
    await ensureSuperAdminAccount();
    const server = app.listen(5000, "127.0.0.1", () => {
      console.log("Demo API ready at http://127.0.0.1:5000");
      console.log("Login: demo@example.com / Demo_2026!");
    });
    server.once("error", (error) => {
      console.error("Demo API failed to listen:", error);
      void mongoose.disconnect().then(() => database.stop()).then(() => process.exit(1));
    });
    const stop = () => {
      server.close(() => {
        void mongoose.disconnect().then(() => database.stop()).then(() => process.exit(0));
      });
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  } catch (error) {
    await mongoose.disconnect();
    await database.stop();
    throw error;
  }
};

void startDemo().catch((error) => {
  console.error("Unable to start local demo:", error);
  process.exit(1);
});
