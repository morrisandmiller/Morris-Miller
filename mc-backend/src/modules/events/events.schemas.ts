import { z } from "zod";

export const CreateSaleEventSchema = z
  .object({
    title: z.string().trim().min(2).max(80),
    posterUrl: z.string().trim().min(1).max(2000),
    discountPercent: z.coerce.number().int().min(1).max(90),
    productIds: z.array(z.string().min(1)).min(1),
    startAt: z.coerce.date(),
    endAt: z.coerce.date()
  })
  .refine((value) => value.endAt.getTime() > value.startAt.getTime(), {
    message: "End time must be after start time.",
    path: ["endAt"]
  });

export type CreateSaleEventInput = z.infer<typeof CreateSaleEventSchema>;
