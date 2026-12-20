import { Link } from "react-router-dom";
import { useLiveStats } from "../context/LiveStatsContext";
import { onSnowCapClickCapture } from "../lib/snow";
import { SnowCap } from "./SnowCap";

export function Hero() {
  const { stats, loading } = useLiveStats();

  return (
    <section className="relative border-b border-ruleLine overflow-hidden bg-white" aria-label="Engineered Cargos">
      {/* Hero Composition */}
      <div
        className="hero-section min-h-[560px] h-[82svh] max-h-[720px] md:min-h-[640px] md:h-auto md:max-h-none items-end md:items-center pb-10 md:pb-0"
      >
        <video
          className="hero-banner-img"
          src="/assets/hero-loop.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
        />

        {/* Dark Scrim for High-Contrast White Typography */}
        <div className="hero-newsprint-wash"></div>

        {/* Left-Aligned Content Block */}
        <div className="relative z-[2] max-w-[1400px] w-full mx-auto px-6 md:px-10 lg:px-16">
          <div className="w-full md:max-w-[440px]">
            <h1 className="hero-text-halo font-crest text-[clamp(40px,11vw,48px)] sm:text-[clamp(44px,4.5vw,64px)] leading-[1.05] font-medium text-white tracking-[-0.015em] mb-4">
              Tailored with<br />precision.
            </h1>

            <div>
              <Link
                to="/men"
                onClickCapture={onSnowCapClickCapture}
                className="relative inline-flex w-full sm:w-auto items-center justify-center px-[26px] py-[14px] sm:py-[13px] rounded-[2px] bg-[#B84A1A] hover:bg-[#9A3B12] text-white text-[13px] font-medium tracking-[0.02em] shadow-[0_6px_20px_rgba(0,0,0,0.25)] transition-colors"
              >
                <SnowCap />
                Shop Now
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Live Status & Dispatch Bar (2x2 on Mobile/Tablet, 4-Col on Desktop) */}
      <div className="border-t border-[#E5E5E5] bg-white">
        <div className="max-w-[1400px] mx-auto grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4">
          {/* Item 1: Live Visits & Members */}
          <a
            href="#reviews"
            className="px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-start lg:justify-center gap-3 sm:gap-3.5 hover:bg-newsprintWarm/50 transition-colors"
          >
            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-rust shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
              <circle cx="9" cy="8" r="3" />
              <circle cx="16.5" cy="9" r="2.5" />
              <path strokeLinecap="round" d="M3.5 18.5c1-2.8 3.2-4 5.5-4s4.5 1.2 5.5 4" />
              <path strokeLinecap="round" d="M14.5 18.5c.7-2 2.1-3 3.8-3 1.2 0 2.3.5 3.2 1.8" />
            </svg>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-[15px] font-medium text-ink leading-tight">
                  {loading
                    ? "…"
                    : `${stats.totalVisits.toLocaleString("en-IN")} ${stats.totalVisits === 1 ? "visit" : "visits"}`}
                </p>
                {!loading && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {stats.activeNow} live
                  </span>
                )}
              </div>
              <p className="text-xs text-inkMuted mt-0.5">
                {loading
                  ? "loading live status"
                  : `${stats.registeredMembers.toLocaleString("en-IN")} ${stats.registeredMembers === 1 ? "member" : "members"} • ${stats.memberVisits.toLocaleString("en-IN")} member ${stats.memberVisits === 1 ? "visit" : "visits"}`}
              </p>
            </div>
          </a>

          {/* Item 2: Live Reviews & Rating */}
          <a
            href="#reviews"
            className="px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-start lg:justify-center gap-3 sm:gap-3.5 border-l border-[#E5E5E5] hover:bg-newsprintWarm/50 transition-colors"
          >
            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-rust shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
              <path strokeLinejoin="round" d="M12 3.5l2.6 5.3 5.9.8-4.2 4.1 1 5.8L12 16.8l-5.3 2.7 1-5.8-4.2-4.1 5.9-.8L12 3.5z" />
            </svg>
            <div>
              <p className="text-[15px] font-medium text-ink leading-tight">
                {loading
                  ? "…"
                  : stats.totalReviews > 0
                    ? `${stats.averageRating.toFixed(1)} / 5`
                    : "No reviews"}
              </p>
              <p className="text-xs text-inkMuted mt-0.5">
                {loading
                  ? "loading live reviews"
                  : stats.totalReviews > 0
                    ? `from ${stats.totalReviews.toLocaleString("en-IN")} live ${stats.totalReviews === 1 ? "review" : "reviews"}`
                    : "be the first to review"}
              </p>
            </div>
          </a>

          {/* Item 3 */}
          <div className="px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-start lg:justify-center gap-3 sm:gap-3.5 border-t lg:border-t-0 lg:border-l border-[#E5E5E5]">
            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-rust shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 12a8 8 0 108-8c-2.5 0-4.8 1.1-6.3 3L4 9" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5" />
            </svg>
            <div>
              <p className="text-[15px] font-medium text-ink leading-tight">7 days</p>
              <p className="text-xs text-inkMuted mt-0.5">return or exchange</p>
            </div>
          </div>

          {/* Item 4 */}
          <div className="px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-start lg:justify-center gap-3 sm:gap-3.5 border-t border-l lg:border-t-0 border-[#E5E5E5]">
            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-rust shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
              <path strokeLinejoin="round" d="M2 7h11v9H2V7zm11 3h4l3 3v3h-7v-6z" />
              <circle cx="6.5" cy="17.5" r="1.8" />
              <circle cx="17" cy="17.5" r="1.8" />
            </svg>
            <div>
              <p className="text-[15px] font-medium text-ink leading-tight">24 hours</p>
              <p className="text-xs text-inkMuted mt-0.5">weekday dispatch</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
