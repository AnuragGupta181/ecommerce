import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, clearSession, isShopperToken, profileFromUpdate, refreshSession, writeProfile, writeSession } from "@/lib/auth/session";
import { LOCATION_COOKIE, locationHeaderFromCookie } from "@/lib/location";
import { buildUrl, contextHeaders, shopperIp } from "@/lib/server/backend";
import { BOT_CHECK_HEADER, FORWARDED_REQUEST_HEADERS, FORWARDED_RESPONSE_HEADERS, forwardablePath, isTrustedWrite, needsBotCheck } from "@/lib/server/forward-rules";
import { BOT_CHECK_FAILED, verifyTurnstile } from "@/lib/server/turnstile";
import type { Session } from "@/lib/types";

/**
 * Same-origin pass-through for client components: attaches the httpOnly session and location,
 * rotates an expired access token once, and returns the backend's envelope unchanged.
 */

function failure(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

type TokenState = { token?: string; refreshed?: Session; signedOut: boolean };

async function currentToken(request: NextRequest): Promise<TokenState> {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  if (isShopperToken(access)) return { token: access, signedOut: false };
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refresh) return { signedOut: false };
  const outcome = await refreshSession(refresh, shopperIp(request.headers));
  if (outcome.kind === "ok") return { token: outcome.session.accessToken, refreshed: outcome.session, signedOut: false };
  // Backend unreachable: send the call as a guest rather than logging the shopper out.
  return { signedOut: outcome.kind === "invalid" };
}

async function handle(request: NextRequest, ctx: RouteContext<"/api/[...path]">) {
  const { path } = await ctx.params;
  const target = forwardablePath(path);
  if (!target) return failure(404, "NOT_FOUND", "Not found");
  if (!isTrustedWrite(request.method, request.headers, request.nextUrl.origin)) return failure(403, "FORBIDDEN", "Request blocked");
  if (needsBotCheck(request.method, target) && !(await verifyTurnstile(request.headers.get(BOT_CHECK_HEADER), "checkout", shopperIp(request.headers)))) {
    return failure(403, "BOT_CHECK_FAILED", BOT_CHECK_FAILED);
  }

  let state = await currentToken(request);
  const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();
  const passHeaders: Record<string, string> = {};
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) passHeaders[name] = value;
  }

  const send = (token: string | undefined) =>
    fetch(buildUrl(target, request.nextUrl.searchParams), {
      method: request.method,
      cache: "no-store",
      body,
      headers: {
        ...passHeaders,
        ...contextHeaders({
          token,
          location: locationHeaderFromCookie(request.cookies.get(LOCATION_COOKIE)?.value),
          ip: shopperIp(request.headers),
        }),
      },
    });

  let upstream: Response;
  try {
    upstream = await send(state.token);
    // A token the backend has revoked (password change, logout elsewhere): rotate once and retry.
    if (upstream.status === 401 && state.token && !state.refreshed) {
      const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
      const outcome = refresh ? await refreshSession(refresh, shopperIp(request.headers)) : { kind: "invalid" as const };
      if (outcome.kind === "ok") {
        state = { token: outcome.session.accessToken, refreshed: outcome.session, signedOut: false };
        upstream = await send(state.token);
      } else if (outcome.kind === "invalid") {
        state = { signedOut: true };
      }
    }
  } catch {
    return failure(502, "NETWORK_ERROR", "We can't reach the market right now. Please try again.");
  }

  // A profile save is buffered (it is tiny) so the header's name cookie can follow it.
  const profileSave = request.method === "PATCH" && target === "/profile" ? await upstream.text() : null;
  const response = new NextResponse(upstream.status === 204 ? null : (profileSave ?? upstream.body), { status: upstream.status });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) response.headers.set(name, value);
  }
  if (state.refreshed) writeSession(response.cookies, state.refreshed);
  else if (state.signedOut) clearSession(response.cookies);
  // After writeSession: a refresh before the save would otherwise put the old name back.
  const renamed = profileSave === null ? null : profileFromUpdate(request.method, target, upstream.status, profileSave);
  if (renamed && !state.signedOut) writeProfile(response.cookies, renamed);
  return response;
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
