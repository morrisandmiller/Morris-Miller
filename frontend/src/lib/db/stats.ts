import type { LiveStats } from "../../types";
import { apiFetch } from "../api";

const VISITOR_STORAGE_KEY = "mc_visitor_id_v1";
const SESSION_VISIT_KEY = "mc_session_visited_v1";
const SESSION_MEMBER_KEY = "mc_session_member_v1";

export const EMPTY_LIVE_STATS: LiveStats = {
  totalVisits: 0,
  uniqueVisitors: 0,
  memberVisits: 0,
  activeNow: 0,
  registeredMembers: 0,
  totalOrders: 0,
  totalReviews: 0,
  averageRating: 0,
  updatedAt: ""
};

export function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "server-visitor";
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof window.crypto?.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `mc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `mc-temp-${Date.now().toString(36)}`;
  }
}

export function consumeNewSessionVisitFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.sessionStorage.getItem(SESSION_VISIT_KEY) === "1") {
      return false;
    }
    window.sessionStorage.setItem(SESSION_VISIT_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

export function consumeNewMemberSessionFlag(userId: string): boolean {
  if (typeof window === "undefined" || !userId) return false;
  try {
    if (window.sessionStorage.getItem(SESSION_MEMBER_KEY) === userId) {
      return false;
    }
    window.sessionStorage.setItem(SESSION_MEMBER_KEY, userId);
    return true;
  } catch {
    return false;
  }
}

export async function getLiveStats(): Promise<LiveStats> {
  return apiFetch<LiveStats>("/api/stats");
}

export async function recordSiteVisit(options: {
  isAuthenticated: boolean;
  isNewSession: boolean;
  isMemberLogin?: boolean;
}): Promise<LiveStats> {
  return apiFetch<LiveStats>("/api/stats/visit", {
    method: "POST",
    auth: options.isAuthenticated,
    body: JSON.stringify({
      visitorId: getOrCreateVisitorId(),
      isNewSession: options.isNewSession,
      isMemberLogin: Boolean(options.isMemberLogin)
    })
  });
}
