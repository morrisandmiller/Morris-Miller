import fs from "fs/promises";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import {
  deleteUploadedMedia,
  MAX_DESKTOP_IMAGE_BYTES,
  MAX_DESKTOP_VIDEO_BYTES,
  MAX_MOBILE_IMAGE_BYTES,
  MAX_MOBILE_VIDEO_BYTES,
  UPLOADS_DIR
} from "../src/modules/uploads/uploads.service";

const app = createApp();

const FAKE_VALID_MP4 = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypisom", "ascii"),
  Buffer.from([0x00, 0x00, 0x02, 0x00]),
  Buffer.from("isomiso2mp41", "ascii")
]);

const FAKE_MOV = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x14]),
  Buffer.from("ftypqt  ", "ascii"),
  Buffer.from([0x00, 0x00, 0x02, 0x00])
]);

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

function localFilePath(publicId: string): string {
  return path.join(UPLOADS_DIR, publicId.replace(/^local:/, ""));
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

describe("Site Settings & Desktop/Mobile Hero Manager (PostgreSQL integration)", () => {
  const suffix = Date.now().toString(36);
  let adminToken = "";
  let customerToken = "";
  let staffToken = "";
  let customerId = "";
  let staffId = "";
  const cleanupPublicIds = new Set<string>();

  beforeAll(async () => {
    const [admRes, custRes] = await Promise.all([
      request(app).post("/api/auth/login").send({
        identifier: "admin@morrisandmiller.com",
        password: "Admin@123"
      }),
      request(app).post("/api/auth/signup").send({
        name: "Hero Test Customer",
        email: `hero-cust-${suffix}@example.com`,
        mobile: `94${String(Math.floor(10000000 + Math.random() * 89999999))}`,
        password: "Password1"
      })
    ]);
    adminToken = admRes.body.accessToken;
    customerToken = custRes.body.accessToken;
    customerId = custRes.body.user.id;

    const staffCreate = await request(app)
      .post("/api/admin/staff")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Hero Test Staff",
        email: `hero-staff-${suffix}@example.com`,
        password: "StaffPassword1",
        permissions: ["settings"]
      });
    staffId = staffCreate.body.staff.id;
    const staffLogin = await request(app).post("/api/auth/login").send({
      identifier: `hero-staff-${suffix}@example.com`,
      password: "StaffPassword1"
    });
    staffToken = staffLogin.body.accessToken;

    await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ scope: "all" });
  });

  afterAll(async () => {
    await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ scope: "all" })
      .catch(() => undefined);

    for (const pid of cleanupPublicIds) {
      await deleteUploadedMedia(pid).catch(() => undefined);
    }

    if (customerId) await prisma.user.deleteMany({ where: { id: customerId } });
    if (staffId) await prisma.user.deleteMany({ where: { id: staffId } });
    await prisma.$disconnect();
  });

  it("exposes seeded defaults publicly without leaking admin fields", async () => {
    const res = await request(app).get("/api/site-settings");
    expect(res.status).toBe(200);
    expect(res.body.hero_desktop_media_type).toBe("video");
    expect(res.body.hero_desktop_video_url).toBe("/assets/hero-loop.mp4");
    expect(res.body.hero_desktop_image_url).toBe("/assets/hero-desktop.webp");
    expect(res.body.hero_desktop_focus).toBe("right");
    expect(res.body.hero_mobile_use_desktop).toBe(true);
    expect(res.body.hero_overlay_strength).toBe(55);
    expect(res.body.hero_desktop_video_public_id).toBeUndefined();
    expect(res.body.updated_by).toBeUndefined();
  });

  it("blocks unauthenticated (401), customer (403), and staff (403)", async () => {
    expect((await request(app).get("/api/admin/site-settings")).status).toBe(401);
    for (const token of [customerToken, staffToken]) {
      expect(
        (
          await request(app)
            .patch("/api/admin/site-settings")
            .set("Authorization", `Bearer ${token}`)
            .send({ hero_overlay_strength: 25 })
        ).status
      ).toBe(403);
    }
  });

  it("enforces file types and per-slot size limits", async () => {
    expect(
      (
        await request(app)
          .post("/api/admin/site-settings/upload?resourceType=video&target=desktop")
          .set("Authorization", `Bearer ${adminToken}`)
          .set("Content-Type", "video/mp4")
          .send(FAKE_MOV)
      ).status
    ).toBe(400);

    const bigDesktopVid = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video&target=desktop")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(Buffer.concat([FAKE_VALID_MP4, Buffer.alloc(MAX_DESKTOP_VIDEO_BYTES + 16)]));
    expect([400, 413]).toContain(bigDesktopVid.status);

    expect(
      (
        await request(app)
          .post("/api/admin/site-settings/upload?resourceType=video&target=mobile")
          .set("Authorization", `Bearer ${adminToken}`)
          .set("Content-Type", "video/mp4")
          .send(Buffer.concat([FAKE_VALID_MP4, Buffer.alloc(MAX_MOBILE_VIDEO_BYTES + 16)]))
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post("/api/admin/site-settings/upload?resourceType=image&target=desktop")
          .set("Authorization", `Bearer ${adminToken}`)
          .set("Content-Type", "image/png")
          .send(Buffer.concat([TINY_PNG_BUFFER, Buffer.alloc(MAX_DESKTOP_IMAGE_BYTES + 16)]))
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post("/api/admin/site-settings/upload?resourceType=image&target=mobile")
          .set("Authorization", `Bearer ${adminToken}`)
          .set("Content-Type", "image/png")
          .send(Buffer.concat([TINY_PNG_BUFFER, Buffer.alloc(MAX_MOBILE_IMAGE_BYTES + 16)]))
      ).status
    ).toBe(400);
  });

  it("saves desktop image + mobile image, cleans up replaced files, and supports scoped reset", async () => {
    const d1 = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image&target=desktop&slot=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(TINY_PNG_BUFFER);
    cleanupPublicIds.add(d1.body.publicId);

    const m1 = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image&target=mobile&slot=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(TINY_PNG_BUFFER);
    cleanupPublicIds.add(m1.body.publicId);

    const save = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_desktop_media_type: "image",
        hero_desktop_image_url: d1.body.url,
        hero_desktop_image_public_id: d1.body.publicId,
        hero_desktop_focus: "right",
        hero_mobile_use_desktop: false,
        hero_mobile_media_type: "image",
        hero_mobile_image_url: m1.body.url,
        hero_mobile_image_public_id: m1.body.publicId,
        hero_mobile_focus: "center",
        hero_overlay_strength: 60
      });
    expect(save.status).toBe(200);

    const resetDesktop = await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ scope: "desktop" });
    expect(resetDesktop.status).toBe(200);
    expect(await fileExists(localFilePath(d1.body.publicId))).toBe(false);
    expect(await fileExists(localFilePath(m1.body.publicId))).toBe(true);

    const resetMobile = await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ scope: "mobile" });
    expect(resetMobile.status).toBe(200);
    expect(await fileExists(localFilePath(m1.body.publicId))).toBe(false);
  });
});
