import { expect, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { field, newShopper, setLocation, signUp } from "../support/helpers";

test.beforeEach(async ({ context, baseURL }) => {
  await setLocation(context, baseURL!);
});

async function freshShopper(page: Page) {
  const shopper = newShopper();
  await page.goto("/signup");
  await signUp(page, shopper);
  await expect(page).toHaveURL("/");
  return shopper;
}

/** Places a pay-at-the-shop pickup order from Sharma Dairy and returns its page URL. */
async function placePickupOrder(page: Page): Promise<string> {
  await page.goto("/product/eggs");
  await page.getByRole("group", { name: /Sold by/ }).locator("label").filter({ hasText: /Sharma Dairy/ }).click();
  await page.getByRole("button", { name: "Buy now" }).click();
  await page.getByRole("radio", { name: /Pickup at the shop/ }).check();
  await page.getByRole("radio", { name: /Pay at the shop/ }).check();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/order-success/);
  await page.getByRole("link", { name: "Track order" }).click();
  await expect(page).toHaveURL(/\/orders\/[A-Za-z0-9_-]+$/);
  return page.url();
}

test("message the shop about an order, and find the chat in Messages", async ({ page }) => {
  await freshShopper(page);
  await placePickupOrder(page);
  const orderNumber = (await page.getByRole("heading", { level: 1, name: /Order #/ }).textContent())?.replace("Order #", "").trim();

  await page.getByRole("region", { name: "Sold by" }).getByRole("button", { name: "Message shop" }).click();
  await expect(page).toHaveURL(/\/chat\/[A-Za-z0-9_-]+\?orderId=/);
  await expect(page.getByRole("heading", { level: 1, name: "Sharma Dairy" })).toBeVisible();
  await expect(page.getByText("Your messages are linked to this order")).toBeVisible();

  const box = field(page, "Message Sharma Dairy & Kirana");
  await box.fill("Is the pickup counter open after 8 pm?");
  await box.press("Enter");
  const log = page.getByRole("log", { name: "Messages with Sharma Dairy" });
  await expect(log.getByText("Is the pickup counter open after 8 pm?")).toBeVisible();
  // Placing the order already posted a system line about it, so the order link shows more than once.
  await expect(log.getByRole("link", { name: `Order #${orderNumber}` }).last()).toBeVisible();
  await expect(box).toHaveValue("");

  await page.goto("/chat");
  const conversation = page.getByTestId("conversation").filter({ hasText: "Sharma Dairy" });
  await expect(conversation).toContainText("Is the pickup counter open after 8 pm?");
  await conversation.click();
  await expect(page.getByRole("log", { name: "Messages with Sharma Dairy" }).getByText("Is the pickup counter open after 8 pm?")).toBeVisible();
});

test("report a problem with an order: raise, reply, close, and list", async ({ page }) => {
  await freshShopper(page);
  const orderUrl = await placePickupOrder(page);

  await page.getByRole("region", { name: "Sold by" }).getByRole("link", { name: "Report a problem" }).click();
  await expect(page).toHaveURL(/\/tickets\/new\?/);
  await expect(page.getByRole("radio", { name: /An order/ })).toBeChecked();
  const orderChoice = page.getByRole("group", { name: "Which order?" }).getByRole("radio");
  await expect(orderChoice.first()).toBeChecked();

  const send = page.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeDisabled();
  await field(page, "Subject").fill("One egg was cracked");
  await field(page, "Details").fill("The tray had one cracked egg. A replacement would be great.");
  await send.click();

  await expect(page).toHaveURL(/\/tickets\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "One egg was cracked" })).toBeVisible();
  await expect(page.getByText("handled by Sharma Dairy")).toBeVisible();
  const log = page.getByRole("log", { name: "Ticket messages" });
  await expect(log.getByText("The tray had one cracked egg.")).toBeVisible();

  await field(page, "Write a reply").fill("It is the brown eggs tray.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(log.getByText("It is the brown eggs tray.")).toBeVisible();

  await page.getByRole("button", { name: "Close ticket" }).click();
  await expect(page.getByText("This ticket is closed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Close ticket" })).toHaveCount(0);

  await page.goto("/tickets");
  const card = page.getByTestId("ticket-card").filter({ hasText: "One egg was cracked" });
  await expect(card).toContainText("Closed");
  await expect(card).toContainText("Sharma Dairy");
  await card.click();
  await page.getByRole("link", { name: /^(Order #|View the order)/ }).click();
  await expect(page).toHaveURL(orderUrl);
});

test("a ticket for GroLo support needs no order", async ({ page }) => {
  await freshShopper(page);
  await page.goto("/tickets");
  await expect(page.getByText("No tickets")).toBeVisible();
  await page.getByRole("link", { name: "New ticket" }).click();
  await page.getByRole("radio", { name: /My account/ }).check();
  await expect(page.getByRole("group", { name: "Which order?" })).toHaveCount(0);
  await field(page, "Subject").fill("Change my phone number");
  await field(page, "Details").fill("I have a new number and want to use it to sign in.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/tickets\/[A-Za-z0-9_-]+$/);
  await expect(page.getByText("handled by GroLo support")).toBeVisible();
});

test("support pages need a signed-in shopper", async ({ page }) => {
  for (const path of ["/chat", "/tickets", "/tickets/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/\//g, "\\/")}`));
  }
});

// Needs <ShopSupportActions> mounted on /shop/[slug] (the lead wires the shop page).
test("a guest messaging a shop signs in and lands in the chat", async ({ page }) => {
  const shopper = newShopper();
  await page.goto("/signup");
  await signUp(page, shopper);
  await expect(page).toHaveURL("/");
  // Signed out again, but the account exists to sign in with.
  await page.context().clearCookies();
  await setLocation(page.context(), new URL(page.url()).origin);

  await page.goto("/shop/sharma-dairy");
  await page.getByRole("button", { name: "Message shop" }).click();
  await expect(page).toHaveURL(/\/login\?next=.*intent%3Dchat/);
  await field(page, "Email or phone").fill(shopper.email);
  await field(page, "Password").fill(shopper.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/chat\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sharma Dairy" })).toBeVisible();
});
