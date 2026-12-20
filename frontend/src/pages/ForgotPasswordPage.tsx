import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/AuthShell";
import { forgotPasswordRequest, validateIdentifier } from "../lib/auth";

export function ForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const prefill =
    (location.state as { identifier?: string } | null)?.identifier ||
    params.get("identifier") ||
    "";

  const [identifier, setIdentifier] = useState(prefill);
  const [touched, setTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const identifierRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Forgot Password — MORRIS MILLER";
  }, []);

  const identifierError =
    touched || submitted ? validateIdentifier(identifier) : null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    setInfoMessage(null);

    const idErr = validateIdentifier(identifier);
    if (idErr) {
      identifierRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await forgotPasswordRequest(identifier.trim());
      setInfoMessage(res.message);
      window.setTimeout(() => {
        navigate(`/reset-password?identifier=${encodeURIComponent(identifier.trim())}`, {
          state: { notice: res.message }
        });
      }, 600);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send password reset code."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <div className="space-y-5">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
            ACCOUNT RECOVERY
          </span>
          <h1 className="font-serif text-3xl text-ink mt-1">Forgot password?</h1>
          <p className="text-xs text-inkMuted mt-1 leading-relaxed">
            Enter your email address or +91 mobile number and we will send a 6-digit reset code.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="text-xs text-[#8A3912] bg-[#F7EAD9] border border-[#DFC09C] p-2.5 rounded"
          >
            {error}
          </div>
        )}

        {infoMessage && (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-2.5 rounded">
            {infoMessage}
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="forgot-identifier" className="block text-xs font-medium text-ink mb-1.5">
              Email or +91 mobile number
            </label>
            <input
              ref={identifierRef}
              id="forgot-identifier"
              type="text"
              autoComplete="email"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder="name@example.com or +91 9876543210"
              aria-invalid={Boolean(identifierError)}
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
            {identifierError && (
              <p className="mt-1 text-xs text-[#8A3912]">{identifierError}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? "Sending Code..." : "Send Reset Code"}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-inkMuted pt-1">
          <Link to="/login" className="underline underline-offset-4 hover:text-ink">
            Back to Log In
          </Link>
          <Link
            to={`/reset-password${identifier.trim() ? `?identifier=${encodeURIComponent(identifier.trim())}` : ""}`}
            className="text-rust underline underline-offset-4"
          >
            Already have a code?
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
