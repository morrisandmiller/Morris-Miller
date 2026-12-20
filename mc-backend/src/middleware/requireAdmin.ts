import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../lib/errors";
import type { AdminSection } from "@prisma/client";

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    throw new HttpError(401, "Authentication required.", "UNAUTHORIZED");
  }
  if (req.user.role !== "admin") {
    throw new HttpError(403, "Admin access required.", "FORBIDDEN");
  }
  next();
}

export function requireStaff(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    throw new HttpError(401, "Authentication required.", "UNAUTHORIZED");
  }
  if (req.user.role !== "admin" && req.user.role !== "staff") {
    throw new HttpError(403, "Admin access required.", "FORBIDDEN");
  }
  next();
}

export function requirePermission(...sections: AdminSection[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new HttpError(401, "Authentication required.", "UNAUTHORIZED");
    }
    if (req.user.role === "admin" || sections.some((section) => req.user!.permissions.includes(section))) {
      next();
      return;
    }
    throw new HttpError(403, "You do not have access to this section.", "FORBIDDEN");
  };
}
