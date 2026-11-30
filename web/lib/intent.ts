/**
 * What a guest was doing when we asked them to sign in. It rides along in the `next` URL as
 * `?intent=…`, so after login the page they return to finishes the action for them
 * (the web version of the app's login sheet that "resumes" the tapped action).
 */
export type Intent =
  | { kind: "cart"; variantId: string; quantity: number; branchId?: string }
  | { kind: "wishlist"; productId: string }
  | { kind: "chat"; vendorId: string };

export const INTENT_PARAM = "intent";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function formatIntent(intent: Intent): string {
  if (intent.kind === "wishlist") return `wishlist:${intent.productId}`;
  if (intent.kind === "chat") return `chat:${intent.vendorId}`;
  return ["cart", intent.variantId, String(intent.quantity), intent.branchId].filter(Boolean).join(":");
}

/** Parses an intent from the URL. Anything unexpected is ignored rather than acted on. */
export function parseIntent(raw: string | null | undefined): Intent | null {
  if (!raw) return null;
  const [kind, ...parts] = raw.split(":");
  if (kind === "wishlist" && parts.length === 1 && ID.test(parts[0])) return { kind, productId: parts[0] };
  if (kind === "chat" && parts.length === 1 && ID.test(parts[0])) return { kind, vendorId: parts[0] };
  if (kind === "cart" && (parts.length === 2 || parts.length === 3)) {
    const [variantId, qty, branchId] = parts;
    const quantity = Number(qty);
    if (!ID.test(variantId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) return null;
    if (branchId !== undefined && !ID.test(branchId)) return null;
    return branchId ? { kind, variantId, quantity, branchId } : { kind, variantId, quantity };
  }
  return null;
}

/** `path` with the intent attached, ready to hand to login as `next`. */
export function withIntent(path: string, intent: Intent): string {
  const url = new URL(path, "http://store.local");
  url.searchParams.set(INTENT_PARAM, formatIntent(intent));
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `path` with the intent removed, once it has been carried out. */
export function withoutIntent(path: string): string {
  const url = new URL(path, "http://store.local");
  url.searchParams.delete(INTENT_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}
