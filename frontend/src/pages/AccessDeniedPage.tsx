import { useEffect } from "react";
import { Link } from "react-router-dom";

export function AccessDeniedPage() {
  useEffect(() => {
    document.title = "Access Denied — MORRIS MILLER";
  }, []);

  return (
    <section className="bg-newsprint py-20 px-4 sm:px-6 lg:px-10">
      <div className="max-w-md mx-auto bg-newsprint border border-ruleLine rounded p-8 text-center space-y-4">
        <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold block">
          403 &bull; RESTRICTED
        </span>
        <h1 className="font-serif text-3xl text-ink">Access denied</h1>
        <p className="text-xs text-inkMuted leading-relaxed">
          You do not have administrator permissions to view this section.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center px-6 py-3 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </section>
  );
}
