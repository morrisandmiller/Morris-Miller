import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { optionalAuth, requireAuth } from "../../middleware/auth";
import { requireAdmin, requirePermission, requireStaff } from "../../middleware/requireAdmin";
import {
  createSupportConversation,
  getSupportConversation,
  listSupportConversations,
  sendAdminSupportMessage,
  sendCustomerSupportMessage,
  updateSupportConversationStatus
} from "./support.service";
import {
  CreateSupportConversationSchema,
  SendSupportMessageSchema,
  UpdateSupportStatusSchema
} from "./support.schemas";

export const supportRouter = Router();

supportRouter.use(optionalAuth);

supportRouter.post("/conversations", async (req, res) => {
  const input = parseSchema(CreateSupportConversationSchema, req.body);
  res.status(201).json(await createSupportConversation(input, req.user));
});

supportRouter.get("/conversations/:conversationId", async (req, res) => {
  const guestToken = req.header("x-support-token");
  res.json(
    await getSupportConversation(req.params.conversationId, req.user, guestToken)
  );
});

supportRouter.post("/conversations/:conversationId/messages", async (req, res) => {
  const input = parseSchema(SendSupportMessageSchema, req.body);
  const guestToken = req.header("x-support-token");
  res.json(
    await sendCustomerSupportMessage(
      req.params.conversationId,
      input,
      req.user,
      guestToken
    )
  );
});

export const adminSupportRouter = Router();
adminSupportRouter.use(requireAuth, requireStaff);

adminSupportRouter.get("/conversations", requirePermission("support"), async (_req, res) => {
  res.json(await listSupportConversations());
});

adminSupportRouter.post(
  "/conversations/:conversationId/messages",
  requirePermission("support"),
  async (req, res) => {
    const input = parseSchema(SendSupportMessageSchema, req.body);
    res.json(
      await sendAdminSupportMessage(
        req.params.conversationId,
        input,
        req.user!
      )
    );
  }
);

adminSupportRouter.patch(
  "/conversations/:conversationId/status",
  requirePermission("support"),
  async (req, res) => {
    const input = parseSchema(UpdateSupportStatusSchema, req.body);
    res.json(
      await updateSupportConversationStatus(req.params.conversationId, input.status)
    );
  }
);
