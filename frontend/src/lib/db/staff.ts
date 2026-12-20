import type { AdminSection, StaffAccount } from "../../types";
import { apiFetch } from "../api";

export interface StaffInput {
  name: string;
  email?: string;
  mobile?: string;
  permissions: AdminSection[];
  password?: string;
}

export async function listStaffAdmin(): Promise<StaffAccount[]> {
  return apiFetch<StaffAccount[]>("/api/admin/staff", { auth: true });
}

export async function createStaffAdmin(input: StaffInput): Promise<{ staff: StaffAccount; temporaryPassword?: string }> {
  return apiFetch("/api/admin/staff", { method: "POST", auth: true, body: JSON.stringify(input) });
}

export async function updateStaffAdmin(id: string, input: Partial<StaffInput>): Promise<StaffAccount> {
  return apiFetch(`/api/admin/staff/${encodeURIComponent(id)}`, { method: "PATCH", auth: true, body: JSON.stringify(input) });
}

export async function setStaffBlockedAdmin(id: string, blocked: boolean): Promise<StaffAccount> {
  return apiFetch(`/api/admin/staff/${encodeURIComponent(id)}/block`, { method: "PATCH", auth: true, body: JSON.stringify({ blocked }) });
}

export async function resetStaffPasswordAdmin(id: string): Promise<string> {
  const result = await apiFetch<{ temporaryPassword?: string }>(`/api/admin/staff/${encodeURIComponent(id)}/reset-password`, { method: "POST", auth: true });
  return result.temporaryPassword || "";
}

export async function deleteStaffAdmin(id: string): Promise<void> {
  await apiFetch(`/api/admin/staff/${encodeURIComponent(id)}`, { method: "DELETE", auth: true });
}
