import { expect, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { setLocation } from "../support/helpers";

/** Seeded products (backend/prisma/seed-data/catalog.json). */
const MILK = "milk";
const THERMAL_SET = "mens-thermal-top-and-bottom-set";

test.beforeEach(async ({ context, baseURL }) => {
  await setLocation(context, baseURL!);
});

/** Card prices on the listing, in rupees, in page order. */
/** Visible crates only: Next keeps the previous page mounted but hidden (React <Activity>). */
async function listedPrices(page: Page): Promise<number[]> {
  const crates = page.getByTestId("product-crate").filter({ visible: true });
  await expect(crates.first()).toBeVisible();
  const texts = await crates.getByTestId("product-price").allInnerTexts();
  return texts.map((text) => Number(text.replace(/[^0-9.]/g, "")));
}

test("the header search lands on a results listing", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search the market" }).filter({ visible: true });
  await search.fill("milk");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/products\?q=milk/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("milk");
  await expect(page.getByTestId("product-crate").first()).toBeVisible();
});

test("typeahead suggests products with live prices and opens the product", async ({ page }) => {
  await page.goto("/search");
  await page.getByRole("searchbox", { name: /Search for products/ }).fill("mil");
  const suggestion = page.getByRole("link", { name: /^Milk/ }).first();
  await expect(suggestion).toBeVisible();
  await expect(suggestion).toContainText("₹");
  await suggestion.click();
  await expect(page).toHaveURL(new RegExp(`/product/${MILK}`));
  await expect(page.getByRole("heading", { level: 1, name: "Milk" })).toBeVisible();
});

test("recent searches and recently viewed come back on the search page", async ({ page }) => {
  await page.goto(`/product/${MILK}`);
  await expect(page.getByRole("heading", { level: 1, name: "Milk" })).toBeVisible();
  // The heading is server-rendered; the visit is recorded on this device after hydration.
  await page.waitForFunction(() => (localStorage.getItem("haat.recentlyViewed") ?? "[]") !== "[]");
  await page.goto("/search");
  await page.getByRole("searchbox", { name: /Search for products/ }).fill("bread");
  await page.getByRole("searchbox", { name: /Search for products/ }).press("Enter");
  await expect(page).toHaveURL(/q=bread/);

  await page.goto("/search");
  // Scoped: once "bread" has been searched in this run it can also show under Trending.
  await expect(page.getByRole("region", { name: "Recent searches" }).getByRole("button", { name: "bread", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Recently viewed" }).getByRole("link", { name: /Milk/ }).first()).toBeVisible();
});

test("listing filters and sort are links that change the URL and the shelf", async ({ page }) => {
  await page.goto("/category/grocery");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grocery & Fresh");
  const sidebar = page.getByRole("complementary", { name: "Sort and filters" });

  await sidebar.getByRole("link", { name: "Price: low to high" }).click();
  await expect(page).toHaveURL(/sort=price_asc/);
  const prices = await listedPrices(page);
  expect(prices.length).toBeGreaterThan(1);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));

  await sidebar.getByRole("link", { name: "In stock only" }).click();
  await expect(page).toHaveURL(/inStock=true/);
  await expect(page).toHaveURL(/sort=price_asc/);
  await expect(page.getByRole("link", { name: "Clear 1 filter" })).toBeVisible();
  await page.getByRole("link", { name: "Clear 1 filter" }).click();
  await expect(page).not.toHaveURL(/inStock/);
});

test("pagination moves through a long shelf", async ({ page }) => {
  await page.goto("/products");
  const pager = page.getByRole("navigation", { name: "Pages" });
  await expect(pager).toContainText(/Page 1 of \d+/);
  await pager.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole("navigation", { name: "Pages" })).toContainText(/Page 2 of/);
});

test.describe(() => {
  test.use({ storageState: ({ priyaState }, provide) => provide(priyaState) });

  test("product page: options, shops, reviews, and adding to the basket", async ({ page }) => {
    await page.goto(`/product/${THERMAL_SET}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Men's Thermal Top and Bottom Set");

    const options = page.getByRole("group", { name: "Options" });
    await expect(options.getByRole("radio")).toHaveCount(4);
    await options.getByRole("radio").nth(1).check({ force: true });
    await expect(options.getByRole("radio").nth(1)).toBeChecked();

    await expect(page.getByRole("heading", { name: "Ratings & reviews" })).toBeVisible();
    const seeAll = page.getByRole("button", { name: /See all \d+ reviews/ });
    if (await seeAll.isVisible()) {
      await seeAll.click();
      await expect(page.getByLabel("Sort reviews")).toBeVisible();
    }

    await page.goto(`/product/${MILK}`);
    const add = page.getByRole("button", { name: "Add to basket", exact: true });
    await expect(add).toBeEnabled();
    await add.click();
    await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();
    await expect(page.getByTestId("basket-link")).toHaveAccessibleName(/Basket [1-9]\d* items?/);
  });
});

test("a guest pressing Buy now is asked to sign in first", async ({ page }) => {
  await page.goto(`/product/${MILK}`);
  await page.getByRole("button", { name: "Buy now" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fproduct%2Fmilk/);
});

test.describe(() => {
  test.use({ storageState: ({ priyaState }, provide) => provide(priyaState) });

  test("saving to the wishlist from the product page", async ({ page }) => {
    await page.goto(`/product/${MILK}`);
    const save = page.getByRole("button", { name: /Save to wishlist|Saved/ });
    const before = await save.getAttribute("aria-pressed");
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  });
});

test("shop page shows the shop, its branches and its shelf", async ({ page }) => {
  await page.goto("/shop/sharma-dairy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Sharma Dairy/);
  await expect(page.getByRole("heading", { name: /Branches|Delivery/ })).toBeVisible();
  await expect(page.getByTestId("product-crate").first()).toBeVisible();
});

test("shop page: address, directions, and a map that loads only when asked", async ({ page }) => {
  const mapRequests: string[] = [];
  // An empty style stands in for the tile server, so the test does not depend on it being up.
  await page.route("https://tiles.openfreemap.org/**", (route) => {
    mapRequests.push(route.request().url());
    return route.fulfill({ json: { version: 8, sources: {}, layers: [] } });
  });
  await page.goto("/shop/sharma-dairy");
  const directions = page.getByRole("link", { name: /^Directions to Sharma Dairy/ }).first();
  await expect(directions).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=13\.\d+,77\.\d+$/);

  const show = page.getByRole("button", { name: /^Show map of Sharma Dairy/ }).first();
  await expect(show).toBeVisible();
  expect(mapRequests).toEqual([]);
  await show.click();
  const map = page.getByRole("region", { name: /^Map of Sharma Dairy/ });
  await expect(map).toHaveAttribute("aria-busy", "false");
  await expect(map.locator(".maplibregl-marker")).toBeVisible();
  await page.getByRole("button", { name: /^Hide map of Sharma Dairy/ }).click();
  await expect(map).toHaveCount(0);
});

test("a map that cannot load says so and leaves directions working", async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.goto("/shop/sharma-dairy");
  await page.getByRole("button", { name: /^Show map of/ }).first().click();
  await expect(page.getByText("The map could not load. Use the address or Directions instead.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Directions to/ }).first()).toBeVisible();
});

test("categories list every aisle and lead to its listing", async ({ page }) => {
  await page.goto("/categories");
  await expect(page.getByRole("heading", { level: 1, name: "All aisles" })).toBeVisible();
  await page.getByRole("link", { name: "Shop all Grocery & Fresh" }).click();
  await expect(page).toHaveURL(/\/category\/grocery$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grocery & Fresh");
});

test("old category URLs move permanently to the clean landing page", async ({ page, request }) => {
  const response = await request.get("/products?category=grocery&title=Grocery", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toMatch(/\/category\/grocery$/);

  await page.goto("/category/grocery");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/category\/grocery$/);
});

test("an unknown category shows the market's not-found page", async ({ page }) => {
  await page.goto("/category/no-such-aisle");
  await expect(page.getByRole("heading", { name: "This stall isn't here" })).toBeVisible();
});

test("an unknown product shows the market's not-found page", async ({ page }) => {
  await page.goto("/product/no-such-thing-here");
  await expect(page.getByRole("heading", { name: "This stall isn't here" })).toBeVisible();
});
