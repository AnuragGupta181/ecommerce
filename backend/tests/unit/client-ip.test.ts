import { describe, expect, it } from "vitest";
import { PROXIED_CLIENT_IP_HEADER, PROXY_SECRET_HEADER, resolveClientIp } from "../../src/shared/http/client-ip.js";

const SECRET = "s".repeat(40);

describe("resolveClientIp", () => {
  it("uses the web store's forwarded IP only with the right secret", () => {
    const headers = { [PROXY_SECRET_HEADER]: SECRET, [PROXIED_CLIENT_IP_HEADER]: "203.0.113.9" };
    expect(resolveClientIp({ headers, ip: "10.0.0.1" }, { vercel: false, proxySecret: SECRET })).toBe("203.0.113.9");
  });

  it("ignores a forwarded IP with a wrong or missing secret", () => {
    const spoofed = { [PROXY_SECRET_HEADER]: "x".repeat(40), [PROXIED_CLIENT_IP_HEADER]: "203.0.113.9" };
    expect(resolveClientIp({ headers: spoofed, ip: "10.0.0.1" }, { vercel: false, proxySecret: SECRET })).toBe("10.0.0.1");
    const noSecret = { [PROXIED_CLIENT_IP_HEADER]: "203.0.113.9" };
    expect(resolveClientIp({ headers: noSecret, ip: "10.0.0.1" }, { vercel: false, proxySecret: SECRET })).toBe("10.0.0.1");
  });

  it("ignores the forwarded IP entirely when no secret is configured", () => {
    const headers = { [PROXY_SECRET_HEADER]: "", [PROXIED_CLIENT_IP_HEADER]: "203.0.113.9" };
    expect(resolveClientIp({ headers, ip: "10.0.0.1" }, { vercel: false })).toBe("10.0.0.1");
  });

  it("falls back to Vercel's edge header, then the socket IP", () => {
    expect(resolveClientIp({ headers: { "x-vercel-forwarded-for": "198.51.100.4, 10.0.0.2" }, ip: "10.0.0.1" }, { vercel: true })).toBe("198.51.100.4");
    expect(resolveClientIp({ headers: {}, ip: "10.0.0.1" }, { vercel: true })).toBe("10.0.0.1");
    expect(resolveClientIp({ headers: {} }, { vercel: false })).toBe("unknown");
  });
});
