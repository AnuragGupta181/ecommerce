import { turnstileConfig, verifyTurnstile } from "@/lib/server/turnstile";

const config = turnstileConfig({ TURNSTILE_SECRET_KEY: "secret", TURNSTILE_HOSTNAMES: "store.example, localhost" });

function siteverify(body: unknown, ok = true) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));
}

describe("Turnstile check", () => {
  it("is off without a secret, so local dev and e2e keep working", async () => {
    const fetchImpl = siteverify({ success: false });
    await expect(verifyTurnstile(undefined, "login", undefined, turnstileConfig({}), fetchImpl)).resolves.toBe(true);
    await expect(verifyTurnstile(undefined, "login", undefined, turnstileConfig({ TURNSTILE_SECRET_KEY: " " }), fetchImpl)).resolves.toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("passes a valid token for the right action and host, sending the shopper's IP", async () => {
    const fetchImpl = siteverify({ success: true, action: "login", hostname: "store.example" });
    await expect(verifyTurnstile("token", "login", "203.0.113.9", config, fetchImpl)).resolves.toBe(true);
    const body = fetchImpl.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(Object.fromEntries(body)).toEqual({ secret: "secret", response: "token", remoteip: "203.0.113.9" });
  });

  it("refuses a missing, empty or oversized token without calling Cloudflare", async () => {
    const fetchImpl = siteverify({ success: true, action: "login", hostname: "store.example" });
    for (const token of [null, "", 42, "x".repeat(2049)]) {
      await expect(verifyTurnstile(token, "login", undefined, config, fetchImpl)).resolves.toBe(false);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses a token made for another form or another site", async () => {
    await expect(verifyTurnstile("t", "signup", undefined, config, siteverify({ success: true, action: "login", hostname: "store.example" }))).resolves.toBe(false);
    await expect(verifyTurnstile("t", "login", undefined, config, siteverify({ success: true, action: "login", hostname: "evil.example" }))).resolves.toBe(false);
    await expect(verifyTurnstile("t", "login", undefined, config, siteverify({ success: false, action: "login", hostname: "store.example" }))).resolves.toBe(false);
  });

  it("fails closed when Cloudflare errors or no host is allowed", async () => {
    await expect(verifyTurnstile("t", "login", undefined, config, siteverify({}, false))).resolves.toBe(false);
    const down = vi.fn<typeof fetch>(async () => {
      throw new Error("network");
    });
    await expect(verifyTurnstile("t", "login", undefined, config, down)).resolves.toBe(false);
    const noHosts = turnstileConfig({ TURNSTILE_SECRET_KEY: "secret" });
    await expect(verifyTurnstile("t", "login", undefined, noHosts, siteverify({ success: true, action: "login", hostname: "store.example" }))).resolves.toBe(false);
  });
});
