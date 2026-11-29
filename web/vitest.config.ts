import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: {
    // Unit tests only: browser flows live in tests/e2e and run under Playwright.
    include: ["tests/unit/**/*.test.ts"],
    globals: true,
    environment: "node",
  },
});
