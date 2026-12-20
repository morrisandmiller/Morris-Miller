import { useCallback, useEffect, useState } from "react";
import type { AdminSection, StaffAccount } from "../types";
import { createStaffAdmin, deleteStaffAdmin, listStaffAdmin, resetStaffPasswordAdmin, setStaffBlockedAdmin, updateStaffAdmin } from "../lib/db/staff";
import { useToast } from "./components/Toast";

const sections: AdminSection[] = ["products", "orders", "customers", "reviews", "events", "coupons", "inventory", "traffic", "support", "activity", "settings", "employees"];
const inputClass = "w-full rounded border border-ruleLine bg-newsprint px-3 py-2 text-sm";

export function StaffPage() {
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [permissions, setPermissions] = useState<AdminSection[]>([]);
  const [editingStaff, setEditingStaff] = useState<StaffAccount | null>(null);
  const [editingPermissions, setEditingPermissions] = useState<AdminSection[]>([]);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const { showToast } = useToast();
  const refresh = useCallback(async () => setStaff(await listStaffAdmin()), []);
  useEffect(() => { void refresh().catch((error: unknown) => showToast(error instanceof Error ? error.message : "Could not load employees.", "error")); }, [refresh, showToast]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const result = await createStaffAdmin({ name, email: email || undefined, mobile: mobile || undefined, permissions });
      if (result.temporaryPassword) window.alert(`Temporary password (shown once): ${result.temporaryPassword}`);
      setName(""); setEmail(""); setMobile(""); setPermissions([]); await refresh(); showToast("Employee account created.");
    } catch (error) { showToast(error instanceof Error ? error.message : "Could not create employee account.", "error"); }
    finally { setBusy(false); }
  };

  const savePermissions = async () => {
    if (!editingStaff) return;
    setSavingPermissions(true);
    try {
      await updateStaffAdmin(editingStaff.id, { permissions: editingPermissions });
      await refresh();
      setEditingStaff(null);
      showToast("Employee permissions updated.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update permissions.", "error");
    } finally {
      setSavingPermissions(false);
    }
  };

  return <div className="space-y-6">
    <div><h1 className="font-serif text-3xl">Employee access</h1><p className="mt-1 text-sm text-inkMuted">Create employee accounts and grant access by admin section.</p></div>
    <form onSubmit={(event) => void create(event)} className="space-y-4 rounded border border-ruleLine bg-newsprint p-5">
      <h2 className="font-serif text-xl">Add employee</h2>
      <div className="grid gap-3 sm:grid-cols-3"><input className={inputClass} aria-label="Employee name" placeholder="Full name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /><input className={inputClass} aria-label="Employee email" placeholder="Email (or mobile)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /><input className={inputClass} aria-label="Employee mobile" placeholder="Mobile (or email)" value={mobile} onChange={(e) => setMobile(e.target.value)} /></div>
      <fieldset><legend className="mb-2 text-sm font-medium">Allowed sections</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{sections.map((section) => <label key={section} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={permissions.includes(section)} onChange={(e) => setPermissions((prev) => e.target.checked ? [...prev, section] : prev.filter((item) => item !== section))} />{section}</label>)}</div></fieldset>
      <button disabled={busy || (!email && !mobile)} className="rounded bg-ink px-4 py-2 text-sm text-newsprint disabled:opacity-50">{busy ? "Creating…" : "Create employee account"}</button>
    </form>
    <div className="overflow-x-auto rounded border border-ruleLine"><table className="w-full text-left text-sm"><thead className="bg-newsprintWarm"><tr>{["Employee", "Contact", "Access", "Status", "Actions"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody>{staff.map((person) => <tr key={person.id} className="border-t border-ruleLine"><td className="p-3">{person.name}</td><td className="p-3">{person.email || person.mobile}</td><td className="p-3">{person.permissions.join(", ") || "Dashboard only"}</td><td className="p-3">{person.blocked ? "Disabled" : "Active"}</td><td className="p-3"><div className="flex flex-wrap gap-2"><button className="underline" onClick={() => { setEditingStaff(person); setEditingPermissions(person.permissions); }}>Edit access</button><button className="underline" onClick={() => void setStaffBlockedAdmin(person.id, !person.blocked).then(refresh).catch((e: unknown) => showToast(e instanceof Error ? e.message : "Action failed.", "error"))}>{person.blocked ? "Enable" : "Disable"}</button><button className="underline" onClick={() => void resetStaffPasswordAdmin(person.id).then((password) => window.alert(`Temporary password (shown once): ${password}`)).catch((e: unknown) => showToast(e instanceof Error ? e.message : "Reset failed.", "error"))}>Reset password</button><button className="text-red-700 underline" onClick={() => { if (window.confirm(`Delete ${person.name}'s account?`)) void deleteStaffAdmin(person.id).then(refresh).catch((e: unknown) => showToast(e instanceof Error ? e.message : "Delete failed.", "error")); }}>Delete</button></div></td></tr>)}{staff.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-inkMuted">No employee accounts yet.</td></tr>}</tbody></table></div>
    {editingStaff && <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingStaff(null); }}><section role="dialog" aria-modal="true" aria-labelledby="staff-access-title" className="w-full max-w-lg rounded border border-ruleLine bg-newsprint p-5 shadow-2xl"><h2 id="staff-access-title" className="font-serif text-2xl">Edit access for {editingStaff.name}</h2><p className="mt-1 text-sm text-inkMuted">Choose the admin sections this employee can open.</p><fieldset className="mt-5"><legend className="mb-3 text-sm font-medium">Allowed sections</legend><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{sections.map((section) => <label key={section} className="flex items-center gap-2 rounded border border-ruleLine px-3 py-2 text-sm capitalize"><input type="checkbox" checked={editingPermissions.includes(section)} onChange={(event) => setEditingPermissions((current) => event.target.checked ? [...current, section] : current.filter((item) => item !== section))} />{section}</label>)}</div></fieldset><div className="mt-6 flex justify-end gap-3"><button type="button" className="rounded border border-ruleLine px-4 py-2 text-sm" onClick={() => setEditingStaff(null)}>Cancel</button><button type="button" disabled={savingPermissions} className="rounded bg-ink px-4 py-2 text-sm text-newsprint disabled:opacity-60" onClick={() => void savePermissions()}>{savingPermissions ? "Saving…" : "Save access"}</button></div></section></div>}
  </div>;
}
