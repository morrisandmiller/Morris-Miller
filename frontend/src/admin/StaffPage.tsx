import { useCallback, useEffect, useState } from "react";
import type { AdminSection, StaffAccount } from "../types";
import { createStaffAdmin, deleteStaffAdmin, listStaffAdmin, resetStaffPasswordAdmin, setStaffBlockedAdmin, updateStaffAdmin } from "../lib/db/staff";
import { useToast } from "./components/Toast";

const sections: AdminSection[] = ["products", "orders", "customers", "reviews", "events", "coupons", "inventory", "traffic", "support", "activity", "settings"];
const inputClass = "w-full rounded border border-ruleLine bg-newsprint px-3 py-2 text-sm";

export function StaffPage() {
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [permissions, setPermissions] = useState<AdminSection[]>([]);
  const { showToast } = useToast();
  const refresh = useCallback(async () => setStaff(await listStaffAdmin()), []);
  useEffect(() => { void refresh().catch((error: unknown) => showToast(error instanceof Error ? error.message : "Could not load staff.", "error")); }, [refresh, showToast]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const result = await createStaffAdmin({ name, email: email || undefined, mobile: mobile || undefined, permissions });
      if (result.temporaryPassword) window.alert(`Temporary password (shown once): ${result.temporaryPassword}`);
      setName(""); setEmail(""); setMobile(""); setPermissions([]); await refresh(); showToast("Staff account created.");
    } catch (error) { showToast(error instanceof Error ? error.message : "Could not create staff account.", "error"); }
    finally { setBusy(false); }
  };

  const changePermissions = async (person: StaffAccount) => {
    const selected = window.prompt(`Enter comma-separated permissions for ${person.name}:\n${sections.join(", ")}`, person.permissions.join(", "));
    if (selected === null) return;
    const next = selected.split(",").map((v) => v.trim()).filter((v): v is AdminSection => sections.includes(v as AdminSection));
    try { await updateStaffAdmin(person.id, { permissions: next }); await refresh(); showToast("Permissions updated."); }
    catch (error) { showToast(error instanceof Error ? error.message : "Could not update permissions.", "error"); }
  };

  return <div className="space-y-6">
    <div><h1 className="font-serif text-3xl">Staff access</h1><p className="mt-1 text-sm text-inkMuted">Create employee accounts and grant access by admin section.</p></div>
    <form onSubmit={(event) => void create(event)} className="space-y-4 rounded border border-ruleLine bg-newsprint p-5">
      <h2 className="font-serif text-xl">Add staff member</h2>
      <div className="grid gap-3 sm:grid-cols-3"><input className={inputClass} aria-label="Staff name" placeholder="Full name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /><input className={inputClass} aria-label="Staff email" placeholder="Email (or mobile)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /><input className={inputClass} aria-label="Staff mobile" placeholder="Mobile (or email)" value={mobile} onChange={(e) => setMobile(e.target.value)} /></div>
      <fieldset><legend className="mb-2 text-sm font-medium">Allowed sections</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{sections.map((section) => <label key={section} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={permissions.includes(section)} onChange={(e) => setPermissions((prev) => e.target.checked ? [...prev, section] : prev.filter((item) => item !== section))} />{section}</label>)}</div></fieldset>
      <button disabled={busy || (!email && !mobile)} className="rounded bg-ink px-4 py-2 text-sm text-newsprint disabled:opacity-50">{busy ? "Creating…" : "Create staff account"}</button>
    </form>
    <div className="overflow-x-auto rounded border border-ruleLine"><table className="w-full text-left text-sm"><thead className="bg-newsprintWarm"><tr>{["Staff", "Contact", "Access", "Status", "Actions"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody>{staff.map((person) => <tr key={person.id} className="border-t border-ruleLine"><td className="p-3">{person.name}</td><td className="p-3">{person.email || person.mobile}</td><td className="p-3">{person.permissions.join(", ") || "Dashboard only"}</td><td className="p-3">{person.blocked ? "Disabled" : "Active"}</td><td className="p-3"><div className="flex flex-wrap gap-2"><button className="underline" onClick={() => void changePermissions(person)}>Permissions</button><button className="underline" onClick={() => void setStaffBlockedAdmin(person.id, !person.blocked).then(refresh).catch((e: unknown) => showToast(e instanceof Error ? e.message : "Action failed.", "error"))}>{person.blocked ? "Enable" : "Disable"}</button><button className="underline" onClick={() => void resetStaffPasswordAdmin(person.id).then((password) => window.alert(`Temporary password (shown once): ${password}`)).catch((e: unknown) => showToast(e instanceof Error ? e.message : "Reset failed.", "error"))}>Reset password</button><button className="text-red-700 underline" onClick={() => { if (window.confirm(`Delete ${person.name}'s account?`)) void deleteStaffAdmin(person.id).then(refresh).catch((e: unknown) => showToast(e instanceof Error ? e.message : "Delete failed.", "error")); }}>Delete</button></div></td></tr>)}{staff.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-inkMuted">No staff accounts yet.</td></tr>}</tbody></table></div>
  </div>;
}
