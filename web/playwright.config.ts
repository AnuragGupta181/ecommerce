import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end: the real backend (fresh, seeded local Postgres) + this app's production build.
 * Ports differ from dev (4000/3001) so a run never collides with servers you have open.
 * Needs `docker compose up -d postgres mailpit` from the repo root.
 */
const API_PORT = 4100;
const WEB_PORT = 3100;
const DIRECT_URL = process.env.E2E_DATABASE_URL ?? "postgresql://haat:haat@localhost:5432/haat_test?schema=web_e2e";
// Prisma's `schema` covers model queries only; the seed's raw SQL needs search_path too.
const E2E_SCHEMA = new URL(DIRECT_URL).searchParams.get("schema") ?? "web_e2e";
const DATABASE_URL = `${DIRECT_URL}&options=${encodeURIComponent(`-c search_path=${E2E_SCHEMA}`)}`;

/** Everything the backend reads, spelled out: nothing comes from backend/.env, so no real service is touched. */
const backendEnv: Record<string, string> = {
  NODE_ENV: "test",
  PORT: String(API_PORT),
  PUBLIC_URL: `http://localhost:${API_PORT}`,
  PORTAL_URL: "http://localhost:3000",
  DATABASE_URL,
  DIRECT_URL,
  JWT_ACCESS_SECRET: "e2e-access-secret-minimum-32-characters-long",
  JWT_REFRESH_SECRET: "e2e-refresh-secret-minimum-32-characters-long",
  // Saved sessions (tests/e2e/support/fixtures.ts) must outlive the run: refresh tokens work once, so
  // the second test to refresh the same one would look like theft and sign the shopper out.
  JWT_ACCESS_TTL: "2h",
  SMTP_HOST: "localhost",
  SMTP_PORT: "1025",
  WHATSAPP_PROVIDER: "log",
  STORAGE_DRIVER: "local",
  ADMIN_SEED_EMAIL: "admin@haat.local",
  // Nothing logs in as this admin; a fresh random password keeps it from being a known credential.
  ADMIN_SEED_PASSWORD: randomBytes(18).toString("base64url"),
  UPSTASH_REDIS_REST_URL: "",
  UPSTASH_REDIS_REST_TOKEN: "",
  TYPESENSE_URL: "",
  TYPESENSE_API_KEY: "",
  AI_PROVIDERS: "",
  AI_TAG_CHAIN: "",
  AI_EMBED_CHAIN: "",
  PATH: process.env.PATH ?? "",
  HOME: process.env.HOME ?? "",
};

/** E2E_WORKERS is "4" or "50%"; Playwright wants a number or a percentage string. */
function workerCount(): number | string {
  const raw = process.env.E2E_WORKERS;
  if (raw) return raw.endsWith("%") ? raw : Number(raw);
  return process.env.CI ? 4 : "50%";
}

/**
 * Every size we support. E2E_LAYOUT=quick keeps the two extremes, which catch nearly all layout
 * breaks; without it every size runs. CI starts one job per project by name and picks the sizes
 * itself, so a size added here must also be added to the suite list in .github/workflows/ci.yml.
 */
const QUICK_VIEWPORTS = ["phone-375", "desktop-1920"];

const allViewports = {
  "phone-375": { ...devices["iPhone SE"], viewport: { width: 375, height: 667 } },
  "phone-412": { ...devices["Pixel 7"] },
  "tablet-768": { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true },
  "tablet-1024": { viewport: { width: 1024, height: 1366 }, isMobile: true, hasTouch: true },
  "laptop-1366": { viewport: { width: 1366, height: 768 } },
  "desktop-1920": { viewport: { width: 1920, height: 1080 } },
};

const viewports = Object.fromEntries(
  Object.entries(allViewports).filter(([name]) => process.env.E2E_LAYOUT !== "quick" || QUICK_VIEWPORTS.includes(name)),
);

export default defineConfig({
  testDir: "tests/e2e",
  /*
   * Flows share one seeded database and build on each other's rows (some change shop prices), so
   * they run first, one at a time (`workers: 1`). Layout checks then run fully parallel: they only
   * read, or sign up a fresh shopper of their own, and they start after the flows so a price
   * change mid-checkout cannot trip them. They were 84% of the suite's time on one worker.
   * E2E_WORKERS overrides the total.
   */
  fullyParallel: false,
  workers: workerCount(),
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
  },
  projects: [
    // Functional flows run once, on a laptop-sized Chromium.
    { name: "flows", testMatch: /flows\/.*\.spec\.ts/, workers: 1, use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
    // Layout checks run on every size we support.
    ...Object.entries(viewports).map(([name, device]) => ({
      name: `layout-${name}`,
      testMatch: /layout\/.*\.spec\.ts/,
      fullyParallel: true,
      dependencies: ["flows"],
      use: { ...devices["Desktop Chrome"], ...device, browserName: "chromium" as const },
    })),
  ],
  webServer: [
    {
      name: "api",
      cwd: "../backend",
      command: "node ../web/tests/e2e/support/prepare-db.mjs && npx tsx src/server.ts",
      url: `http://127.0.0.1:${API_PORT}/api/v1/health`,
      env: backendEnv,
      timeout: 240_000,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      name: "web",
      command: process.env.E2E_SKIP_BUILD ? `npx next start --port ${WEB_PORT}` : `npx next build && npx next start --port ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      // Turnstile off: a real widget cannot be solved by the test browser, and keys in web/.env must not leak in.
      env: { API_URL: `http://localhost:${API_PORT}/api/v1`, NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "", TURNSTILE_SECRET_KEY: "" },
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
