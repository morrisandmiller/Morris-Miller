import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/requireAdmin";
import { CreateSaleEventSchema } from "./events.schemas";
import {
  adminCreateSaleEvent,
  adminDeleteSaleEvent,
  adminListSaleEvents,
  getActiveSaleEvents
} from "./events.service";

export const eventsRouter = Router();
export const publicEventsRouter = Router();

eventsRouter.use(requireAuth, requireAdmin);

eventsRouter.get("/", async (_req, res) => {
  res.json(await adminListSaleEvents());
});

eventsRouter.post("/", async (req, res) => {
  const input = parseSchema(CreateSaleEventSchema, req.body);
  res.status(201).json(await adminCreateSaleEvent(input));
});

eventsRouter.delete("/:id", async (req, res) => {
  await adminDeleteSaleEvent(String(req.params.id));
  res.json({ ok: true });
});

publicEventsRouter.get("/active", async (_req, res) => {
  res.json(await getActiveSaleEvents());
});
