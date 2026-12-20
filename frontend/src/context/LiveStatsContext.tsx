import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from "react";
import {
  consumeNewMemberSessionFlag,
  consumeNewSessionVisitFlag,
  EMPTY_LIVE_STATS,
  getLiveStats,
  recordSiteVisit
} from "../lib/db";
import type { LiveStats } from "../types";
import { useAuth } from "./AuthContext";

interface LiveStatsContextValue {
  stats: LiveStats;
  loading: boolean;
  refreshLiveStats: () => Promise<void>;
}

const LiveStatsContext = createContext<LiveStatsContextValue | null>(null);

const STATS_POLL_MS = 15_000;
const HEARTBEAT_MS = 60_000;

export function LiveStatsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [stats, setStats] = useState<LiveStats>(EMPTY_LIVE_STATS);
  const [loading, setLoading] = useState(true);

  const refreshLiveStats = useCallback(async () => {
    try {
      const next = await getLiveStats();
      setStats(next);
    } catch {
      // Keep last known live stats if a transient poll fails
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const isNewSession = consumeNewSessionVisitFlag();
    const isAuthenticated = Boolean(user);
    const isMemberLogin = user ? consumeNewMemberSessionFlag(user.id) : false;

    recordSiteVisit({
      isAuthenticated,
      isNewSession,
      isMemberLogin: !isNewSession && isMemberLogin
    })
      .then((next) => {
        if (!active) return;
        setStats(next);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        refreshLiveStats();
      });

    return () => {
      active = false;
    };
  }, [user, refreshLiveStats]);

  useEffect(() => {
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshLiveStats();
      }
    }, STATS_POLL_MS);

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void recordSiteVisit({
          isAuthenticated: Boolean(user),
          isNewSession: false,
          isMemberLogin: false
        })
          .then((next) => setStats(next))
          .catch(() => undefined);
      }
    }, HEARTBEAT_MS);

    const handleFocus = () => {
      void refreshLiveStats();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(pollTimer);
      window.clearInterval(heartbeatTimer);
      window.removeEventListener("focus", handleFocus);
    };
  }, [user, refreshLiveStats]);

  return (
    <LiveStatsContext.Provider value={{ stats, loading, refreshLiveStats }}>
      {children}
    </LiveStatsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLiveStats(): LiveStatsContextValue {
  const ctx = useContext(LiveStatsContext);
  if (!ctx) {
    throw new Error("useLiveStats must be used within a LiveStatsProvider");
  }
  return ctx;
}
