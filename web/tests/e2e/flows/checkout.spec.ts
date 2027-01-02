import { expect, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { field, newShopper, setLocation, signUp } from "../support/helpers";

/** Each test is a brand-new shopper with an empty basket and no addresses. */
test.beforeEach(async ({ page, context, baseURL }) => {
  await setLocation(context, baseURL!);
  await page.goto("/signup");
  await signUp(page, newShopper());
  await expect(page).toHaveURL("/");
});

async function addFromProductPage(page: Page, slug: string, shop?: RegExp) {
  await page.goto(`/product/${slug}`);
  if (shop) await page.getByRole("group", { name: /Sold by/ }).locator("label").filter({ hasText: shop }).click();
  await page.getByRole("button", { name: "Add to basket", exact: true }).click();
}

async function addAddress(page: Page) {
  await field(page, "House no., building, street").fill("12 Bazaar Street");
  await field(page, "City").fill("Bengaluru");
  await field(page, "State").fill("Karnataka");
  await field(page, "Pincode").fill("560024");
  await page.getByRole("checkbox", { name: "Use this approximate pin" }).check();
  await page.getByRole("button", { name: "Save address" }).click();
}

function rupees(text: string): number {
  return Number(text.replace(/[^0-9.]/g, ""));
}

/** The total on the current page (the previous page may still be mounted, hidden, by Next). */
async function payable(page: Page): Promise<number> {
  return rupees(await page.getByTestId("payable").filter({ visible: true }).innerText());
}

test("basket to doorstep: quantity, address, cash on delivery, and the order costs what the quote said", async ({ page }) => {
  await addFromProductPage(page, "milk");
  await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();
  await page.getByRole("button", { name: "Go to basket" }).click();
  await expect(page).toHaveURL("/cart");

  const line = page.getByTestId("basket-line");
  await expect(line).toHaveCount(1);
  const before = await payable(page);
  await page.getByRole("button", { name: "One more Milk" }).click();
  await expect(line.getByRole("group", { name: "Quantity of Milk" })).toContainText("2");
  await expect.poll(() => payable(page)).toBeGreaterThan(before);

  await page.getByRole("link", { name: "Checkout" }).click();
  await expect(page).toHaveURL(/\/checkout/);
  await page.getByRole("link", { name: "Add a delivery address" }).click();
  await expect(page).toHaveURL(/\/account\/addresses\/new\?next=%2Fcheckout/);
  await addAddress(page);
  await expect(page).toHaveURL(/\/checkout/);
  await expect(page.getByRole("radio", { name: /12 Bazaar Street/ })).toBeChecked();

  await page.getByRole("radio", { name: /Cash on delivery/ }).check();
  const quoted = await payable(page);
  await page.getByRole("button", { name: "Place order" }).click();

  await expect(page).toHaveURL(/\/order-success\?/);
  await expect(page.getByRole("heading", { name: "Order placed" })).toBeVisible();
  await expect(page.getByTestId("order-number")).toContainText("Order");
  const paid = Number(new URL(page.url()).searchParams.get("payable")) / 100;
  expect(paid).toBe(quoted);
  await expect(page.getByText(/to pay on delivery/)).toBeVisible();

  // The order emptied the basket.
  await page.goto("/cart");
  await expect(page.getByText("Your basket is empty")).toBeVisible();
});

test("buy now checks out one item for pickup without touching the basket", async ({ page }) => {
  await page.goto("/product/eggs");
  await page.getByRole("button", { name: "Buy now" }).click();
  await expect(page).toHaveURL(/\/checkout\?variantId=/);
  await expect(page.getByRole("region", { name: /Items \(1\)/ })).toContainText("Eggs");

  await page.getByRole("radio", { name: /Pickup at the shop/ }).check();
  await expect(page.getByRole("region", { name: "Deliver to" })).toHaveCount(0);
  await page.getByRole("radio", { name: /Pay at the shop/ }).check();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/method=PAY_AT_SHOP/);
  await expect(page.getByText(/to pay at the shop when you collect/)).toBeVisible();

  await page.goto("/cart");
  await expect(page.getByText("Your basket is empty")).toBeVisible();
});

test("adding from a second shop asks before starting a new basket", async ({ page }) => {
  await addFromProductPage(page, "milk", /Sharma Dairy/);
  await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();

  await addFromProductPage(page, "eggs", /GroLo Store/);
  const dialog = page.getByRole("dialog", { name: "Start a new basket?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep current basket" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Add to basket", exact: true }).click();
  await page.getByRole("dialog", { name: "Start a new basket?" }).getByRole("button", { name: "Start new basket" }).click();
  await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();

  await page.goto("/cart");
  await expect(page.getByTestId("basket-line")).toHaveCount(1);
  await expect(page.getByTestId("basket-line")).toContainText("Eggs");
  await expect(page.getByRole("region", { name: "Shop" })).toContainText("GroLo Store");
});

test("coupons: the server says which apply, and why not", async ({ page }) => {
  await addFromProductPage(page, "milk");
  await page.goto("/cart");
  await page.getByRole("button", { name: "View offers" }).click();
  const dialog = page.getByRole("dialog", { name: "Apply coupon" });
  await expect(dialog.getByText("GROLO50")).toBeVisible();

  await dialog.getByLabel("Coupon code").fill("grolo50");
  await dialog.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(dialog).toBeHidden();
  // A small basket is under the coupon's minimum: the server's reason shows, nothing is discounted.
  await expect(page.getByRole("region", { name: "Coupons and coins" }).getByRole("alert")).toContainText("GROLO50");
  await page.getByRole("button", { name: "Remove coupon GROLO50" }).click();
  await expect(page.getByRole("button", { name: "View offers" })).toBeVisible();
});

test("save for later and remove empty the basket", async ({ page }) => {
  await addFromProductPage(page, "milk");
  await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();
  await addFromProductPage(page, "eggs");
  await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByTestId("basket-line")).toHaveCount(2);

  await page.getByTestId("basket-line").filter({ hasText: "Milk" }).getByRole("button", { name: "Save for later" }).click();
  await expect(page.getByTestId("basket-line")).toHaveCount(1);
  await page.getByRole("button", { name: /Remove Eggs/ }).click();
  await expect(page.getByText("Your basket is empty")).toBeVisible();
});

test("switch shop lists the other shops that stock the basket", async ({ page }) => {
  await addFromProductPage(page, "milk");
  await page.goto("/cart");
  await page.getByRole("button", { name: "Switch shop" }).click();
  const dialog = page.getByRole("dialog", { name: "Order from another shop" });
  await expect(dialog.getByRole("button", { name: /Sharma Dairy/ })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: /GroLo Store/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("region", { name: "Shop" })).toContainText("GroLo Store");
});

test("a shop that can't deliver here is explained before placing, with a way out", async ({ page, context, baseURL, request }) => {
  // Find Sharma Dairy's offer for eggs as seen from Hebbal, where it does deliver.
  const product = await request.get("/api/products/eggs", { headers: { Cookie: `haat_loc=${encodeURIComponent(JSON.stringify({ lat: 13.035, lng: 77.597, label: "Hebbal", source: "manual" }))}` } });
  const { data } = (await product.json()) as { data: { variants: { id: string; offers: { shop: { vendorName: string; branchId: string } }[] }[] } };
  const variant = data.variants[0];
  const sharma = variant.offers.find((offer) => offer.shop.vendorName.startsWith("Sharma"))!;

  // Now shop from far away (Mysuru) through the same "Buy now" link.
  await setLocation(context, baseURL!, { lat: 12.2958, lng: 76.6394, label: "Mysuru", source: "manual" });
  await page.goto(`/checkout?variantId=${variant.id}&quantity=1&branchId=${sharma.shop.branchId}`);
  const summary = page.getByRole("complementary", { name: "Order summary" });
  await expect(summary.getByRole("alert")).toContainText("doesn't deliver to this address");
  await expect(page.getByRole("button", { name: "Place order" })).toBeDisabled();
  await expect(summary.getByRole("link", { name: "Choose another shop" })).toHaveAttribute("href", "/product/eggs");
});
