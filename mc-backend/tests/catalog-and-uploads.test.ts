import fs from "fs/promises";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { UPLOADS_DIR } from "../src/modules/uploads/uploads.service";

const app = createApp();

// 1x1 transparent PNG
const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

describe("Health, Products, Settings, Coupons & Admin Image Uploads", () => {
  const suffix = Date.now().toString(36);
  let adminToken = "";
  const createdProductIds: string[] = [];
  const uploadedFiles: string[] = [];

  beforeAll(async () => {
    const res = await request(app).post("/api/auth/login").send({
      identifier: "admin@marrisandmiller.com",
      password: "Admin@123"
    });
    adminToken = res.body.accessToken;
  });

  afterAll(async () => {
    if (createdProductIds.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
    }
    for (const url of uploadedFiles) {
      const fileName = path.basename(url);
      await fs.unlink(path.join(UPLOADS_DIR, fileName)).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("returns healthy DB status, public settings, published products, and validates coupons", async () => {
    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ ok: true, db: "connected" });

    const settings = await request(app).get("/api/settings");
    expect(settings.status).toBe(200);
    expect(settings.body.storeName).toBe("MORRIS MILLER");
    expect(settings.body.freeShippingThreshold).toBe(1999);

    const products = await request(app).get("/api/products");
    expect(products.status).toBe(200);
    expect(Array.isArray(products.body)).toBe(true);
    expect(products.body.length).toBeGreaterThanOrEqual(8);
    expect(products.body.every((p: { published: boolean }) => p.published)).toBe(true);

    const couponOk = await request(app)
      .post("/api/coupons/validate")
      .send({ code: "welcome10", subtotal: 3000 });
    expect(couponOk.status).toBe(200);
    expect(couponOk.body.valid).toBe(true);
    expect(couponOk.body.discount).toBe(300);

    const couponLow = await request(app)
      .post("/api/coupons/validate")
      .send({ code: "WELCOME10", subtotal: 500 });
    expect(couponLow.status).toBe(200);
    expect(couponLow.body.valid).toBe(false);

    const patchSettings = await request(app)
      .patch("/api/admin/settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        whatsappUrl: "https://wa.me/919820000001",
        instagramUrl: "https://www.instagram.com/martincortis",
        facebookUrl: "https://www.facebook.com/martincortis",
        twitterUrl: "https://x.com/martincortis"
      });
    expect(patchSettings.status).toBe(200);
    expect(patchSettings.body.instagramUrl).toBe("https://www.instagram.com/martincortis");

    const resetSocial = await request(app)
      .patch("/api/admin/settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        whatsappUrl: "https://wa.me/919819319689",
        instagramUrl: "",
        facebookUrl: "",
        twitterUrl: ""
      });
    expect(resetSocial.status).toBe(200);
    expect(resetSocial.body.whatsappUrl).toBe("https://wa.me/919819319689");
    expect(resetSocial.body.instagramUrl).toBeUndefined();
  });

  it("uploads product images, creates/duplicates unpublished product hidden from storefront, and updates inventory", async () => {
    const uploadRes = await request(app)
      .post("/api/admin/uploads")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ dataUrl: TINY_PNG_DATA_URL });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.url).toMatch(/^\/uploads\/.+\.png$/);
    uploadedFiles.push(uploadRes.body.url);

    const staticRes = await request(app).get(uploadRes.body.url);
    expect(staticRes.status).toBe(200);

    const createRes = await request(app)
      .post("/api/admin/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: `Upload Test Cargo ${suffix}`,
        slug: `upload-test-cargo-${suffix}`,
        category: "men",
        color: "Olive",
        price: 2999,
        specs: "Ripstop",
        description: "Created during test",
        image: uploadRes.body.url,
        gallery: [],
        sizes: ["30", "32"],
        stock: {
          "28": 0,
          "30": 5,
          "32": 4,
          "34": 0,
          "36": 0,
          "38": 0,
          "40": 0,
          "42": 0,
          "44": 0,
          S: 0,
          M: 0,
          L: 0,
          XL: 0
        },
        featured: false,
        published: false
      });
    expect(createRes.status).toBe(201);
    createdProductIds.push(createRes.body.id);

    // Unpublished product must NOT appear on public storefront
    const publicLookup = await request(app).get(`/api/products/${createRes.body.id}`);
    expect(publicLookup.status).toBe(404);

    // Inventory bulk update
    const invRes = await request(app)
      .patch("/api/admin/inventory")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        updates: [
          {
            productId: createRes.body.id,
            stock: {
              ...createRes.body.stock,
              "30": 15
            }
          }
        ]
      });
    expect(invRes.status).toBe(200);
    const updatedProd = invRes.body.find((p: { id: string }) => p.id === createRes.body.id);
    expect(updatedProd.stock["30"]).toBe(15);

    // Duplicate
    const dupRes = await request(app)
      .post(`/api/admin/products/${createRes.body.id}/duplicate`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(dupRes.status).toBe(201);
    createdProductIds.push(dupRes.body.id);
    expect(dupRes.body.published).toBe(false);

    // Concurrent stats visit calls with same new visitorId succeed without 500
    const concurrentVisitor = `test-visitor-${suffix}`;
    try {
      const visitResponses = await Promise.all([
        request(app)
          .post("/api/stats/visit")
          .send({ visitorId: concurrentVisitor, isNewSession: true }),
        request(app)
          .post("/api/stats/visit")
          .send({ visitorId: concurrentVisitor, isNewSession: false })
      ]);
      expect(visitResponses.every((res) => res.status === 200)).toBe(true);
    } finally {
      await prisma.siteVisitor.deleteMany({ where: { visitorId: concurrentVisitor } });
    }
  });
});

