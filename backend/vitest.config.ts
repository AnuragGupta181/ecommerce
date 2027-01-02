import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) process.loadEnvFile(".env");

const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? "";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/setup/global-setup.ts"],
    // Integration files share one database; run them one at a time.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl || "postgresql://mock:mock@localhost:5432/mock",
      DIRECT_URL: testDatabaseUrl || "postgresql://mock:mock@localhost:5432/mock",
      JWT_ACCESS_SECRET: "test-access-secret-minimum-32-characters-long",
      JWT_REFRESH_SECRET: "test-refresh-secret-minimum-32-characters-long",
      SMTP_HOST: "",
      WHATSAPP_PROVIDER: "log",
      // Never touch a real Upstash database from tests, even when .env carries keys.
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      // Same for paid AI providers: tests inject their own config.
      AI_PROVIDERS: "",
      AI_TAG_CHAIN: "",
      AI_EMBED_CHAIN: "",
      TYPESENSE_URL: "",
      TYPESENSE_API_KEY: "",
      // Payments use the in-memory gateway; only the signature checks need secrets.
      RAZORPAY_KEY_ID: "rzp_test_vitest",
      RAZORPAY_KEY_SECRET: "vitest-key-secret",
      RAZORPAY_WEBHOOK_SECRET: "vitest-webhook-secret",
    },
  },
});
