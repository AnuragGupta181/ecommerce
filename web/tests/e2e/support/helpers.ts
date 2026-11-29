import { expect, type BrowserContext, type Page } from "@playwright/test";

export const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";

/** Seeded by backend/prisma/seed-demo.ts with the public test-only password (docs/TEST_ACCOUNTS.md). */
export const DEMO = {
  password: "Haat@Test123",
  priya: { name: "Priya Nair", email: "customer.priya@haat.local" },
  vendor: { email: "vendor.sharma@haat.local" },
  admin: { email: "superadmin.test@haat.local" },
};

/** Hebbal, next to the seeded Sharma Dairy branch, so products are deliverable. */
export const HEBBAL = { lat: 13.035, lng: 77.597, label: "Hebbal", source: "manual" as const };

export async function setLocation(context: BrowserContext, baseURL: string, location = HEBBAL) {
  await context.addCookies([{ name: "haat_loc", value: encodeURIComponent(JSON.stringify(location)), url: baseURL }]);
}

let counter = 0;
/** A fresh shopper per test, so flows never depend on each other's data. */
export function newShopper() {
  counter += 1;
  const stamp = `${Date.now().toString(36)}${counter}`;
  const digits = `9${String(Date.now()).slice(-7)}${String(counter).padStart(2, "0")}`.slice(0, 10);
  return { name: `Test Shopper ${stamp}`, email: `shopper.${stamp}@haat.test`, phone: digits, password: "Basket2025" };
}

/**
 * A visible form field by its exact label. With cacheComponents, Next keeps the previous page
 * mounted but hidden (React <Activity>), so a label like "Password" can exist twice.
 */
export function field(page: Page, label: string) {
  return page.getByLabel(label, { exact: true }).filter({ visible: true });
}

/** Alerts inside the page, not Next's empty route announcer. */
export function pageAlert(page: Page) {
  return page.getByRole("main").getByRole("alert");
}

export async function signUp(page: Page, shopper: ReturnType<typeof newShopper>) {
  await field(page, "Full name").fill(shopper.name);
  await field(page, "Email").fill(shopper.email);
  await field(page, "Phone").fill(shopper.phone);
  await field(page, "Password").fill(shopper.password);
  await page.getByRole("button", { name: "Create account" }).click();
}

export async function logIn(page: Page, identifier: string, password = DEMO.password) {
  await page.goto("/login");
  await field(page, "Email or phone").fill(identifier);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

type MailpitMessage = { ID: string; To: { Address: string }[]; Subject: string; Created: string };

/** The newest email Mailpit caught for `to`, polled because sending happens in the background. */
export async function latestEmailText(to: string, timeoutMs = 15_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=1`);
    if (res.ok) {
      const { messages } = (await res.json()) as { messages: MailpitMessage[] };
      if (messages[0]) {
        const message = await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`).then((r) => r.json() as Promise<{ Text: string; HTML: string }>);
        return message.Text || message.HTML;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No email for ${to} within ${timeoutMs} ms`);
}
