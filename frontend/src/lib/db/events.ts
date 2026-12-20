import type { SaleEvent } from "../../types";
import { apiFetch } from "../api";

export interface CreateSaleEventInput {
  title: string;
  posterUrl: string;
  discountPercent: number;
  productIds: string[];
  startAt: string;
  endAt: string;
}

export async function listActiveSaleEvents(): Promise<SaleEvent[]> {
  return apiFetch<SaleEvent[]>("/api/events/active");
}

export async function listSaleEventsAdmin(): Promise<SaleEvent[]> {
  return apiFetch<SaleEvent[]>("/api/admin/events", { auth: true });
}

export async function createSaleEvent(
  input: CreateSaleEventInput
): Promise<SaleEvent> {
  return apiFetch<SaleEvent>("/api/admin/events", {
    method: "POST",
    auth: true,
    body: JSON.stringify(input)
  });
}

export async function deleteSaleEvent(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/admin/events/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      auth: true
    }
  );
}
