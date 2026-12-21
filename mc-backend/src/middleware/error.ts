import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../lib/env";
import { HttpError } from "../lib/errors";
import { logger } from "../lib/logger";

export { HttpError };

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: "Route not found.", code: "NOT_FOUND" });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code ?? "HTTP_ERROR",
      ...(err.details ? { details: err.details } : {})
    });
    return;
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    res.status(400).json({
      error: first?.message || "Invalid request payload.",
      code: "VALIDATION_ERROR",
      details: err.issues
    });
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    (("type" in err && err.type === "entity.too.large") ||
      ("status" in err && err.status === 413))
  ) {
    res.status(413).json({
      error: "File is too large. Maximum allowed size is 25 MB.",
      code: "PAYLOAD_TOO_LARGE"
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({
        error: "A record with this value already exists.",
        code: "CONFLICT"
      });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({
        error: "Record not found.",
        code: "NOT_FOUND"
      });
      return;
    }
  }

  logger.error({ err, path: req.path, method: req.method }, "Unhandled server error");
  res.status(500).json({
    error: env.NODE_ENV === "production" ? "Internal server error." : err instanceof Error ? err.message : "Internal server error.",
    code: "INTERNAL_ERROR"
  });
}
