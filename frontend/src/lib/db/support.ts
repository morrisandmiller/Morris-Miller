import { apiFetch } from "../api";
import type { SupportConversation } from "../../types";

export interface CreateSupportConversationPayload {
  customerName: string;
  customerEmail: string;
  message: string;
}

export async function createSupportConversation(
  payload: CreateSupportConversationPayload,
  isAuthenticated = false
): Promise<SupportConversation> {
  return apiFetch<SupportConversation>("/api/support/conversations", {
    method: "POST",
    body: JSON.stringify(payload),
    auth: isAuthenticated
  });
}

export async function getSupportConversation(
  conversationId: string,
  options?: { isAuthenticated?: boolean; guestToken?: string | null }
): Promise<SupportConversation> {
  const headers: Record<string, string> = {};
  if (options?.guestToken) {
    headers["x-support-token"] = options.guestToken;
  }
  return apiFetch<SupportConversation>(
    `/api/support/conversations/${encodeURIComponent(conversationId)}`,
    {
      auth: Boolean(options?.isAuthenticated),
      headers
    }
  );
}

export async function sendCustomerSupportMessage(
  conversationId: string,
  message: string,
  options?: { isAuthenticated?: boolean; guestToken?: string | null }
): Promise<SupportConversation> {
  const headers: Record<string, string> = {};
  if (options?.guestToken) {
    headers["x-support-token"] = options.guestToken;
  }
  return apiFetch<SupportConversation>(
    `/api/support/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ message }),
      auth: Boolean(options?.isAuthenticated),
      headers
    }
  );
}

export async function listSupportConversations(): Promise<SupportConversation[]> {
  return apiFetch<SupportConversation[]>("/api/admin/support/conversations", {
    auth: true
  });
}

export async function sendAdminSupportMessage(
  conversationId: string,
  message: string
): Promise<SupportConversation> {
  return apiFetch<SupportConversation>(
    `/api/admin/support/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ message }),
      auth: true
    }
  );
}

export async function updateSupportConversationStatus(
  conversationId: string,
  status: "open" | "resolved"
): Promise<SupportConversation> {
  return apiFetch<SupportConversation>(
    `/api/admin/support/conversations/${encodeURIComponent(conversationId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
      auth: true
    }
  );
}
