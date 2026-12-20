import type { Address, Prisma, User } from "@prisma/client";
import {
  hashPassword,
  isValidEmail,
  normalizeIndianMobile,
  verifyPassword
} from "../../lib/crypto";
import { HttpError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";

export interface AddressDto {
  id: string;
  fullName: string;
  mobile: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface UserProfileDto {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: "customer" | "admin" | "staff";
  permissions: User["permissions"];
  mustChangePassword: boolean;
  blocked: boolean;
  createdAt: string;
  addresses: AddressDto[];
}

export function serializeAddress(addr: Address): AddressDto {
  return {
    id: addr.id,
    fullName: addr.fullName,
    mobile: addr.mobile,
    line1: addr.line1,
    ...(addr.line2 ? { line2: addr.line2 } : {}),
    city: addr.city,
    state: addr.state,
    pincode: addr.pincode,
    isDefault: addr.isDefault
  };
}

export function serializeUser(user: User & { addresses: Address[] }): UserProfileDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? "",
    mobile: user.mobile ?? "",
    role: user.role,
    permissions: user.permissions,
    mustChangePassword: user.mustChangePassword,
    blocked: user.blocked,
    createdAt: user.createdAt.toISOString(),
    addresses: user.addresses.map(serializeAddress)
  };
}

export async function getUserProfile(userId: string): Promise<UserProfileDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      addresses: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }]
      }
    }
  });
  if (!user) throw new HttpError(404, "User not found.");
  return serializeUser(user);
}

export async function updateMyProfile(
  userId: string,
  patch: {
    name?: string;
    email?: string;
    mobile?: string;
    addresses?: Array<{
      id?: string;
      fullName: string;
      mobile: string;
      line1: string;
      line2?: string;
      city: string;
      state: string;
      pincode: string;
      isDefault?: boolean;
    }>;
  }
): Promise<UserProfileDto> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id: userId } });
    if (!existing) throw new HttpError(404, "User not found.");

    let nextEmail = existing.email;
    if (patch.email !== undefined) {
      const normalizedEmail = patch.email.trim().toLowerCase();
      if (!isValidEmail(normalizedEmail)) {
        throw new HttpError(400, "Enter a valid email address.");
      }
      const conflictEmail = await tx.user.findFirst({
        where: { email: normalizedEmail, id: { not: userId } },
        select: { id: true }
      });
      if (conflictEmail) {
        throw new HttpError(409, "Email address is already linked to another account.");
      }
      nextEmail = normalizedEmail;
    }

    let nextMobile = existing.mobile;
    if (patch.mobile !== undefined) {
      const normalized = normalizeIndianMobile(patch.mobile);
      if (!normalized) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
      const conflict = await tx.user.findFirst({
        where: { mobile: normalized, id: { not: userId } },
        select: { id: true }
      });
      if (conflict) {
        throw new HttpError(409, "Mobile number is already linked to another account.");
      }
      nextMobile = normalized;
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.email !== undefined ? { email: nextEmail } : {}),
        ...(patch.mobile !== undefined ? { mobile: nextMobile } : {})
      }
    });

    if (patch.addresses !== undefined) {
      await tx.address.deleteMany({ where: { userId } });
      if (patch.addresses.length > 0) {
        const hasDefault = patch.addresses.some((a) => a.isDefault);
        let assignedDefault = false;
        for (const addr of patch.addresses) {
          const normMobile = normalizeIndianMobile(addr.mobile);
          if (!normMobile) {
            throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
          }
          const isDefault = hasDefault
            ? Boolean(addr.isDefault) && !assignedDefault
            : !assignedDefault;
          if (isDefault) assignedDefault = true;

          await tx.address.create({
            data: {
              ...(addr.id && !addr.id.startsWith("addr-") ? {} : {}),
              userId,
              fullName: addr.fullName.trim(),
              mobile: normMobile,
              line1: addr.line1.trim(),
              line2: addr.line2?.trim() || null,
              city: addr.city.trim(),
              state: addr.state.trim(),
              pincode: addr.pincode.trim(),
              isDefault
            }
          });
        }
      }
    }

    const updated = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        addresses: {
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }]
        }
      }
    });
    return serializeUser(updated);
  });
}

export async function changeMyPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(404, "User not found.");

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw new HttpError(400, "Current password is incorrect.");
  }

  const nextHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: nextHash, mustChangePassword: false }
  });
}

export async function listMyAddresses(userId: string): Promise<AddressDto[]> {
  const rows = await prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }]
  });
  return rows.map(serializeAddress);
}

export async function createMyAddress(
  userId: string,
  input: {
    fullName: string;
    mobile: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
    isDefault?: boolean;
  }
): Promise<AddressDto> {
  const normMobile = normalizeIndianMobile(input.mobile);
  if (!normMobile) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");

  return prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({ where: { userId } });
    const makeDefault = Boolean(input.isDefault) || existingCount === 0;
    if (makeDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false }
      });
    }

    const created = await tx.address.create({
      data: {
        userId,
        fullName: input.fullName.trim(),
        mobile: normMobile,
        line1: input.line1.trim(),
        line2: input.line2?.trim() || null,
        city: input.city.trim(),
        state: input.state.trim(),
        pincode: input.pincode.trim(),
        isDefault: makeDefault
      }
    });
    return serializeAddress(created);
  });
}

export async function updateMyAddress(
  userId: string,
  addressId: string,
  patch: {
    fullName?: string;
    mobile?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    isDefault?: boolean;
  }
): Promise<AddressDto> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({
      where: { id: addressId, userId }
    });
    if (!existing) throw new HttpError(404, "Address not found.");

    let normMobile = existing.mobile;
    if (patch.mobile !== undefined) {
      const parsed = normalizeIndianMobile(patch.mobile);
      if (!parsed) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
      normMobile = parsed;
    }

    if (patch.isDefault) {
      await tx.address.updateMany({
        where: { userId, id: { not: addressId }, isDefault: true },
        data: { isDefault: false }
      });
    }

    const data: Prisma.AddressUpdateInput = {
      ...(patch.fullName !== undefined ? { fullName: patch.fullName.trim() } : {}),
      ...(patch.mobile !== undefined ? { mobile: normMobile } : {}),
      ...(patch.line1 !== undefined ? { line1: patch.line1.trim() } : {}),
      ...(patch.line2 !== undefined ? { line2: patch.line2.trim() || null } : {}),
      ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
      ...(patch.state !== undefined ? { state: patch.state.trim() } : {}),
      ...(patch.pincode !== undefined ? { pincode: patch.pincode.trim() } : {}),
      ...(patch.isDefault !== undefined ? { isDefault: patch.isDefault } : {})
    };

    const updated = await tx.address.update({
      where: { id: addressId },
      data
    });
    return serializeAddress(updated);
  });
}

export async function deleteMyAddress(userId: string, addressId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({
      where: { id: addressId, userId }
    });
    if (!existing) throw new HttpError(404, "Address not found.");

    await tx.address.delete({ where: { id: addressId } });

    if (existing.isDefault) {
      const fallback = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: "asc" }
      });
      if (fallback) {
        await tx.address.update({
          where: { id: fallback.id },
          data: { isDefault: true }
        });
      }
    }
  });
}
