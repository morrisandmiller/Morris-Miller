import type { StoreDatabaseSnapshot } from "../../types";
import { apiFetch } from "../api";
import { resetDemoData } from "./seed";

export * from "./storage";
export * from "./seed";
export * from "./products";
export * from "./users";
export * from "./orders";
export * from "./coupons";
export * from "./settings";
export * from "./siteSettings";
export * from "./activity";
export * from "./stats";
export * from "./reviews";
export * from "./events";
export * from "./support";
export * from "./staff";

export async function exportAllData(): Promise<StoreDatabaseSnapshot> {
  return apiFetch<StoreDatabaseSnapshot>("/api/admin/export", { auth: true });
}

export async function importAllData(_rawJsonText: string): Promise<void> {
  void _rawJsonText;
  throw new Error(
    "JSON bulk import is disabled when connected to the PostgreSQL backend."
  );
}

export { resetDemoData };
