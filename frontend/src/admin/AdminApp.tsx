import { createContext, Suspense, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLiveStats } from "../context/LiveStatsContext";
import { useSettings } from "../context/SettingsContext";
import { GarmentCard } from "../components/GarmentCard";
import { ALL_PRODUCT_SIZES } from "../data/garments";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { StarRating } from "../components/ui/StarRating";
import { StatusBadge } from "../components/ui/StatusBadge";
import { DataTable, type DataColumn } from "./components/DataTable";
import { FormField } from "./components/FormField";
import { StatCard } from "./components/StatCard";
import { Tabs } from "./components/Tabs";
import { ToastProvider, useToast } from "./components/Toast";
import { SupportPage } from "./SupportPage";
import { TrafficAnalysisPage } from "./TrafficAnalysisPage";
import {
  PRODUCT_SIZES,
  bulkDeleteOrdersAdmin,
  bulkDeleteProducts,
  bulkUpdateProducts,
  bulkUpdateOrderStatus,
  createSaleEvent,
  createProduct,
  deleteCoupon,
  deleteOrderAdmin,
  deleteProduct,
  deleteReviewAdmin,
  deleteSaleEvent,
  duplicateProduct,
  exportAllData,
  getAllowedNextStatuses,
  getProductStatus,
  getTotalStock,
  listActivity,
  listAdminProducts,
  listAllReviewsAdmin,
  listCoupons,
  listSaleEventsAdmin,
  listOrders,
  listSupportConversations,
  listUsers,
  setReviewPublishedAdmin,
  setUserBlocked,
  setUserRole,
  adminResetUserPassword,
  toggleCouponActive,
  updateOrderAdminNotes,
  updateOrderPaymentStatus,
  updateOrderShippingDetails,
  updateOrderStatus,
  updateProduct,
  updateSettings,
  updateStockBulk,
  uploadAdminImage,
  upsertCoupon
} from "../lib/db";
import { resolveApiAssetUrl } from "../lib/api";
import { formatDateTimeIN, formatINR, getCategoryLabel, ORDER_STATUS_LABELS } from "../lib/format";
import type { ActivityLog, AdminActor, AdminSection, Coupon, Order, OrderStatus, Product, ProductCategory, ProductSize, Review, SaleEvent, Settings, User } from "../types";
import { RequireMasterAdmin, RequireSection } from "../components/RouteGuards";
import { StaffPage } from "./StaffPage";

interface AdminData {
  products: Product[];
  orders: Order[];
  users: User[];
  coupons: Coupon[];
  reviews: Review[];
  activity: ActivityLog[];
  refresh: () => Promise<void>;
}

const DataContext = createContext<AdminData | null>(null);

function useAdminData(): AdminData {
  const value = useContext(DataContext);
  if (!value) throw new Error("Admin data is unavailable.");
  return value;
}

function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const refresh = useCallback(async () => {
    if (!user) return;
    const allowed = (section: AdminSection) => user.role === "admin" || user.permissions.includes(section);
    const [p, o, u, c, r, a] = await Promise.all([
      allowed("products") || allowed("inventory") ? listAdminProducts() : Promise.resolve([]),
      allowed("orders") ? listOrders() : Promise.resolve([]),
      allowed("customers") ? listUsers() : Promise.resolve([]),
      allowed("coupons") ? listCoupons() : Promise.resolve([]),
      allowed("reviews") ? listAllReviewsAdmin() : Promise.resolve([]),
      allowed("activity") ? listActivity() : Promise.resolve([])
    ]);
    setProducts(p);
    setOrders(o);
    setUsers(u);
    setCoupons(c);
    setReviews(r);
    setActivity(a);
  }, [user]);
  useEffect(() => {
    void refresh();
    const sync = () => void refresh();
    window.addEventListener("mc-db-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("mc-db-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, [refresh]);
  return <DataContext.Provider value={{ products, orders, users, coupons, reviews, activity, refresh }}>{children}</DataContext.Provider>;
}

const button = "inline-flex min-h-[40px] items-center justify-center rounded px-4 py-2 text-xs font-medium transition-colors disabled:opacity-50";
const primary = `${button} bg-rust text-newsprint hover:bg-rustHover`;
const secondary = `${button} border border-ruleLine bg-newsprint text-ink hover:border-ink`;
const input = "w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none";
const card = "rounded border border-ruleLine bg-newsprint";
const actorFrom = (user: { id: string; name: string }): AdminActor => ({ id: user.id, name: user.name });
const totalRevenue = (orders: Order[]) => orders.filter((o) => !["cancelled", "returned"].includes(o.status)).reduce((sum, o) => sum + o.total, 0);
const toDateTimeLocal = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);

function AdminLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user || (user.role !== "admin" && !user.permissions.includes("support"))) {
      setUnreadSupportCount(0);
      return;
    }
    let active = true;
    const loadUnread = () => {
      listSupportConversations()
        .then((list) => {
          if (!active) return;
          setUnreadSupportCount(list.reduce((sum, c) => sum + (c.unreadByAdmin || 0), 0));
        })
        .catch(() => undefined);
    };
    loadUnread();
    const timer = window.setInterval(loadUnread, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user]);

  const nav: Array<{ label: string; to: string; section?: AdminSection; master?: boolean }> = ([
    { label: "Dashboard", to: "/admin" }, { label: "Products", to: "/admin/products", section: "products" },
    { label: "Orders", to: "/admin/orders", section: "orders" }, { label: "Customers", to: "/admin/customers", section: "customers" },
    { label: "Reviews", to: "/admin/reviews", section: "reviews" }, { label: "Events", to: "/admin/events", section: "events" },
    { label: "Coupons", to: "/admin/coupons", section: "coupons" }, { label: "Inventory", to: "/admin/inventory", section: "inventory" },
    { label: "Traffic Analysis", to: "/admin/traffic", section: "traffic" }, { label: "Customer Support", to: "/admin/support", section: "support" },
    { label: "Activity Log", to: "/admin/activity", section: "activity" }, { label: "Settings", to: "/admin/settings", section: "settings" },
    { label: "Staff", to: "/admin/staff", master: true }
  ] as Array<{ label: string; to: string; section?: AdminSection; master?: boolean }>).filter((item) => item.to === "/admin" || (item.master ? user?.role === "admin" : user?.role === "admin" || Boolean(item.section && user?.permissions.includes(item.section))));
  const roleLabel = user?.role === "staff" ? "STAFF" : "ADMIN";
  return (
    <div className="min-h-screen bg-newsprintWarm text-ink">
      <header className="admin-mobile-header sticky top-0 z-30 flex h-16 items-center justify-between border-b border-ruleLine bg-newsprint px-4 lg:hidden print:hidden">
        <button className={`${secondary} px-3`} type="button" onClick={() => setMenuOpen(true)} aria-label="Open admin menu">☰</button>
        <Link to="/admin" className="font-crest text-lg tracking-[0.12em]">MORRIS MILLER <span className="ml-1 rounded bg-ink px-1.5 py-0.5 font-sans text-[9px] text-newsprint">{roleLabel}</span></Link>
        <span className="w-10" />
      </header>
      {menuOpen && <button aria-label="Close admin menu" className="fixed inset-0 z-40 bg-ink/50 lg:hidden" onClick={() => setMenuOpen(false)} />}
      <aside className={`admin-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col overflow-hidden border-r border-ruleLine bg-newsprint p-4 transition-transform lg:translate-x-0 print:hidden ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Link to="/admin" onClick={() => setMenuOpen(false)} className="mb-8 px-3 pt-3 font-crest text-xl tracking-[0.14em]">MORRIS MILLER <span className="ml-1 rounded bg-ink px-1.5 py-0.5 font-sans text-[9px] text-newsprint">{roleLabel}</span></Link>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain">
          {nav.map(({ label, to }) => <Link key={to} to={to} onClick={() => setMenuOpen(false)} className={`flex min-h-[42px] items-center justify-between rounded px-3 text-xs ${pathname === to || (to !== "/admin" && pathname.startsWith(to)) ? "bg-ink text-newsprint" : "text-inkMuted hover:bg-newsprintWarm hover:text-ink"}`}><span>{label}</span>{to === "/admin/support" && unreadSupportCount > 0 && <span className="rounded-full bg-rust px-2 py-0.5 text-[10px] font-semibold text-newsprint">{unreadSupportCount}</span>}</Link>)}
        </nav>
        <div className="space-y-2 border-t border-ruleLine pt-4">
          <Link className={`${secondary} w-full`} to="/" onClick={() => setMenuOpen(false)}>View storefront</Link>
          <button type="button" className={`${secondary} w-full`} onClick={() => { logout(); navigate("/"); }}>Log out</button>
          <p className="truncate px-2 text-[10px] text-inkMuted">{user?.name}</p>
        </div>
      </aside>
      <main className="admin-main min-w-0 lg:pl-64 print:pl-0">
        <div className="admin-topbar hidden h-16 items-center justify-between border-b border-ruleLine bg-newsprint px-8 lg:flex print:hidden">
          <p className="text-xs text-inkMuted">Store administration</p>
          <p className="text-xs text-inkMuted">{user?.email}</p>
        </div>
        <div className="admin-content mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8 print:max-w-none print:p-0">
          {user?.role === "admin" && <div className="admin-banner mb-5 flex flex-wrap items-center justify-between gap-3 rounded border border-[#DFC09C] bg-[#F7EAD9] px-4 py-3 text-xs text-[#8A3912] print:hidden">
            <span>Connected to backend database: changes are saved to PostgreSQL</span>
            <Link to="/admin/settings#danger-zone" className="font-semibold underline">Export data</Link>
          </div>}
          {children}
        </div>
      </main>
    </div>
  );
}

function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="font-serif text-3xl text-ink sm:text-4xl">{title}</h1>{subtitle && <p className="mt-1 text-xs text-inkMuted">{subtitle}</p>}</div><div className="admin-actions flex flex-wrap gap-2 print:hidden">{action}</div></div>;
}

function Dashboard() {
  const { user } = useAuth();
  const { products, orders, users } = useAdminData();
  const { settings } = useSettings();
  const [range, setRange] = useState("30");
  const now = Date.now();
  const start = range === "all" ? 0 : range === "today" ? new Date().setHours(0, 0, 0, 0) : now - Number(range) * 86400000;
  const ranged = orders.filter((o) => new Date(o.createdAt).getTime() >= start);
  const low = products.filter((p) => p.published && getProductStatus(p, settings.lowStockThreshold) !== "in_stock");
  const pending = orders.filter((o) => o.status === "placed" || o.status === "confirmed");
  const byStatus = (Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((status) => ({ status, count: orders.filter((o) => o.status === status).length }));
  const topProducts = Array.from(orders.filter((o) => !["cancelled", "returned"].includes(o.status)).reduce((totals, order) => {
    order.items.forEach((item) => totals.set(item.productId, (totals.get(item.productId) || 0) + item.qty));
    return totals;
  }, new Map<string, number>())).map(([id, quantity]) => ({ product: products.find((p) => p.id === id), quantity })).filter((row): row is { product: Product; quantity: number } => Boolean(row.product)).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  const attention = orders.filter((o) => o.status === "return_requested" || (o.status === "placed" && now - new Date(o.createdAt).getTime() > 86400000));
  const dailyRevenue = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = date.toDateString();
    return { label: date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), total: orders.filter((o) => new Date(o.createdAt).toDateString() === key && !["cancelled", "returned"].includes(o.status)).reduce((sum, o) => sum + o.total, 0) };
  });
  const maxRevenue = Math.max(1, ...dailyRevenue.map((d) => d.total));
  if (user?.role === "staff") {
    const sections: Array<[AdminSection, string, string]> = ([
      ["products", "Products", "/admin/products"], ["orders", "Orders", "/admin/orders"],
      ["customers", "Customers", "/admin/customers"], ["reviews", "Reviews", "/admin/reviews"],
      ["events", "Events", "/admin/events"], ["coupons", "Coupons", "/admin/coupons"],
      ["inventory", "Inventory", "/admin/inventory"], ["traffic", "Traffic analysis", "/admin/traffic"],
      ["support", "Customer support", "/admin/support"], ["activity", "Activity log", "/admin/activity"],
      ["settings", "Settings", "/admin/settings"]
    ] as Array<[AdminSection, string, string]>).filter(([section]) => user.permissions.includes(section));
    return <><PageTitle title={`Welcome, ${user.name}`} subtitle="Your staff dashboard. Open one of the sections assigned to you." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{sections.map(([section, label, to]) => <Link key={section} to={to} className={`${card} flex items-center justify-between p-5 text-sm font-medium hover:border-rust hover:text-rust`}><span>{label}</span><span aria-hidden="true">→</span></Link>)}</div>
      {sections.length === 0 && <p className={`${card} p-6 text-sm text-inkMuted`}>No sections have been assigned yet. Contact your master admin.</p>}
    </>;
  }
  return <><PageTitle title="Dashboard" subtitle="A snapshot of your store." action={<select className={input + " w-auto"} value={range} onChange={(e) => setRange(e.target.value)}><option value="today">Today</option><option value="7">7 days</option><option value="30">30 days</option><option value="all">All time</option></select>} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard label="Total revenue" value={formatINR(totalRevenue(ranged))} sublabel="Excludes cancelled & returned" />
      <StatCard label="Orders today" value={orders.filter((o) => new Date(o.createdAt).toDateString() === new Date().toDateString()).length} to="/admin/orders" />
      <StatCard label="Pending orders" value={pending.length} to="/admin/orders" />
      <StatCard label="Low-stock products" value={low.length} to="/admin/inventory" />
      <StatCard label="Customers" value={users.filter((u) => u.role === "customer").length} to="/admin/customers" />
    </div>
    <div className="mt-5 grid gap-4 xl:grid-cols-2">
      <section className={`${card} p-5`}><h2 className="mb-4 font-serif text-xl">Revenue · last 7 days</h2><div className="flex h-48 items-end gap-3 border-b border-ruleLine pb-2">{dailyRevenue.map((d) => <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><div title={formatINR(d.total)} className="w-full max-w-12 rounded-t bg-rust/80" style={{ height: `${Math.max(3, (d.total / maxRevenue) * 85)}%` }} /><span className="text-[9px] text-inkMuted">{d.label}</span></div>)}</div></section>
      <section className={`${card} p-5`}><h2 className="mb-4 font-serif text-xl">Orders by status</h2><div className="space-y-3">{byStatus.filter((x) => x.count).map(({ status, count }) => <div key={status} className="flex items-center gap-3 text-xs"><span className="w-32 shrink-0">{ORDER_STATUS_LABELS[status]}</span><div className="h-2 flex-1 rounded bg-newsprintDeep"><div className="h-2 rounded bg-rust" style={{ width: `${Math.max(6, (count / Math.max(1, orders.length)) * 100)}%` }} /></div><span className="w-6 text-right">{count}</span></div>)}</div></section>
    </div>
    <div className="mt-5 grid gap-4 xl:grid-cols-2">
      <section className={`${card} p-5`}><h2 className="mb-3 font-serif text-xl">Top selling products</h2>{topProducts.map(({ product, quantity }, i) => <div key={product.id} className="flex items-center justify-between border-t border-ruleLine py-3 text-xs"><span>{i + 1}. {product.title}</span><span>{quantity} sold</span></div>)}{topProducts.length === 0 && <p className="text-xs text-inkMuted">No sales recorded.</p>}</section>
      <section className={`${card} p-5`}><h2 className="mb-3 font-serif text-xl">Recent orders</h2>{recent.map((o) => <Link key={o.id} to={`/admin/orders/${encodeURIComponent(o.id)}`} className="flex items-center justify-between gap-3 border-t border-ruleLine py-3 text-xs hover:text-rust"><span>{o.id} · {o.customerName}</span><span className="flex items-center gap-3"><StatusBadge status={o.status} />{formatINR(o.total)}</span></Link>)}</section>
      <section className={`${card} p-5`}><h2 className="mb-3 font-serif text-xl">Needs attention</h2>{attention.length === 0 && low.length === 0 && <p className="py-4 text-xs text-inkMuted">Everything is up to date.</p>}{attention.map((o) => <Link key={o.id} to={`/admin/orders/${encodeURIComponent(o.id)}`} className="block border-t border-ruleLine py-3 text-xs hover:text-rust">{o.status === "placed" ? "Placed over 24 hours ago" : "Return request"} · {o.id}</Link>)}{low.map((p) => <Link key={p.id} to="/admin/inventory" className="block border-t border-ruleLine py-3 text-xs hover:text-rust">Low stock · {p.title} ({getTotalStock(p)})</Link>)}</section>
    </div>
  </>;
}

function ProductList() {
  const { products, orders, refresh } = useAdminData();
  const { user } = useAuth();
  const { settings } = useSettings();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [published, setPublished] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<Product | null>(null);
  const [editingShipId, setEditingShipId] = useState<string | null>(null);
  const [shipDraft, setShipDraft] = useState("");
  const [savingShip, setSavingShip] = useState(false);
  const rows = products.filter((p) => (!category || p.category === category) && (!status || getProductStatus(p, settings.lowStockThreshold) === status) && (!published || String(p.published) === published) && `${p.title} ${p.color}`.toLowerCase().includes(query.toLowerCase()));
  const saveProductShipping = async (productId: string, rawVal: string | null) => {
    if (!user) return;
    let nextShipping: number | null = null;
    if (rawVal !== null && rawVal.trim() !== "") {
      const parsed = Number(rawVal);
      if (!Number.isFinite(parsed) || parsed < 0) {
        showToast("Enter a valid non-negative shipping cost.", "error");
        return;
      }
      nextShipping = Math.round(parsed);
    }
    setSavingShip(true);
    try {
      await updateProduct(productId, { shippingCost: nextShipping }, actorFrom(user));
      setEditingShipId(null);
      await refresh();
      showToast(nextShipping === null ? "Product shipping cost cleared (using store default)." : "Product shipping cost updated.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not update product shipping.", "error");
    } finally {
      setSavingShip(false);
    }
  };
  const performDelete = async () => {
    if (!confirm || !user) return;
    try { await deleteProduct(confirm.id, actorFrom(user)); await refresh(); showToast("Product deleted."); }
    catch (e) { showToast(e instanceof Error ? e.message : "Could not delete product.", "error"); }
    setConfirm(null);
  };
  const cols: DataColumn<Product>[] = [
    { key: "title", header: "Product", sortValue: (p) => p.title, render: (p) => <div className="flex min-w-48 items-center gap-3"><img src={p.image} alt="" className="h-12 w-10 rounded object-cover" /><div><p className="font-medium">{p.title}</p><p className="text-[10px] text-inkMuted">{getCategoryLabel(p.category)} · {p.color}</p></div></div> },
    { key: "price", header: "Price", sortValue: (p) => p.price, render: (p) => formatINR(p.price) },
    {
      key: "shippingCost",
      header: "Shipping",
      sortValue: (p) => p.shippingCost ?? -1,
      render: (p) => editingShipId === p.id
        ? <div className="flex items-center gap-1.5"><input aria-label={`Shipping cost for ${p.title}`} type="number" min="0" step="1" placeholder="Default" className={`${input} w-20`} value={shipDraft} onChange={(e) => setShipDraft(e.target.value)} /><button type="button" disabled={savingShip} className="underline text-[11px]" onClick={() => void saveProductShipping(p.id, shipDraft)}>Save</button><button type="button" disabled={savingShip} className="underline text-[11px] text-rose-700" onClick={() => void saveProductShipping(p.id, null)}>Clear</button><button type="button" className="underline text-[11px] text-inkMuted" onClick={() => setEditingShipId(null)}>Cancel</button></div>
        : <span>{p.shippingCost === undefined ? <span className="text-inkMuted">Default</span> : p.shippingCost === 0 ? "Free (₹0)" : formatINR(p.shippingCost)}</span>
    },
    { key: "stock", header: "Stock", sortValue: getTotalStock, render: (p) => getTotalStock(p) },
    { key: "status", header: "Status", render: (p) => <span className="rounded bg-newsprintDeep px-2 py-1 text-[10px]">{getProductStatus(p, settings.lowStockThreshold).replace("_", " ")}</span> },
    { key: "published", header: "Published", render: (p) => <button className="min-h-10 underline" onClick={async () => { if (!user) return; try { await updateProduct(p.id, { published: !p.published }, actorFrom(user)); await refresh(); } catch (e) { showToast(e instanceof Error ? e.message : "Update failed.", "error"); } }}>{p.published ? "Yes" : "No"}</button> },
    { key: "updatedAt", header: "Updated", sortValue: (p) => p.updatedAt, render: (p) => formatDateTimeIN(p.updatedAt) },
    { key: "actions", header: "Actions", render: (p) => <div className="flex min-w-44 flex-wrap gap-2"><button type="button" className="underline" onClick={() => navigate(`/admin/products/${p.id}`)}>Edit</button><button type="button" className="underline" onClick={() => { setEditingShipId(p.id); setShipDraft(p.shippingCost !== undefined ? String(p.shippingCost) : ""); }}>Shipping</button>{p.shippingCost !== undefined && <button type="button" className="text-rose-700 underline" onClick={() => void saveProductShipping(p.id, null)}>Clear ship</button>}<button type="button" className="underline" onClick={async () => { if (!user) return; try { const copy = await duplicateProduct(p.id, actorFrom(user)); await refresh(); navigate(`/admin/products/${copy.id}`); } catch (e) { showToast(e instanceof Error ? e.message : "Duplicate failed.", "error"); } }}>Copy</button><button type="button" className="text-rose-700 underline" onClick={() => setConfirm(p)}>Delete</button></div> }
  ];
  return <><PageTitle title="Products" subtitle={`${products.length} products in your catalog.`} action={<Link className={primary} to="/admin/products/new">Add product</Link>} />
    <div className="mb-4 flex flex-wrap gap-2"><select className={`${input} w-auto`} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option><option value="men">Men</option><option value="women">Women</option><option value="accessories">Accessories</option></select><select className={`${input} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All stock</option><option value="in_stock">In stock</option><option value="low_stock">Low stock</option><option value="sold_out">Sold out</option></select><select className={`${input} w-auto`} value={published} onChange={(e) => setPublished(e.target.value)}><option value="">Published & unpublished</option><option value="true">Published</option><option value="false">Unpublished</option></select></div>
    <DataTable rows={rows} columns={cols} getRowId={(p) => p.id} searchQuery={query} onSearchChange={setQuery} searchPlaceholder="Search title or color" selectable selectedIds={selected} onSelectionChange={setSelected} toolbarExtra={<><button className={secondary} disabled={!selected.length} onClick={async () => { if (!user) return; await bulkUpdateProducts(selected, { published: true }, actorFrom(user)); setSelected([]); await refresh(); showToast("Selected products published."); }}>Publish</button><button className={secondary} disabled={!selected.length} onClick={async () => { if (!user) return; await bulkUpdateProducts(selected, { published: false }, actorFrom(user)); setSelected([]); await refresh(); showToast("Selected products unpublished."); }}>Unpublish</button><button className={`${secondary} text-rose-700`} disabled={!selected.length} onClick={async () => { if (!user) return; await bulkDeleteProducts(selected, actorFrom(user)); setSelected([]); await refresh(); showToast("Selected products deleted."); }}>Delete</button></>} />
    <ConfirmDialog open={Boolean(confirm)} title="Delete product?" description={confirm && orders.some((o) => o.items.some((i) => i.productId === confirm.id)) ? "Past orders keep their saved product details, but this item appears in order history." : "This product will be removed from the catalog."} confirmLabel="Delete product" danger onCancel={() => setConfirm(null)} onConfirm={() => void performDelete()} />
  </>;
}

const ALPHA_SIZES: ProductSize[] = ["S", "M", "L", "XL"];
const emptyStock = (): Record<ProductSize, number> =>
  Object.fromEntries([...ALL_PRODUCT_SIZES, ...ALPHA_SIZES].map((size) => [size, 0])) as Record<ProductSize, number>;

function compressProductImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, 900 / image.width, 1200 / image.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Your browser could not process this image."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not read "${file.name}".`));
    };
    image.src = objectUrl;
  });
}

function ProductForm() {
  const { id = "" } = useParams();
  const { products, refresh } = useAdminData();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const existing = products.find((p) => p.id === id);
  const [form, setForm] = useState({ title: "", slug: "", category: "men" as ProductCategory, color: "", price: "", compareAtPrice: "", shippingCost: "", specs: "", description: "", sizes: [...ALL_PRODUCT_SIZES] as ProductSize[], stock: emptyStock(), featured: false, published: true });
  const [images, setImages] = useState<string[]>([]);
  const [alphaSizing, setAlphaSizing] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (existing) { const useAlpha = existing.category === "accessories" && existing.sizes.length > 0 && existing.sizes.every((size) => ALPHA_SIZES.includes(size)); setAlphaSizing(useAlpha); setImages([existing.image, ...(existing.gallery || [])].filter(Boolean).slice(0, 5)); setForm({ title: existing.title, slug: existing.slug, category: existing.category, color: existing.color, price: String(existing.price), compareAtPrice: existing.compareAtPrice ? String(existing.compareAtPrice) : "", shippingCost: existing.shippingCost !== undefined ? String(existing.shippingCost) : "", specs: existing.specs, description: existing.description, sizes: [...existing.sizes], stock: { ...emptyStock(), ...existing.stock }, featured: existing.featured, published: existing.published }); } }, [existing]);
  const set = (key: string, value: string | boolean) => setForm((f) => ({ ...f, [key]: value }));
  const handleImages = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    const selectedFiles = Array.from(files);
    if (images.length + selectedFiles.length > 5) {
      setError("You can upload a maximum of 5 product images.");
      return;
    }
    const invalidType = selectedFiles.find((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type));
    if (invalidType) {
      setError(`"${invalidType.name}" is not supported. Choose a JPG, PNG, or WEBP image.`);
      return;
    }
    const oversized = selectedFiles.find((file) => file.size > 5 * 1024 * 1024);
    if (oversized) {
      setError(`"${oversized.name}" is larger than 5 MB.`);
      return;
    }
    try {
      const compressed = await Promise.all(selectedFiles.map(compressProductImage));
      setImages((current) => [...current, ...compressed].slice(0, 5));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not process the selected images.");
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    if (!user) return;
    try {
      if (images.length === 0) throw new Error("Upload at least one product image.");
      if (form.sizes.length === 0) throw new Error("Select at least one product size.");
      const trimmedShip = form.shippingCost.trim();
      const parsedShip = trimmedShip === "" ? null : Number(trimmedShip);
      if (parsedShip !== null && (!Number.isFinite(parsedShip) || parsedShip < 0)) {
        throw new Error("Shipping cost must be ₹0 or greater.");
      }
      const payload = { ...form, price: Number(form.price), compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : undefined, shippingCost: parsedShip === null ? null : Math.round(parsedShip), image: images[0], gallery: images.slice(1) };
      if (existing) await updateProduct(id, payload, actorFrom(user));
      else await createProduct(payload, actorFrom(user));
      await refresh(); showToast(existing ? "Product updated." : "Product created."); navigate("/admin/products");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save product."); }
  };
  if (id && !existing && products.length) return <Navigate to="/admin/products" replace />;
  return <><PageTitle title={existing ? "Edit product" : "Add product"} action={<Link className={secondary} to="/admin/products">Back to products</Link>} />
    <form onSubmit={(e) => void submit(e)} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className={`${card} space-y-5 p-5`}>
        {error && <p role="alert" className="rounded bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Product title" htmlFor="title"><input required id="title" className={input} value={form.title} onChange={(e) => { set("title", e.target.value); if (!existing) set("slug", e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")); }} /></FormField>
          <FormField label="Slug" htmlFor="slug"><input required id="slug" className={input} value={form.slug} onChange={(e) => set("slug", e.target.value)} /></FormField>
          <FormField label="Category" htmlFor="category"><select id="category" className={input} value={form.category} onChange={(e) => { const category = e.target.value as ProductCategory; set("category", category); if (category !== "accessories" && alphaSizing) { setAlphaSizing(false); setForm((f) => ({ ...f, sizes: [...ALL_PRODUCT_SIZES] })); } }}><option value="men">Men</option><option value="women">Women</option><option value="accessories">Accessories</option></select></FormField>
          <FormField label="Color" htmlFor="color"><input id="color" className={input} value={form.color} onChange={(e) => set("color", e.target.value)} /></FormField>
          <FormField label="Price (₹)" htmlFor="price"><input required min="1" type="number" id="price" className={input} value={form.price} onChange={(e) => set("price", e.target.value)} /></FormField>
          <FormField label="Compare-at price (₹)" htmlFor="compare"><input min="0" type="number" id="compare" className={input} value={form.compareAtPrice} onChange={(e) => set("compareAtPrice", e.target.value)} /></FormField>
          <FormField label="Shipping cost (₹, optional)" htmlFor="shippingCost" hint="Leave blank for store default, 0 for Free shipping."><div className="space-y-1.5"><input min="0" step="1" type="number" id="shippingCost" placeholder="Store default" className={input} value={form.shippingCost} onChange={(e) => set("shippingCost", e.target.value)} /><div className="flex gap-3 text-[11px]"><button type="button" className="underline text-inkMuted hover:text-ink" onClick={() => set("shippingCost", "0")}>Set Free (₹0)</button>{form.shippingCost !== "" && <button type="button" className="underline text-rose-700" onClick={() => set("shippingCost", "")}>Delete / use default</button>}</div></div></FormField>
          <FormField label="Specifications" htmlFor="specs"><input id="specs" className={input} value={form.specs} onChange={(e) => set("specs", e.target.value)} /></FormField>
        </div>
        <FormField label="Product images (up to 5)" htmlFor="product-images" hint="JPG, PNG, or WEBP · maximum 5 MB each. Images are compressed and uploaded to media storage."><input id="product-images" type="file" accept="image/jpeg,image/png,image/webp" multiple className={`${input} file:mr-2 file:border-0 file:bg-transparent`} onChange={(e) => { void handleImages(e.currentTarget.files); e.currentTarget.value = ""; }} /></FormField>
        {images.length > 0 && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{images.map((image, index) => <div key={`${image.slice(0, 48)}-${index}`} className="relative overflow-hidden rounded border border-ruleLine"><img src={image} alt={`Product image ${index + 1}`} className="aspect-[3/4] w-full object-cover" /><div className="flex items-center justify-between gap-1 p-2 text-[10px]"><button type="button" className="underline" onClick={() => setImages((current) => index === 0 ? current : [current[index], ...current.filter((_, i) => i !== index)])}>{index === 0 ? "Cover image" : "Make cover"}</button><div className="flex gap-2"><button type="button" aria-label={`Move image ${index + 1} earlier`} disabled={index === 0} className="disabled:opacity-40" onClick={() => setImages((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })}>←</button><button type="button" aria-label={`Move image ${index + 1} later`} disabled={index === images.length - 1} className="disabled:opacity-40" onClick={() => setImages((current) => { const next = [...current]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })}>→</button><button type="button" aria-label={`Remove image ${index + 1}`} className="text-rose-700" onClick={() => setImages((current) => current.filter((_, i) => i !== index))}>×</button></div></div></div>)}</div>}
        <FormField label="Description" htmlFor="description"><textarea required id="description" rows={4} className={input} value={form.description} onChange={(e) => set("description", e.target.value)} /></FormField>
        <fieldset><legend className="mb-2 text-xs font-medium">Sizes</legend>{form.category === "accessories" && <label className="mb-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={alphaSizing} onChange={(e) => { const enabled = e.target.checked; setAlphaSizing(enabled); setForm((f) => ({ ...f, sizes: [...(enabled ? ALPHA_SIZES : ALL_PRODUCT_SIZES)] })); }} />Use standard sizes (S, M, L, XL)</label>}<div className="mb-2 flex gap-3 text-xs"><button type="button" className="underline" onClick={() => setForm((f) => ({ ...f, sizes: [...(alphaSizing ? ALPHA_SIZES : ALL_PRODUCT_SIZES)] }))}>Select all</button><button type="button" className="underline" onClick={() => setForm((f) => ({ ...f, sizes: [] }))}>Clear</button></div><div className="flex flex-wrap gap-2">{(alphaSizing ? ALPHA_SIZES : ALL_PRODUCT_SIZES).map((size) => { const checked = form.sizes.includes(size); return <label key={size} className={`flex min-h-10 min-w-12 cursor-pointer items-center justify-center rounded border px-3 text-xs ${checked ? "border-ink bg-ink text-newsprint" : "border-ruleLine bg-newsprint text-ink hover:border-ink"}`}><input className="sr-only" type="checkbox" checked={checked} onChange={() => setForm((f) => ({ ...f, sizes: checked ? f.sizes.filter((item) => item !== size) : [...f.sizes, size] }))} />{size}</label>; })}</div></fieldset>
        <div><p className="mb-2 text-xs font-medium">Stock by selected size · Total {form.sizes.reduce((sum, size) => sum + form.stock[size], 0)}</p><div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{form.sizes.map((size) => <label key={size} className="text-[10px] text-inkMuted">{size}<input min={0} step={1} type="number" className={`${input} mt-1`} value={form.stock[size]} onChange={(e) => setForm((f) => ({ ...f, stock: { ...f.stock, [size]: Number(e.target.value) } }))} /></label>)}</div></div>
        <div className="flex flex-wrap gap-5 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} />Featured</label><label className="flex items-center gap-2"><input type="checkbox" checked={form.published} onChange={(e) => set("published", e.target.checked)} />Published</label></div>
        <button className={primary} type="submit">Save product</button>
      </div>
      <aside className="space-y-3"><p className="text-xs uppercase tracking-wider text-inkMuted">Storefront preview</p><GarmentCard item={{ id: "product-preview", slug: form.slug, title: form.title || "Product title", category: form.category, color: form.color, price: Number(form.price) || 0, compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : undefined, shippingCost: form.shippingCost.trim() !== "" ? Math.max(0, Math.round(Number(form.shippingCost) || 0)) : undefined, specs: form.specs, description: form.description, image: images[0] || "", gallery: images.slice(1), sizes: form.sizes, stock: form.stock, featured: form.featured, published: form.published, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }} previewOnly /></aside>
    </form>
  </>;
}

function OrdersList() {
  const { orders, users } = useAdminData();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | OrderStatus>("all");
  const [customer, setCustomer] = useState("");
  const [payment, setPayment] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>("confirmed");
  const [editingShippingId, setEditingShippingId] = useState<string | null>(null);
  const [shippingDraft, setShippingDraft] = useState("");
  const [savingShipping, setSavingShipping] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Order | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const { user } = useAuth(); const { showToast } = useToast(); const { refresh } = useAdminData();
  const rows = orders.filter((o) => (status === "all" || o.status === status) && (!customer || o.userId === customer) && (!payment || o.paymentStatus === payment) && (!fromDate || o.createdAt.slice(0, 10) >= fromDate) && (!toDate || o.createdAt.slice(0, 10) <= toDate) && `${o.id} ${o.customerName} ${o.customerEmail} ${o.customerMobile} ${o.trackingNumber || ""}`.toLowerCase().includes(query.toLowerCase()));
  const statusTabs = [{ value: "all" as const, label: "All", count: orders.length }, ...(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((value) => ({ value, label: ORDER_STATUS_LABELS[value], count: orders.filter((o) => o.status === value).length }))];
  const saveRowShipping = async (orderId: string, amountText: string) => {
    if (!user) return;
    const parsed = Number(amountText);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showToast("Enter a valid non-negative shipping cost.", "error");
      return;
    }
    setSavingShipping(true);
    try {
      await updateOrderShippingDetails(orderId, { shipping: Math.round(parsed) }, actorFrom(user));
      setEditingShippingId(null);
      await refresh();
      showToast("Order shipping cost updated.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not update shipping cost.", "error");
    } finally {
      setSavingShipping(false);
    }
  };
  const performDeleteOrder = async () => {
    if (!confirmDelete || !user) return;
    try {
      await deleteOrderAdmin(confirmDelete.id, actorFrom(user));
      setSelected((prev) => prev.filter((id) => id !== confirmDelete.id));
      await refresh();
      showToast("Order deleted.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not delete order.", "error");
    }
    setConfirmDelete(null);
  };
  const performBulkDeleteOrders = async () => {
    if (!user || !selected.length) return;
    try {
      const res = await bulkDeleteOrdersAdmin(selected, actorFrom(user));
      setSelected([]);
      await refresh();
      showToast(`${res.deletedCount} order(s) deleted.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not delete selected orders.", "error");
    }
    setConfirmBulkDelete(false);
  };
  const columns: DataColumn<Order>[] = [
    { key: "id", header: "Order", sortValue: (o) => o.createdAt, render: (o) => <Link className="font-semibold underline" to={`/admin/orders/${encodeURIComponent(o.id)}`}>{o.id}</Link> },
    { key: "customer", header: "Customer", sortValue: (o) => o.customerName, render: (o) => <span>{o.customerName}<span className="block text-[10px] text-inkMuted">{o.customerEmail}</span></span> },
    { key: "items", header: "Items", render: (o) => o.items.reduce((sum, i) => sum + i.qty, 0) },
    {
      key: "shipping",
      header: "Shipping",
      sortValue: (o) => o.shipping,
      render: (o) => editingShippingId === o.id
        ? <div className="flex items-center gap-1.5"><input aria-label={`Shipping cost for ${o.id}`} type="number" min="0" step="1" className={`${input} w-20`} value={shippingDraft} onChange={(e) => setShippingDraft(e.target.value)} /><button type="button" disabled={savingShipping} className="underline text-[11px]" onClick={() => void saveRowShipping(o.id, shippingDraft)}>Save</button><button type="button" className="underline text-[11px] text-inkMuted" onClick={() => setEditingShippingId(null)}>Cancel</button></div>
        : <span>{o.shipping === 0 ? "Free (₹0)" : formatINR(o.shipping)}</span>
    },
    { key: "total", header: "Total", sortValue: (o) => o.total, render: (o) => formatINR(o.total) },
    { key: "payment", header: "Payment", render: (o) => `${o.paymentMethod} · ${o.paymentStatus}` },
    { key: "status", header: "Status", render: (o) => <StatusBadge status={o.status} /> },
    { key: "date", header: "Date", sortValue: (o) => o.createdAt, render: (o) => formatDateTimeIN(o.createdAt) },
    {
      key: "actions",
      header: "Actions",
      render: (o) => (
        <div className="flex min-w-36 items-center gap-2.5">
          <button type="button" className="underline" onClick={() => { setEditingShippingId(o.id); setShippingDraft(String(o.shipping)); }}>Edit shipping</button>
          <button type="button" className="text-rose-700 underline" onClick={() => setConfirmDelete(o)}>Delete</button>
        </div>
      )
    }
  ];
  return <><PageTitle title="Orders" subtitle="Review customer orders, update shipping costs, and manage fulfillment." action={<button className={secondary} onClick={() => { const lines = [["Order ID","Date","Customer","Email","Mobile","Status","Payment","Shipping","Total"], ...rows.map((o) => [o.id,o.createdAt,o.customerName,o.customerEmail,o.customerMobile,o.status,o.paymentStatus,String(o.shipping),String(o.total)])]; const csv = lines.map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\r\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "martin-cortis-orders.csv"; a.click(); URL.revokeObjectURL(a.href); }}>Export CSV</button>} />
    <div className="mb-4 space-y-3"><Tabs items={statusTabs} value={status} onChange={setStatus} /><div className="flex flex-wrap gap-2"><select className={`${input} max-w-64`} value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="">All customers</option>{users.filter((u) => u.role === "customer").map((u) => <option value={u.id} key={u.id}>{u.name} · {u.email}</option>)}</select><select className={`${input} w-auto`} value={payment} onChange={(e) => setPayment(e.target.value)}><option value="">All payment states</option>{["pending","paid","refunded"].map((p) => <option key={p}>{p}</option>)}</select><label className="flex items-center gap-2 text-xs">From<input aria-label="Orders from date" className={input} type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label><label className="flex items-center gap-2 text-xs">To<input aria-label="Orders to date" className={input} type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></label></div></div>
    <DataTable rows={rows} columns={columns} getRowId={(o) => o.id} searchQuery={query} onSearchChange={setQuery} searchPlaceholder="Search order, customer, tracking" selectable selectedIds={selected} onSelectionChange={setSelected} toolbarExtra={<><select className={`${input} w-auto`} value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}>{Object.entries(ORDER_STATUS_LABELS).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select><button className={secondary} disabled={!selected.length} onClick={async () => { if (!user) return; const result = await bulkUpdateOrderStatus(selected, bulkStatus, actorFrom(user)); setSelected([]); await refresh(); showToast(`${result.updatedCount} updated, ${result.skippedCount} skipped.`, result.skippedCount ? "info" : "success"); }}>Apply status</button><button className={`${secondary} text-rose-700`} disabled={!selected.length} onClick={() => setConfirmBulkDelete(true)}>Delete</button></>} />
    <ConfirmDialog open={Boolean(confirmDelete)} title="Delete order?" description={confirmDelete ? `Delete ${confirmDelete.id} permanently? Active orders will have stock restored.` : ""} confirmLabel="Delete order" danger onCancel={() => setConfirmDelete(null)} onConfirm={() => void performDeleteOrder()} />
    <ConfirmDialog open={confirmBulkDelete} title="Delete selected orders?" description={`Permanently delete ${selected.length} selected order(s)? Active orders will have stock restored.`} confirmLabel="Delete orders" danger onCancel={() => setConfirmBulkDelete(false)} onConfirm={() => void performBulkDeleteOrders()} />
  </>;
}

function OrderDetail() {
  const { orderId = "" } = useParams();
  const navigate = useNavigate();
  const { orders, users, refresh } = useAdminData(); const { user } = useAuth(); const { showToast } = useToast();
  const order = orders.find((o) => o.id.toUpperCase() === decodeURIComponent(orderId).toUpperCase());
  const [nextStatus, setNextStatus] = useState<OrderStatus | "">("");
  const [note, setNote] = useState(""); const [courier, setCourier] = useState(""); const [tracking, setTracking] = useState(""); const [eta, setEta] = useState(""); const [shippingCost, setShippingCost] = useState("0"); const [adminNotes, setAdminNotes] = useState("");
  const [refundPayment, setRefundPayment] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { if (order) { setCourier(order.courier || ""); setTracking(order.trackingNumber || ""); setEta(order.expectedDelivery || ""); setShippingCost(String(order.shipping)); setAdminNotes(order.adminNotes || ""); } }, [order]);
  if (!order) return <PageTitle title="Order not found" action={<Link className={secondary} to="/admin/orders">Back to orders</Link>} />;
  const customer = users.find((u) => u.id === order.userId);
  const saveShipping = async () => {
    if (!user) return;
    const parsedShipping = Number(shippingCost);
    if (!Number.isFinite(parsedShipping) || parsedShipping < 0) {
      showToast("Enter a valid non-negative shipping cost.", "error");
      return;
    }
    try {
      await updateOrderShippingDetails(order.id, { courier, trackingNumber: tracking, expectedDelivery: eta, shipping: Math.round(parsedShipping) }, actorFrom(user));
      await refresh();
      showToast("Shipping cost and details saved.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not update shipping.", "error");
    }
  };
  const saveStatus = async () => { if (!user || !nextStatus) return; try { await updateOrderStatus(order.id, nextStatus, { note, courier, trackingNumber: tracking, expectedDelivery: eta, refundPayment: (nextStatus === "cancelled" || nextStatus === "returned") && order.paymentStatus === "paid" ? refundPayment : undefined }, actorFrom(user)); setNextStatus(""); setNote(""); await refresh(); showToast("Order status updated."); } catch (e) { showToast(e instanceof Error ? e.message : "Could not update order.", "error"); } };
  const handleDeleteOrder = async () => {
    if (!user) return;
    try {
      await deleteOrderAdmin(order.id, actorFrom(user));
      await refresh();
      showToast("Order deleted.");
      navigate("/admin/orders", { replace: true });
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not delete order.", "error");
      setConfirmDelete(false);
    }
  };
  return <><style>{`@media print { body { background: white !important; } .admin-sidebar, .admin-mobile-header, .admin-topbar, .admin-banner, .admin-actions, .admin-toast { display: none !important; } .admin-main { padding-left: 0 !important; } .admin-content { max-width: none !important; padding: 0 !important; } }`}</style><PageTitle title={order.id} subtitle={`Placed ${formatDateTimeIN(order.createdAt)}`} action={<><Link className={secondary} to="/admin/orders">All orders</Link><button className={secondary} onClick={() => window.print()}>Print invoice</button><button className={`${secondary} text-rose-700`} onClick={() => setConfirmDelete(true)}>Delete order</button></>} />
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]"><div className="space-y-4">
      <section className={`${card} p-5`}><div className="mb-4 flex items-center justify-between"><h2 className="font-serif text-xl">Order details</h2><StatusBadge status={order.status} /></div><div className="divide-y divide-ruleLine">{order.items.map((item, i) => <div key={`${item.productId}-${i}`} className="flex items-center gap-3 py-3"><img src={item.image} alt="" className="h-16 w-12 rounded object-cover" /><div className="flex-1 text-xs"><p className="font-medium">{item.title}</p><p className="text-inkMuted">Waist {item.size} · Qty {item.qty}</p></div><p className="text-xs">{formatINR(item.price * item.qty)}</p></div>)}</div><div className="ml-auto max-w-xs space-y-2 border-t border-ruleLine pt-4 text-xs"><p className="flex justify-between"><span>Subtotal</span><span>{formatINR(order.subtotal)}</span></p><p className="flex justify-between"><span>Discount</span><span>−{formatINR(order.discount)}</span></p><p className="flex justify-between"><span>Shipping</span><span>{formatINR(order.shipping)}</span></p><p className="flex justify-between border-t border-ruleLine pt-2 font-semibold"><span>Total</span><span>{formatINR(order.total)}</span></p></div></section>
      <section className={`${card} p-5`}><h2 className="mb-4 font-serif text-xl">Customer & delivery</h2><p className="text-sm font-medium">{order.customerName}</p><p className="text-xs text-inkMuted">{order.customerEmail} · {order.customerMobile}</p>{customer && <Link className="mt-2 inline-block text-xs underline" to={`/admin/customers/${customer.id}`}>Open customer</Link>}<address className="mt-4 text-xs not-italic leading-5">{order.address.fullName}<br />{order.address.line1}{order.address.line2 && <><br />{order.address.line2}</>}<br />{order.address.city}, {order.address.state} {order.address.pincode}<br />{order.address.mobile}</address>      <p className="mt-4 text-xs">{order.paymentMethod} · {order.paymentStatus} · {order.paymentStatus === "pending" && <button className="underline disabled:opacity-40" disabled={order.paymentMethod === "COD" && order.status !== "delivered"} title={order.paymentMethod === "COD" && order.status !== "delivered" ? "COD payment can be marked paid after delivery." : undefined} onClick={async () => { if (user) { await updateOrderPaymentStatus(order.id, "paid", actorFrom(user)); await refresh(); showToast("Payment marked paid."); } }}>Mark paid</button>}{order.paymentStatus === "paid" && <button className="ml-2 underline" onClick={async () => { if (user) { await updateOrderPaymentStatus(order.id, "refunded", actorFrom(user)); await refresh(); showToast("Payment marked refunded."); } }}>Refund</button>}</p></section>
      <section className={`${card} p-5`}><h2 className="mb-3 font-serif text-xl">Timeline</h2>{order.timeline.map((step, i) => <div key={`${step.at}-${i}`} className="border-l-2 border-rust py-2 pl-4 text-xs"><p className="font-medium">{ORDER_STATUS_LABELS[step.status]} <span className="font-normal text-inkMuted">· {step.by}</span></p><p className="text-inkMuted">{formatDateTimeIN(step.at)}{step.note ? ` · ${step.note}` : ""}</p></div>)}</section>
    </div><aside className="space-y-4">
      <section className={`${card} space-y-3 p-5`}><h2 className="font-serif text-xl">Fulfillment</h2><label className="block text-xs"><span className="flex items-center justify-between"><span>Shipping cost (₹)</span><button type="button" className="underline text-[11px] text-inkMuted hover:text-ink" onClick={() => setShippingCost("0")}>Set Free (₹0)</button></span><input min="0" step="1" type="number" className={`${input} mt-1`} value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} /></label><label className="block text-xs">Courier<select className={`${input} mt-1`} value={courier} onChange={(e) => setCourier(e.target.value)}><option value="">Select courier</option>{["Delhivery","Blue Dart","DTDC","India Post","Other"].map((x) => <option key={x}>{x}</option>)}</select></label><label className="block text-xs">Tracking number<input className={`${input} mt-1`} value={tracking} onChange={(e) => setTracking(e.target.value)} /></label><label className="block text-xs">Expected delivery<input type="date" className={`${input} mt-1`} value={eta} onChange={(e) => setEta(e.target.value)} /></label><button className={secondary} onClick={() => void saveShipping()}>Save shipping &amp; cost</button><hr className="border-ruleLine" /><label className="block text-xs">Next status<select className={`${input} mt-1`} value={nextStatus} onChange={(e) => setNextStatus(e.target.value as OrderStatus)}><option value="">Select allowed status</option>{getAllowedNextStatuses(order.status).map((s) => <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>)}</select></label>{(nextStatus === "cancelled" || nextStatus === "returned") && order.paymentStatus === "paid" && <label className="flex items-center gap-2 text-xs text-ink"><input type="checkbox" checked={refundPayment} onChange={(e) => setRefundPayment(e.target.checked)} />Issue refund for paid order</label>}<textarea className={input} rows={2} placeholder="Timeline note (optional)" value={note} onChange={(e) => setNote(e.target.value)} /><button className={`${primary} w-full`} disabled={!nextStatus} onClick={() => void saveStatus()}>Update status</button></section>
      <section className={`${card} space-y-3 p-5`}><h2 className="font-serif text-xl">Internal notes</h2><textarea rows={4} className={input} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} /><button className={secondary} onClick={async () => { if (user) { await updateOrderAdminNotes(order.id, adminNotes, actorFrom(user)); await refresh(); showToast("Internal notes saved."); } }}>Save private notes</button><p className="text-[10px] text-inkMuted">Visible only in this admin panel.</p></section>
    </aside></div>
    <ConfirmDialog open={confirmDelete} title="Delete order?" description={`Permanently delete ${order.id}? Active orders will have item stock restored.`} confirmLabel="Delete order" danger onCancel={() => setConfirmDelete(false)} onConfirm={() => void handleDeleteOrder()} />
  </>;
}

function Customers() {
  const { users, orders, refresh } = useAdminData(); const { user } = useAuth(); const { showToast } = useToast(); const [query, setQuery] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const customerRows = users.filter((u) => u.role === "customer" && `${u.name} ${u.email} ${u.mobile}`.toLowerCase().includes(query.toLowerCase()));
  const columns: DataColumn<User>[] = [
    { key: "name", header: "Customer", sortValue: (u) => u.name, render: (u) => <Link className="underline" to={`/admin/customers/${u.id}`}>{u.name}</Link> },
    { key: "email", header: "Email", sortValue: (u) => u.email, render: (u) => u.email },
    { key: "mobile", header: "Mobile", render: (u) => u.mobile },
    { key: "orders", header: "Orders", sortValue: (u) => orders.filter((o) => o.userId === u.id).length, render: (u) => orders.filter((o) => o.userId === u.id).length },
    { key: "spend", header: "Lifetime spend", sortValue: (u) => totalRevenue(orders.filter((o) => o.userId === u.id)), render: (u) => formatINR(totalRevenue(orders.filter((o) => o.userId === u.id))) },
    { key: "state", header: "Status", render: (u) => u.blocked ? "Blocked" : "Active" },
    { key: "action", header: "Action", render: (u) => user?.role === "admin" ? <div className="flex gap-2"><button className="underline" onClick={async () => { if (!user) return; try { await setUserBlocked(u.id, !u.blocked, actorFrom(user)); await refresh(); showToast(u.blocked ? "Customer unblocked." : "Customer blocked."); } catch (e) { showToast(e instanceof Error ? e.message : "Action failed.", "error"); } }}>{u.blocked ? "Unblock" : "Block"}</button><button className="underline" onClick={async () => { if (!user) return; try { const pw = await adminResetUserPassword(u.id, actorFrom(user)); setTemporaryPassword(`${u.name}: ${pw}`); await refresh(); } catch (e) { showToast(e instanceof Error ? e.message : "Could not reset password.", "error"); } }}>Reset password</button></div> : null }
  ];
  return <><PageTitle title="Customers" subtitle="Customer accounts, order history and lifetime value." />{temporaryPassword && <div role="status" className="mb-4 flex items-center justify-between rounded border border-ruleLine bg-newsprint p-4 text-xs"><span>Temporary password (shown once): <strong>{temporaryPassword}</strong></span><button className="underline" onClick={() => setTemporaryPassword("")}>Dismiss</button></div>}<DataTable rows={customerRows} columns={columns} getRowId={(u) => u.id} searchQuery={query} onSearchChange={setQuery} searchPlaceholder="Search name, email or mobile" /></>;
}

function CustomerDetail() {
  const { userId = "" } = useParams(); const { users, orders, refresh } = useAdminData(); const { user } = useAuth(); const { showToast } = useToast();
  const customer = users.find((u) => u.id === userId);
  if (!customer) return <PageTitle title="Customer not found" />;
  const rows = orders.filter((o) => o.userId === customer.id);
  return <><PageTitle title={customer.name} subtitle={`${customer.email} · ${customer.mobile}`} action={<Link className={secondary} to="/admin/customers">All customers</Link>} /><section className={`${card} mb-4 p-5`}><p className="text-xs">Joined {formatDateTimeIN(customer.createdAt)} · {rows.length} orders · lifetime spend {formatINR(totalRevenue(rows))}</p><h2 className="mt-4 font-serif text-xl">Saved addresses</h2>{customer.addresses.map((a) => <p key={a.id} className="mt-2 text-xs">{a.fullName}, {a.line1}, {a.city}, {a.state} {a.pincode}</p>)}{user?.role === "admin" && <div className="mt-4 flex flex-wrap gap-2"><button className={secondary} onClick={async () => { if (!user) return; try { await setUserBlocked(customer.id, !customer.blocked, actorFrom(user)); await refresh(); showToast(customer.blocked ? "Customer unblocked." : "Customer blocked."); } catch (e) { showToast(e instanceof Error ? e.message : "Action failed.", "error"); } }}>{customer.blocked ? "Unblock" : "Block account"}</button><button className={secondary} onClick={async () => { if (!user) return; try { await setUserRole(customer.id, customer.role === "admin" ? "customer" : "admin", actorFrom(user)); await refresh(); showToast("Customer role updated."); } catch (e) { showToast(e instanceof Error ? e.message : "Role update failed.", "error"); } }}>{customer.role === "admin" ? "Demote to customer" : "Promote to admin"}</button></div>}</section><h2 className="mb-3 font-serif text-xl">Orders</h2><div className={`${card} divide-y divide-ruleLine`}>{rows.map((o) => <Link key={o.id} to={`/admin/orders/${encodeURIComponent(o.id)}`} className="flex items-center justify-between p-4 text-xs hover:text-rust">{o.id} · {formatDateTimeIN(o.createdAt)} <span className="flex items-center gap-3"><StatusBadge status={o.status} />{formatINR(o.total)}</span></Link>)}</div></>;
}

function Coupons() {
  const { coupons, refresh } = useAdminData(); const { user } = useAuth(); const { showToast } = useToast();
  const [editing, setEditing] = useState<string | null>(null); const [code, setCode] = useState(""); const [type, setType] = useState<Coupon["type"]>("percent"); const [value, setValue] = useState("10"); const [min, setMin] = useState("0"); const [expires, setExpires] = useState(""); const [error, setError] = useState("");
  const clear = () => { setEditing(null); setCode(""); setValue("10"); setMin("0"); setExpires(""); setError(""); };
  const save = async (e: FormEvent) => { e.preventDefault(); if (!user) return; try { await upsertCoupon({ code, type, value: Number(value), minSubtotal: Number(min), active: true, expiresAt: expires }, editing, actorFrom(user)); await refresh(); clear(); showToast("Coupon saved."); } catch (e) { setError(e instanceof Error ? e.message : "Could not save coupon."); } };
  const columns: DataColumn<Coupon>[] = [
    { key: "code", header: "Code", sortValue: (c) => c.code, render: (c) => c.code },
    { key: "offer", header: "Offer", render: (c) => c.type === "percent" ? `${c.value}% off` : `${formatINR(c.value)} off` },
    { key: "min", header: "Minimum", sortValue: (c) => c.minSubtotal, render: (c) => formatINR(c.minSubtotal) },
    { key: "used", header: "Used", sortValue: (c) => c.usedCount, render: (c) => c.usedCount },
    { key: "active", header: "State", render: (c) => c.active ? "Active" : "Inactive" },
    { key: "actions", header: "Actions", render: (c) => <div className="flex gap-3"><button className="underline" onClick={() => { setEditing(c.code); setCode(c.code); setType(c.type); setValue(String(c.value)); setMin(String(c.minSubtotal)); setExpires(c.expiresAt || ""); }}>Edit</button><button className="underline" onClick={async () => { if (user) { await toggleCouponActive(c.code, actorFrom(user)); await refresh(); } }}>{c.active ? "Deactivate" : "Activate"}</button><button className="text-rose-700 underline" onClick={async () => { if (user) { await deleteCoupon(c.code, actorFrom(user)); await refresh(); showToast("Coupon deleted."); } }}>Delete</button></div> }
  ];
  return <><PageTitle title="Coupons" subtitle="Discount codes and usage." /><form onSubmit={(e) => void save(e)} className={`${card} mb-5 grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6`}><label className="text-xs">Code<input required className={`${input} mt-1`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></label><label className="text-xs">Type<select className={`${input} mt-1`} value={type} onChange={(e) => setType(e.target.value as Coupon["type"])}><option value="percent">Percent</option><option value="flat">Flat</option></select></label><label className="text-xs">Value<input required min="1" type="number" className={`${input} mt-1`} value={value} onChange={(e) => setValue(e.target.value)} /></label><label className="text-xs">Min subtotal<input min="0" type="number" className={`${input} mt-1`} value={min} onChange={(e) => setMin(e.target.value)} /></label><label className="text-xs">Expires<input type="date" className={`${input} mt-1`} value={expires} onChange={(e) => setExpires(e.target.value)} /></label><div className="flex items-end gap-2"><button className={primary} type="submit">{editing ? "Update" : "Create"}</button>{editing && <button className={secondary} type="button" onClick={clear}>Cancel</button>}</div>{error && <p className="text-xs text-rose-700 sm:col-span-3 lg:col-span-6">{error}</p>}</form><DataTable rows={coupons} columns={columns} getRowId={(c) => c.code} /></>;
}

function EventsAdmin() {
  const { products } = useAdminData();
  const { showToast } = useToast();
  const [events, setEvents] = useState<SaleEvent[]>([]);
  const [title, setTitle] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [discountPercent, setDiscountPercent] = useState("10");
  const [startAt, setStartAt] = useState(
    toDateTimeLocal(new Date(Date.now() - 60_000))
  );
  const [endAt, setEndAt] = useState(
    toDateTimeLocal(new Date(Date.now() + 24 * 60 * 60 * 1000))
  );
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<SaleEvent | null>(null);

  useEffect(() => {
    listSaleEventsAdmin()
      .then(setEvents)
      .catch((err) =>
        showToast(
          err instanceof Error ? err.message : "Could not load events.",
          "error"
        )
      );
  }, [showToast]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setError("");
    const start = new Date(startAt);
    const end = new Date(endAt);
    if (
      !title.trim() ||
      selectedProducts.length === 0 ||
      !posterUrl ||
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start
    ) {
      setError("Add a title, products, and a valid start/end time.");
      return;
    }
    try {
      setIsSaving(true);
      const uploadedPosterUrl = await uploadAdminImage(posterUrl);
      const created = await createSaleEvent({
        title: title.trim(),
        posterUrl: uploadedPosterUrl,
        discountPercent: Number(discountPercent),
        productIds: selectedProducts,
        startAt: start.toISOString(),
        endAt: end.toISOString()
      });
      setEvents((prev) => [created, ...prev]);
      setTitle("");
      setPosterUrl("");
      setSelectedProducts([]);
      showToast(
        start.getTime() <= Date.now()
          ? "Sale event created and started."
          : "Sale event scheduled."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create event.");
    } finally {
      setIsSaving(false);
    }
  };

  const eventStatus = (event: SaleEvent) => {
    const now = Date.now();
    if (now < new Date(event.startAt).getTime()) return "Upcoming";
    if (now >= new Date(event.endAt).getTime()) return "Expired";
    return "Active";
  };

  return (
    <>
      <PageTitle
        title="Sale Events"
        subtitle="Events activate at their start time. New events start now by default."
      />
      <form
        onSubmit={(e) => void save(e)}
        className={`${card} mb-5 grid gap-4 p-4 sm:grid-cols-2`}
      >
        <FormField label="Event name" htmlFor="event-title">
          <input
            id="event-title"
            required
            className={input}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Big Sale"
          />
        </FormField>
        <FormField label="Discount (%)" htmlFor="event-discount">
          <input
            id="event-discount"
            required
            min="1"
            max="90"
            type="number"
            className={input}
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
          />
        </FormField>
        <FormField
          label="Event poster"
          htmlFor="event-poster"
          hint="JPG, PNG, or WEBP · maximum 5 MB."
        >
          <input
            id="event-poster"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className={`${input} file:mr-2 file:border-0 file:bg-transparent`}
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                setError("Choose a JPG, PNG, or WEBP poster.");
                return;
              }
              if (file.size > 5 * 1024 * 1024) {
                setError("Poster must be 5 MB or smaller.");
                return;
              }
              try {
                setPosterUrl(await compressProductImage(file));
                setError("");
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : "Could not process the poster."
                );
              }
            }}
          />
          {posterUrl && (
            <img
              src={posterUrl}
              alt="Event poster preview"
              className="mt-3 max-h-52 w-full rounded border border-ruleLine object-contain"
            />
          )}
        </FormField>
        <FormField label="Starts at" htmlFor="event-start">
          <div className="flex gap-2">
            <input
              id="event-start"
              required
              type="datetime-local"
              className={input}
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
            />
            <button
              type="button"
              className={`${secondary} shrink-0`}
              onClick={() => setStartAt(toDateTimeLocal(new Date(Date.now() - 60_000)))}
            >
              Start now
            </button>
          </div>
        </FormField>
        <FormField label="Ends at" htmlFor="event-end">
          <input
            id="event-end"
            required
            type="datetime-local"
            className={input}
            value={endAt}
            onChange={(e) => setEndAt(e.target.value)}
          />
        </FormField>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-xs font-medium">Selected products</legend>
          <div className="grid max-h-64 gap-2 overflow-y-auto rounded border border-ruleLine p-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.filter((product) => product.published).map((product) => (
              <label
                key={product.id}
                className="flex items-center gap-2 text-xs"
              >
                <input
                  type="checkbox"
                  checked={selectedProducts.includes(product.id)}
                  onChange={(e) =>
                    setSelectedProducts((prev) =>
                      e.target.checked
                        ? [...prev, product.id]
                        : prev.filter((id) => id !== product.id)
                    )
                  }
                />
                <span>{product.title}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p className="text-xs text-rose-700 sm:col-span-2">{error}</p>}
        <div className="sm:col-span-2">
          <button type="submit" disabled={isSaving} className={`${primary} disabled:cursor-wait disabled:opacity-60`}>
            {isSaving ? "Creating event…" : "Create event"}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {events.map((event) => (
          <section key={event.id} className={`${card} p-4`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-serif text-xl">{event.title}</p>
                {event.posterUrl ? (
                  <img src={resolveApiAssetUrl(event.posterUrl)} alt={`${event.title} poster`} className="mt-3 max-h-40 w-full rounded border border-ruleLine object-cover" />
                ) : null}
                <p className="mt-1 text-xs text-inkMuted">
                  {event.discountPercent}% off · {eventStatus(event)}
                </p>
                <p className="mt-1 text-xs text-inkMuted">
                  {formatDateTimeIN(event.startAt)} – {formatDateTimeIN(event.endAt)}
                </p>
                <p className="mt-2 text-xs">
                  {event.productIds
                    .map((id) => products.find((product) => product.id === id)?.title)
                    .filter(Boolean)
                    .join(", ") || "Selected products"}
                </p>
              </div>
              <button
                type="button"
                className="text-xs text-rose-700 underline"
                onClick={() => setConfirmDelete(event)}
              >
                Delete
              </button>
            </div>
          </section>
        ))}
        {events.length === 0 && (
          <p className={`${card} p-6 text-center text-xs text-inkMuted`}>
            No sale events yet.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete sale event?"
        description="This event and its discounts will be removed."
        confirmLabel="Delete event"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          try {
            await deleteSaleEvent(confirmDelete.id);
            setEvents((prev) =>
              prev.filter((event) => event.id !== confirmDelete.id)
            );
            showToast("Sale event deleted.");
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : "Could not delete event.",
              "error"
            );
          }
          setConfirmDelete(null);
        }}
      />
    </>
  );
}

function Inventory() {
  const { products, refresh } = useAdminData(); const { user } = useAuth(); const { showToast } = useToast();
  const [drafts, setDrafts] = useState<Record<string, Record<ProductSize, number>>>({}); const [lowOnly, setLowOnly] = useState(false);
  useEffect(() => setDrafts(Object.fromEntries(products.map((p) => [p.id, { ...p.stock }]))), [products]);
  const rows = products.filter((p) => !lowOnly || getTotalStock(p) <= 5);
  const dirty = products.filter((p) => PRODUCT_SIZES.some((s) => drafts[p.id]?.[s] !== p.stock[s]));
  return <><PageTitle title="Inventory" subtitle="Manage quantities by size." action={<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />Low stock only</label>} />
    <div className={`${card} overflow-x-auto`}><table className="w-full min-w-[1000px] text-left text-xs"><thead className="bg-newsprintDeep"><tr>{["Product", ...PRODUCT_SIZES.map((s) => `${s}${/^\d+$/.test(s) ? '"' : ""}`), "Total", "Quick actions"].map((h) => <th className="px-3 py-3" key={h}>{h}</th>)}</tr></thead><tbody className="divide-y divide-ruleLine">{rows.map((p) => <tr key={p.id}><td className="px-3 py-3 font-medium">{p.title}</td>{PRODUCT_SIZES.map((size) => { const qty = drafts[p.id]?.[size] ?? 0; return <td key={size} className="px-2 py-2"><input aria-label={`${p.title} size ${size} stock`} type="number" min="0" className={`${input} w-20 ${qty === 0 ? "border-rose-300 bg-rose-50" : qty <= 5 ? "border-amber-300 bg-amber-50" : ""}`} value={qty} onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], [size]: Number(e.target.value) } }))} /></td>; })}<td className="px-3">{getTotalStock({ ...p, stock: drafts[p.id] || p.stock })}</td><td className="px-3"><div className="flex gap-2"><button className="underline" onClick={() => setDrafts((d) => ({ ...d, [p.id]: Object.fromEntries(PRODUCT_SIZES.map((s) => [s, (d[p.id]?.[s] || 0) + 10])) as Record<ProductSize, number> }))}>+10 each</button><button className="underline text-rose-700" onClick={() => setDrafts((d) => ({ ...d, [p.id]: emptyStock() }))}>Set 0</button></div></td></tr>)}</tbody></table></div>
    {dirty.length > 0 && <div className="fixed bottom-0 left-0 right-0 z-20 flex items-center justify-between border-t border-ruleLine bg-newsprint p-4 shadow-lg lg:left-64"><p className="text-xs">{dirty.length} product(s) have unsaved changes</p><button className={primary} onClick={async () => { if (!user) return; try { await updateStockBulk(dirty.map((p) => ({ productId: p.id, stock: drafts[p.id] })), actorFrom(user)); await refresh(); showToast("Inventory saved."); } catch (e) { showToast(e instanceof Error ? e.message : "Could not save stock.", "error"); } }}>Save changes</button></div>}
  </>;
}

function Activity() {
  const { activity } = useAdminData(); const [query, setQuery] = useState(""); const [entity, setEntity] = useState("");
  const rows = activity.filter((a) => (!entity || a.entity === entity) && `${a.adminName} ${a.action} ${a.entityId || ""} ${a.detail || ""}`.toLowerCase().includes(query.toLowerCase()));
  const cols: DataColumn<ActivityLog>[] = [
    { key: "at", header: "When", sortValue: (a) => a.at, render: (a) => formatDateTimeIN(a.at) },
    { key: "admin", header: "Admin", sortValue: (a) => a.adminName, render: (a) => a.adminName },
    { key: "action", header: "Action", sortValue: (a) => a.action, render: (a) => <span>{a.action}{a.detail && <span className="block text-[10px] text-inkMuted">{a.detail}</span>}</span> },
    { key: "entity", header: "Entity", render: (a) => a.entityId && a.entity === "order" ? <Link className="underline" to={`/admin/orders/${encodeURIComponent(a.entityId)}`}>{a.entity} · {a.entityId}</Link> : `${a.entity}${a.entityId ? ` · ${a.entityId}` : ""}` }
  ];
  return <><PageTitle title="Activity log" subtitle="Recent admin actions (up to 500 records)." /><div className="mb-3"><select className={`${input} w-auto`} value={entity} onChange={(e) => setEntity(e.target.value)}><option value="">All entities</option>{["product","order","user","coupon","settings","review"].map((e) => <option key={e}>{e}</option>)}</select></div><DataTable rows={rows} columns={cols} getRowId={(a) => a.id} searchQuery={query} onSearchChange={setQuery} searchPlaceholder="Search activity" /></>;
}

function ReviewsAdmin() {
  const { reviews, refresh } = useAdminData();
  const { refreshLiveStats } = useLiveStats();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [visibility, setVisibility] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<Review | null>(null);
  const rows = reviews.filter((r) => (!visibility || String(r.published) === visibility) && `${r.authorName} ${r.location} ${r.title} ${r.comment} ${r.productTitle || ""}`.toLowerCase().includes(query.toLowerCase()));
  const cols: DataColumn<Review>[] = [
    { key: "author", header: "Reviewer", sortValue: (r) => r.authorName, render: (r) => <div><p className="font-medium">{r.authorName}{r.verified && <span className="ml-2 rounded bg-[#E6EFE4] px-1.5 py-0.5 text-[9px] font-semibold text-[#1E4620]">Verified</span>}</p>{r.location && <p className="text-[10px] text-inkMuted">{r.location}</p>}</div> },
    { key: "rating", header: "Rating", sortValue: (r) => r.rating, render: (r) => <StarRating value={r.rating} /> },
    { key: "comment", header: "Review", render: (r) => <div className="max-w-md">{r.title && <p className="font-medium">{r.title}</p>}<p className="text-inkMuted">{r.comment}</p>{r.productTitle && <p className="text-[10px] text-rust mt-0.5">{r.productTitle}</p>}</div> },
    { key: "published", header: "Published", render: (r) => <button className="underline" onClick={async () => { try { await setReviewPublishedAdmin(r.id, !r.published); await Promise.all([refresh(), refreshLiveStats()]); showToast(r.published ? "Review hidden." : "Review published."); } catch (e) { showToast(e instanceof Error ? e.message : "Could not update review.", "error"); } }}>{r.published ? "Yes" : "Hidden"}</button> },
    { key: "createdAt", header: "Date", sortValue: (r) => r.createdAt, render: (r) => formatDateTimeIN(r.createdAt) },
    { key: "actions", header: "Actions", render: (r) => <button className="text-rose-700 underline" onClick={() => setConfirmDelete(r)}>Delete</button> }
  ];
  return <><PageTitle title="Customer Reviews" subtitle={`${reviews.length} total reviews in PostgreSQL.`} />
    <div className="mb-3"><select className={`${input} w-auto`} value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="">All visibility</option><option value="true">Published</option><option value="false">Hidden</option></select></div>
    <DataTable rows={rows} columns={cols} getRowId={(r) => r.id} searchQuery={query} onSearchChange={setQuery} searchPlaceholder="Search reviewer, product or text" />
    <ConfirmDialog open={Boolean(confirmDelete)} title="Delete review?" description="This review will be permanently removed from PostgreSQL." confirmLabel="Delete review" danger onCancel={() => setConfirmDelete(null)} onConfirm={async () => { if (!confirmDelete) return; try { await deleteReviewAdmin(confirmDelete.id); await Promise.all([refresh(), refreshLiveStats()]); showToast("Review deleted."); } catch (e) { showToast(e instanceof Error ? e.message : "Could not delete review.", "error"); } setConfirmDelete(null); }} />
  </>;
}

function SettingsPage() {
  const { settings, refreshSettings } = useSettings(); const { user } = useAuth(); const { showToast } = useToast(); const [form, setForm] = useState<Settings>(settings); const [error, setError] = useState("");
  useEffect(() => setForm(settings), [settings]);
  const set = (key: keyof Settings, value: string | number) => setForm((f) => ({ ...f, [key]: value }));
  const save = async (e: FormEvent) => { e.preventDefault(); if (!user) return; try { await updateSettings(form, actorFrom(user)); await refreshSettings(); showToast("Store settings saved."); } catch (e) { setError(e instanceof Error ? e.message : "Could not save settings."); } };
  const exportData = async () => { const data = await exportAllData(); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); a.download = "martin-cortis-backup.json"; a.click(); URL.revokeObjectURL(a.href); };
  return <><PageTitle title="Settings" subtitle="Store configuration, shipping thresholds, and database export." /><form onSubmit={(e) => void save(e)} className={`${card} mb-6 grid gap-4 p-5 sm:grid-cols-2`}>
    <FormField label="Store name" htmlFor="storeName"><input id="storeName" className={input} value={form.storeName} onChange={(e) => set("storeName", e.target.value)} /></FormField>
    <FormField label="Support email" htmlFor="supportEmail"><input id="supportEmail" type="email" className={input} value={form.supportEmail} onChange={(e) => set("supportEmail", e.target.value)} /></FormField>
    <FormField label="Support phone" htmlFor="supportPhone"><input id="supportPhone" className={input} value={form.supportPhone} onChange={(e) => set("supportPhone", e.target.value)} /></FormField>
    <FormField label="Free shipping threshold (₹)" htmlFor="threshold"><input id="threshold" min="0" type="number" className={input} value={form.freeShippingThreshold} onChange={(e) => set("freeShippingThreshold", Number(e.target.value))} /></FormField>
    <FormField label="Shipping fee (₹)" htmlFor="fee"><input id="fee" min="0" type="number" className={input} value={form.shippingFee} onChange={(e) => set("shippingFee", Number(e.target.value))} /></FormField>
    <FormField label="Low stock threshold" htmlFor="low"><input id="low" min="1" type="number" className={input} value={form.lowStockThreshold} onChange={(e) => set("lowStockThreshold", Number(e.target.value))} /></FormField>
    <div className="sm:col-span-2"><FormField label="Announcement bar (optional)" htmlFor="announcement"><input id="announcement" className={input} value={form.announcement || ""} onChange={(e) => set("announcement", e.target.value)} /></FormField></div>
    <FormField label="WhatsApp link (optional)" htmlFor="whatsappUrl" hint="Defaults to https://wa.me/916202477456 if left blank."><input id="whatsappUrl" type="url" placeholder="https://wa.me/916202477456" className={input} value={form.whatsappUrl || ""} onChange={(e) => set("whatsappUrl", e.target.value)} /></FormField>
    <FormField label="Instagram URL (optional)" htmlFor="instagramUrl"><input id="instagramUrl" type="url" placeholder="https://www.instagram.com/yourhandle" className={input} value={form.instagramUrl || ""} onChange={(e) => set("instagramUrl", e.target.value)} /></FormField>
    <FormField label="Facebook URL (optional)" htmlFor="facebookUrl"><input id="facebookUrl" type="url" placeholder="https://www.facebook.com/yourpage" className={input} value={form.facebookUrl || ""} onChange={(e) => set("facebookUrl", e.target.value)} /></FormField>
    <FormField label="Twitter / X URL (optional)" htmlFor="twitterUrl"><input id="twitterUrl" type="url" placeholder="https://x.com/yourhandle" className={input} value={form.twitterUrl || ""} onChange={(e) => set("twitterUrl", e.target.value)} /></FormField>
    {error && <p className="text-xs text-rose-700 sm:col-span-2">{error}</p>}<div className="sm:col-span-2"><button type="submit" className={primary}>Save settings</button></div>
  </form>
  {user?.role === "admin" && <section id="danger-zone" className={`${card} space-y-4 p-5`}><h2 className="font-serif text-2xl">Database export</h2><p className="text-xs text-inkMuted">Download a JSON snapshot of products, customers, orders, coupons, settings, and activity logs from PostgreSQL.</p><div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={() => void exportData()}>Export store snapshot (JSON)</button></div></section>}
  </>;
}

export default function AdminApp() {
  const { user } = useAuth();
  if (user?.role === "staff" && user.permissions.length === 1) {
    return <Navigate to={`/admin/${user.permissions[0]}`} replace />;
  }
  return <ToastProvider><DataProvider><AdminLayout><Suspense fallback={<p className="py-12 text-center text-xs text-inkMuted">Loading administration…</p>}><Routes>
    <Route index element={<Dashboard />} />
    <Route element={<RequireSection section="products" />}><Route path="products" element={<ProductList />} /><Route path="products/new" element={<ProductForm />} /><Route path="products/:id" element={<ProductForm />} /></Route>
    <Route element={<RequireSection section="orders" />}><Route path="orders" element={<OrdersList />} /><Route path="orders/:orderId" element={<OrderDetail />} /></Route>
    <Route element={<RequireSection section="customers" />}><Route path="customers" element={<Customers />} /><Route path="customers/:userId" element={<CustomerDetail />} /></Route>
    <Route element={<RequireSection section="reviews" />}><Route path="reviews" element={<ReviewsAdmin />} /></Route>
    <Route element={<RequireSection section="events" />}><Route path="events" element={<EventsAdmin />} /></Route>
    <Route element={<RequireSection section="traffic" />}><Route path="traffic" element={<TrafficAnalysisPage />} /></Route>
    <Route element={<RequireSection section="support" />}><Route path="support" element={<SupportPage />} /></Route>
    <Route element={<RequireSection section="coupons" />}><Route path="coupons" element={<Coupons />} /></Route>
    <Route element={<RequireSection section="inventory" />}><Route path="inventory" element={<Inventory />} /></Route>
    <Route element={<RequireSection section="activity" />}><Route path="activity" element={<Activity />} /></Route>
    <Route element={<RequireSection section="settings" />}><Route path="settings" element={<SettingsPage />} /></Route>
    <Route element={<RequireMasterAdmin />}><Route path="staff" element={<StaffPage />} /></Route>
    <Route path="*" element={<Navigate to="/admin" replace />} />
  </Routes></Suspense></AdminLayout></DataProvider></ToastProvider>;
}
