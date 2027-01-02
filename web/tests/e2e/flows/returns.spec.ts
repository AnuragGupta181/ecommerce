import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { test } from "../support/fixtures";
import { DEMO, field, newShopper, setLocation, signUp } from "../support/helpers";

const API = "http://localhost:4100/api/v1";
/** 1x1 PNG: enough for the browser to shrink and the API to store. */
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

/** The shop's side runs through the API: this suite is about what the shopper sees. */
async function shopApi(request: APIRequestContext) {
  const login = await request.post(`${API}/auth/login`, { data: { identifier: DEMO.vendor.email, password: DEMO.password } });
  const headers = { Authorization: `Bearer ${(await login.json()).data.accessToken}` };
  const call = async (method: "get" | "post" | "patch", path: string, data?: object) => {
    const res = await request[method](`${API}/vendor${path}`, { headers, data });
    expect(res.ok(), `${method} ${path}: ${await res.text()}`).toBe(true);
    return (await res.json()).data;
  };
  return {
    call,
    async deliver(orderId: string) {
      const [rider] = await call("get", "/riders?active=true");
      await call("patch", `/orders/${orderId}/status`, { status: "CONFIRMED" });
      await call("patch", `/orders/${orderId}/assign-rider`, { riderId: rider.id });
      for (const status of ["OUT_FOR_DELIVERY", "DELIVERED"]) await call("patch", `/orders/${orderId}/status`, { status });
    },
  };
}

async function orderMilk(page: Page) {
  await page.goto("/product/milk");
  await expect(page.getByText(/No returns, except damaged, expired or wrong items within 24 hours/)).toBeVisible();
  await page.getByRole("group", { name: /Sold by/ }).locator("label").filter({ hasText: /Sharma Dairy/ }).click();
  await page.getByRole("button", { name: "Buy now" }).click();
  await page.getByRole("link", { name: "Add a delivery address" }).click();
  await field(page, "House no., building, street").fill("12 Bazaar Street");
  await field(page, "City").fill("Bengaluru");
  await field(page, "State").fill("Karnataka");
  await field(page, "Pincode").fill("560024");
  await page.getByRole("checkbox", { name: "Use this approximate pin" }).check();
  await page.getByRole("button", { name: "Save address" }).click();
  await page.getByRole("radio", { name: /Cash on delivery/ }).check();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/order-success\?/);
  return new URL(page.url()).searchParams.get("id")!;
}

test("a damaged item goes back: photo, code, cancel, ask again, money back", async ({ page, context, baseURL, request }) => {
  await setLocation(context, baseURL!);
  await page.goto("/signup");
  await signUp(page, newShopper());
  await expect(page).toHaveURL("/");
  const orderId = await orderMilk(page);
  const shop = await shopApi(request);
  await shop.deliver(orderId);

  const ask = async () => {
    await page.getByRole("button", { name: "Return items" }).click();
    const dialog = page.getByRole("dialog", { name: "Return items" });
    // Milk has no change-of-mind returns, and a damaged pack needs a photo.
    await expect(dialog.getByRole("radio", { name: /Changed my mind/ })).toBeDisabled();
    await dialog.getByRole("radio", { name: "Damaged or faulty" }).check();
    await dialog.getByRole("radio", { name: "My money back" }).check();
    await expect(dialog.getByRole("button", { name: "Request return" })).toBeDisabled();
    await dialog.getByLabel("Photo of the item").setInputFiles({ name: "leak.png", mimeType: "image/png", buffer: PHOTO });
    await dialog.getByRole("button", { name: "Request return" }).click();
    await expect(dialog).toBeHidden();
  };
  const open = page.getByRole("region", { name: "Bring it to the shop" });

  await page.goto(`/orders/${orderId}`);
  await ask();
  await expect(open.getByLabel(/Return code/)).toHaveText(/^\d{6}$/);
  await expect(open.getByRole("link", { name: /Directions to Sharma Dairy/ })).toBeVisible();

  await open.getByRole("button", { name: "Cancel return" }).click();
  await page.getByRole("dialog", { name: "Cancel this return?" }).getByRole("button", { name: "Cancel return" }).click();
  await expect(page.getByRole("region", { name: "Return cancelled" })).toBeVisible();

  await ask();
  const code = await open.getByLabel(/Return code/).innerText();
  const { returnId } = await shop.call("get", `/returns/lookup?q=${code}`);
  const paid = await shop.call("post", `/returns/${returnId}/accept`, { outcome: "REFUND", refundMode: "CASH" });
  expect(paid.status).toBe("REFUNDED");

  await page.reload();
  await expect(page.getByRole("region", { name: "Money given back" })).toContainText("in cash");
  await expect(page.getByRole("button", { name: "Return items" })).toHaveCount(0);
});
