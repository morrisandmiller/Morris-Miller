import { z } from "zod";

export const CreateReviewSchema = z.object({
  productId: z.string().trim().min(1).max(120).optional().nullable(),
  authorName: z.string().trim().min(2).max(80).optional(),
  location: z.string().trim().max(60).optional().default(""),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(100).optional().default(""),
  comment: z.string().trim().min(5, "Review must be at least 5 characters.").max(1000)
});

export type CreateReviewInput = z.infer<typeof CreateReviewSchema>;
