import { expect, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { newShopper, setLocation, signUp } from "../support/helpers";
import { checkLayout } from "../support/layout";

type Target = { name: string; path?: string; ready: (page: Page) => Promise<void> };

/** A pickup order paid by UPI: the order page at its fullest (pickup code, QR, timeline, bill). */
async function openUpiOrder(page: Page) {
  await page.goto("/product/eggs");
  await page.getByRole("group", { name: /Sold by/ }).locator("label").filter({ hasText: /Sharma Dairy/ }).click();
  await page.getByRole("button", { name: "Buy now" }).click();
  await page.getByRole("radio", { name: /Pickup at the shop/ }).check();
  await page.getByRole("radio", { name: /Pay the shop by UPI now/ }).check();
  await page.getByRole("button", { name: "Place order" }).click();
  await page.getByRole("link", { name: "Track order" }).click();
}

/** Account pages for one shopper per worker, holding one item in the basket. Opening them must not change anything. */
const TARGETS: Target[] = [
  { name: "/cart", ready: (page) => expect(page.getByTestId("basket-line").first()).toBeVisible() },
  { name: "/checkout", ready: (page) => expect(page.getByRole("button", { name: "Place order" })).toBeVisible() },
  { name: "/account/addresses/new", ready: (page) => expect(page.getByRole("button", { name: "Save address" })).toBeVisible() },
  {
    name: "/order-success",
    path: "/order-success?id=ord_layout&orderNumber=HT-1001&payable=24900&coins=2&method=COD",
    ready: (page) => expect(page.getByRole("heading", { name: "Order placed" })).toBeVisible(),
  },
  { name: "/orders", ready: (page) => expect(page.getByRole("navigation", { name: "Filter orders" })).toBeVisible() },
  { name: "/account", ready: (page) => expect(page.getByRole("button", { name: "Log out" })).toBeVisible() },
  { name: "/account/profile", ready: (page) => expect(page.getByRole("button", { name: "Update password" })).toBeVisible() },
  { name: "/account/addresses", ready: (page) => expect(page.getByRole("link", { name: "Add a new address" })).toBeVisible() },
  { name: "/account/coins", ready: (page) => expect(page.getByText("Available balance")).toBeVisible() },
  { name: "/account/notifications", ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible() },
  { name: "/wishlist", ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Wishlist" })).toBeVisible() },
  { name: "/review", path: "/review?productId=x&name=Milk", ready: (page) => expect(page.getByRole("button", { name: "Submit review" })).toBeVisible() },
  { name: "/subscriptions", ready: (page) => expect(page.getByRole("heading", { level: 1, name: "My subscriptions" })).toBeVisible() },
  { name: "/account/memberships", ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Shop memberships" })).toBeVisible() },
  { name: "/chat", ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Messages" })).toBeVisible() },
  { name: "/tickets", ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Help & support" })).toBeVisible() },
  { name: "/tickets/new", ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Raise a ticket" })).toBeVisible() },
];

test.describe(() => {
  test.use({ storageState: ({ basketShopperState }, provide) => provide(basketShopperState) });

  for (const { name, path, ready } of TARGETS) {
    test(`${name} fits the screen, is navigable and passes axe`, async ({ page }, testInfo) => {
      await page.goto(path ?? name);
      await ready(page);
      await checkLayout(page, testInfo, name);
    });
  }
});

// A shopper of its own: the order would otherwise show up on the shared shopper's pages.
test("/orders/[id] fits the screen, is navigable and passes axe", async ({ page, context, baseURL }, testInfo) => {
  await setLocation(context, baseURL!);
  await page.goto("/signup");
  await signUp(page, newShopper());
  await expect(page).toHaveURL("/");
  await openUpiOrder(page);
  await expect(page.getByRole("img", { name: /UPI QR code/ })).toBeVisible();
  await checkLayout(page, testInfo, "/orders/id");
});
