// Resets and seeds the e2e database before Playwright starts the backend.
// Run from backend/ (it uses backend's Prisma and pg). Refuses anything but a local, named schema,
// so it can never wipe the dev or production database.
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("prepare-db: DATABASE_URL is not set");
const parsed = new URL(url);
const schema = parsed.searchParams.get("schema");
if (!["localhost", "127.0.0.1"].includes(parsed.hostname) || !schema?.startsWith("web_e2e")) {
  throw new Error(`prepare-db: refusing to reset ${parsed.hostname} schema=${schema}. Use a local DB with ?schema=web_e2e…`);
}

const backendDir = process.cwd();
const require = createRequire(resolve(backendDir, "package.json"));
const pg = require("pg");

execSync("npx prisma migrate deploy", { cwd: backendDir, stdio: "inherit", env: process.env });

const client = new pg.Client({ connectionString: url });
await client.connect();
const { rows } = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = $1 AND tablename <> '_prisma_migrations'", [schema]);
if (rows.length > 0) {
  await client.query(`TRUNCATE ${rows.map((row) => `"${schema}"."${row.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}
await client.end();

execSync("npx tsx prisma/seed.ts", { cwd: backendDir, stdio: "inherit", env: process.env });

// The seed gives no shop a UPI ID, so pay-by-UPI screens would never render. Give Sharma Dairy a
// test counter UPI so e2e covers the QR and "I have paid" flows.
const fixture = new pg.Client({ connectionString: url });
await fixture.connect();
await fixture.query(`UPDATE "${schema}"."Vendor" SET "counterUpi" = 'sharmadairy@testupi' WHERE "slug" = 'sharma-dairy'`);
// Seeded shops keep real hours (Sharma Dairy opens at 06:00 IST), so a run outside them found every
// shop "Closed" and the ordering flows timed out. No hours means always open (`isWithinHours`).
await fixture.query(`UPDATE "${schema}"."Branch" SET "opensAt" = NULL, "closesAt" = NULL`);
await fixture.end();
