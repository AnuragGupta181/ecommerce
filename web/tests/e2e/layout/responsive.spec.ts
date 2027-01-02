import { expect, test, type Page } from "@playwright/test";
import { checkLayout } from "../support/layout";
import { setLocation } from "../support/helpers";

/** Every page the store has so far; each later PR adds its pages here. */
const PAGES = [
  { path: "/", ready: (page: Page) => expect(page.getByTestId("product-crate").first()).toBeVisible() },
  { path: "/login", ready: (page: Page) => expect(page.getByRole("button", { name: "Sign in" })).toBeVisible() },
  { path: "/signup", ready: (page: Page) => expect(page.getByRole("button", { name: "Continue" })).toBeVisible() },
  { path: "/forgot-password", ready: (page: Page) => expect(page.getByRole("button", { name: "Send reset code" })).toBeVisible() },
  { path: "/category/grocery", ready: (page: Page) => expect(page.getByTestId("product-crate").first()).toBeVisible() },
  { path: "/product/milk", ready: (page: Page) => expect(page.getByRole("button", { name: "Buy now" })).toBeVisible() },
  { path: "/product/mens-thermal-top-and-bottom-set", ready: (page: Page) => expect(page.getByRole("group", { name: "Options" })).toBeVisible() },
  { path: "/shop/sharma-dairy", ready: (page: Page) => expect(page.getByTestId("product-crate").first()).toBeVisible() },
  { path: "/categories", ready: (page: Page) => expect(page.getByRole("heading", { name: "All aisles" })).toBeVisible() },
  { path: "/offers", ready: (page: Page) => expect(page.getByRole("heading", { level: 1, name: "Offers & coupons" })).toBeVisible() },
  { path: "/returns", ready: (page: Page) => expect(page.getByRole("heading", { name: "How to return" })).toBeVisible() },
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

test("phone header returns on a short upward scroll with the saved area and search", async ({ page, context, baseURL }) => {
  test.skip((page.viewportSize()?.width ?? 1024) >= 1024);
  await setLocation(context, baseURL!);
  await page.goto("/");
  const header = page.getByRole("banner").first();
  const area = header.getByRole("button", { name: /Delivering to/ });
  await expect(area).toBeVisible();
  await expect(header.getByText("Your neighbourhood store")).toBeHidden();
  // The header listens for scrolling only once React has hydrated, so repeat the scroll until it does.
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 550));
    await expect.poll(() => header.evaluate(el => el.getBoundingClientRect().bottom), { timeout: 1_000 }).toBeLessThan(1);
  }).toPass({ timeout: 15_000 });
  await page.evaluate(() => window.scrollBy(0, -12));
  await expect.poll(() => header.evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  await header.getByRole("searchbox").focus();
  await page.evaluate(() => window.scrollBy(0, 100));
  await expect(header.getByRole("searchbox")).toBeInViewport();
  await area.click();
  await expect(page.getByRole("dialog", { name: "Where should we deliver?" })).toBeVisible();
});
