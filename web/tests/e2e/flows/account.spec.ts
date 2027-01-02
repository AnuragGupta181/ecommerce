import { expect, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { DEMO, field, logIn, newShopper, pageAlert, setLocation, signUp } from "../support/helpers";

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

/** Places a pickup order for one item from Sharma Dairy and returns its page URL. */
async function placePickupOrder(page: Page, payment: RegExp): Promise<string> {
  await page.goto("/product/eggs");
  await page.getByRole("group", { name: /Sold by/ }).locator("label").filter({ hasText: /Sharma Dairy/ }).click();
  await page.getByRole("button", { name: "Buy now" }).click();
  await page.getByRole("radio", { name: /Pickup at the shop/ }).check();
  await page.getByRole("radio", { name: payment }).check();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/order-success/);
  await page.getByRole("link", { name: "Track order" }).click();
  await expect(page).toHaveURL(/\/orders\/[A-Za-z0-9_-]+$/);
  return page.url();
}

test("orders: list, filters, detail with pickup code, and cancelling with a reason", async ({ page }) => {
  await freshShopper(page);
  const orderUrl = await placePickupOrder(page, /Pay at the shop/);

  await expect(page.getByRole("heading", { level: 1, name: /Order #/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Status" }).getByText("Placed")).toBeVisible();
  await expect(page.getByLabel(/^Pickup code/)).toBeVisible();

  await page.goto("/orders?status=active");
  await expect(page.getByTestId("order-card")).toHaveCount(1);
  await page.getByTestId("order-card").click();
  await expect(page).toHaveURL(orderUrl);

  await page.getByRole("button", { name: "Cancel order" }).click();
  const dialog = page.getByRole("dialog", { name: "Why are you cancelling?" });
  await expect(dialog.getByRole("button", { name: "Cancel order" })).toBeDisabled();
  await dialog.getByRole("radio", { name: "Ordered by mistake" }).check();
  await dialog.getByRole("button", { name: "Cancel order" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Reason: Ordered by mistake")).toBeVisible();

  await page.goto("/orders?status=cancelled");
  await expect(page.getByTestId("order-card")).toHaveCount(1);
  await page.goto("/orders?status=active");
  await expect(page.getByText("No orders here")).toBeVisible();
});

test("pay the shop by UPI: QR code, UPI link, and telling the shop", async ({ page }) => {
  await freshShopper(page);
  await placePickupOrder(page, /Pay the shop by UPI now/);

  const pickup = page.getByRole("region", { name: "Pickup at the shop" });
  await expect(pickup.getByRole("img", { name: /UPI QR code to pay/ })).toBeVisible();
  await expect(pickup.getByText("sharmadairy@testupi")).toBeVisible();
  const upi = await pickup.getByRole("link", { name: "Open UPI app" }).getAttribute("href");
  expect(upi).toMatch(/^upi:\/\/pay\?pa=sharmadairy%40testupi&/);

  await pickup.getByRole("button", { name: "I have paid" }).click();
  await expect(pickup.getByText("You said you paid by UPI. The shop will confirm.")).toBeVisible();
  await expect(pickup.getByRole("button", { name: "I have paid" })).toHaveCount(0);
});

test.describe(() => {
  test.use({ storageState: ({ priyaState }, provide) => provide(priyaState) });

  test("a delivered order can be rated and reviewed", async ({ page }) => {
    await page.goto("/orders?status=delivered");
    await page.getByTestId("order-card").first().click();
    const rate = page.getByRole("link", { name: /Rate & review/ }).first();
    await expect(rate).toBeVisible();
    await rate.click();
    await expect(page).toHaveURL(/\/review\?productId=/);

    await expect(page.getByRole("button", { name: "Submit review" })).toBeDisabled();
    await page.locator("label").filter({ hasText: "4 stars, Very good" }).click();
    await expect(page.getByRole("radio", { name: "4 stars, Very good" })).toBeChecked();
    await expect(page.getByText("Very good", { exact: true })).toBeVisible();
    await field(page, "Your review (optional)").fill("Fresh and well packed. Arrived on time.");
    await page.getByRole("button", { name: "Submit review" }).click();
    await expect(page).toHaveURL(/\/orders\//);
    await expect(page.getByText("Thanks for your review")).toBeVisible();
  });
});

test("profile: rename shows in the header, and a wrong current password is refused", async ({ page }) => {
  await freshShopper(page);
  await page.goto("/account/profile");
  await field(page, "Full name").fill("Meera Kapoor");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  await expect(page.getByTestId("account-link").filter({ visible: true })).toHaveText(/Hi, Meera/);

  await field(page, "Current password").fill("NotMyPassword9");
  await field(page, "New password").fill("BrandNew2026");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("region", { name: "Change password" }).getByRole("alert")).toBeVisible();

  await expect(page.getByRole("region", { name: "Refer & earn" })).toBeVisible();
});

test("addresses: add, edit and delete", async ({ page }) => {
  await freshShopper(page);
  await page.goto("/account/addresses");
  await expect(page.getByText("No saved addresses")).toBeVisible();

  await page.getByRole("link", { name: "Add a new address" }).click();
  await field(page, "House no., building, street").fill("7 Market Lane");
  await field(page, "City").fill("Bengaluru");
  await field(page, "State").fill("Karnataka");
  await field(page, "Pincode").fill("12");
  // The pin is only the area picked in the header, so it has to be confirmed before anything is saved.
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.locator("#pin-error")).toContainText("confirm the approximate pin");
  await page.getByRole("checkbox", { name: "Use this approximate pin" }).check();
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.locator("#pincode-error")).toHaveText("Enter a valid 6-digit pincode");
  await field(page, "Pincode").fill("560038");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page).toHaveURL("/account/addresses");
  await expect(page.getByTestId("address-card")).toContainText("7 Market Lane");

  await page.getByRole("link", { name: "Edit 7 Market Lane" }).click();
  await field(page, "Landmark (optional)").fill("Opposite the temple");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByTestId("address-card")).toContainText("Opposite the temple");

  await page.getByRole("button", { name: "Delete 7 Market Lane" }).click();
  await page.getByRole("dialog", { name: "Delete this address?" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No saved addresses")).toBeVisible();
});

test("address pin: GPS replaces the approximate one and far places get a warning", async ({ page, context }) => {
  await freshShopper(page);
  await page.goto("/account/addresses/new");
  await expect(page.getByText("Approximate pin: Hebbal")).toBeVisible();
  await context.grantPermissions(["geolocation"]);
  // Kanpur: one fix only, because browsers reuse a recent position for a minute.
  await context.setGeolocation({ latitude: 26.45, longitude: 80.33, accuracy: 20 });
  await page.getByRole("button", { name: "Update pin to my current location" }).click();
  await expect(page.getByText("Delivery pin: 26.4500, 80.3300")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Use this approximate pin" })).toHaveCount(0);
  await expect(page.getByText("outside the areas we deliver to")).toBeVisible();
  // Rath's pincode is known without asking the geocoder.
  await field(page, "Pincode").fill("210431");
  await expect(page.getByText(/km from pincode 210431/)).toBeVisible();
});

test("address pin: chosen on a map, by keyboard too", async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/**", (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await freshShopper(page);
  await page.goto("/account/addresses/new");
  await page.getByRole("button", { name: "Choose on map" }).click();
  const confirm = page.getByRole("button", { name: "Confirm this spot" });
  await expect(confirm).toBeEnabled();
  await page.locator(".maplibregl-canvas").press("ArrowRight");
  await page.waitForTimeout(600); // the map glides to its new place
  await confirm.click();
  // Hebbal is 77.5970 east: one step to the right is a little more.
  await expect(page.getByText(/Delivery pin: 13\.035\d, 77\.(59[89]|6)\d+/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Use this approximate pin" })).toHaveCount(0);
  await expect(confirm).toHaveCount(0);
});

test("wishlist: hearts from the market show up and can be removed", async ({ page }) => {
  await freshShopper(page);
  await page.goto("/products?q=milk&title=milk");
  await page.getByRole("button", { name: /^Save Milk to wishlist/ }).first().click();
  await page.goto("/wishlist");
  await expect(page.getByTestId("product-crate")).toHaveCount(1);
  await page.getByRole("button", { name: /^Remove Milk from wishlist/ }).click();
  await expect(page.getByText("Your wishlist is empty")).toBeVisible();
});

test.describe(() => {
  test.use({ storageState: ({ priyaState }, provide) => provide(priyaState) });

  test("coins, notifications and offers pages", async ({ page }) => {
    await page.goto("/account/coins");
    await expect(page.getByText("Available balance")).toBeVisible();
    await page.goto("/account/notifications");
    await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();

    await page.context().clearCookies();
    await setLocation(page.context(), new URL(page.url()).origin);
    await page.goto("/offers");
    await expect(page.getByText("GROLO50")).toBeVisible();
  });
});

test("logging out and in as someone else never shows the last shopper's data", async ({ page }) => {
  await logIn(page, DEMO.priya.email);
  await page.goto("/search");
  await expect(page.getByRole("region", { name: "Buy again" })).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByRole("dialog", { name: "Log out?" }).getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  // The refreshed header streams in while React keeps the old one hidden, so match the visible one.
  await expect(page.getByTestId("account-link").filter({ visible: true })).toHaveText(/Sign in/);

  // Sign up and reach /search by client-side navigation, so the browser's query cache is reused.
  await page.getByTestId("account-link").filter({ visible: true }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, newShopper());
  await expect(page).toHaveURL("/");
  await page.getByRole("searchbox", { name: "Search the market" }).filter({ visible: true }).press("Enter");
  await expect(page).toHaveURL("/search");
  await expect(page.getByRole("heading", { name: "Trending" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Buy again" })).toHaveCount(0);
  await expect(pageAlert(page)).toHaveCount(0);
});
