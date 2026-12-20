import type { ActivityLog } from "../../types";
import { apiFetch } from "../api";

export async function listActivity(): Promise<ActivityLog[]> {
  return apiFetch<ActivityLog[]>("/api/admin/activity", { auth: true });
}
