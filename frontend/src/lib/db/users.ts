import type { Address, AdminActor, Role, User } from "../../types";
import { apiFetch } from "../api";
import { notifyDbChange, readStorage, STORAGE_KEYS, writeStorage } from "./storage";

const MOBILE_RE = /^\d{10}$/;

export function normalizeMobileDigits(value: string): string | null {
  const cleaned = value.trim().replace(/[\s()-]/g, "");
  const withoutPrefix = cleaned.startsWith("+91")
    ? cleaned.slice(3)
    : cleaned.length === 12 && cleaned.startsWith("91")
      ? cleaned.slice(2)
      : cleaned;
  return MOBILE_RE.test(withoutPrefix) ? withoutPrefix : null;
}

export async function listUsers(): Promise<User[]> {
  return apiFetch<User[]>("/api/admin/customers", { auth: true });
}

export async function getUserById(id: string): Promise<User | null> {
  const session = readStorage<{ id?: string; role?: string } | null>(
    STORAGE_KEYS.SESSION,
    null
  );
  try {
    if ((session?.role === "admin" || session?.role === "staff") && session.id !== id) {
      return await apiFetch<User>(`/api/admin/customers/${encodeURIComponent(id)}`, {
        auth: true
      });
    }
    return await apiFetch<User>("/api/me", { auth: true });
  } catch {
    return null;
  }
}

export async function updateUserProfile(
  userId: string,
  patch: {
    name?: string;
    email?: string;
    mobile?: string;
    password?: string;
    currentPassword?: string;
    addresses?: Address[];
  }
): Promise<User> {
  void userId;
  if (patch.password !== undefined) {
    await apiFetch<{ ok: boolean }>("/api/me/password", {
      method: "POST",
      auth: true,
      body: JSON.stringify({
        currentPassword: patch.currentPassword || "",
        newPassword: patch.password
      })
    });
    const updated = await apiFetch<User>("/api/me", { auth: true });
    const session = readStorage<Partial<User> | null>(STORAGE_KEYS.SESSION, null);
    if (session?.id === updated.id) {
      writeStorage(STORAGE_KEYS.SESSION, {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        mobile: updated.mobile,
        role: updated.role,
        permissions: updated.permissions,
        mustChangePassword: updated.mustChangePassword
      });
    }
    return updated;
  }

  const updated = await apiFetch<User>("/api/me", {
    method: "PATCH",
    auth: true,
    body: JSON.stringify({
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.email !== undefined ? { email: patch.email } : {}),
      ...(patch.mobile !== undefined ? { mobile: patch.mobile } : {}),
      ...(patch.addresses !== undefined ? { addresses: patch.addresses } : {})
    })
  });

  const session = readStorage<{ id: string } | null>(STORAGE_KEYS.SESSION, null);
  if (session && session.id === updated.id) {
    writeStorage(STORAGE_KEYS.SESSION, {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      mobile: updated.mobile,
      role: updated.role,
      permissions: updated.permissions,
      mustChangePassword: updated.mustChangePassword
    });
  }
  notifyDbChange(STORAGE_KEYS.USERS);
  return updated;
}

export async function createMyAddressRequest(
  address: Omit<Address, "id">
): Promise<Address> {
  const created = await apiFetch<Address>("/api/me/addresses", {
    method: "POST",
    auth: true,
    body: JSON.stringify(address)
  });
  notifyDbChange(STORAGE_KEYS.USERS);
  return created;
}

export async function updateMyAddressRequest(
  addressId: string,
  patch: Partial<Omit<Address, "id">>
): Promise<Address> {
  const updated = await apiFetch<Address>(
    `/api/me/addresses/${encodeURIComponent(addressId)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(patch)
    }
  );
  notifyDbChange(STORAGE_KEYS.USERS);
  return updated;
}

export async function deleteMyAddressRequest(addressId: string): Promise<void> {
  await apiFetch(`/api/me/addresses/${encodeURIComponent(addressId)}`, {
    method: "DELETE",
    auth: true
  });
  notifyDbChange(STORAGE_KEYS.USERS);
}

export async function setUserBlocked(
  userId: string,
  blocked: boolean,
  _actor: AdminActor
): Promise<User> {
  void _actor;
  const updated = await apiFetch<User>(
    `/api/admin/customers/${encodeURIComponent(userId)}/block`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ blocked })
    }
  );
  notifyDbChange(STORAGE_KEYS.USERS);
  return updated;
}

export async function setUserRole(
  userId: string,
  role: Exclude<Role, "staff">,
  _actor: AdminActor
): Promise<User> {
  void _actor;
  const updated = await apiFetch<User>(
    `/api/admin/customers/${encodeURIComponent(userId)}/role`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ role })
    }
  );
  notifyDbChange(STORAGE_KEYS.USERS);
  return updated;
}

export async function adminResetUserPassword(
  userId: string,
  _actor: AdminActor
): Promise<string> {
  void _actor;
  const res = await apiFetch<{ temporaryPassword: string }>(
    `/api/admin/customers/${encodeURIComponent(userId)}/reset-password`,
    {
      method: "POST",
      auth: true
    }
  );
  notifyDbChange(STORAGE_KEYS.USERS);
  return res.temporaryPassword;
}
