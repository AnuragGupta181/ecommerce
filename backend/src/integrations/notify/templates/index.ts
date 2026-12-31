import * as account from "./account.js";
import * as memberships from "./memberships.js";
import * as orders from "./orders.js";
import * as payments from "./payments.js";
import * as shops from "./shops.js";
import * as subscriptions from "./subscriptions.js";
import * as support from "./support.js";

/** Every email the platform sends, by topic. `pnpm email:preview` renders them all. */
export const emails = { account, orders, payments, shops, subscriptions, memberships, support };

export { renderEmail, renderText } from "./render.js";
export type { Brand, EmailContent, NotifyOrder, NotifyRider, Rendered, ShippingAddress } from "./types.js";
