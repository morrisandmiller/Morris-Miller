import { useEffect } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function AccountPage() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "My Account — MORRIS MILLER";
  }, []);

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const displayName = user.name.replace(/Morris\s+Miller/gi, "Morris & Miller");

  return (
    <section className="bg-newsprint py-14 sm:py-20 px-4 sm:px-6 lg:px-10">
      <div className="max-w-md mx-auto bg-newsprint border border-ruleLine rounded p-6 sm:p-8 space-y-5">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
            MEMBER LEDGER
          </span>
          <h1 className="font-serif text-3xl text-ink mt-1">
            Hello, {displayName}
          </h1>
          <p className="text-xs text-inkMuted mt-1">
            Signed in to your Morris &amp; Miller rider &amp; member ledger.
          </p>
        </div>

        <div className="p-4 rounded border border-ruleLine bg-newsprintWarm/60 space-y-1.5 text-xs">
          {user.email && (
            <p className="text-ink">
              <span className="text-inkMuted">Email:</span> {user.email}
            </p>
          )}
          {user.mobile && (
            <p className="text-ink">
              <span className="text-inkMuted">Mobile:</span> +91 {user.mobile}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Link
            to="/account/orders"
            className="py-2.5 px-3 rounded border border-ruleLine hover:border-ink text-center text-xs font-medium text-ink"
          >
            My Orders
          </Link>
          <Link
            to="/account/profile"
            className="py-2.5 px-3 rounded border border-ruleLine hover:border-ink text-center text-xs font-medium text-ink"
          >
            My Profile
          </Link>
        </div>

        {user.role === "admin" && (
          <Link
            to="/admin"
            className="block w-full py-2.5 px-3 rounded border border-ink text-center text-xs font-medium text-ink hover:bg-ink hover:text-newsprint transition-colors"
          >
            Open Admin Panel
          </Link>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-3 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium transition-colors cursor-pointer"
        >
          Log out
        </button>
      </div>
    </section>
  );
}
