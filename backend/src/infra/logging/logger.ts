import { pino } from "pino";
import { env, isProduction, isTest } from "../../config/env.js";

export const logger = pino({
  level: isTest ? "silent" : isProduction ? "info" : "debug",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      // Whoever has it can fake a shopper's IP and get around rate limits.
      'req.headers["x-haat-proxy-secret"]',
      "*.password",
      "*.passwordHash",
      "*.refreshToken",
      "*.otp",
    ],
    censor: "[redacted]",
  },
  transport:
    env.NODE_ENV === "development"
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } }
      : undefined,
});
