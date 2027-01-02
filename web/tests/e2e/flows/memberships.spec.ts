import { expect, request as playwrightRequest, type APIRequestContext, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { DEMO, field, newShopper, setLocation, signUp } from "../support/helpers";

/** The e2e backend (playwright.config.ts API_PORT). The shop side has no web UI here, so it is driven over the API. */
const API_URL = process.env.E2E_API_URL ?? "http://localhost:4100/api/v1";

// The seed sells no membership plans, so this file adds one to Sharma Dairy (which has a test UPI ID).
const PLAN = { name: `E2E Silver ${Date.now().toString(36)}`, deposit: 100_000, bonus: 10_000, durationDays: 365 };

let shopApi: APIRequestContext;

test.beforeAll(async () => {
  const anonymous = await playwrightRequest.newContext();
  const login = await anonymous.post(`${API_URL}/auth/login`, { data: { identifier: DEMO.vendor.email, password: DEMO.password } });
  expect(login.ok()).toBe(true);
  const { data } = (await login.json()) as { data: { accessToken: string } };
  await anonymous.dispose();
  shopApi = await playwrightRequest.newContext({ baseURL: `${API_URL}/`, extraHTTPHeaders: { Authorization: `Bearer ${data.accessToken}` } });
  expect((await shopApi.post("vendor/membership-plans", { data: PLAN })).status()).toBe(201);
});

test.afterAll(async () => {
  await shopApi?.dispose();
});

test.beforeEach(async ({ context, baseURL }) => {
  await setLocation(context, baseURL!);
});

async function freshShopper(page: Page) {
  const shopper = newShopper();
  await page.goto("/signup");
  await signUp(page, shopper);
  await expect(page).toHaveURL("/");
  return shopper;
}

function planButton(page: Page) {
  return page.getByRole("button", { name: new RegExp(`${PLAN.name}.*Buy this membership`) });
}

async function startPurchase(page: Page) {
  await page.goto("/shop/sharma-dairy");
  await expect(page.getByRole("heading", { name: "Shop membership" })).toBeVisible();
  await planButton(page).click();
  await expect(page).toHaveURL(/\/membership\/[A-Za-z0-9_-]+$/);
}

test("buy a shop membership: UPI QR and link, I have paid, the shop confirms, the balance shows", async ({ page }) => {
  const shopper = await freshShopper(page);
  await startPurchase(page);
  const purchaseUrl = page.url();

  await expect(page.getByRole("heading", { level: 2, name: /Pay ₹1,000 to Sharma Dairy/ })).toBeVisible();
  // Scoped: the shop page stays mounted but hidden (React <Activity>) and shows the same offer.
  await expect(page.getByRole("region", { name: "Membership" }).getByText(/Pay ₹1,000, get ₹1,100/)).toBeVisible();
  await expect(page.getByRole("img", { name: /UPI QR code to pay ₹1,000/ })).toBeVisible();
  const upi = await page.getByRole("link", { name: "Open UPI app" }).getAttribute("href");
  expect(upi).toMatch(/^upi:\/\/pay\?pa=sharmadairy%40testupi&/);
  expect(upi).toContain("am=1000.00");

  await field(page, "UPI reference (optional)").fill("412345678901");
  await page.getByRole("button", { name: "I have paid" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Waiting for Sharma Dairy" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I have paid" })).toHaveCount(0);

  await page.goto("/account/memberships");
  await expect(page.getByTestId("membership-purchase")).toContainText("Waiting for Sharma Dairy");
  await expect(page.getByText("No memberships yet")).toBeVisible();

  // The shop sees the money and confirms it from its portal.
  const open = await shopApi.get("vendor/membership-purchases", { params: { status: "CLAIMED" } });
  const { data: requests } = (await open.json()) as { data: { id: string; customerName: string; reference: string | null }[] };
  const mine = requests.find((row) => row.customerName === shopper.name);
  expect(mine?.reference).toBe("412345678901");
  expect((await shopApi.post(`vendor/membership-purchases/${mine!.id}/confirm`, { data: {} })).ok()).toBe(true);

  await page.goto(purchaseUrl);
  await expect(page.getByRole("heading", { level: 2, name: "Membership started" })).toBeVisible();
  await page.getByRole("link", { name: "See my memberships" }).click();
  await expect(page).toHaveURL("/account/memberships");
  const card = page.getByTestId("membership-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(PLAN.name);
  await expect(card).toContainText("₹1,100");
  await expect(card.getByRole("list", { name: /Recent activity at Sharma Dairy/ })).toContainText("Joined");
  await expect(page.getByTestId("membership-purchase")).toHaveCount(0);
});

test("cancelling an unpaid membership goes back to the shop", async ({ page }) => {
  await freshShopper(page);
  await startPurchase(page);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page).toHaveURL("/shop/sharma-dairy");
  await page.goto("/account/memberships");
  await expect(page.getByTestId("membership-purchase")).toHaveCount(0);
});

test("guests sign in before buying, and membership pages need a session", async ({ page }) => {
  await page.goto("/shop/sharma-dairy");
  await planButton(page).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fshop%2Fsharma-dairy/);

  await page.goto("/account/memberships");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fmemberships/);
  await page.goto("/membership/abc");
  await expect(page).toHaveURL(/\/login\?next=%2Fmembership%2Fabc/);
});
