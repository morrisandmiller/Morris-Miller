import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/AuthShell";
import { useAuth } from "../context/AuthContext";
import { validatePassword } from "../lib/auth";
import { updateUserProfile } from "../lib/db";

export function ChangePasswordPage() {
  const { user, refreshSession } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword) return <Navigate to={user.role === "customer" ? "/" : "/admin"} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const passwordError = validatePassword(newPassword);
    if (passwordError) return setError(passwordError);
    if (newPassword !== confirmPassword) return setError("Passwords do not match.");
    setSaving(true);
    try {
      await updateUserProfile(user.id, { currentPassword, password: newPassword });
      refreshSession();
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthShell>
      <div className="mx-auto w-full max-w-md rounded border border-ruleLine bg-newsprint p-6 sm:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rust">Employee account security</p>
        <h1 className="mt-2 font-serif text-3xl text-ink">Set a new password</h1>
        <p className="mt-2 text-sm text-inkMuted">Choose a new password before continuing to the admin area.</p>
        <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-4">
          <label className="block text-xs font-medium">Temporary password<input required type="password" autoComplete="current-password" className="mt-1.5 w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2.5" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
          <label className="block text-xs font-medium">New password<input required type="password" autoComplete="new-password" className="mt-1.5 w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2.5" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label>
          <label className="block text-xs font-medium">Confirm new password<input required type="password" autoComplete="new-password" className="mt-1.5 w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2.5" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
          <button type="submit" disabled={saving} className="w-full rounded bg-rust px-4 py-3 text-xs font-semibold uppercase tracking-wider text-newsprint hover:bg-rustHover disabled:opacity-50">{saving ? "Saving…" : "Save new password"}</button>
        </form>
      </div>
    </AuthShell>
  );
}
