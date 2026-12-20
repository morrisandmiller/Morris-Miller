import crypto from "crypto";
import type { User } from "@prisma/client";
import type { AdminSection } from "@prisma/client";
import {
  generateNumericOtp,
  hashOtp,
  hashPassword,
  normalizeIdentifier,
  normalizeIndianMobile,
  verifyOtpHash,
  verifyPassword
} from "../../lib/crypto";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from "../../lib/jwt";
import { deliverOtp, deliverPasswordReset } from "../../lib/otp";
import { prisma } from "../../lib/prisma";

export interface AuthSessionDto {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: "customer" | "admin" | "staff";
  permissions: AdminSection[];
  mustChangePassword: boolean;
}

export interface OAuthLoginProfile {
  name: string;
  email: string;
}

function toSessionDto(
  user: Pick<User, "id" | "name" | "email" | "mobile" | "role" | "permissions" | "mustChangePassword">
): AuthSessionDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? "",
    mobile: user.mobile ?? "",
    role: user.role,
    permissions: user.permissions,
    mustChangePassword: user.mustChangePassword
  };
}

function refreshExpiryDate(): Date {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
}

async function issueSessionTokens(
  user: Pick<User, "id" | "name" | "email" | "mobile" | "role" | "permissions" | "mustChangePassword">,
  db: Pick<typeof prisma, "refreshToken"> = prisma
) {
  const session = toSessionDto(user);
  const accessToken = signAccessToken({
    sub: session.id,
    role: session.role,
    permissions: session.permissions,
    mustChangePassword: session.mustChangePassword,
    email: session.email,
    name: session.name,
    mobile: session.mobile
  });

  const jti = crypto.randomUUID();
  const refreshToken = signRefreshToken(session.id, jti);
  const expiresAt = refreshExpiryDate();

  await db.refreshToken.create({
    data: {
      userId: session.id,
      tokenHash: hashToken(refreshToken),
      expiresAt
    }
  });

  return { user: session, accessToken, refreshToken, expiresAt };
}

export async function signupUser(input: {
  name: string;
  email: string;
  mobile: string;
  password: string;
}) {
  const email = input.email.trim().toLowerCase();
  const mobile = normalizeIndianMobile(input.mobile);
  if (!mobile) {
    throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { mobile }]
    },
    select: { id: true }
  });

  if (existing) {
    throw new HttpError(409, "An account with this email or mobile number already exists.");
  }

  const passwordHash = await hashPassword(input.password);
  const user = await prisma.user.create({
    data: {
      name: input.name.trim(),
      email,
      mobile,
      passwordHash,
      role: "customer",
      blocked: false
    }
  });

  return issueSessionTokens(user);
}

export async function loginUser(input: { identifier: string; password: string }) {
  const parsed = normalizeIdentifier(input.identifier);
  if (!parsed) {
    throw new HttpError(400, "Enter a valid email or 10-digit +91 mobile number.");
  }

  const user = await prisma.user.findUnique({
    where: parsed.type === "email" ? { email: parsed.value } : { mobile: parsed.value }
  });

  if (!user) {
    throw new HttpError(401, "Incorrect email/mobile or password.");
  }
  if (user.blocked) {
    throw new HttpError(403, "Your account has been suspended. Contact support.");
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new HttpError(401, "Incorrect email/mobile or password.");
  }

  return issueSessionTokens(user);
}

export async function loginOAuthUser(profile: OAuthLoginProfile) {
  const email = profile.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    if (existing.blocked) {
      throw new HttpError(403, "Your account has been suspended. Contact support.");
    }
    return issueSessionTokens(existing);
  }

  const randomPassword = crypto.randomBytes(24).toString("hex");
  const passwordHash = await hashPassword(randomPassword);
  const name = profile.name.trim() || email.split("@")[0] || "Member";
  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: "customer",
      blocked: false
    }
  });

  return issueSessionTokens(user);
}

export async function refreshSession(rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) {
    throw new HttpError(401, "Refresh token missing.", "REFRESH_MISSING");
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new HttpError(401, "Invalid refresh token.", "REFRESH_INVALID");
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true }
  });

  if (!stored) {
    throw new HttpError(401, "Refresh session not found.", "REFRESH_INVALID");
  }

  if (stored.revokedAt) {
    // Token reuse detected: revoke all active sessions for this user.
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    throw new HttpError(401, "Session has been revoked.", "REFRESH_REVOKED");
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(401, "Refresh token expired.", "REFRESH_EXPIRED");
  }

  if (stored.user.id !== decoded.sub) {
    throw new HttpError(401, "Invalid refresh token.", "REFRESH_INVALID");
  }

  if (stored.user.blocked) {
    throw new HttpError(403, "Your account has been suspended. Contact support.");
  }

  return prisma.$transaction(async (tx) => {
    const revokeResult = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    if (revokeResult.count === 0) {
      throw new HttpError(401, "Session already refreshed.", "REFRESH_REVOKED");
    }
    return issueSessionTokens(stored.user, tx);
  });
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

export async function requestOtpChallenge(identifierInput: string) {
  const parsed = normalizeIdentifier(identifierInput);
  if (!parsed) {
    throw new HttpError(400, "Enter a valid email or 10-digit +91 mobile number.");
  }

  const existingUser = await prisma.user.findUnique({
    where: parsed.type === "email" ? { email: parsed.value } : { mobile: parsed.value },
    select: { id: true, blocked: true }
  });
  if (existingUser?.blocked) {
    throw new HttpError(403, "Your account has been suspended. Contact support.");
  }

  const code = generateNumericOtp();
  const codeHash = hashOtp(parsed.value, code);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const channel: "email" | "sms" = parsed.type === "email" ? "email" : "sms";

  await prisma.$transaction(async (tx) => {
    // Invalidate previous active login OTPs for this identifier
    await tx.otpChallenge.updateMany({
      where: {
        identifier: parsed.value,
        channel: { in: ["email", "sms"] },
        consumedAt: null
      },
      data: { consumedAt: new Date() }
    });
    await tx.otpChallenge.create({
      data: {
        identifier: parsed.value,
        channel,
        codeHash,
        expiresAt,
        attempts: 0,
        maxAttempts: 5
      }
    });
  });

  await deliverOtp({
    identifier: parsed.value,
    channel,
    code
  });

  return {
    ok: true,
    channel,
    expiresInSeconds: 300
  };
}

export async function verifyOtpChallenge(identifierInput: string, codeInput: string) {
  const parsed = normalizeIdentifier(identifierInput);
  if (!parsed) {
    throw new HttpError(400, "Enter a valid email or 10-digit +91 mobile number.");
  }

  const challenge = await prisma.otpChallenge.findFirst({
    where: {
      identifier: parsed.value,
      channel: { in: ["email", "sms"] },
      consumedAt: null
    },
    orderBy: { createdAt: "desc" }
  });

  if (!challenge || challenge.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(400, "Verification code expired or not found. Request a new code.");
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    throw new HttpError(429, "Too many incorrect attempts. Please request a new code.");
  }

  const isMatch = verifyOtpHash(parsed.value, codeInput.trim(), challenge.codeHash);
  if (!isMatch) {
    const updated = await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true, maxAttempts: true }
    });
    if (updated.attempts >= updated.maxAttempts) {
      throw new HttpError(429, "Too many incorrect attempts. Please request a new code.");
    }
    throw new HttpError(401, "Incorrect verification code.");
  }

  return prisma.$transaction(async (tx) => {
    const consumed = await tx.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() }
    });
    if (consumed.count === 0) {
      throw new HttpError(400, "Verification code has already been used.");
    }

    let user = await tx.user.findUnique({
      where: parsed.type === "email" ? { email: parsed.value } : { mobile: parsed.value }
    });

    if (user) {
      if (user.blocked) {
        throw new HttpError(403, "Your account has been suspended. Contact support.");
      }
    } else {
      const randomPassword = crypto.randomBytes(24).toString("hex");
      const passwordHash = await hashPassword(randomPassword);
      user = await tx.user.create({
        data: {
          name: parsed.type === "email" ? parsed.value.split("@")[0] : "Member",
          email: parsed.type === "email" ? parsed.value : null,
          mobile: parsed.type === "mobile" ? parsed.value : null,
          passwordHash,
          role: "customer",
          blocked: false
        }
      });
    }

    return issueSessionTokens(user, tx);
  });
}

export async function requestPasswordReset(identifierInput: string) {
  const parsed = normalizeIdentifier(identifierInput);
  if (!parsed) {
    throw new HttpError(400, "Enter a valid email or 10-digit +91 mobile number.");
  }

  const channel = parsed.type === "email" ? ("reset-email" as const) : ("reset-sms" as const);
  const deliveryChannel = parsed.type === "email" ? ("email" as const) : ("sms" as const);

  const user = await prisma.user.findUnique({
    where: parsed.type === "email" ? { email: parsed.value } : { mobile: parsed.value },
    select: { id: true, blocked: true }
  });

  if (user && !user.blocked) {
    const code = generateNumericOtp();
    const codeHash = hashOtp(`reset:${parsed.value}`, code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      await tx.otpChallenge.updateMany({
        where: {
          identifier: parsed.value,
          channel: { in: ["reset-email", "reset-sms"] },
          consumedAt: null
        },
        data: { consumedAt: new Date() }
      });
      await tx.otpChallenge.create({
        data: {
          identifier: parsed.value,
          channel,
          codeHash,
          expiresAt,
          attempts: 0,
          maxAttempts: 5
        }
      });
    });

    const resetUrl = `${env.FRONTEND_URL.replace(/\/+$/, "")}/reset-password?identifier=${encodeURIComponent(
      parsed.value
    )}&code=${encodeURIComponent(code)}`;

    await deliverPasswordReset({
      identifier: parsed.value,
      channel: deliveryChannel,
      code,
      resetUrl
    });
  }

  return {
    ok: true,
    channel: deliveryChannel,
    expiresInSeconds: 900,
    message:
      "If an account exists for that email or mobile number, a 6-digit password reset code has been sent."
  };
}

export async function resetPasswordWithCode(
  identifierInput: string,
  codeInput: string,
  newPassword: string
) {
  const parsed = normalizeIdentifier(identifierInput);
  if (!parsed) {
    throw new HttpError(400, "Enter a valid email or 10-digit +91 mobile number.");
  }

  const challenge = await prisma.otpChallenge.findFirst({
    where: {
      identifier: parsed.value,
      channel: { in: ["reset-email", "reset-sms"] },
      consumedAt: null
    },
    orderBy: { createdAt: "desc" }
  });

  if (!challenge || challenge.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(400, "Reset code expired or not found. Request a new code.");
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    throw new HttpError(429, "Too many incorrect attempts. Please request a new reset code.");
  }

  const isMatch = verifyOtpHash(
    `reset:${parsed.value}`,
    codeInput.trim(),
    challenge.codeHash
  );
  if (!isMatch) {
    const updated = await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true, maxAttempts: true }
    });
    if (updated.attempts >= updated.maxAttempts) {
      throw new HttpError(429, "Too many incorrect attempts. Please request a new reset code.");
    }
    throw new HttpError(401, "Incorrect reset code.");
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() }
    });
    if (consumed.count === 0) {
      throw new HttpError(400, "Reset code has already been used.");
    }

    const user = await tx.user.findUnique({
      where: parsed.type === "email" ? { email: parsed.value } : { mobile: parsed.value }
    });
    if (!user) {
      throw new HttpError(404, "Account not found.");
    }
    if (user.blocked) {
      throw new HttpError(403, "Your account has been suspended. Contact support.");
    }

    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash }
    });
    await tx.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() }
    });
  });

  return { ok: true };
}
