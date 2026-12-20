import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import { trackRateLimiter } from "../../middleware/rateLimit";
import {
  CancelOrderSchema,
  CreateOrderSchema,
  GuestTrackSchema,
  ReturnOrderSchema
} from "./orders.schemas";
import {
  cancelMyOrder,
  createOrderForUser,
  getMyOrderById,
  listMyOrders,
  requestReturnMyOrder,
  trackOrderGuest
} from "./orders.service";

export const ordersRouter = Router();
export const meOrdersRouter = Router();
export const trackRouter = Router();

ordersRouter.post("/", requireAuth, async (req, res) => {
  const input = parseSchema(CreateOrderSchema, req.body);
  const created = await createOrderForUser(req.user!.id, input);
  res.status(201).json(created);
});

meOrdersRouter.use(requireAuth);

meOrdersRouter.get("/", async (req, res) => {
  const orders = await listMyOrders(req.user!.id);
  res.json(orders);
});

meOrdersRouter.get("/:id", async (req, res) => {
  const order = await getMyOrderById(String(req.params.id), req.user!.id);
  res.json(order);
});

meOrdersRouter.post("/:id/cancel", async (req, res) => {
  const body = parseSchema(CancelOrderSchema, req.body ?? {});
  const order = await cancelMyOrder(String(req.params.id), req.user!.id, body.reason);
  res.json(order);
});

meOrdersRouter.post("/:id/return", async (req, res) => {
  const body = parseSchema(ReturnOrderSchema, req.body);
  const order = await requestReturnMyOrder(String(req.params.id), req.user!.id, body.reason);
  res.json(order);
});

trackRouter.post("/", trackRateLimiter, async (req, res) => {
  const body = parseSchema(GuestTrackSchema, req.body);
  const order = await trackOrderGuest(body.orderId, body.contact);
  res.json(order);
});
