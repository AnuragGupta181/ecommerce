import { afterAll, describe, expect, it } from "vitest";
import { sha256 } from "../../src/shared/utils/crypto.js";
import { prisma } from "../../src/infra/db/prisma.js";
import { flushNotifications } from "../../src/integrations/notify/index.js";
import { clearRevoked, markRevoked } from "../../src/infra/cache/revocation.js";
import { LOGIN_MAX_FAILURES } from "../../src/modules/auth/login-lockout.js";
import { api, createUserSession, knownSignupCode, TEST_PASSWORD, unique } from "../helpers.js";

afterAll(() => prisma.$disconnect());

describe("auth", () => {
  const email = `${unique("signup")}@test.local`;
  const password = "Secret123";

  it("registers a customer with the emailed code and returns a session", async () => {
    const input = await knownSignupCode({ name: "Asha", email, phone: "9876500001", password });
    const wrong = await api().post("/api/v1/auth/register").send({ ...input, otp: "000000" });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.details[0].path).toBe("otp");

    const res = await api().post("/api/v1/auth/register").send(input);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ email, phone: "+919876500001", role: "CUSTOMER", coinBalance: 0 });
    expect(res.body.data.accessToken).toBeTypeOf("string");
    expect(res.body.data.user).not.toHaveProperty("passwordHash");

    await flushNotifications();
    const logs = await prisma.notificationLog.findMany({ where: { recipient: email } });
    expect(logs.map((log) => log.template).sort()).toEqual(["signup_code", "welcome"]);
    // The subject carries the code as well, so neither may reach the log.
    expect(logs.find((log) => log.template === "signup_code")).toMatchObject({ subject: "[redacted]", body: "[redacted]" });
  });

  it("refuses sign-up without a code, after five wrong tries, and when a code is used twice", async () => {
    const details = { name: "Ravi", email: `${unique("otp")}@test.local`, phone: "9876500011", password };
    expect((await api().post("/api/v1/auth/register").send(details)).status).toBe(422);
    expect((await api().post("/api/v1/auth/register").send({ ...details, otp: "123456" })).status).toBe(422);

    const input = await knownSignupCode(details);
    for (let i = 0; i < 5; i += 1) await api().post("/api/v1/auth/register").send({ ...input, otp: "000000" }).expect(422);
    await api().post("/api/v1/auth/register").send(input).expect(422);
    expect(await prisma.user.count({ where: { email: details.email } })).toBe(0);

    const other = { ...details, email: `${unique("otp")}@test.local` };
    const twice = await knownSignupCode(other);
    const both = await Promise.all([api().post("/api/v1/auth/register").send(twice), api().post("/api/v1/auth/register").send(twice)]);
    expect(both.map((res) => res.status).sort()[0]).toBe(201);
    expect(both.filter((res) => res.status === 201)).toHaveLength(1);
  });

  it("checks the details before emailing a code, and sends at most one a minute", async () => {
    const details = { name: "Meera", email: `${unique("otp")}@test.local`, phone: "9876500021", password };
    await api().post("/api/v1/auth/register/code").send({ ...details, password: "short" }).expect(422);
    await api().post("/api/v1/auth/register/code").send({ ...details, email }).expect(409);
    expect(await prisma.emailVerification.count({ where: { email: details.email } })).toBe(0);
    await api().post("/api/v1/auth/register/code").send(details).expect(200);
    await api().post("/api/v1/auth/register/code").send(details).expect(200);
    expect(await prisma.emailVerification.count({ where: { email: details.email } })).toBe(1);
  });

  it("rejects duplicate email and invalid input", async () => {
    const dup = await api().post("/api/v1/auth/register").send({ name: "Asha", email, phone: "9876500002", password, otp: "123456" });
    expect(dup.status).toBe(409);

    const invalid = await api().post("/api/v1/auth/register").send({ name: "A", email: "nope", password: "short" });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("logs in with email or phone and rejects bad passwords", async () => {
    expect((await api().post("/api/v1/auth/login").send({ identifier: email, password })).status).toBe(200);
    expect((await api().post("/api/v1/auth/login").send({ identifier: "98765 00001", password })).status).toBe(200);
    const bad = await api().post("/api/v1/auth/login").send({ identifier: email, password: "wrong" });
    expect(bad.status).toBe(401);
  });

  it("rotates refresh tokens and revokes all sessions on reuse", async () => {
    const session = await createUserSession();
    const first = await api().post("/api/v1/auth/refresh").send({ refreshToken: session.refreshToken });
    expect(first.status).toBe(200);

    // Move the rotation outside the grace window so the reuse looks like theft.
    await prisma.refreshToken.update({
      where: { tokenHash: sha256(session.refreshToken) },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });
    const reuse = await api().post("/api/v1/auth/refresh").send({ refreshToken: session.refreshToken });
    expect(reuse.status).toBe(401);

    // The token issued by the first rotation is now revoked as well.
    const afterReuse = await api().post("/api/v1/auth/refresh").send({ refreshToken: first.body.data.refreshToken });
    expect(afterReuse.status).toBe(401);
  });

  it("tolerates a racing refresh right after rotation but not after logout", async () => {
    const session = await createUserSession();
    const [a, b] = await Promise.all([
      api().post("/api/v1/auth/refresh").send({ refreshToken: session.refreshToken }),
      api().post("/api/v1/auth/refresh").send({ refreshToken: session.refreshToken }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.data.refreshToken).not.toBe(b.body.data.refreshToken);

    const loggedOut = await createUserSession();
    expect((await api().post("/api/v1/auth/logout").send({ refreshToken: loggedOut.refreshToken })).status).toBe(204);
    const afterLogout = await api().post("/api/v1/auth/refresh").send({ refreshToken: loggedOut.refreshToken });
    expect(afterLogout.status).toBe(401);
  });

  it("protects /me and blocks admin routes for customers", async () => {
    expect((await api().get("/api/v1/auth/me")).status).toBe(401);
    const session = await createUserSession();
    const me = await api().get("/api/v1/auth/me").set(session.auth);
    expect(me.status).toBe(200);
    expect((await api().get("/api/v1/admin/settings").set(session.auth)).status).toBe(403);
  });

  it("resets the password with an emailed OTP", async () => {
    const session = await createUserSession();
    await api().post("/api/v1/auth/password/forgot").send({ email: session.user.email }).expect(200);
    await flushNotifications();

    // Replace the stored OTP hash with a known code; the real code only exists in the email.
    const reset = await prisma.passwordReset.findFirstOrThrow({ where: { userId: session.user.id } });
    await prisma.passwordReset.update({ where: { id: reset.id }, data: { otpHash: sha256("123456") } });

    const wrong = await api()
      .post("/api/v1/auth/password/reset")
      .send({ email: session.user.email, otp: "000000", password: "NewPass123" });
    expect(wrong.status).toBe(400);

    await api()
      .post("/api/v1/auth/password/reset")
      .send({ email: session.user.email, otp: "123456", password: "NewPass123" })
      .expect(200);

    const login = await api().post("/api/v1/auth/login").send({ identifier: session.user.email, password: "NewPass123" });
    expect(login.status).toBe(200);

    const log = await prisma.notificationLog.findFirst({ where: { template: "password_reset", recipient: session.user.email } });
    expect(log?.body).toBe("[redacted]");
  });

  it("sends at most one reset code a minute, without revealing it", async () => {
    const session = await createUserSession();
    await api().post("/api/v1/auth/password/forgot").send({ email: session.user.email }).expect(200);
    await api().post("/api/v1/auth/password/forgot").send({ email: session.user.email }).expect(200);
    expect(await prisma.passwordReset.count({ where: { userId: session.user.id } })).toBe(1);
  });

  it("refuses a removed admin's still-valid token at once", async () => {
    const admin = await createUserSession("ADMIN");
    await api().get("/api/v1/admin/dashboard?days=7").set(admin.auth).expect(200);
    await markRevoked(admin.user.id);
    await api().get("/api/v1/admin/dashboard?days=7").set(admin.auth).expect(401);
    await clearRevoked(admin.user.id);
    await api().get("/api/v1/admin/dashboard?days=7").set(admin.auth).expect(200);
  });

  it("locks an account after repeated wrong passwords, even with the right one", async () => {
    const session = await createUserSession();
    for (let i = 0; i < LOGIN_MAX_FAILURES; i += 1) {
      await api().post("/api/v1/auth/login").send({ identifier: session.user.email, password: "wrong" }).expect(401);
    }
    const locked = await api()
      .post("/api/v1/auth/login")
      .send({ identifier: session.user.email.toUpperCase(), password: TEST_PASSWORD });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe("RATE_LIMITED");
  });
});
