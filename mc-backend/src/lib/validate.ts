import type { z } from "zod";
import { HttpError } from "./errors";

export function parseSchema<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    const message = first?.message || "Invalid request payload.";
    throw new HttpError(400, message, "VALIDATION_ERROR", result.error.issues);
  }
  return result.data;
}
