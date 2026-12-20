import { Router } from "express";
import { parseSchema } from "../../lib/validate";
import { requireAuth } from "../../middleware/auth";
import { requireAdmin, requirePermission, requireStaff } from "../../middleware/requireAdmin";
import { listAuditLogs } from "../audit/audit.service";
import { UpsertCouponSchema } from "../coupons/coupons.schemas";
import {
  BulkIdsSchema,
  BulkPublishSchema,
  BulkStockSchema,
  ProductInputSchema,
  ProductPatchSchema
} from "../products/products.schemas";
import { UpdateSettingsSchema } from "../settings/settings.schemas";
import {
  AdminBlockUserSchema,
  AdminBulkOrderStatusSchema,
  AdminOrderNotesSchema,
  AdminOrderPaymentSchema,
  AdminOrderShippingSchema,
  AdminOrderStatusSchema,
  AdminReviewPublishSchema,
  AdminRoleUserSchema
} from "./admin.schemas";
import {
  adminBulkDeleteProducts,
  adminBulkDeleteOrders,
  adminBulkPublishProducts,
  adminBulkUpdateOrderStatus,
  adminCreateProduct,
  adminDeleteCoupon,
  adminDeleteOrder,
  adminDeleteProduct,
  adminDeleteReview,
  adminDuplicateProduct,
  adminExportSnapshot,
  adminGetCustomer,
  adminGetOrder,
  adminListCoupons,
  adminListCustomers,
  adminListOrders,
  adminListProducts,
  adminListReviews,
  adminResetUserPassword,
  adminSetReviewPublished,
  adminSetUserBlocked,
  adminSetUserRole,
  adminToggleCoupon,
  adminUpdateInventoryBulk,
  adminUpdateOrderNotes,
  adminUpdateOrderPaymentStatus,
  adminUpdateOrderShipping,
  adminUpdateOrderStatus,
  adminUpdateProduct,
  adminUpdateSettings,
  adminUpsertCoupon
} from "./admin.service";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireStaff);

const actorFromReq = (req: Express.Request) => ({
  id: req.user!.id,
  name: req.user!.name
});

// Products
adminRouter.get("/products", requirePermission("products"), async (_req, res) => {
  res.json(await adminListProducts());
});

adminRouter.post("/products", requirePermission("products"), async (req, res) => {
  const input = parseSchema(ProductInputSchema, req.body);
  const created = await adminCreateProduct(input, actorFromReq(req));
  res.status(201).json(created);
});

adminRouter.post("/products/bulk-publish", requirePermission("products"), async (req, res) => {
  const body = parseSchema(BulkPublishSchema, req.body);
  res.json(await adminBulkPublishProducts(body.ids, body.published, actorFromReq(req)));
});

adminRouter.post("/products/bulk-delete", requirePermission("products"), async (req, res) => {
  const body = parseSchema(BulkIdsSchema, req.body);
  await adminBulkDeleteProducts(body.ids, actorFromReq(req));
  res.json({ ok: true });
});

adminRouter.patch("/products/:id", requirePermission("products"), async (req, res) => {
  const patch = parseSchema(ProductPatchSchema, req.body);
  res.json(await adminUpdateProduct(String(req.params.id), patch, actorFromReq(req)));
});

adminRouter.post("/products/:id/duplicate", requirePermission("products"), async (req, res) => {
  res.status(201).json(await adminDuplicateProduct(String(req.params.id), actorFromReq(req)));
});

adminRouter.delete("/products/:id", requirePermission("products"), async (req, res) => {
  await adminDeleteProduct(String(req.params.id), actorFromReq(req));
  res.json({ ok: true });
});

// Inventory
adminRouter.patch("/inventory", requirePermission("inventory"), async (req, res) => {
  const body = parseSchema(BulkStockSchema, req.body);
  res.json(await adminUpdateInventoryBulk(body.updates, actorFromReq(req)));
});

// Orders
adminRouter.get("/orders", requirePermission("orders"), async (_req, res) => {
  res.json(await adminListOrders());
});

adminRouter.post("/orders/bulk-status", requirePermission("orders"), async (req, res) => {
  const body = parseSchema(AdminBulkOrderStatusSchema, req.body);
  res.json(await adminBulkUpdateOrderStatus(body.orderIds, body.status, actorFromReq(req)));
});

adminRouter.post("/orders/bulk-delete", requirePermission("orders"), async (req, res) => {
  const body = parseSchema(BulkIdsSchema, req.body);
  res.json(await adminBulkDeleteOrders(body.ids, actorFromReq(req)));
});

adminRouter.get("/orders/:id", requirePermission("orders"), async (req, res) => {
  res.json(await adminGetOrder(String(req.params.id)));
});

adminRouter.delete("/orders/:id", requirePermission("orders"), async (req, res) => {
  await adminDeleteOrder(String(req.params.id), actorFromReq(req));
  res.json({ ok: true });
});

adminRouter.patch("/orders/:id/status", requirePermission("orders"), async (req, res) => {
  const body = parseSchema(AdminOrderStatusSchema, req.body);
  res.json(
    await adminUpdateOrderStatus(String(req.params.id), body.status, body, actorFromReq(req))
  );
});

adminRouter.patch("/orders/:id/shipping", requirePermission("orders"), async (req, res) => {
  const body = parseSchema(AdminOrderShippingSchema, req.body);
  res.json(await adminUpdateOrderShipping(String(req.params.id), body, actorFromReq(req)));
});

adminRouter.patch("/orders/:id/payment", requirePermission("orders"), async (req, res) => {
  const body = parseSchema(AdminOrderPaymentSchema, req.body);
  res.json(
    await adminUpdateOrderPaymentStatus(String(req.params.id), body.paymentStatus, actorFromReq(req))
  );
});

adminRouter.patch("/orders/:id/notes", requirePermission("orders"), async (req, res) => {
  const body = parseSchema(AdminOrderNotesSchema, req.body);
  res.json(
    await adminUpdateOrderNotes(String(req.params.id), body.adminNotes, actorFromReq(req))
  );
});

// Customers / Users
adminRouter.get("/customers", requirePermission("customers"), async (_req, res) => {
  res.json(await adminListCustomers());
});

adminRouter.get("/customers/:id", requirePermission("customers"), async (req, res) => {
  res.json(await adminGetCustomer(String(req.params.id)));
});

adminRouter.patch("/customers/:id/block", requireAdmin, async (req, res) => {
  const body = parseSchema(AdminBlockUserSchema, req.body);
  res.json(await adminSetUserBlocked(String(req.params.id), body.blocked, actorFromReq(req)));
});

adminRouter.patch("/customers/:id/role", requireAdmin, async (req, res) => {
  const body = parseSchema(AdminRoleUserSchema, req.body);
  res.json(await adminSetUserRole(String(req.params.id), body.role, actorFromReq(req)));
});

adminRouter.post("/customers/:id/reset-password", requireAdmin, async (req, res) => {
  const temporaryPassword = await adminResetUserPassword(
    String(req.params.id),
    actorFromReq(req)
  );
  res.json({ temporaryPassword });
});

// Coupons
adminRouter.get("/coupons", requirePermission("coupons"), async (_req, res) => {
  res.json(await adminListCoupons());
});

adminRouter.post("/coupons", requirePermission("coupons"), async (req, res) => {
  const body = parseSchema(UpsertCouponSchema, req.body);
  res.json(await adminUpsertCoupon(body, actorFromReq(req)));
});

adminRouter.post("/coupons/:code/toggle", requirePermission("coupons"), async (req, res) => {
  res.json(await adminToggleCoupon(String(req.params.code), actorFromReq(req)));
});

adminRouter.delete("/coupons/:code", requirePermission("coupons"), async (req, res) => {
  await adminDeleteCoupon(String(req.params.code), actorFromReq(req));
  res.json({ ok: true });
});

// Activity & Settings
adminRouter.get("/activity", requirePermission("activity"), async (_req, res) => {
  res.json(await listAuditLogs(500));
});

adminRouter.patch("/settings", requirePermission("settings"), async (req, res) => {
  const body = parseSchema(UpdateSettingsSchema, req.body);
  res.json(await adminUpdateSettings(body, actorFromReq(req)));
});

adminRouter.get("/export", requireAdmin, async (_req, res) => {
  res.json(await adminExportSnapshot());
});

// Reviews
adminRouter.get("/reviews", requirePermission("reviews"), async (_req, res) => {
  res.json(await adminListReviews());
});

adminRouter.patch("/reviews/:id/publish", requirePermission("reviews"), async (req, res) => {
  const body = parseSchema(AdminReviewPublishSchema, req.body);
  res.json(
    await adminSetReviewPublished(String(req.params.id), body.published, actorFromReq(req))
  );
});

adminRouter.delete("/reviews/:id", requirePermission("reviews"), async (req, res) => {
  await adminDeleteReview(String(req.params.id), actorFromReq(req));
  res.json({ ok: true });
});
