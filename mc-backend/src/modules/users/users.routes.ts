import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import {
  AddressInputSchema,
  AddressPatchSchema,
  ChangePasswordSchema,
  UpdateMeSchema
} from "./users.schemas";
import {
  changeMyPassword,
  createMyAddress,
  deleteMyAddress,
  getUserProfile,
  listMyAddresses,
  updateMyAddress,
  updateMyProfile
} from "./users.service";

export const meRouter = Router();

meRouter.use(requireAuth);

meRouter.get("/", async (req, res) => {
  const profile = await getUserProfile(req.user!.id);
  res.json(profile);
});

meRouter.patch("/", async (req, res) => {
  const patch = parseSchema(UpdateMeSchema, req.body);
  const updated = await updateMyProfile(req.user!.id, patch);
  res.json(updated);
});

meRouter.post("/password", async (req, res) => {
  const body = parseSchema(ChangePasswordSchema, req.body);
  await changeMyPassword(req.user!.id, body.currentPassword, body.newPassword);
  res.json({ ok: true });
});

meRouter.get("/addresses", async (req, res) => {
  const addresses = await listMyAddresses(req.user!.id);
  res.json(addresses);
});

meRouter.post("/addresses", async (req, res) => {
  const body = parseSchema(AddressInputSchema, req.body);
  const created = await createMyAddress(req.user!.id, body);
  res.status(201).json(created);
});

meRouter.patch("/addresses/:id", async (req, res) => {
  const body = parseSchema(AddressPatchSchema, req.body);
  const updated = await updateMyAddress(req.user!.id, String(req.params.id), body);
  res.json(updated);
});

meRouter.delete("/addresses/:id", async (req, res) => {
  await deleteMyAddress(req.user!.id, String(req.params.id));
  res.json({ ok: true });
});
