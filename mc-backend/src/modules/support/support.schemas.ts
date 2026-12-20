import { z } from "zod";

export const CreateSupportConversationSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  customerEmail: z.string().trim().email().max(120),
  message: z.string().trim().min(2).max(2000)
});

export const SendSupportMessageSchema = z.object({
  message: z.string().trim().min(1).max(2000)
});

export const UpdateSupportStatusSchema = z.object({
  status: z.enum(["open", "resolved"])
});

export type CreateSupportConversationInput = z.infer<typeof CreateSupportConversationSchema>;
export type SendSupportMessageInput = z.infer<typeof SendSupportMessageSchema>;
