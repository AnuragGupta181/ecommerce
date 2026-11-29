import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";

/** Below Tailwind's `lg` (1024px) the app-style bottom tabs carry navigation. */
const DESKTOP_MIN = 1024;

/**
 * The layout contract every page meets at every size: no sideways scroll, the right navigation,
 * tap targets of at least 24px, no serious axe (WCAG 2.2 AA) issues, plus a full-page screenshot.
 */
export async function checkLayout(page: Page, testInfo: TestInfo, path: string) {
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
}
