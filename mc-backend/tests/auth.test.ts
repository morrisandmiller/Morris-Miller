import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { hashOtp } from "../src/lib/crypto";
import { env } from "../src/lib/env";
import { prisma } from "../src/lib/prisma";

const app = createApp();

describe("Auth, Refresh Rotation, and OTP", () => {
  const uniqueSuffix = Date.now().toString(36);
  const testEmail = `auth-test-${uniqueSuffix}@example.com`;
  const testMobile = `9${String(Math.floor(100000000 + Math.random() * 899999999))}`;
  const createdUserIds: string[] = [];

  afterAll(async () => {
    await prisma.otpChallenge.deleteMany({
      where: { identifier: { in: [testEmail, testMobile, `otp-${uniqueSuffix}@example.com`] } }
    });
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it("signs up, rejects duplicate email/mobile, logs in, and rotates refresh cookie", async () => {
    const signupRes = await request(app).post("/api/auth/signup").send({
      name: "Test Rider",
      email: testEmail,
      mobile: testMobile,
      password: "Password1"
    });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.user.email).toBe(testEmail);
    expect(signupRes.body.accessToken).toBeTruthy();
    createdUserIds.push(signupRes.body.user.id);

    const cookies = signupRes.headers["set-cookie"] as unknown as string[];
    expect(cookies.some((c) => c.startsWith("mc_refresh_token=") && c.includes("HttpOnly"))).toBe(
      true
    );

    // Duplicate email rejected
    const dupRes = await request(app).post("/api/auth/signup").send({
      name: "Dup Rider",
      email: testEmail,
      mobile: `9${String(Math.floor(100000000 + Math.random() * 899999999))}`,
      password: "Password1"
    });
    expect(dupRes.status).toBe(409);

    // Bad password rejected
    const badLogin = await request(app).post("/api/auth/login").send({
      identifier: testEmail,
      password: "WrongPassword1"
    });
    expect(badLogin.status).toBe(401);

    // Login succeeds
    const loginRes = await request(app).post("/api/auth/login").send({
      identifier: `+91 ${testMobile}`,
      password: "Password1"
    });
    expect(loginRes.status).toBe(200);
    const cookie1 = loginRes.headers["set-cookie"] as unknown as string[];

    // Refresh rotates cookie
    const refresh1 = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookie1);
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.accessToken).toBeTruthy();
    const cookie2 = refresh1.headers["set-cookie"] as unknown as string[];

    // Reusing old cookie1 fails and revokes user's sessions
    const reuseRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookie1);
    expect(reuseRes.status).toBe(401);

    // Even cookie2 is now revoked due to reuse detection
    const afterReuse = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookie2);
    expect(afterReuse.status).toBe(401);
  });

  it("enforces hashed OTP, attempt limits, expiry, and single-use consumption", async () => {
    const otpEmail = `otp-${uniqueSuffix}@example.com`;
    const reqRes = await request(app)
      .post("/api/auth/otp/request")
      .send({ identifier: otpEmail });
    expect(reqRes.status).toBe(200);

    const challenge = await prisma.otpChallenge.findFirstOrThrow({
      where: { identifier: otpEmail, consumedAt: null },
      orderBy: { createdAt: "desc" }
    });
    expect(challenge.codeHash).not.toMatch(/^\d{6}$/);

    // Random 6 digits must NOT log in
    const wrongVerify = await request(app).post("/api/auth/otp/verify").send({
      identifier: otpEmail,
      code: "000000"
    });
    expect(wrongVerify.status).toBe(401);

    // Replace with known hashed OTP and test expiry
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: {
        codeHash: hashOtp(otpEmail, "654321"),
        expiresAt: new Date(Date.now() - 1000)
      }
    });
    const expiredRes = await request(app).post("/api/auth/otp/verify").send({
      identifier: otpEmail,
      code: "654321"
    });
    expect(expiredRes.status).toBe(400);

    // Set valid 5-minute expiry and test 5-attempt lockout
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: {
        attempts: 0,
        expiresAt: new Date(Date.now() + 5 * 60_000)
      }
    });
    for (let i = 0; i < 4; i++) {
      const failRes = await request(app).post("/api/auth/otp/verify").send({
        identifier: otpEmail,
        code: "111111"
      });
      expect(failRes.status).toBe(401);
    }
    const lockoutRes = await request(app).post("/api/auth/otp/verify").send({
      identifier: otpEmail,
      code: "111111"
    });
    expect(lockoutRes.status).toBe(429);

    // Even the real code cannot bypass lockout
    const afterLockout = await request(app).post("/api/auth/otp/verify").send({
      identifier: otpEmail,
      code: "654321"
    });
    expect(afterLockout.status).toBe(429);

    // Request fresh OTP, update known hash, verify successfully, and prevent replay
    await request(app).post("/api/auth/otp/request").send({ identifier: otpEmail });
    const fresh = await prisma.otpChallenge.findFirstOrThrow({
      where: { identifier: otpEmail, consumedAt: null },
      orderBy: { createdAt: "desc" }
    });
    await prisma.otpChallenge.update({
      where: { id: fresh.id },
      data: { codeHash: hashOtp(otpEmail, "246810") }
    });

    const okRes = await request(app).post("/api/auth/otp/verify").send({
      identifier: otpEmail,
      code: "246810"
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.email).toBe(otpEmail);
    createdUserIds.push(okRes.body.user.id);

    const replayRes = await request(app).post("/api/auth/otp/verify").send({
      identifier: otpEmail,
      code: "246810"
    });
    expect(replayRes.status).toBe(400);
  });

  it("supports forgot-password and reset-password with hashed reset codes", async () => {
    const resetEmail = `reset-${uniqueSuffix}@example.com`;
    const signup = await request(app).post("/api/auth/signup").send({
      name: "Reset Rider",
      email: resetEmail,
      mobile: `94${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      password: "OldPassword1"
    });
    expect(signup.status).toBe(201);
    createdUserIds.push(signup.body.user.id);

    const forgotRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ identifier: resetEmail });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.ok).toBe(true);

    const challenge = await prisma.otpChallenge.findFirstOrThrow({
      where: { identifier: resetEmail, channel: "reset-email", consumedAt: null },
      orderBy: { createdAt: "desc" }
    });
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { codeHash: hashOtp(`reset:${resetEmail}`, "778899") }
    });

    // Reset code must not work on login OTP route
    const crossUse = await request(app).post("/api/auth/otp/verify").send({
      identifier: resetEmail,
      code: "778899"
    });
    expect(crossUse.status).toBe(400);

    const resetRes = await request(app).post("/api/auth/reset-password").send({
      identifier: resetEmail,
      code: "778899",
      newPassword: "NewPassword2"
    });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.ok).toBe(true);

    const oldLogin = await request(app).post("/api/auth/login").send({
      identifier: resetEmail,
      password: "OldPassword1"
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post("/api/auth/login").send({
      identifier: resetEmail,
      password: "NewPassword2"
    });
    expect(newLogin.status).toBe(200);
  });

  it("redirects cleanly to login with oauth_error when OAuth providers are unconfigured", async () => {
    const prevGoogleId = env.GOOGLE_CLIENT_ID;
    const prevFacebookId = env.FACEBOOK_APP_ID;
    env.GOOGLE_CLIENT_ID = "";
    env.FACEBOOK_APP_ID = "";
    try {
      const googleRes = await request(app).get("/api/auth/google/start");
      expect(googleRes.status).toBe(302);
      expect(googleRes.headers.location).toContain("/login?oauth_error=");

      const fbRes = await request(app).get("/api/auth/facebook/start");
      expect(fbRes.status).toBe(302);
      expect(fbRes.headers.location).toContain("/login?oauth_error=");
    } finally {
      env.GOOGLE_CLIENT_ID = prevGoogleId;
      env.FACEBOOK_APP_ID = prevFacebookId;
    }
  });
});

