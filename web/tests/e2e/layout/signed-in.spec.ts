import { expect, test, type Page } from "@playwright/test";
import { newShopper, setLocation, signUp } from "../support/helpers";
import { checkLayout } from "../support/layout";

/** Account pages, each with a fresh shopper holding one item in the basket. */
const PAGES = [
  { path: "/cart", ready: (page: Page) => expect(page.getByTestId("basket-line").first()).toBeVisible() },
  { path: "/checkout", ready: (page: Page) => expect(page.getByRole("button", { name: "Place order" })).toBeVisible() },
  { path: "/account/addresses/new", ready: (page: Page) => expect(page.getByRole("button", { name: "Save address" })).toBeVisible() },
  {
    path: "/order-success?id=ord_layout&orderNumber=HT-1001&payable=24900&coins=2&method=COD",
    ready: (page: Page) => expect(page.getByRole("heading", { name: "Order placed" })).toBeVisible(),
  },
];

for (const { path, ready } of PAGES) {
  test(`${path.split("?")[0]} fits the screen, is navigable and passes axe`, async ({ page, context, baseURL }, testInfo) => {
    await setLocation(context, baseURL!);
    await page.goto("/signup");
    await signUp(page, newShopper());
    await expect(page).toHaveURL("/");
    await page.goto("/product/milk");
    await page.getByRole("button", { name: "Add to basket", exact: true }).click();
    await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();

    await page.goto(path);
    await ready(page);
    await checkLayout(page, testInfo, path.split("?")[0]);
  });
}
