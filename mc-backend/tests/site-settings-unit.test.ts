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
  heroHeadline: string;
  heroButtonText: string;
  heroButtonLink: string;
  updatedAt: Date;
  updatedBy: string | null;
};

const { users, state, mockPrisma } = vi.hoisted(() => {
  const defaultHeadline = "Tailored with\nprecision.";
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

  const st: { dbRow: Row; auditLogs: Array<Record<string, unknown>> } = {
    dbRow: {
      id: "default",
      heroVideoUrl: "/assets/hero-loop.mp4",
      heroVideoPosterUrl: null,
      heroVideoPosterPublicId: null,
      heroVideoPublicId: null,
      heroHeadline: defaultHeadline,
      heroButtonText: "Shop Now",
      heroButtonLink: "/men",
      updatedAt: new Date("2026-12-21T00:00:00.000Z"),
      updatedBy: null
    },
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
  isValidHeroPosterUrl,
  isValidHeroVideoUrl,
  sanitizeText
} from "../src/modules/siteSettings/siteSettings.schemas";
import {
  deleteUploadedMedia,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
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

describe("Site settings unit & HTTP flow (mocked Prisma, real Express & storage)", () => {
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
    expect(isValidHeroVideoUrl("javascript:alert(1)")).toBe(false);

    expect(isValidHeroPosterUrl("")).toBe(true);
    expect(isValidHeroPosterUrl("https://cdn.morrisandmiller.com/poster.jpg")).toBe(true);
    expect(isValidHeroPosterUrl("http://cdn.morrisandmiller.com/poster.jpg")).toBe(false);
    expect(isValidHeroPosterUrl("data:image/png;base64,abc")).toBe(false);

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

  it("serves public site-settings without leaking internal fields", async () => {
    const res = await request(app).get("/api/site-settings");
    expect(res.status).toBe(200);
    expect(res.body.hero_video_url).toBe("/assets/hero-loop.mp4");
    expect(res.body.hero_headline).toBe("Tailored with\nprecision.");
    expect(res.body.hero_button_text).toBe("Shop Now");
    expect(res.body.hero_button_link).toBe("/men");
    expect(res.body.hero_video_public_id).toBeUndefined();
    expect(res.body.updated_by).toBeUndefined();
  });

  it("enforces 401 unauthenticated and 403 for customer and staff (even with settings permission)", async () => {
    expect((await request(app).get("/api/admin/site-settings")).status).toBe(401);
    expect((await request(app).patch("/api/admin/site-settings").send({})).status).toBe(401);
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

  it("blocks wrong file types, spoofed headers, and oversized videos/posters", async () => {
    const movMime = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/quicktime")
      .send(FAKE_MOV);
    expect(movMime.status).toBe(400);

    const movSpoof = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(FAKE_MOV);
    expect(movSpoof.status).toBe(400);

    const textSpoof = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(Buffer.from("plain text disguised as mp4"));
    expect(textSpoof.status).toBe(400);

    const tooBigVideo = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(Buffer.concat([FAKE_VALID_MP4, Buffer.alloc(MAX_VIDEO_BYTES + 16)]));
    expect([400, 413]).toContain(tooBigVideo.status);
    expect(tooBigVideo.body.error).toMatch(/25 MB/i);

    const tooBigPoster = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(Buffer.concat([TINY_PNG_BUFFER, Buffer.alloc(MAX_IMAGE_BYTES + 16)]));
    expect(tooBigPoster.status).toBe(400);
    expect(tooBigPoster.body.error).toMatch(/5 MB/i);
  });

  it("uploads MP4, protects active upload, replaces with WebM deleting old file, and resets safely", async () => {
    const mp4 = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(FAKE_VALID_MP4);
    expect(mp4.status).toBe(201);
    createdPublicIds.add(mp4.body.publicId);

    const poster = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=image")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "image/png")
      .send(TINY_PNG_BUFFER);
    expect(poster.status).toBe(201);
    createdPublicIds.add(poster.body.publicId);

    const mp4Path = localFilePath(mp4.body.publicId);
    const posterPath = localFilePath(poster.body.publicId);
    expect(await fileExists(mp4Path)).toBe(true);
    expect(await fileExists(posterPath)).toBe(true);

    const save1 = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_video_url: mp4.body.url,
        hero_video_public_id: mp4.body.publicId,
        hero_video_poster_url: poster.body.url,
        hero_video_poster_public_id: poster.body.publicId,
        hero_headline: "<script>evil()</script>Crafted for\nmovement.",
        hero_button_text: "<b>Shop Cargos</b>",
        hero_button_link: "/men"
      });
    expect(save1.status).toBe(200);
    expect(save1.body.hero_headline).toBe("Crafted for\nmovement.");
    expect(save1.body.hero_button_text).toBe("Shop Cargos");
    expect(save1.body.updated_by).toBe("Master Admin");
    expect(state.auditLogs.length).toBe(1);

    // Public endpoint reflects update immediately
    const pub = await request(app).get("/api/site-settings");
    expect(pub.body.hero_video_url).toBe(mp4.body.url);
    expect(pub.body.hero_video_poster_url).toBe(poster.body.url);
    expect(pub.body.hero_headline).toBe("Crafted for\nmovement.");

    // Cannot delete active video via cleanup endpoint
    const activeDel = await request(app)
      .delete("/api/admin/site-settings/upload")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ publicId: mp4.body.publicId });
    expect(activeDel.status).toBe(409);

    // Replace with WebM -> old MP4 MUST be deleted
    const webm = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/webm")
      .send(FAKE_VALID_WEBM);
    expect(webm.status).toBe(201);
    createdPublicIds.add(webm.body.publicId);
    const webmPath = localFilePath(webm.body.publicId);
    expect(await fileExists(webmPath)).toBe(true);

    const save2 = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_video_url: webm.body.url,
        hero_video_public_id: webm.body.publicId
      });
    expect(save2.status).toBe(200);
    expect(await fileExists(mp4Path)).toBe(false);
    expect(await fileExists(webmPath)).toBe(true);

    // Reset to default -> WebM + poster deleted, default intact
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

    // Guardrails: never delete default or path traversal
    expect(await deleteUploadedMedia("/assets/hero-loop.mp4")).toBe(false);
    expect(await deleteUploadedMedia("local:../package.json")).toBe(false);
    expect(
      await fileExists(
        path.resolve(process.cwd(), "..", "frontend", "public", "assets", "hero-loop.mp4")
      )
    ).toBe(true);
  });

  it("rejects mismatched publicId and external URLs, and clears publicId when switching to https URL", async () => {
    const mp4 = await request(app)
      .post("/api/admin/site-settings/upload?resourceType=video")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "video/mp4")
      .send(FAKE_VALID_MP4);
    expect(mp4.status).toBe(201);
    createdPublicIds.add(mp4.body.publicId);

    const mismatch = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_video_url: "https://cdn.example.com/other.mp4",
        hero_video_public_id: mp4.body.publicId
      });
    expect(mismatch.status).toBe(400);

    // Save uploaded MP4 first
    await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hero_video_url: mp4.body.url,
        hero_video_public_id: mp4.body.publicId
      });
    expect(await fileExists(localFilePath(mp4.body.publicId))).toBe(true);

    // Switch to direct HTTPS URL -> clears public_id & deletes old uploaded MP4
    const switched = await request(app)
      .patch("/api/admin/site-settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ hero_video_url: "https://cdn.example.com/season.mp4" });
    expect(switched.status).toBe(200);
    expect(switched.body.hero_video_public_id).toBeNull();
    expect(await fileExists(localFilePath(mp4.body.publicId))).toBe(false);
  });
});
