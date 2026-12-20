import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useProducts } from "../context/ProductsContext";
import { DB_CHANGE_EVENT, listOrdersByUserId, STORAGE_KEYS } from "../lib/db";
import { formatDateTimeIN, formatINR } from "../lib/format";
import type { Order } from "../types";

type OrderTab = "all" | "active" | "delivered" | "cancelled";

export function MyOrdersPage() {
  const { user } = useAuth();
  const { products } = useProducts();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<OrderTab>("all");

  const loadOrders = useCallback(async () => {
    if (!user) return;
    const data = await listOrdersByUserId(user.id);
    setOrders(data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    document.title = "My Orders — MORRIS MILLER";
  }, []);

  useEffect(() => {
    loadOrders();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.ORDERS || e.key === STORAGE_KEYS.SEEDED || e.key === null) {
        loadOrders();
      }
    };
    const handleLocal = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string }>).detail;
      if (detail?.key === STORAGE_KEYS.ORDERS || detail?.key === STORAGE_KEYS.SEEDED) {
        loadOrders();
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(DB_CHANGE_EVENT, handleLocal);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(DB_CHANGE_EVENT, handleLocal);
    };
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    if (activeTab === "all") return orders;
    if (activeTab === "delivered") {
      return orders.filter((o) => o.status === "delivered");
    }
    if (activeTab === "cancelled") {
      return orders.filter(
        (o) => o.status === "cancelled" || o.status === "returned"
      );
    }
    return orders.filter(
      (o) =>
        o.status !== "delivered" &&
        o.status !== "cancelled" &&
        o.status !== "returned"
    );
  }, [orders, activeTab]);

  return (
    <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-ruleLine">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
            MEMBER LEDGER &bull; DISPATCH HISTORY
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-ink mt-1">
            My Orders
          </h1>
        </div>
        <Link
          to="/account/profile"
          className="text-xs underline underline-offset-4 text-inkMuted hover:text-ink"
        >
          Manage Profile &amp; Addresses
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="py-4 border-b border-ruleLine flex flex-wrap gap-2">
        {(
          [
            ["all", "All"],
            ["active", "Active"],
            ["delivered", "Delivered"],
            ["cancelled", "Cancelled"]
          ] as [OrderTab, string][]
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setActiveTab(val)}
            className={
              activeTab === val
                ? "px-3.5 py-2 rounded bg-ink text-newsprint text-xs font-medium cursor-pointer"
                : "px-3.5 py-2 rounded border border-ruleLine text-ink text-xs hover:border-ink cursor-pointer"
            }
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-inkMuted">
          Loading your orders...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="mt-8 py-14 px-6 text-center border border-ruleLine rounded bg-newsprintWarm/50 space-y-3">
          <p className="font-serif text-2xl text-ink">No orders in this view</p>
          <p className="text-xs text-inkMuted">
            Orders you place will appear here with real-time dispatch tracking.
          </p>
          <Link
            to="/"
            className="inline-block px-5 py-2.5 rounded bg-rust text-newsprint text-xs font-medium"
          >
            Shop Collection
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filteredOrders.map((order) => (
            <Link
              key={order.id}
              to={`/account/orders/${order.id}`}
              className="block bg-newsprint border border-ruleLine hover:border-ink rounded p-5 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ruleLine/70">
                <div>
                  <p className="font-serif text-xl text-ink">{order.id}</p>
                  <p className="text-xs text-inkMuted">
                    Placed {formatDateTimeIN(order.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={order.status} />
                  <span className="text-sm font-semibold text-ink">
                    {formatINR(order.total)}
                  </span>
                </div>
              </div>

              <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  {order.items.slice(0, 4).map((item, idx) => (
                    <img
                      key={`${item.productId}-${idx}`}
                      src={item.image}
                      alt={item.title}
                      className="w-11 h-14 object-cover rounded border border-ruleLine bg-newsprintWarm"
                    />
                  ))}
                  {order.items.length > 4 && (
                    <span className="text-xs text-inkMuted">
                      +{order.items.length - 4} more
                    </span>
                  )}
                  <div className="ml-2 min-w-0 text-xs">
                    <div className="space-y-0.5">
                      {order.items.slice(0, 3).map((item, idx) => {
                        const productTitle =
                          products.find((product) => product.id === item.productId)?.title?.trim() ||
                          item.title?.trim() ||
                          "Product";
                        return (
                          <p
                            key={`${item.productId}-${idx}`}
                            className="font-medium text-ink truncate max-w-[320px]"
                          >
                            {productTitle}
                            <span className="font-normal text-inkMuted">
                              {" "}({item.qty})
                            </span>
                          </p>
                        );
                      })}
                    </div>
                    {order.items.length > 3 && (
                      <p className="mt-0.5 text-inkMuted">
                        +{order.items.length - 3} more
                      </p>
                    )}
                    <p className="mt-1 text-inkMuted">
                      {order.items.reduce((s, i) => s + i.qty, 0) === 1
                        ? "1 item"
                        : `${order.items.reduce((s, i) => s + i.qty, 0)} items`}
                      {order.courier && order.trackingNumber
                        ? ` • ${order.courier}: ${order.trackingNumber}`
                        : ""}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-rust font-medium">
                  View Tracking &rarr;
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
