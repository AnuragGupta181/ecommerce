import { expect, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { field, newShopper, setLocation, signUp } from "../support/helpers";

test.beforeEach(async ({ context, baseURL }) => {
  await setLocation(context, baseURL!);
});

/** Sharma Dairy's seeded "Morning milk" plan (backend/prisma/seed-vendors.ts), reached from the market. */
async function openMorningMilk(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: /^Morning milk/ }).first().click();
  await expect(page).toHaveURL(/\/plans\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Morning milk" })).toBeVisible();
}

test("guests can read a plan but sign in to subscribe", async ({ page }) => {
  await openMorningMilk(page);
  const planUrl = new URL(page.url()).pathname;

  await expect(page.getByRole("radio", { name: /^Weekly ·/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /^Monthly ·/ })).toBeVisible();
  await expect(page.getByText("Sign in to see the exact price for your dates.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Deliver to" })).toHaveCount(0);

  await page.getByRole("button", { name: "Subscribe" }).click();
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent(planUrl)}`);
});

test("subscribe, skip a day, pause and undo, then cancel with a reason", async ({ page }) => {
  await page.goto("/signup");
  await signUp(page, newShopper());
  await expect(page).toHaveURL("/");
  await openMorningMilk(page);
  const planUrl = new URL(page.url()).pathname;

  // No address yet: add one and come straight back to the plan.
  await expect(page.getByText("Add an address to subscribe.")).toBeVisible();
  await page.getByRole("region", { name: "Deliver to" }).getByRole("link", { name: "Add new" }).click();
  await field(page, "House no., building, street").fill("7 Market Lane");
  await field(page, "City").fill("Bengaluru");
  await field(page, "State").fill("Karnataka");
  await field(page, "Pincode").fill("560024");
  await page.getByRole("checkbox", { name: "Use this approximate pin" }).check();
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page).toHaveURL(planUrl);

  await page.locator("label").filter({ hasText: /^Weekly ·/ }).click();
  await expect(page.getByRole("radio", { name: /^Weekly ·/ })).toBeChecked();

  // No days, no price: the server is only asked once there is something to price.
  await expect(page.getByRole("button", { name: "Every day", pressed: true })).toBeVisible();
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) await page.locator("label").filter({ hasText: new RegExp(`^${day}$`) }).click();
  await expect(page.getByText("Pick at least one day", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Subscribe/ })).toBeDisabled();
  await page.getByRole("button", { name: "Every day" }).click();

  const breakdown = page.getByRole("region", { name: "Price breakdown" });
  await expect(breakdown.getByText("Total for the period")).toBeVisible();
  const total = (await breakdown.locator("dd").filter({ hasText: /₹/ }).last().textContent())!.trim();
  await expect(page.getByRole("button", { name: `Subscribe · ${total}` })).toBeEnabled();
  await page.getByRole("button", { name: `Subscribe · ${total}` }).click();

  await expect(page).toHaveURL(/\/subscriptions\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: /^Subscription #/ })).toBeVisible();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();

  const deliveries = page.getByRole("region", { name: "Deliveries" });
  const firstOpen = deliveries.getByRole("button", { name: /Skip this day$/ }).first();
  const label = (await firstOpen.getAttribute("aria-label"))!;
  const day = label.slice(0, label.indexOf(":"));
  await firstOpen.click();
  await expect(deliveries.getByRole("button", { name: `${day}: Skipped. Bring this day back` })).toBeVisible();
  await deliveries.getByRole("button", { name: `${day}: Skipped. Bring this day back` }).click();
  await expect(deliveries.getByRole("button", { name: `${day}: Coming. Skip this day` })).toBeVisible();

  await deliveries.getByRole("button", { name: "Pause for a few days" }).click();
  const pause = page.getByRole("dialog", { name: "Pause deliveries" });
  await expect(pause.getByRole("button", { name: "Pause", exact: true })).toBeDisabled();
  await pause.getByRole("group", { name: "From" }).locator("label").nth(1).click();
  await pause.getByRole("group", { name: "Until (inclusive)" }).locator("label").nth(1).click();
  await pause.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(pause).toBeHidden();
  await expect(deliveries.getByText(/^Paused /)).toBeVisible();
  await deliveries.getByRole("button", { name: /^Undo pause from/ }).click();
  await expect(deliveries.getByText(/^Paused /)).toHaveCount(0);

  await page.getByRole("button", { name: "Cancel subscription" }).click();
  const cancel = page.getByRole("dialog", { name: "Cancel subscription?" });
  await expect(cancel.getByRole("button", { name: "Cancel subscription" })).toBeDisabled();
  await cancel.getByLabel("Reason").fill("Travelling for a month");
  await cancel.getByRole("button", { name: "Cancel subscription" }).click();
  await expect(cancel).toBeHidden();
  await expect(page.getByText("Cancelled: Travelling for a month")).toBeVisible();

  await page.goto("/subscriptions");
  await expect(page.getByTestId("subscription-card")).toHaveCount(1);
  await expect(page.getByTestId("subscription-card")).toContainText("Cancelled");
});

test.describe(() => {
  test.use({ storageState: ({ priyaState }, provide) => provide(priyaState) });

  test("a running subscription shows its account, receipts and statement", async ({ page }) => {
    await page.goto("/subscriptions");
    await page.getByTestId("subscription-card").filter({ hasText: "Morning milk" }).click();
    await expect(page).toHaveURL(/\/subscriptions\/[A-Za-z0-9_-]+$/);

    const account = page.getByRole("region", { name: "Account" });
    await expect(account.getByText("Paid", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Payments" }).getByRole("button", { name: /Download receipt RCPT/ })).toBeVisible();

    const link = page.waitForResponse((response) => response.url().includes("/api/documents/statement/") && response.request().method() === "POST");
    await account.getByRole("button", { name: "Statement" }).click();
    expect((await link).status()).toBe(200);
  });
});

test("guests are sent to sign in for subscriptions", async ({ page }) => {
  await page.goto("/subscriptions");
  await expect(page).toHaveURL(/\/login\?next=%2Fsubscriptions/);
});
