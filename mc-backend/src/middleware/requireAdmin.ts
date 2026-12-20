import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../lib/errors";

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    throw new HttpError(401, "Authentication required.", "UNAUTHORIZED");
  }
  if (req.user.role !== "admin") {
    throw new HttpError(403, "Admin access required.", "FORBIDDEN");
  }
  next();
}
