import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env, getAllowedOrigins } from "./lib/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { requireAuth } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { requireAdmin } from "./middleware/requireAdmin";
import { adminRouter } from "./modules/admin/admin.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { couponsRouter } from "./modules/coupons/coupons.routes";
import { eventsRouter, publicEventsRouter } from "./modules/events/events.routes";
import { meOrdersRouter, ordersRouter, trackRouter } from "./modules/orders/orders.routes";
import { paymentsRouter, webhooksRouter } from "./modules/payments/payments.routes";
import { productsRouter } from "./modules/products/products.routes";
import { reviewsRouter } from "./modules/reviews/reviews.routes";
import { settingsRouter } from "./modules/settings/settings.routes";
import {
  adminSiteSettingsRouter,
  siteSettingsRouter,
  uploadHeroMediaHandler
} from "./modules/siteSettings/siteSettings.routes";
import { staffRouter } from "./modules/staff/staff.routes";
import { statsRouter } from "./modules/stats/stats.routes";
import { adminSupportRouter, supportRouter } from "./modules/support/support.routes";
import { uploadsRouter } from "./modules/uploads/uploads.routes";
import { UPLOADS_DIR } from "./modules/uploads/uploads.service";
import { meRouter } from "./modules/users/users.routes";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" }
    })
  );

  const allowedOrigins = getAllowedOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true
    })
  );

  if (env.NODE_ENV !== "test") {
    app.use(pinoHttp({ logger }));
  }

  // Raw body parser MUST run before express.json() for Razorpay HMAC signature verification
  app.use("/api/webhooks/razorpay", express.raw({ type: "application/json", limit: "2mb" }));
  // Binary hero video/poster upload (auth checked before buffering; 25 MB video max)
  app.post(
    "/api/admin/site-settings/upload",
    requireAuth,
    requireAdmin,
    express.raw({
      type: [
        "video/mp4",
        "video/webm",
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "application/octet-stream"
      ],
      limit: "26mb"
    }),
    uploadHeroMediaHandler
  );
  // Video uploads are sent as base64 JSON (about 33 MB for a 25 MB video).
  app.use(express.json({ limit: "40mb" }));
  app.use(cookieParser());

  app.use("/uploads", express.static(UPLOADS_DIR));

  app.get("/api/health", async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: "connected" });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/products", productsRouter);
  app.use("/api/reviews", reviewsRouter);
  app.use("/api/stats", statsRouter);
  app.use("/api/support", supportRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/site-settings", siteSettingsRouter);
  app.use("/api/me/orders", meOrdersRouter);
  app.use("/api/me", meRouter);
  app.use("/api/coupons", couponsRouter);
  app.use("/api/orders", ordersRouter);
  app.use("/api/track", trackRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/webhooks", webhooksRouter);
  app.use("/api/admin/uploads", uploadsRouter);
  app.use("/api/admin/site-settings", adminSiteSettingsRouter);
  app.use("/api/admin/staff", staffRouter);
  app.use("/api/events", publicEventsRouter);
  app.use("/api/admin/events", eventsRouter);
  app.use("/api/admin/support", adminSupportRouter);
  app.use("/api/admin", adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
