import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import { requirePermission, requireStaff } from "../../middleware/requireAdmin";
import { authRateLimiter } from "../../middleware/rateLimit";
import { parseSchema } from "../../lib/validate";
import { CreateStaffSchema, StaffBlockSchema, StaffManualPasswordSchema, UpdateStaffSchema } from "./staff.schemas";
import { createStaff, deleteStaff, getStaff, listStaff, resetStaffPassword, setStaffBlocked, updateStaff } from "./staff.service";

export const staffRouter = Router();
staffRouter.use(requireAuth, requireStaff, requirePermission("employees"));

const actorFromReq = (req: Express.Request) => ({
  id: req.user!.id,
  name: req.user!.name,
  role: req.user!.role as "admin" | "staff",
  permissions: req.user!.permissions
});

staffRouter.get("/", async (_req, res) => {
  res.json(await listStaff());
});

staffRouter.post("/", authRateLimiter, async (req, res) => {
  const input = parseSchema(CreateStaffSchema, req.body);
  const result = await createStaff(input, actorFromReq(req));
  res.status(201).json(result);
});

staffRouter.get("/:id", async (req, res) => {
  res.json(await getStaff(String(req.params.id)));
});

staffRouter.patch("/:id", async (req, res) => {
  const input = parseSchema(UpdateStaffSchema, req.body);
  res.json(await updateStaff(String(req.params.id), input, actorFromReq(req)));
});

staffRouter.patch("/:id/block", async (req, res) => {
  const input = parseSchema(StaffBlockSchema, req.body);
  res.json(await setStaffBlocked(String(req.params.id), input.blocked, actorFromReq(req)));
});

staffRouter.post("/:id/reset-password", authRateLimiter, async (req, res) => {
  const input = parseSchema(StaffManualPasswordSchema, req.body ?? {});
  res.json(await resetStaffPassword(String(req.params.id), actorFromReq(req), input.password));
});

staffRouter.delete("/:id", async (req, res) => {
  res.json(await deleteStaff(String(req.params.id), actorFromReq(req)));
});
