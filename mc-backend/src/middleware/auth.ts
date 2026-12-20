import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../lib/errors";
import { verifyAccessToken } from "../lib/jwt";
import { prisma } from "../lib/prisma";
import type { AdminSection } from "@prisma/client";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: "customer" | "admin" | "staff";
  permissions: AdminSection[];
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

async function resolveUserFromAuthHeader(
  header: string | undefined,
  strict: boolean
): Promise<AuthenticatedUser | undefined> {
  if (!header || !header.startsWith("Bearer ")) {
    if (strict) {
      throw new HttpError(401, "Authentication required.", "UNAUTHORIZED");
    }
    return undefined;
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    if (strict) {
      throw new HttpError(401, "Authentication required.", "UNAUTHORIZED");
    }
    return undefined;
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    if (strict) {
      throw new HttpError(401, "Session expired or invalid token.", "TOKEN_INVALID");
    }
    return undefined;
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      role: true,
      blocked: true,
      permissions: true,
      mustChangePassword: true
    }
  });

  if (!user) {
    if (strict) {
      throw new HttpError(401, "Account not found.", "UNAUTHORIZED");
    }
    return undefined;
  }
  if (user.blocked) {
    if (strict) {
      throw new HttpError(403, "Your account has been suspended. Contact support.", "ACCOUNT_BLOCKED");
    }
    return undefined;
  }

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

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  req.user = await resolveUserFromAuthHeader(req.headers.authorization, true);
  next();
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  req.user = await resolveUserFromAuthHeader(req.headers.authorization, false);
  next();
}
