import { useLiveStats } from "../context/LiveStatsContext";
import { StatCard } from "./components/StatCard";

export function TrafficAnalysisPage() {
  const { stats, loading } = useLiveStats();

  return (
    <>
      <div className="mb-6">
        <h1 className="font-serif text-3xl text-ink sm:text-4xl">Traffic Analysis</h1>
        <p className="mt-1 text-xs text-inkMuted">
          Live storefront visits, active visitors, member activity, and customer rating.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Online now (5m)"
          value={loading ? "…" : stats.activeNow}
          sublabel="Live active visitors"
        />
        <StatCard
          label="Total site visits"
          value={loading ? "…" : stats.totalVisits.toLocaleString("en-IN")}
          sublabel="Recorded page sessions"
        />
        <StatCard
          label="Unique visitors"
          value={loading ? "…" : stats.uniqueVisitors.toLocaleString("en-IN")}
          sublabel="Distinct browsers"
        />
        <StatCard
          label="Member visits"
          value={loading ? "…" : stats.memberVisits.toLocaleString("en-IN")}
          sublabel="Signed-in member visits"
        />
        <StatCard
          label="Live orders"
          value={loading ? "…" : stats.totalOrders.toLocaleString("en-IN")}
          sublabel="Current order count"
        />
        <StatCard
          label="Registered members"
          value={loading ? "…" : stats.registeredMembers.toLocaleString("en-IN")}
          sublabel="Customer accounts"
        />
        <StatCard
          label="Customer rating"
          value={
            loading
              ? "…"
              : stats.totalReviews > 0
                ? `${stats.averageRating.toFixed(1)} / 5`
                : "—"
          }
          sublabel={`${stats.totalReviews} published reviews`}
          to="/admin/reviews"
        />
      </div>
      <p className="mt-4 text-[10px] text-inkMuted">
        Updated {stats.updatedAt ? new Date(stats.updatedAt).toLocaleString("en-IN") : "—"}
      </p>
    </>
  );
}
