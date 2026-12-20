import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/AuthShell";
import {
  resetPasswordRequest,
  validateIdentifier,
  validatePassword
} from "../lib/auth";

export function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const notice = (location.state as { notice?: string } | null)?.notice || null;

  const [identifier, setIdentifier] = useState(params.get("identifier") || "");
  const [code, setCode] = useState((params.get("code") || "").replace(/\D/g, "").slice(0, 6));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const idRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Reset Password — MORRIS MILLER";
  }, []);

  const idError = submitted ? validateIdentifier(identifier) : null;
  const codeError =
    submitted && !/^\d{6}$/.test(code.trim())
      ? "Enter the 6-digit reset code."
      : null;
  const pwError = submitted ? validatePassword(newPassword) : null;
  const confirmError =
    submitted && newPassword !== confirmPassword
      ? "Passwords do not match."
      : null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    setSuccessMsg(null);

    if (validateIdentifier(identifier)) {
      idRef.current?.focus();
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      codeRef.current?.focus();
      return;
    }
    if (validatePassword(newPassword) || newPassword !== confirmPassword) {
      pwRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await resetPasswordRequest({
        identifier: identifier.trim(),
        code: code.trim(),
        newPassword
      });
      setSuccessMsg("Your password has been updated. You can now log in.");
      window.setTimeout(() => {
        navigate("/login", { replace: true });
      }, 1500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reset password."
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
          <h1 className="font-serif text-3xl text-ink mt-1">Set a new password</h1>
          <p className="text-xs text-inkMuted mt-1 leading-relaxed">
            Enter the 6-digit code sent to your email or mobile number and choose a new password.
          </p>
        </div>

        {notice && !successMsg && !error && (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-2.5 rounded">
            {notice}
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="text-xs text-[#8A3912] bg-[#F7EAD9] border border-[#DFC09C] p-2.5 rounded"
          >
            {error}
          </div>
        )}

        {successMsg && (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-2.5 rounded">
            {successMsg}
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div>
            <label htmlFor="reset-identifier" className="block text-xs font-medium text-ink mb-1.5">
              Email or +91 mobile number
            </label>
            <input
              ref={idRef}
              id="reset-identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="name@example.com or +91 9876543210"
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
            {idError && <p className="mt-1 text-xs text-[#8A3912]">{idError}</p>}
          </div>

          <div>
            <label htmlFor="reset-code" className="block text-xs font-medium text-ink mb-1.5">
              6-digit reset code
            </label>
            <input
              ref={codeRef}
              id="reset-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
            {codeError && <p className="mt-1 text-xs text-[#8A3912]">{codeError}</p>}
          </div>

          <div>
            <label htmlFor="reset-pw" className="block text-xs font-medium text-ink mb-1.5">
              New password
            </label>
            <div className="relative">
              <input
                ref={pwRef}
                id="reset-pw"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, include a number"
                className="w-full px-3.5 py-2.5 pr-14 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-inkMuted hover:text-ink cursor-pointer"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {pwError && <p className="mt-1 text-xs text-[#8A3912]">{pwError}</p>}
          </div>

          <div>
            <label htmlFor="reset-confirm" className="block text-xs font-medium text-ink mb-1.5">
              Confirm new password
            </label>
            <input
              id="reset-confirm"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
            {confirmError && <p className="mt-1 text-xs text-[#8A3912]">{confirmError}</p>}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? "Updating Password..." : "Update Password"}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-inkMuted pt-1">
          <Link to="/forgot-password" className="underline underline-offset-4 hover:text-ink">
            Request new code
          </Link>
          <Link to="/login" className="underline underline-offset-4 hover:text-ink">
            Back to Log In
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
