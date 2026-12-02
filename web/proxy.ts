import { NextResponse, type NextRequest } from "next/server";
import { isAuthPage, loginUrl, needsLogin, safeNext } from "@/lib/auth/routes";
import { ACCESS_COOKIE, REFRESH_COOKIE, clearSession, isShopperToken, refreshSession, writeSession } from "@/lib/auth/session";
import { legacyCategoryTarget } from "@/lib/listing";
import { shopperIp } from "@/lib/server/context";

/**
 * Runs before every page: keeps the access token fresh before rendering starts, sends guests
 * on protected pages to login (with a way back), and keeps signed-in shoppers off the login page.
 * Old category listings move permanently to their clean URL first, so search engines and shared
 * links carry over.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/products") {
    const target = legacyCategoryTarget(request.nextUrl.searchParams);
    if (target) return NextResponse.redirect(new URL(target, request.url), 308);
  }
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;

  if (isShopperToken(access)) return isAuthPage(pathname) && pathname !== "/forgot-password" ? toNext(request) : NextResponse.next();
  if (!refresh) return guestResponse(request);

  const outcome = await refreshSession(refresh, shopperIp(request.headers));
  // Backend unreachable: render the page (it shows its own error state) instead of logging out.
  if (outcome.kind === "unavailable") return NextResponse.next();
  if (outcome.kind === "invalid") {
    const response = guestResponse(request);
    clearSession(response.cookies);
    return response;
  }

  if (isAuthPage(pathname) && pathname !== "/forgot-password") {
    const redirect = toNext(request);
    writeSession(redirect.cookies, outcome.session);
    return redirect;
  }
  // Forward the new tokens to this render as well as to the browser.
  request.cookies.set(ACCESS_COOKIE, outcome.session.accessToken);
  request.cookies.set(REFRESH_COOKIE, outcome.session.refreshToken);
  const response = NextResponse.next({ request: { headers: request.headers } });
  writeSession(response.cookies, outcome.session);
  return response;
}

function guestResponse(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  return needsLogin(pathname) ? NextResponse.redirect(new URL(loginUrl(pathname + search), request.url)) : NextResponse.next();
}

function toNext(request: NextRequest) {
  return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url));
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icon|apple-icon|robots.txt|sitemap.xml|manifest.webmanifest|opengraph-image|.*\\.(?:png|jpg|jpeg|svg|webp|avif|ico|woff2?)$).*)"],
};
