import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AuthShell } from "../components/AuthShell";
import {
  isValidEmail,
  normalizeIndianMobile,
  validatePassword
} from "../lib/auth";

export function SignupPage() {
  const { user, signup } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [touched, setTouched] = useState({
    name: false,
    email: false,
    mobile: false,
    password: false,
    confirmPassword: false,
    terms: false
  });
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const mobileRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Sign Up — MORRIS MILLER";
  }, []);

  if (user) {
    return <Navigate to={user.mustChangePassword ? "/change-password" : user.role !== "customer" ? "/admin" : "/"} replace />;
  }

  const getErrors = () => {
    const nameErr = !name.trim() ? "Enter your full name." : null;
    const emailErr = !email.trim()
      ? "Enter your email address."
      : !isValidEmail(email)
        ? "Enter a valid email address."
        : null;
    const mobileErr = !mobile.trim()
      ? "Enter your 10-digit mobile number."
      : normalizeIndianMobile(mobile) === null
        ? "Enter a valid 10-digit Indian mobile number."
        : null;
    const passwordErr = validatePassword(password);
    const confirmErr = !confirmPassword
      ? "Confirm your password."
      : confirmPassword !== password
        ? "Passwords do not match."
        : null;
    const termsErr = !agreedTerms
      ? "Please agree to the Terms and Privacy Policy."
      : null;

    return { nameErr, emailErr, mobileErr, passwordErr, confirmErr, termsErr };
  };

  const errs = getErrors();

  const nameError = touched.name || submitted ? errs.nameErr : null;
  const emailError = touched.email || submitted ? errs.emailErr : null;
  const mobileError = touched.mobile || submitted ? errs.mobileErr : null;
  const passwordError = touched.password || submitted ? errs.passwordErr : null;
  const confirmError =
    touched.confirmPassword || submitted ? errs.confirmErr : null;
  const termsError = touched.terms || submitted ? errs.termsErr : null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setFormError(null);

    if (errs.nameErr) {
      nameRef.current?.focus();
      return;
    }
    if (errs.emailErr) {
      emailRef.current?.focus();
      return;
    }
    if (errs.mobileErr) {
      mobileRef.current?.focus();
      return;
    }
    if (errs.passwordErr) {
      passwordRef.current?.focus();
      return;
    }
    if (errs.confirmErr) {
      confirmRef.current?.focus();
      return;
    }
    if (errs.termsErr) {
      termsRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await signup({ name, email, mobile, password });
      navigate("/", { replace: true });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not create account."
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
            NEW MEMBER
          </span>
          <h1 className="font-serif text-3xl text-ink mt-1">
            Create your account
          </h1>
          <p className="text-xs text-inkMuted mt-1 leading-relaxed">
            Register once for faster 24-hour weekday dispatch and effortless 7-day exchanges.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="text-xs text-[#8A3912] bg-[#F7EAD9] border border-[#DFC09C] p-2.5 rounded"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-medium text-ink mb-1.5">
              Full name
            </label>
            <input
              ref={nameRef}
              id="signup-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              placeholder="Arjun Mehta"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "signup-name-error" : undefined}
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
            {nameError && (
              <p id="signup-name-error" className="mt-1 text-xs text-[#8A3912]">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-medium text-ink mb-1.5">
              Email
            </label>
            <input
              ref={emailRef}
              id="signup-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              placeholder="name@example.com"
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "signup-email-error" : undefined}
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
            {emailError && (
              <p id="signup-email-error" className="mt-1 text-xs text-[#8A3912]">
                {emailError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-mobile" className="block text-xs font-medium text-ink mb-1.5">
              Mobile number
            </label>
            <div className="flex items-stretch">
              <span className="inline-flex items-center px-3 rounded-l border border-r-0 border-ruleLine bg-newsprintDeep/60 text-xs font-medium text-ink select-none">
                +91
              </span>
              <input
                ref={mobileRef}
                id="signup-mobile"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, mobile: true }))}
                placeholder="9876543210"
                aria-invalid={Boolean(mobileError)}
                aria-describedby={mobileError ? "signup-mobile-error" : undefined}
                className="flex-1 px-3.5 py-2.5 rounded-r bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
              />
            </div>
            {mobileError && (
              <p id="signup-mobile-error" className="mt-1 text-xs text-[#8A3912]">
                {mobileError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-xs font-medium text-ink mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                ref={passwordRef}
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                placeholder="Min 8 chars, include a number"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? "signup-password-error" : undefined}
                className="w-full px-3.5 py-2.5 pr-14 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-inkMuted hover:text-ink cursor-pointer"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {passwordError && (
              <p id="signup-password-error" className="mt-1 text-xs text-[#8A3912]">
                {passwordError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-confirm" className="block text-xs font-medium text-ink mb-1.5">
              Confirm password
            </label>
            <div className="relative">
              <input
                ref={confirmRef}
                id="signup-confirm"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
                placeholder="Re-enter your password"
                aria-invalid={Boolean(confirmError)}
                aria-describedby={confirmError ? "signup-confirm-error" : undefined}
                className="w-full px-3.5 py-2.5 pr-14 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-inkMuted hover:text-ink cursor-pointer"
              >
                {showConfirm ? "Hide" : "Show"}
              </button>
            </div>
            {confirmError && (
              <p id="signup-confirm-error" className="mt-1 text-xs text-[#8A3912]">
                {confirmError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-terms" className="inline-flex items-start gap-2 text-xs text-ink cursor-pointer select-none">
              <input
                ref={termsRef}
                id="signup-terms"
                type="checkbox"
                checked={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.checked)}
                onBlur={() => setTouched((t) => ({ ...t, terms: true }))}
                aria-invalid={Boolean(termsError)}
                aria-describedby={termsError ? "signup-terms-error" : undefined}
                className="mt-0.5 w-4 h-4 accent-[#B54A1C] rounded cursor-pointer"
              />
              <span>
                I agree to the{" "}
                <Link
                  to="/terms"
                  onClick={(e) => e.stopPropagation()}
                  className="underline underline-offset-2 text-ink hover:text-rust"
                >
                  Terms
                </Link>{" "}
                and{" "}
                <Link
                  to="/privacy"
                  onClick={(e) => e.stopPropagation()}
                  className="underline underline-offset-2 text-ink hover:text-rust"
                >
                  Privacy Policy
                </Link>
              </span>
            </label>
            {termsError && (
              <p id="signup-terms-error" className="mt-1 text-xs text-[#8A3912]">
                {termsError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Create Account
          </button>
        </form>

        <p className="text-xs text-center text-inkMuted pt-1">
          Already a member?{" "}
          <Link
            to="/login"
            state={location.state}
            className="font-semibold text-ink hover:text-rust underline underline-offset-4"
          >
            Log in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
