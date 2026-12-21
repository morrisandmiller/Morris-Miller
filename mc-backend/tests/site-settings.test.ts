import fs from "fs/promises";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import {
  deleteUploadedMedia,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  UPLOADS_DIR
} from "../src/modules/uploads/uploads.service";

const app = createApp();

// Minimal valid MP4 header (ftypisom)
const FAKE_VALID_MP4 = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypisom", "ascii"),
  Buffer.from([0x00, 0x00, 0x02, 0x00]),
  Buffer.from("isomiso2mp41", "ascii")
]);

// Minimal QuickTime MOV header (ftypqt  ) - must be rejected
const FAKE_MOV = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x14]),
  Buffer.from("ftypqt  ", "ascii"),
  Buffer.from([0x00, 0x00, 0x02, 0x00])
]);

// Minimal EBML WebM header
const FAKE_VALID_WEBM = Buffer.concat([
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84]),
  Buffer.from("webm", "ascii"),
  Buffer.alloc(16, 0x00)
]);

// 1x1 transparent PNG
const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

function localFilePath(publicId: string): string {
  const fileName = publicId.replace(/^local:/, "");
  return path.join(UPLOADS_DIR, fileName);
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

describe("Site Settings & Home Page Hero Video", () => {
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

    // Create a staff account WITH "settings" permission to verify admin-only enforcement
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

    // Ensure clean default state before running tests
    await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`);
  });

  afterAll(async () => {
    await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`)
      .catch(() => undefined);

    for (const pid of cleanupPublicIds) {
      await deleteUploadedMedia(pid).catch(() => undefined);
    }

    if (customerId) {
      await prisma.user.deleteMany({ where: { id: customerId } });
    }
    if (staffId) {
      await prisma.user.deleteMany({ where: { id: staffId } });
    }
    await prisma.$disconnect();
  });

  it("exposes public read access with seeded defaults and hides admin-only fields", async () => {
    const res = await request(app).get("/api/site-settings");
    expect(res.status).toBe(200);
    expect(res.body.hero_video_url).toBe("/assets/hero-loop.mp4");
    expect(res.body.hero_headline).toBe("Tailored with\nprecision.");
    expect(res.body.hero_button_text).toBe("Shop Now");
    expect(res.body.hero_button_link).toBe("/men");
    expect(res.body.hero_video_public_id).toBeUndefined();
    expect(res.body.updated_by).toBeUndefined();
  });

  it("blocks unauthenticated (401), customer (403), and staff (403) access", async () => {
    expect((await request(app).get("/api/admin/site-settings")).status).toBe(401);
    expect(
      (await request(app).patch("/api/admin/site-settings").send({ hero_button_text: "Hack" }))
        .status
    ).toBe(401);
    expect((await request(app).post("/api/admin/site-settings/reset")).status).toBe(401);
    expect(
      (
        await request(app)
          .post("/api/admin/site-settings/upload?resourceType=video")
          .set("Content-Type", "video/mp4")
          .send(FAKE_VALID_MP4)
      ).status
    ).toBe(401);

    for (const token of [customerToken, staffToken]) {
      expect(
        (
          await request(app)
            .get("/api/admin/site-settings")
            .set("Authorization", `Bearer ${token}`)
        ).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .patch("/api/admin/site-settings")
            .set("Authorization", `Bearer ${token}`)
            .send({ hero_button_text: "Blocked" })
        ).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .post("/api/admin/site-settings/reset")
            .set("Authorization", `Bearer ${token}`)
        ).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .post("/api/admin/site-settings/upload?resourceType=video")
            .set("Authorization", `Bearer ${token}`)
            .set("Content-Type", "video/mp4")
            .send(FAKE_VALID_MP4)
        ).status
      ).toBe(403);
    }
  });

  it("rejects wrong file types, spoofed headers, and oversized files", async () => {
    // Disallowed MIME type
    const movMimeRes = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/quicktime")
      .send(FAKE_MOV);
    expect(movMimeRes.status).toBe(400);

    // QuickTime bytes spoofed as video/mp4
    const movSpoofRes = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(FAKE_MOV);
    expect(movSpoofRes.status).toBe(400);

    // Plain text spoofed as video/mp4
    const textSpoofRes = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(Buffer.from("not a real video file"));
    expect(textSpoofRes.status).toBe(400);

    // Oversized video (> 25 MB)
    const oversizedVideo = Buffer.concat([FAKE_VALID_MP4, Buffer.alloc(MAX_VIDEO_BYTES + 16)]);
    const bigRes = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(oversizedVideo);
    expect([400, 413]).toContain(bigRes.status);
    expect(bigRes.body.error).toMatch(/25 MB/i);

    // Oversized poster (> 5 MB)
    const oversizedImage = Buffer.concat([TINY_PNG_BUFFER, Buffer.alloc(MAX_IMAGE_BYTES + 16)]);
    const bigImgRes = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(oversizedImage);
    expect(bigImgRes.status).toBe(400);
    expect(bigImgRes.body.error).toMatch(/5 MB/i);
  });

  it("validates URLs, sanitizes text inputs, and rejects unsafe links", async () => {
    // Non-HTTPS video URL
    expect(
      (
        await request(app)
          .patch("/api/admin/site-settings")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ hero_video_url: "http://example.com/hero.mp4" })
      ).status
    ).toBe(400);

    // HTTPS video URL without .mp4/.webm extension
    expect(
      (
        await request(app)
          .patch("/api/admin/site-settings")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ hero_video_url: "https://example.com/page.html" })
      ).status
    ).toBe(400);

    // Unsafe button links
    for (const badLink of ["javascript:alert(1)", "//evil.com/phish", "http://example.com"]) {
      expect(
        (
          await request(app)
            .patch("/api/admin/site-settings")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hero_button_link: badLink })
        ).status
      ).toBe(400);
    }

    // Valid HTTPS URL + sanitized headline/button text
    const okRes = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_video_url: "https://cdn.example.com/hero-season.mp4",
        hero_headline: "<script>alert(1)</script>New\n<b>Collection</b>",
        hero_button_text: "<b>Explore Now</b>",
        hero_button_link: "/women"
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.hero_video_url).toBe("https://cdn.example.com/hero-season.mp4");
    expect(okRes.body.hero_video_public_id).toBeNull();
    expect(okRes.body.hero_headline).toBe("New\nCollection");
    expect(okRes.body.hero_button_text).toBe("Explore Now");
    expect(okRes.body.hero_button_link).toBe("/women");
    expect(okRes.body.updated_by).toBeTruthy();
  });

  it("uploads MP4, replaces with WebM deleting the old file, protects active upload, and resets without deleting default", async () => {
    // 1. Upload first MP4 + PNG poster
    const mp4Upload = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(FAKE_VALID_MP4);
    expect(mp4Upload.status).toBe(201);
    expect(mp4Upload.body.url).toMatch(/^\/uploads\/hero-.+\.mp4$/);
    expect(mp4Upload.body.publicId).toMatch(/^local:hero-.+\.mp4$/);
    cleanupPublicIds.add(mp4Upload.body.publicId);

    const posterUpload = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(TINY_PNG_BUFFER);
    expect(posterUpload.status).toBe(201);
    cleanupPublicIds.add(posterUpload.body.publicId);

    const mp4Path = localFilePath(mp4Upload.body.publicId);
    const posterPath = localFilePath(posterUpload.body.publicId);
    expect(await fileExists(mp4Path)).toBe(true);
    expect(await fileExists(posterPath)).toBe(true);

    // Save first video + poster
    const save1 = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_video_url: mp4Upload.body.url,
        hero_video_public_id: mp4Upload.body.publicId,
        hero_video_poster_url: posterUpload.body.url,
        hero_video_poster_public_id: posterUpload.body.publicId
      });
    expect(save1.status).toBe(200);

    // Attempting to delete currently active video via orphan cleanup must return 409
    const deleteActive = await request(app)
      .delete("/api/admin/site-settings/upload")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ publicId: mp4Upload.body.publicId });
    expect(deleteActive.status).toBe(409);

    // 2. Upload replacement WebM and save -> old MP4 MUST be deleted!
    const webmUpload = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/webm")
      .send(FAKE_VALID_WEBM);
    expect(webmUpload.status).toBe(201);
    expect(webmUpload.body.url).toMatch(/^\/uploads\/hero-.+\.webm$/);
    cleanupPublicIds.add(webmUpload.body.publicId);

    const webmPath = localFilePath(webmUpload.body.publicId);
    expect(await fileExists(webmPath)).toBe(true);

    const save2 = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_video_url: webmUpload.body.url,
        hero_video_public_id: webmUpload.body.publicId
      });
    expect(save2.status).toBe(200);
    expect(await fileExists(mp4Path)).toBe(false);
    expect(await fileExists(webmPath)).toBe(true);

    // 3. Reset to default -> WebM and poster deleted, built-in default preserved
    const resetRes = await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.hero_video_url).toBe("/assets/hero-loop.mp4");
    expect(resetRes.body.hero_video_public_id).toBeNull();
    expect(resetRes.body.hero_video_poster_url).toBeNull();
    expect(resetRes.body.hero_headline).toBe("Tailored with\nprecision.");
    expect(resetRes.body.hero_button_text).toBe("Shop Now");
    expect(resetRes.body.hero_button_link).toBe("/men");

    expect(await fileExists(webmPath)).toBe(false);
    expect(await fileExists(posterPath)).toBe(false);

    // deleteUploadedMedia never deletes built-in default asset
    expect(await deleteUploadedMedia("/assets/hero-loop.mp4")).toBe(false);
    const defaultHeroAsset = path.resolve(
      process.cwd(),
      "..",
      "frontend",
      "public",
      "assets",
      "hero-loop.mp4"
    );
    expect(await fileExists(defaultHeroAsset)).toBe(true);
  });
});
