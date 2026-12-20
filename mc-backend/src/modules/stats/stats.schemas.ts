import { z } from "zod";

export const RecordVisitSchema = z.object({
  visitorId: z.string().trim().min(8).max(120),
  isNewSession: z.boolean().optional().default(true),
  isMemberLogin: z.boolean().optional().default(false)
});

export type RecordVisitInput = z.infer<typeof RecordVisitSchema>;
