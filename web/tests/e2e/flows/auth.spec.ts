import { expect } from "@playwright/test";
import { test } from "../support/fixtures";
import { DEMO, emailedCode, field, fillSignup, latestEmailText, logIn, newShopper, pageAlert, setLocation, signUp } from "../support/helpers";

test.describe("store-first browsing", () => {
  test("a guest lands straight on the market, with real products on the shelves", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Today's market" })).toBeVisible();
    await expect(page.getByTestId("product-crate").first()).toBeVisible();
    await expect(page.getByTestId("account-link")).toHaveText(/Sign in/);
  });

  test("guests are sent to login from their account pages, and come back after", async ({ page }) => {
    for (const path of ["/cart", "/checkout", "/orders", "/account", "/wishlist"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
    }
  });
});

test.describe("sign in to buy", () => {
  test("adding to the basket as a guest goes through signup and the item is waiting after", async ({ page, context, baseURL }) => {
    await setLocation(context, baseURL!);
    await page.goto("/");
    const addButton = page.getByRole("button", { name: /^Add to basket/ }).first();
    await expect(addButton).toBeVisible();
    await addButton.click();

    await expect(page).toHaveURL(/\/login\?next=.*intent%3Dcart/);
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/signup\?next=.*intent/);

    const shopper = newShopper();
    await signUp(page, shopper);

    await expect(page).toHaveURL((url) => url.pathname === "/" && !url.searchParams.has("intent"));
    await expect(page.getByText(/is in your basket/)).toBeVisible();
    await expect(page.getByTestId("basket-link")).toHaveAccessibleName("Basket 1 item");
    await expect(page.getByTestId("account-link")).toHaveText(`Hi, ${shopper.name.split(" ")[0]}`);
  });

  test("a demo shopper signs in and is greeted by name", async ({ page }) => {
    await logIn(page, DEMO.priya.email);
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("account-link")).toHaveText("Hi, Priya");
  });

  test("a signed-in shopper visiting /login goes back to the market", async ({ page }) => {
    await logIn(page, DEMO.priya.email);
    await page.goto("/login");
    await expect(page).toHaveURL("/");
  });

  test("a wrong password shows the backend's message and keeps the email typed", async ({ page }) => {
    await page.goto("/login");
    await field(page, "Email or phone").fill(DEMO.priya.email);
    await field(page, "Password").fill("not-the-password1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(pageAlert(page)).toBeVisible();
    await expect(field(page, "Email or phone")).toHaveValue(DEMO.priya.email);
    await expect(page).toHaveURL(/\/login/);
  });

  test("shop and admin accounts are pointed to the portal instead", async ({ page }) => {
    for (const email of [DEMO.vendor.email, DEMO.admin.email]) {
      await page.goto("/login");
      await field(page, "Email or phone").fill(email);
      await field(page, "Password").fill(DEMO.password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(pageAlert(page)).toContainText("GroLo portal");
      // The header is hidden on the auth pages, so being still on /login is the proof nobody signed in.
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("signup shows server validation next to the field", async ({ page }) => {
    await page.goto("/signup");
    const shopper = newShopper();
    // Bypass the browser's own checks to prove the server's message lands on the right field.
    await page.getByRole("main").locator("form").filter({ visible: true }).evaluate((form) => form.setAttribute("novalidate", ""));
    await fillSignup(page, { ...shopper, phone: "12345" });
    await expect(page.locator("#phone-error")).toHaveText("Enter a valid 10-digit phone number");
    await expect(field(page, "Full name")).toHaveValue(shopper.name);
  });

  test("signup needs the emailed code: a wrong one is refused, the right one opens the account", async ({ page }) => {
    const shopper = newShopper();
    await page.goto("/signup");
    await fillSignup(page, shopper);
    await expect(page.getByRole("main").getByRole("status")).toContainText(shopper.email);

    const code = await emailedCode(shopper.email);
    await field(page, "6-digit code").fill(code === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator("#otp-error")).toContainText("Wrong or expired code");

    // Going back keeps what was typed, apart from the password.
    await page.getByRole("button", { name: "Change my details" }).click();
    await expect(field(page, "Email")).toHaveValue(shopper.email);
    await field(page, "Password").fill(shopper.password);
    await page.getByRole("button", { name: "Continue" }).click();

    // Asked again within a minute, so the first code is still the one to use.
    await field(page, "6-digit code").fill(code);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL("/");
    expect(await latestEmailText(shopper.email, { subject: "Welcome" })).toContain("Your account is ready");
  });
});

test("the browser checks the phone number before sending the form", async ({ page }) => {
  await page.goto("/signup");
  const phone = field(page, "Phone");
  await phone.fill("12345");
  expect(await phone.evaluate((input: HTMLInputElement) => input.validity.patternMismatch)).toBe(true);
  await phone.fill("+91 9876543210");
  expect(await phone.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(true);
});

test("forgot password: the emailed code resets it, and the new password works", async ({ page }) => {
  const shopper = newShopper();
  await page.goto("/signup");
  await signUp(page, shopper);
  await expect(page).toHaveURL("/");
  await page.context().clearCookies();

  await page.goto("/forgot-password");
  await field(page, "Email").fill(shopper.email);
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("6-digit code");

  // The sign-up code email is older; wait for the reset one.
  let otp = "";
  await expect(async () => {
    const mail = await latestEmailText(shopper.email, { subject: "code" });
    expect(mail).toContain("Reset your password");
    otp = /\b(\d{6})\b/.exec(mail)![1]!;
  }).toPass();

  await field(page, "6-digit code").fill(otp);
  await field(page, "New password").fill("Market2026");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page).toHaveURL(/\/login\?reset=1/);
  await expect(page.getByRole("main").getByRole("status")).toContainText("Password updated");

  await logIn(page, shopper.email, "Market2026");
  await expect(page.getByTestId("account-link")).toHaveText(/^Hi, Test$/);
});

test.describe("api pass-through guards", () => {
  test("writes without our header are refused, and only shopper endpoints are reachable", async ({ request }) => {
    expect((await request.post("/api/cart/items", { data: { variantId: "x", quantity: 1 } })).status()).toBe(403);
    expect((await request.get("/api/admin/orders")).status()).toBe(404);
    expect((await request.get("/api/vendor/listings")).status()).toBe(404);
    expect((await request.post("/api/auth/login", { headers: { "x-haat-web": "1" }, data: {} })).status()).toBe(404);
    const settings = await request.get("/api/settings");
    expect(settings.status()).toBe(200);
    expect(await settings.json()).toHaveProperty("data.storeName");
  });

  test("tokens never reach the browser", async ({ page, context }) => {
    await logIn(page, DEMO.priya.email);
    const cookies = await context.cookies();
    for (const name of ["haat_web_at", "haat_web_rt"]) {
      expect(cookies.find((cookie) => cookie.name === name)?.httpOnly, `${name} must be httpOnly`).toBe(true);
    }
    const visible = await page.evaluate(() => document.cookie);
    expect(visible).not.toContain("haat_web_at");
    expect(visible).not.toContain("haat_web_rt");
  });
});

test("a shopper outside the served areas is told so and offered the nearest one", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 26.4499, longitude: 80.3319, accuracy: 20 });
  await page.goto("/");
  await page.getByRole("button", { name: /Choose your area|Delivering to/ }).click();
  const dialog = page.getByRole("dialog", { name: "Where should we deliver?" });
  await dialog.getByRole("button", { name: "Use my current location" }).click();
  await expect(dialog.getByRole("alert")).toContainText("We do not deliver to your location");
  const nearest = dialog.getByRole("listitem").first();
  await expect(nearest).toContainText("Hamirpur");
  await nearest.getByRole("button").click();
  await expect(page.getByRole("button", { name: /Delivering to\s*Hamirpur 210301/ })).toBeVisible();
});

test("choosing an area re-prices the market for it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Choose your area|Delivering to/ }).click();
  const dialog = page.getByRole("dialog", { name: "Where should we deliver?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /Rath/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /Delivering to\s*Rath/ })).toBeVisible();

  // The seeded shops are in Bengaluru, so their coordinates bring the stalls back.
  await page.getByRole("button", { name: /Delivering to\s*Rath/ }).click();
  await dialog.getByLabel("Pincode or coordinates").fill("13.035, 77.597");
  await dialog.getByRole("button", { name: "Set", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Stalls near you" })).toBeVisible();
});
