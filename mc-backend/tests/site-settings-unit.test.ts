import fs from "fs/promises";
import path from "path";
import type { AdminSection } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { DEFAULT_SITE_SETTINGS } from "../src/lib/constants";
import { signAccessToken } from "../src/lib/jwt";

type Row = {
  id: string;
  heroVideoUrl: string | null;
  heroVideoPosterUrl: string | null;
  heroVideoPosterPublicId: string | null;
  heroVideoPublicId: string | null;
  heroDesktopMediaType: string;
  heroDesktopVideoUrl: string | null;
  heroDesktopVideoPublicId: string | null;
  heroDesktopImageUrl: string | null;
  heroDesktopImagePublicId: string | null;
  heroDesktopPosterUrl: string | null;
  heroDesktopPosterPublicId: string | null;
  heroDesktopFocus: string;
  heroMobileMediaType: string;
  heroMobileVideoUrl: string | null;
  heroMobileVideoPublicId: string | null;
  heroMobileImageUrl: string | null;
  heroMobileImagePublicId: string | null;
  heroMobilePosterUrl: string | null;
  heroMobilePosterPublicId: string | null;
  heroMobileFocus: string;
  heroMobileUseDesktop: boolean;
  heroOverlayStrength: number;
  heroHeadline: string;
  heroButtonText: string;
  heroButtonLink: string;
  updatedAt: Date;
  updatedBy: string | null;
};

const { users, state, mockPrisma } = vi.hoisted(() => {
  const usersMap = {
    admin: {
      id: "u-admin",
      name: "Master Admin",
      email: "admin@morrisandmiller.com",
      mobile: "9820000001",
      role: "admin" as const,
      blocked: false,
      permissions: [] as AdminSection[],
      mustChangePassword: false
    },
    staff: {
      id: "u-staff",
      name: "Settings Staff",
      email: "staff@morrisandmiller.com",
      mobile: "9820000002",
      role: "staff" as const,
      blocked: false,
      permissions: ["settings"] as AdminSection[],
      mustChangePassword: false
    },
    customer: {
      id: "u-customer",
      name: "Regular Customer",
      email: "customer@example.com",
      mobile: "9820000003",
      role: "customer" as const,
      blocked: false,
      permissions: [] as AdminSection[],
      mustChangePassword: false
    }
  };

  const makeDefaultRow = (): Row => ({
    id: "default",
    heroVideoUrl: "/assets/hero-loop.mp4",
    heroVideoPosterUrl: null,
    heroVideoPosterPublicId: null,
    heroVideoPublicId: null,
    heroDesktopMediaType: "video",
    heroDesktopVideoUrl: "/assets/hero-loop.mp4",
    heroDesktopVideoPublicId: null,
    heroDesktopImageUrl: "/assets/hero-desktop.webp",
    heroDesktopImagePublicId: null,
    heroDesktopPosterUrl: null,
    heroDesktopPosterPublicId: null,
    heroDesktopFocus: "right",
    heroMobileMediaType: "video",
    heroMobileVideoUrl: null,
    heroMobileVideoPublicId: null,
    heroMobileImageUrl: null,
    heroMobileImagePublicId: null,
    heroMobilePosterUrl: null,
    heroMobilePosterPublicId: null,
    heroMobileFocus: "center",
    heroMobileUseDesktop: true,
    heroOverlayStrength: 55,
    heroHeadline: "Tailored with\nprecision.",
    heroButtonText: "Shop Now",
    heroButtonLink: "/men",
    updatedAt: new Date("2026-12-21T00:00:00.000Z"),
    updatedBy: null
  });

  const st: { dbRow: Row; auditLogs: Array<Record<string, unknown>> } = {
    dbRow: makeDefaultRow(),
    auditLogs: []
  };

  const prismaStub = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        Object.values(usersMap).find((u) => u.id === where.id) ?? null
      )
    },
    siteSettings: {
      upsert: vi.fn(async () => ({ ...st.dbRow })),
      update: vi.fn(async ({ data }: { data: Partial<Row> }) => {
        st.dbRow = {
          ...st.dbRow,
          ...data,
          updatedAt: new Date()
        };
        return { ...st.dbRow };
      })
    },
    activityLog: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        st.auditLogs.push(data);
        return data;
      })
    },
    $transaction: vi.fn(async <T>(fn: (tx: typeof prismaStub) => Promise<T>) => fn(prismaStub)),
    $queryRaw: vi.fn(async () => [{ "?column?": 1 }]),
    $disconnect: vi.fn(async () => undefined)
  };

  return { users: usersMap, state: st, mockPrisma: prismaStub };
});

vi.mock("../src/lib/prisma", () => ({ prisma: mockPrisma }));

import { createApp } from "../src/app";
import {
  isValidHeroButtonLink,
  isValidHeroImageUrl,
  isValidHeroVideoUrl,
  sanitizeText
} from "../src/modules/siteSettings/siteSettings.schemas";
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

const FAKE_VALID_WEBM = Buffer.concat([
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84]),
  Buffer.from("webm", "ascii"),
  Buffer.alloc(16, 0x00)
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

function tokenFor(user: (typeof users)[keyof typeof users]): string {
  return signAccessToken({
    sub: user.id,
    role: user.role,
    permissions: user.permissions,
    mustChangePassword: user.mustChangePassword,
    email: user.email,
    name: user.name,
    mobile: user.mobile
  });
}

describe("Hero manager API (desktop & mobile media, image/video, focus, overlay, security)", () => {
  const adminToken = tokenFor(users.admin);
  const staffToken = tokenFor(users.staff);
  const customerToken = tokenFor(users.customer);
  const createdPublicIds = new Set<string>();

  beforeEach(() => {
    state.dbRow = {
      id: "default",
      heroVideoUrl: DEFAULT_SITE_SETTINGS.heroVideoUrl,
      heroVideoPosterUrl: null,
      heroVideoPosterPublicId: null,
      heroVideoPublicId: null,
      heroDesktopMediaType: "video",
      heroDesktopVideoUrl: DEFAULT_SITE_SETTINGS.heroDesktopVideoUrl,
      heroDesktopVideoPublicId: null,
      heroDesktopImageUrl: DEFAULT_SITE_SETTINGS.heroDesktopImageUrl,
      heroDesktopImagePublicId: null,
      heroDesktopPosterUrl: null,
      heroDesktopPosterPublicId: null,
      heroDesktopFocus: "right",
      heroMobileMediaType: "video",
      heroMobileVideoUrl: null,
      heroMobileVideoPublicId: null,
      heroMobileImageUrl: null,
      heroMobileImagePublicId: null,
      heroMobilePosterUrl: null,
      heroMobilePosterPublicId: null,
      heroMobileFocus: "center",
      heroMobileUseDesktop: true,
      heroOverlayStrength: 55,
      heroHeadline: DEFAULT_SITE_SETTINGS.heroHeadline,
      heroButtonText: DEFAULT_SITE_SETTINGS.heroButtonText,
      heroButtonLink: DEFAULT_SITE_SETTINGS.heroButtonLink,
      updatedAt: new Date("2026-12-21T00:00:00.000Z"),
      updatedBy: null
    };
    state.auditLogs.length = 0;
  });

  afterAll(async () => {
    for (const pid of createdPublicIds) {
      await deleteUploadedMedia(pid).catch(() => undefined);
    }
  });

  it("validates URLs, links, and sanitizes text inputs", () => {
    expect(isValidHeroVideoUrl("/assets/hero-loop.mp4")).toBe(true);
    expect(isValidHeroVideoUrl("https://cdn.morrisandmiller.com/hero.mp4")).toBe(true);
    expect(isValidHeroVideoUrl("https://cdn.morrisandmiller.com/hero.webm?v=1")).toBe(true);
    expect(isValidHeroVideoUrl("http://cdn.morrisandmiller.com/hero.mp4")).toBe(false);
    expect(isValidHeroVideoUrl("https://cdn.morrisandmiller.com/index.html")).toBe(false);

    expect(isValidHeroImageUrl("/assets/hero-desktop.webp")).toBe(true);
    expect(isValidHeroImageUrl("https://cdn.morrisandmiller.com/hero.webp")).toBe(true);
    expect(isValidHeroImageUrl("http://cdn.morrisandmiller.com/hero.webp")).toBe(false);
    expect(isValidHeroImageUrl("data:image/png;base64,abc")).toBe(false);

    expect(isValidHeroButtonLink("/men")).toBe(true);
    expect(isValidHeroButtonLink("https://morrisandmiller.com/men")).toBe(true);
    expect(isValidHeroButtonLink("//evil.com")).toBe(false);
    expect(isValidHeroButtonLink("http://example.com")).toBe(false);
    expect(isValidHeroButtonLink("javascript:alert(1)")).toBe(false);

    expect(
      sanitizeText("<script>alert(1)</script>Tailored with\n<b>precision.</b>", {
        allowNewlines: true
      })
    ).toBe("Tailored with\nprecision.");
    expect(sanitizeText("<b>Shop Now</b>")).toBe("Shop Now");
  });

  it("serves public defaults (desktop video + seeded desktop image slot + overlay 55 + mobile reuses desktop) without internal fields", async () => {
    const res = await request(app).get("/api/site-settings");
    expect(res.status).toBe(200);
    expect(res.body.hero_desktop_media_type).toBe("video");
    expect(res.body.hero_desktop_video_url).toBe("/assets/hero-loop.mp4");
    expect(res.body.hero_desktop_image_url).toBe("/assets/hero-desktop.webp");
    expect(res.body.hero_desktop_focus).toBe("right");
    expect(res.body.hero_mobile_use_desktop).toBe(true);
    expect(res.body.hero_overlay_strength).toBe(55);
    expect(res.body.hero_video_url).toBe("/assets/hero-loop.mp4");
    expect(res.body.hero_desktop_video_public_id).toBeUndefined();
    expect(res.body.hero_mobile_image_public_id).toBeUndefined();
    expect(res.body.updated_by).toBeUndefined();
  });

  it("blocks unauthenticated (401), customer (403), and staff (403) access", async () => {
    expect((await request(app).get("/api/admin/site-settings")).status).toBe(401);
    expect((await request(app).patch("/api/admin/site-settings").send({})).status).toBe(401);
    expect((await request(app).post("/api/admin/site-settings/reset")).status).toBe(401);
    expect(
      (
        await request(app)
          .post("/api/admin/site-settings/upload?resourceType=video&target=desktop")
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
            .send({ hero_overlay_strength: 20 })
        ).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .post("/api/admin/site-settings/reset")
            .set("Authorization", `Bearer ${token}`)
            .send({ scope: "desktop" })
        ).status
      ).toBe(403);
    }
  });

  it("enforces per-slot file types and size limits (25/15 MB video, 5/3 MB image)", async () => {
    // Wrong file type / spoofed QuickTime
    const movMime = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video&target=desktop")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/quicktime")
      .send(FAKE_MOV);
    expect(movMime.status).toBe(400);

    const movSpoof = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video&target=mobile")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(FAKE_MOV);
    expect(movSpoof.status).toBe(400);

    const textAsImage = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image&target=mobile&slot=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(Buffer.from("not an image"));
    expect(textAsImage.status).toBe(400);

    // Desktop video > 25 MB
    const bigDesktopVideo = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video&target=desktop&slot=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(Buffer.concat([FAKE_VALID_MP4, Buffer.alloc(MAX_DESKTOP_VIDEO_BYTES + 16)]));
    expect([400, 413]).toContain(bigDesktopVideo.status);
    expect(bigDesktopVideo.body.error).toMatch(/25 MB/i);

    // Mobile video > 15 MB
    const bigMobileVideo = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video&target=mobile&slot=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(Buffer.concat([FAKE_VALID_MP4, Buffer.alloc(MAX_MOBILE_VIDEO_BYTES + 16)]));
    expect(bigMobileVideo.status).toBe(400);
    expect(bigMobileVideo.body.error).toMatch(/15 MB/i);

    // Desktop image > 5 MB
    const bigDesktopImage = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image&target=desktop&slot=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(Buffer.concat([TINY_PNG_BUFFER, Buffer.alloc(MAX_DESKTOP_IMAGE_BYTES + 16)]));
    expect(bigDesktopImage.status).toBe(400);
    expect(bigDesktopImage.body.error).toMatch(/5 MB/i);

    // Mobile image > 3 MB
    const bigMobileImage = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image&target=mobile&slot=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(Buffer.concat([TINY_PNG_BUFFER, Buffer.alloc(MAX_MOBILE_IMAGE_BYTES + 16)]));
    expect(bigMobileImage.status).toBe(400);
    expect(bigMobileImage.body.error).toMatch(/3 MB/i);
  });

  it("supports desktop-only image mode, separate desktop+mobile media, focus, overlay bounds, cleanup on replace, and scoped resets", async () => {
    // Reject out-of-range overlay strength & invalid focus
    expect(
      (
        await request(app)
          .patch("/api/admin/site-settings")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ hero_overlay_strength: 85 })
      ).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch("/api/admin/site-settings")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ hero_desktop_focus: "top" })
      ).status
    ).toBe(400);

    // Reject enabling separate mobile media without providing media
    expect(
      (
        await request(app)
          .patch("/api/admin/site-settings")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ hero_mobile_use_desktop: false, hero_mobile_media_type: "image" })
      ).status
    ).toBe(400);

    // 1. Desktop image-only mode (mobile reuses desktop)
    const desktopImg1 = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image&target=desktop&slot=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(TINY_PNG_BUFFER);
    expect(desktopImg1.status).toBe(201);
    createdPublicIds.add(desktopImg1.body.publicId);

    const saveDesktopOnly = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_desktop_media_type: "image",
        hero_desktop_image_url: desktopImg1.body.url,
        hero_desktop_image_public_id: desktopImg1.body.publicId,
        hero_desktop_focus: "right",
        hero_mobile_use_desktop: true,
        hero_overlay_strength: 40,
        hero_headline: "<script>bad()</script>Precision\nTailoring",
        hero_button_text: "<b>Shop Now</b>",
        hero_button_link: "/men"
      });
    expect(saveDesktopOnly.status).toBe(200);
    expect(saveDesktopOnly.body.hero_desktop_media_type).toBe("image");
    expect(saveDesktopOnly.body.hero_mobile_use_desktop).toBe(true);
    expect(saveDesktopOnly.body.hero_overlay_strength).toBe(40);
    expect(saveDesktopOnly.body.hero_headline).toBe("Precision\nTailoring");

    // 2. Add separate mobile video
    const mobileVid = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video&target=mobile&slot=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/webm")
      .send(FAKE_VALID_WEBM);
    expect(mobileVid.status).toBe(201);
    createdPublicIds.add(mobileVid.body.publicId);

    const saveBoth = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_mobile_use_desktop: false,
        hero_mobile_media_type: "video",
        hero_mobile_video_url: mobileVid.body.url,
        hero_mobile_video_public_id: mobileVid.body.publicId,
        hero_mobile_focus: "left"
      });
    expect(saveBoth.status).toBe(200);
    expect(saveBoth.body.hero_mobile_use_desktop).toBe(false);
    expect(saveBoth.body.hero_mobile_focus).toBe("left");

    // Active upload protected with 409
    const delActive = await request(app)
      .delete("/api/admin/site-settings/upload")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ publicId: mobileVid.body.publicId });
    expect(delActive.status).toBe(409);

    // 3. Replace desktop image -> old desktop image MUST be deleted
    const desktopImg2 = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image&target=desktop&slot=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(TINY_PNG_BUFFER);
    expect(desktopImg2.status).toBe(201);
    createdPublicIds.add(desktopImg2.body.publicId);

    const replaced = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_desktop_image_url: desktopImg2.body.url,
        hero_desktop_image_public_id: desktopImg2.body.publicId
      });
    expect(replaced.status).toBe(200);
    expect(await fileExists(localFilePath(desktopImg1.body.publicId))).toBe(false);
    expect(await fileExists(localFilePath(desktopImg2.body.publicId))).toBe(true);

    // 4. Reset desktop ONLY -> desktop image deleted, mobile video kept intact!
    const resetDesktop = await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ scope: "desktop" });
    expect(resetDesktop.status).toBe(200);
    expect(resetDesktop.body.hero_desktop_media_type).toBe("video");
    expect(resetDesktop.body.hero_desktop_video_url).toBe("/assets/hero-loop.mp4");
    expect(resetDesktop.body.hero_desktop_image_url).toBe("/assets/hero-desktop.webp");
    expect(resetDesktop.body.hero_desktop_focus).toBe("right");
    expect(resetDesktop.body.hero_mobile_use_desktop).toBe(false);
    expect(await fileExists(localFilePath(desktopImg2.body.publicId))).toBe(false);
    expect(await fileExists(localFilePath(mobileVid.body.publicId))).toBe(true);

    // 5. Reset mobile ONLY -> mobile video deleted, reuses desktop again
    const resetMobile = await request(app)
      .post("/api/admin/site-settings/reset")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ scope: "mobile" });
    expect(resetMobile.status).toBe(200);
    expect(resetMobile.body.hero_mobile_use_desktop).toBe(true);
    expect(resetMobile.body.hero_mobile_video_url).toBeNull();
    expect(await fileExists(localFilePath(mobileVid.body.publicId))).toBe(false);

    // Built-in default files are never deleted
    expect(await deleteUploadedMedia("/assets/hero-loop.mp4")).toBe(false);
    expect(await deleteUploadedMedia("/assets/hero-desktop.webp")).toBe(false);
    expect(await deleteUploadedMedia("local:../package.json")).toBe(false);
    expect(
      await fileExists(
        path.resolve(process.cwd(), "..", "frontend", "public", "assets", "hero-loop.mp4")
      )
    ).toBe(true);
  });
});
