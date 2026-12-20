import crypto from "crypto";
import type { AdminSection, User } from "@prisma/client";
import { hashPassword, isValidEmail, normalizeIndianMobile } from "../../lib/crypto";
import { HttpError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { recordAuditLog, type AuditActor } from "../audit/audit.service";

export interface StaffInput {
  name?: string;
  email?: string;
  mobile?: string;
  permissions?: AdminSection[];
}

interface StaffActor extends AuditActor {
  role: "admin" | "staff";
  permissions: AdminSection[];
}

function ensurePermissionsWithinActor(input: AdminSection[], actor: StaffActor) {
  if (actor.role === "staff" && input.some((section) => !actor.permissions.includes(section))) {
    throw new HttpError(403, "You can only grant employee permissions that you have.");
  }
}

function ensureCanManageTarget(id: string, actor: StaffActor) {
  if (actor.role === "staff" && id === actor.id) {
    throw new HttpError(403, "You cannot change your own employee account.");
  }
}

function serializeStaff(user: Pick<User, "id" | "name" | "email" | "mobile" | "permissions" | "blocked" | "createdAt">) {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? "",
    mobile: user.mobile ?? "",
    permissions: user.permissions,
    blocked: user.blocked,
    createdAt: user.createdAt.toISOString()
  };
}

function normalizeContact(input: StaffInput) {
  const email = input.email?.trim().toLowerCase() || null;
  const mobile = input.mobile ? normalizeIndianMobile(input.mobile) : null;
  if (input.email && !isValidEmail(input.email)) throw new HttpError(400, "Enter a valid email address.");
  if (input.mobile && !mobile) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
  if (input.email !== undefined && input.email.trim() && !email) throw new HttpError(400, "Enter a valid email address.");
  if (input.mobile !== undefined && input.mobile.trim() && !mobile) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
  if (input.email !== undefined && !input.email.trim()) throw new HttpError(400, "Enter an email or mobile number.");
  if (input.mobile !== undefined && !input.mobile.trim()) throw new HttpError(400, "Enter an email or mobile number.");
  return { email, mobile };
}

function isUniqueError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function temporaryPassword(): string {
  return `Mm${crypto.randomBytes(12).toString("hex")}`;
}

async function getStaffOrThrow(id: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.role !== "staff") throw new HttpError(404, "Employee account not found.");
  return user;
}

export async function listStaff() {
  const rows = await prisma.user.findMany({
    where: { role: "staff" },
    select: { id: true, name: true, email: true, mobile: true, permissions: true, blocked: true, createdAt: true },
    orderBy: { createdAt: "desc" }
  });
  return rows.map(serializeStaff);
}

export async function getStaff(id: string) {
  return serializeStaff(await getStaffOrThrow(id));
}

export async function createStaff(
  input: Required<Pick<StaffInput, "name" | "permissions">> & StaffInput & { password?: string },
  actor: StaffActor
) {
  ensurePermissionsWithinActor(input.permissions, actor);
  const contacts = normalizeContact(input);
  if (!contacts.email && !contacts.mobile) throw new HttpError(400, "Enter an email or mobile number.");
  const rawPassword = input.password || temporaryPassword();
  const passwordHash = await hashPassword(rawPassword);

  try {
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name.trim(),
          email: contacts.email,
          mobile: contacts.mobile,
          passwordHash,
          role: "staff",
          permissions: input.permissions,
          mustChangePassword: !input.password,
          createdById: actor.id
        }
      });
      await recordAuditLog(tx, actor, "Created employee account", "staff", created.id, created.name);
      return created;
    });
    return { staff: serializeStaff(row), ...(!input.password ? { temporaryPassword: rawPassword } : {}) };
  } catch (error) {
    if (isUniqueError(error)) throw new HttpError(409, "That email or mobile number is already in use.");
    throw error;
  }
}

export async function updateStaff(id: string, input: StaffInput, actor: StaffActor) {
  ensureCanManageTarget(id, actor);
  if (input.permissions) ensurePermissionsWithinActor(input.permissions, actor);
  const target = await getStaffOrThrow(id);
  const contacts = normalizeContact(input);
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.email !== undefined ? { email: contacts.email } : {}),
          ...(input.mobile !== undefined ? { mobile: contacts.mobile } : {}),
          ...(input.permissions !== undefined ? { permissions: input.permissions } : {})
        }
      });
      await recordAuditLog(tx, actor, "Updated employee account", "staff", id, target.name);
      return row;
    });
    return serializeStaff(updated);
  } catch (error) {
    if (isUniqueError(error)) throw new HttpError(409, "That email or mobile number is already in use.");
    throw error;
  }
}

export async function setStaffBlocked(id: string, blocked: boolean, actor: StaffActor) {
  ensureCanManageTarget(id, actor);
  const target = await getStaffOrThrow(id);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.user.update({ where: { id }, data: { blocked } });
    if (blocked) {
      await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await recordAuditLog(tx, actor, blocked ? "Disabled employee account" : "Enabled employee account", "staff", id, target.name);
    return row;
  });
  return serializeStaff(updated);
}

export async function resetStaffPassword(id: string, actor: StaffActor, manualPassword?: string) {
  ensureCanManageTarget(id, actor);
  const target = await getStaffOrThrow(id);
  const rawPassword = manualPassword || temporaryPassword();
  const passwordHash = await hashPassword(rawPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { passwordHash, mustChangePassword: !manualPassword } });
    await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await recordAuditLog(tx, actor, "Reset employee password", "staff", id, target.name);
  });
  return { ...(!manualPassword ? { temporaryPassword: rawPassword } : {}) };
}

export async function deleteStaff(id: string, actor: StaffActor) {
  ensureCanManageTarget(id, actor);
  const target = await getStaffOrThrow(id);
  await prisma.$transaction(async (tx) => {
    await recordAuditLog(tx, actor, "Deleted employee account", "staff", id, target.name);
    await tx.user.delete({ where: { id } });
  });
  return { ok: true };
}
