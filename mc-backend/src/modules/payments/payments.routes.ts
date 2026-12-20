import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import {
  CreateRazorpayOrderSchema,
  createRazorpayOrderForCustomer,
  getRazorpayPublicConfig,
  handleRazorpayWebhook,
  VerifyRazorpayPaymentSchema,
  verifyRazorpayPaymentForCustomer
} from "./payments.service";

export const paymentsRouter = Router();
export const webhooksRouter = Router();

paymentsRouter.get("/razorpay/config", (_req, res) => {
  res.json(getRazorpayPublicConfig());
});

paymentsRouter.post("/razorpay/order", requireAuth, async (req, res) => {
  const input = parseSchema(CreateRazorpayOrderSchema, req.body);
  const result = await createRazorpayOrderForCustomer(input.orderId, req.user!.id);
  res.json(result);
});

paymentsRouter.post("/razorpay/verify", requireAuth, async (req, res) => {
  const input = parseSchema(VerifyRazorpayPaymentSchema, req.body);
  const result = await verifyRazorpayPaymentForCustomer(input, req.user!.id);
  res.json(result);
});

webhooksRouter.post("/razorpay", async (req, res) => {
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}));

  const signature = req.header("x-razorpay-signature");
  const eventId = req.header("x-razorpay-event-id");
  const result = await handleRazorpayWebhook(rawBody, signature, eventId);
  res.json(result);
});
