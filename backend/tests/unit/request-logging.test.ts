import express from "express";
import type { AddressInfo } from "node:net";
import { pino } from "pino";
import { afterEach, describe, expect, it } from "vitest";
import { requestLogger } from "../../src/bootstrap/http.js";
import { hideUrlSecrets } from "../../src/infra/logging/http-serializers.js";

let close: (() => void) | undefined;
afterEach(() => close?.());

/** Sends one real request through the logger and returns exactly what was written. */
async function logFor(path: string, headers: Record<string, string> = {}) {
  const lines: string[] = [];
  const app = express();
  app.use(requestLogger(pino({ level: "info" }, { write: (line: string) => void lines.push(line) })));
  const api = express.Router();
  api.use("/boom", (_req, res) => void res.status(500).json({}));
  api.use((_req, res) => void res.setHeader("set-cookie", "session=SECRET-cookie").json({ ok: true }));
  app.use("/api/v1", api);
  const server = app.listen(0);
  close = () => server.close();
  await new Promise((resolve) => server.once("listening", resolve));
  await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, { headers })).text();
  await new Promise((resolve) => setTimeout(resolve, 20));
  return lines.join("");
}

describe("requestLogger", () => {
  it("never writes credential headers, including ones it has not heard of", async () => {
    const log = await logFor("/api/v1/home?page=2", {
      authorization: "Bearer SECRET-auth",
      cookie: "a=SECRET-in",
      "x-vercel-oidc-token": "SECRET-oidc",
      "x-vercel-proxy-signature": "Bearer SECRET-signature",
      forwarded: "for=203.0.113.9;sig=SECRET-forwarded",
      "x-haat-proxy-secret": "SECRET-proxy",
      "x-some-future-token": "SECRET-future",
      "user-agent": "haat-test",
    });
    expect(log).not.toContain("SECRET");

    const entry = JSON.parse(log);
    expect(entry.req).toMatchObject({ method: "GET", url: "/api/v1/home?page=2", headers: { "user-agent": "haat-test" } });
    expect(entry.res.statusCode).toBe(200);
    expect(entry.responseTime).toEqual(expect.any(Number));
  });

  it("hides the rider's private token but keeps the rest of the path", async () => {
    const log = await logFor("/api/v1/rider-schedule/SECRET-rider-token/deliveries/42/delivered?date=2026-12-31");
    expect(log).not.toContain("SECRET-rider");
    expect(JSON.parse(log).req.url).toBe("/api/v1/rider-schedule/[redacted]/deliveries/42/delivered?date=2026-12-31");
  });

  it("hides the rider's token in the path the error handler logs", () => {
    expect(hideUrlSecrets("/api/v1/rider-schedule/SECRET")).toBe("/api/v1/rider-schedule/[redacted]");
  });

  it("still logs failures with their error", async () => {
    const entry = JSON.parse(await logFor("/api/v1/boom", { "x-vercel-oidc-token": "SECRET" }));
    expect(entry.res.statusCode).toBe(500);
    expect(entry.err.message).toContain("500");
  });

  it("does not log health checks", async () => {
    expect(await logFor("/api/v1/health")).toBe("");
  });
});
