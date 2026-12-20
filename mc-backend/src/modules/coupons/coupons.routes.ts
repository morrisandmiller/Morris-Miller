import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { parseSchema } from "../../lib/validate";
import { ValidateCouponSchema } from "./coupons.schemas";
import { computeSubtotalForItems, validateCouponWithDb } from "./coupons.service";

export const couponsRouter = Router();

couponsRouter.post("/validate", async (req, res) => {
  const input = parseSchema(ValidateCouponSchema, req.body);
  const subtotal =
    input.items && input.items.length > 0
      ? await computeSubtotalForItems(input.items)
      : (input.subtotal ?? 0);

  const result = await validateCouponWithDb(prisma, input.code, subtotal);
  res.json(result);
});
