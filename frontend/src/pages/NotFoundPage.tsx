import { useEffect } from "react";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  useEffect(() => {
    document.title = "Page Not Found — MORRIS MILLER";
  }, []);

  return (
    <section className="bg-newsprint py-20 px-4 sm:px-6 lg:px-10">
      <div className="max-w-md mx-auto bg-newsprint border border-ruleLine rounded p-8 text-center space-y-4">
        <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold block">
          404 &bull; ARCHIVE
        </span>
        <h1 className="font-serif text-3xl text-ink">Page not found</h1>
        <p className="text-xs text-inkMuted leading-relaxed">
          The page you are looking for is not in our current edition. Return to the main ledger to browse available garments.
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
