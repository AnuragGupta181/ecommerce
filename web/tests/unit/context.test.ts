import { contextHeaders, shopperIp } from "@/lib/server/context";

describe("backend context headers", () => {
  afterEach(() => {
    delete process.env.WEB_PROXY_SECRET;
    delete process.env.VERCEL;
  });

  it("forwards the shopper's IP only when the shared secret is configured", () => {
    expect(contextHeaders({ ip: "203.0.113.9" })).toEqual({});
    process.env.WEB_PROXY_SECRET = "s".repeat(40);
    expect(contextHeaders({ ip: "203.0.113.9" })).toEqual({ "X-Haat-Proxy-Secret": "s".repeat(40), "X-Haat-Client-IP": "203.0.113.9" });
    expect(contextHeaders({})).toEqual({});
  });

  it("adds the token and location when given", () => {
    expect(contextHeaders({ token: "t", location: "13.0350,77.5970" })).toEqual({ Authorization: "Bearer t", "X-Location": "13.0350,77.5970" });
  });

  it("trusts Cloudflare's header off Vercel, whatever else the visitor sends", () => {
    const headers = new Headers({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1, 203.0.113.7", "x-vercel-forwarded-for": "2.2.2.2" });
    expect(shopperIp(headers)).toBe("203.0.113.7");
  });

  it("ignores a faked Cloudflare header on Vercel", () => {
    process.env.VERCEL = "1";
    expect(shopperIp(new Headers({ "cf-connecting-ip": "1.1.1.1", "x-vercel-forwarded-for": "198.51.100.4" }))).toBe("198.51.100.4");
  });

  it("reads the first hop of the edge's forwarded-for header", () => {
    process.env.VERCEL = "1";
    expect(shopperIp(new Headers({ "x-vercel-forwarded-for": "198.51.100.4, 10.0.0.2" }))).toBe("198.51.100.4");
    expect(shopperIp(new Headers({ "x-forwarded-for": "203.0.113.1" }))).toBe("203.0.113.1");
    expect(shopperIp(new Headers())).toBeUndefined();
  });
});
