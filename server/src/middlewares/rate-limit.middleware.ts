import { rateLimit } from "express-rate-limit";
import { env } from "../config/env";

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  // Local development shares one IP across the browser, proxy, and test runs.
  skip: (req) => env.nodeEnv === "development" &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip ?? ""),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again later.",
  },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again later.",
  },
});
