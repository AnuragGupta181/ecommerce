import { expect, test, type Page } from "@playwright/test";
import { newShopper, setLocation, signUp } from "../support/helpers";
import { checkLayout } from "../support/layout";

type Target = { name: string; open: (page: Page) => Promise<void>; ready: (page: Page) => Promise<void> };

const visit = (path: string) => async (page: Page) => {
  await page.goto(path);
};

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

/** Account pages, each with a fresh shopper holding one item in the basket. */
const TARGETS: Target[] = [
  { name: "/cart", open: visit("/cart"), ready: (page) => expect(page.getByTestId("basket-line").first()).toBeVisible() },
  { name: "/checkout", open: visit("/checkout"), ready: (page) => expect(page.getByRole("button", { name: "Place order" })).toBeVisible() },
  { name: "/account/addresses/new", open: visit("/account/addresses/new"), ready: (page) => expect(page.getByRole("button", { name: "Save address" })).toBeVisible() },
  {
    name: "/order-success",
    open: visit("/order-success?id=ord_layout&orderNumber=HT-1001&payable=24900&coins=2&method=COD"),
    ready: (page) => expect(page.getByRole("heading", { name: "Order placed" })).toBeVisible(),
  },
  { name: "/orders/[id]", open: openUpiOrder, ready: (page) => expect(page.getByRole("img", { name: /UPI QR code/ })).toBeVisible() },
  { name: "/orders", open: visit("/orders"), ready: (page) => expect(page.getByRole("navigation", { name: "Filter orders" })).toBeVisible() },
  { name: "/account", open: visit("/account"), ready: (page) => expect(page.getByRole("button", { name: "Log out" })).toBeVisible() },
  { name: "/account/profile", open: visit("/account/profile"), ready: (page) => expect(page.getByRole("button", { name: "Update password" })).toBeVisible() },
  { name: "/account/addresses", open: visit("/account/addresses"), ready: (page) => expect(page.getByRole("link", { name: "Add a new address" })).toBeVisible() },
  { name: "/account/coins", open: visit("/account/coins"), ready: (page) => expect(page.getByText("Available balance")).toBeVisible() },
  { name: "/account/notifications", open: visit("/account/notifications"), ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible() },
  { name: "/wishlist", open: visit("/wishlist"), ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Wishlist" })).toBeVisible() },
  { name: "/review", open: visit("/review?productId=x&name=Milk"), ready: (page) => expect(page.getByRole("button", { name: "Submit review" })).toBeVisible() },
  { name: "/subscriptions", open: visit("/subscriptions"), ready: (page) => expect(page.getByRole("heading", { level: 1, name: "My subscriptions" })).toBeVisible() },
  { name: "/account/memberships", open: visit("/account/memberships"), ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Shop memberships" })).toBeVisible() },
  { name: "/chat", open: visit("/chat"), ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Messages" })).toBeVisible() },
  { name: "/tickets", open: visit("/tickets"), ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Help & support" })).toBeVisible() },
  { name: "/tickets/new", open: visit("/tickets/new"), ready: (page) => expect(page.getByRole("heading", { level: 1, name: "Raise a ticket" })).toBeVisible() },
];

for (const target of TARGETS) {
  test(`${target.name} fits the screen, is navigable and passes axe`, async ({ page, context, baseURL }, testInfo) => {
    await setLocation(context, baseURL!);
    await page.goto("/signup");
    await signUp(page, newShopper());
    await expect(page).toHaveURL("/");
    await page.goto("/product/milk");
    await page.getByRole("button", { name: "Add to basket", exact: true }).click();
    await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();

    await target.open(page);
    await target.ready(page);
    await checkLayout(page, testInfo, target.name.replace(/[[\]]/g, ""));
  });
}
