import { expect, test as base, type Browser, type BrowserContext, type Page, type WorkerInfo } from "@playwright/test";
import { DEMO, logIn, newShopper, setLocation, signUp } from "./helpers";

type SavedSession = Awaited<ReturnType<BrowserContext["storageState"]>>;

type WorkerSessions = {
  /** The seeded demo shopper, signed in once per worker. */
  priyaState: SavedSession;
  /** A new shopper with one milk in the basket, signed up once per worker. For read-only tests. */
  basketShopperState: SavedSession;
};

const SIGN_IN_TIMEOUT = 60_000;

/** Signs in on a page of its own and returns the cookies. In memory only: every run resets the database. */
async function saveSession(browser: Browser, workerInfo: WorkerInfo, signIn: (page: Page) => Promise<void>): Promise<SavedSession> {
  const baseURL = workerInfo.project.use.baseURL!;
  const page = await browser.newPage({ baseURL, storageState: undefined });
  try {
    await setLocation(page.context(), baseURL);
    await signIn(page);
    return await page.context().storageState();
  } finally {
    await page.close();
  }
}

/**
 * `test` with sessions that are signed in once per worker and reused. Opt in per file or describe:
 *
 *   test.use({ storageState: ({ priyaState }, provide) => provide(priyaState) });
 *
 * Only for tests that neither sign out nor need an empty account. Every flow file imports this
 * `test`, even without a saved session: a different `test` is a different worker group, and
 * Playwright would then run the flow files in another order.
 */
export const test = base.extend<object, WorkerSessions>({
  priyaState: [
    async ({ browser }, provide, workerInfo) => {
      await provide(await saveSession(browser, workerInfo, (page) => logIn(page, DEMO.priya.email)));
    },
    { scope: "worker", timeout: SIGN_IN_TIMEOUT },
  ],
  basketShopperState: [
    async ({ browser }, provide, workerInfo) => {
      await provide(
        await saveSession(browser, workerInfo, async (page) => {
          await page.goto("/signup");
          await signUp(page, newShopper());
          await expect(page).toHaveURL("/");
          await addMilk(page);
        }),
      );
    },
    { scope: "worker", timeout: SIGN_IN_TIMEOUT },
  ],
});

async function addMilk(page: Page) {
  await page.goto("/product/milk");
  await page.getByRole("button", { name: "Add to basket", exact: true }).click();
  await expect(page.getByRole("button", { name: "Go to basket" })).toBeVisible();
}
