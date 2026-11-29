import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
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
  { path: "/search", ready: (page: Page) => expect(page.getByRole("searchbox", { name: /Search for products/ })).toBeVisible() },
];

/** Below Tailwind's `lg` (1024px) the app-style bottom tabs carry navigation. */
const DESKTOP_MIN = 1024;

for (const { path, ready } of PAGES) {
  test(`${path} fits the screen, is navigable and passes axe`, async ({ page, context, baseURL }, testInfo) => {
    await setLocation(context, baseURL!);
    await page.goto(path);
    await ready(page);
    await page.waitForLoadState("networkidle");

    const width = page.viewportSize()!.width;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "no sideways scrolling").toBeLessThanOrEqual(0);

    const tabs = page.getByRole("navigation", { name: "Main" });
    if (width < DESKTOP_MIN) await expect(tabs).toBeVisible();
    else await expect(tabs).toBeHidden();

    // WCAG 2.5.8: every visible control at least 24×24 CSS px (our own target is 44).
    const small = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("main a, main button, main input, header a, header button, nav a"))
        .filter((el) => {
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const inline = el.tagName === "A" && style.display === "inline" && !!el.closest("p");
          // Visually hidden inputs (sr-only radios) are operated through their visible <label>.
          const visuallyHidden = box.width <= 1 && box.height <= 1;
          return box.width > 0 && box.height > 0 && !inline && !visuallyHidden && (box.width < 24 || box.height < 24);
        })
        .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`),
    );
    expect(small, "tap targets under 24px").toEqual([]);

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const serious = axe.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`), "axe serious/critical").toEqual([]);

    // Kept on disk (test-results/) for review, and attached to the HTML report in CI.
    const file = testInfo.outputPath(`${testInfo.project.name}${path === "/" ? "_store" : path.replace(/[/?&=]/g, "_")}.png`);
    await page.screenshot({ path: file, fullPage: true });
    await testInfo.attach("screenshot", { path: file, contentType: "image/png" });
  });
}
