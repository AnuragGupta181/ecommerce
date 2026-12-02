import { expect, test, type Page } from "@playwright/test";
import { checkLayout } from "../support/layout";
import { setLocation } from "../support/helpers";

/** Every page the store has so far; each later PR adds its pages here. */
const PAGES = [
  { path: "/", ready: (page: Page) => expect(page.getByTestId("product-crate").first()).toBeVisible() },
  { path: "/login", ready: (page: Page) => expect(page.getByRole("button", { name: "Sign in" })).toBeVisible() },
  { path: "/signup", ready: (page: Page) => expect(page.getByRole("button", { name: "Create account" })).toBeVisible() },
  { path: "/forgot-password", ready: (page: Page) => expect(page.getByRole("button", { name: "Send reset code" })).toBeVisible() },
  { path: "/products?category=grocery&title=Grocery", ready: (page: Page) => expect(page.getByTestId("product-crate").first()).toBeVisible() },
  { path: "/product/milk", ready: (page: Page) => expect(page.getByRole("button", { name: "Buy now" })).toBeVisible() },
  { path: "/product/sports-sneakers-off-white-red", ready: (page: Page) => expect(page.getByRole("group", { name: "Options" })).toBeVisible() },
  { path: "/shop/sharma-dairy", ready: (page: Page) => expect(page.getByTestId("product-crate").first()).toBeVisible() },
  { path: "/categories", ready: (page: Page) => expect(page.getByRole("heading", { name: "All aisles" })).toBeVisible() },
  { path: "/offers", ready: (page: Page) => expect(page.getByRole("heading", { level: 1, name: "Offers & coupons" })).toBeVisible() },
  { path: "/about", ready: (page: Page) => expect(page.getByRole("link", { name: "Icons8" })).toBeVisible() },
  { path: "/search", ready: (page: Page) => expect(page.getByRole("searchbox", { name: /Search for products/ })).toBeVisible() },
];

for (const { path, ready } of PAGES) {
  test(`${path} fits the screen, is navigable and passes axe`, async ({ page, context, baseURL }, testInfo) => {
    await setLocation(context, baseURL!);
    await page.goto(path);
    await ready(page);
    await checkLayout(page, testInfo, path);
  });
}
