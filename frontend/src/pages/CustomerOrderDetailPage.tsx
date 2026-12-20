import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { OrderTimeline } from "../components/ui/OrderTimeline";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useProducts } from "../context/ProductsContext";
import { useSettings } from "../context/SettingsContext";
import {
  cancelOrderByCustomer,
  completeRazorpayPaymentForOrder,
  DB_CHANGE_EVENT,
  getOrderById,
  getRazorpayConfig,
  requestReturnByCustomer,
  STORAGE_KEYS
} from "../lib/db";
import { formatDateIN, formatDateTimeIN, formatINR } from "../lib/format";
import type { Order } from "../types";
import { NotFoundPage } from "./NotFoundPage";

export function CustomerOrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { settings } = useSettings();
  const { products, refreshProducts } = useProducts();

  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [paying, setPaying] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderId) {
      setOrder(null);
      return;
    }
    const found = await getOrderById(orderId);
    setOrder(found);
  }, [orderId]);

  useEffect(() => {
    document.title = orderId ? `Order ${orderId} — MORRIS MILLER` : "Order — MORRIS MILLER";
  }, [orderId]);

  useEffect(() => {
    let active = true;
    getRazorpayConfig()
      .then((cfg) => {
        if (active) setRazorpayEnabled(cfg.enabled);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadOrder();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.ORDERS || e.key === STORAGE_KEYS.SEEDED || e.key === null) {
        loadOrder();
      }
    };
    const handleLocal = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string }>).detail;
      if (detail?.key === STORAGE_KEYS.ORDERS || detail?.key === STORAGE_KEYS.SEEDED) {
        loadOrder();
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(DB_CHANGE_EVENT, handleLocal);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(DB_CHANGE_EVENT, handleLocal);
    };
  }, [loadOrder]);

  if (order === undefined) {
    return (
      <section className="max-w-4xl mx-auto px-4 py-16 text-center text-xs text-inkMuted">
        Loading order details...
      </section>
    );
  }

  // Ownership check: a user must never be able to open another user's order
  if (!order || !user || order.userId !== user.id) {
    return <NotFoundPage />;
  }

  const canCancel = order.status === "placed" || order.status === "confirmed";
  const canPayOnline =
    razorpayEnabled &&
    order.paymentMethod !== "COD" &&
    order.paymentStatus === "pending" &&
    order.status !== "cancelled";

  const handlePayNow = async () => {
    setPaying(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const result = await completeRazorpayPaymentForOrder({
        order,
        storeName: settings.storeName,
        preferredMethod: order.paymentMethod === "UPI" ? "upi" : "card"
      });
      setOrder(result.order);
      setFeedback("Payment verified via Razorpay.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Payment could not be completed.");
    } finally {
      setPaying(false);
    }
  };

  const deliveredEntry = [...order.timeline]
    .reverse()
    .find((t) => t.status === "delivered");
  const deliveredAtMs = deliveredEntry
    ? new Date(deliveredEntry.at).getTime()
    : new Date(order.updatedAt).getTime();
  const withinSevenDays = (Date.now() - deliveredAtMs) / (1000 * 60 * 60 * 24) <= 7;
  const canReturn = order.status === "delivered" && withinSevenDays;

  const handleConfirmCancel = async (reason?: string) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const updated = await cancelOrderByCustomer(order.id, user.id, reason);
      setOrder(updated);
      await refreshProducts();
      setFeedback("Order cancelled and stock restored.");
      setCancelOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not cancel order.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReturn = async (reason?: string) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const updated = await requestReturnByCustomer(order.id, user.id, reason || "");
      setOrder(updated);
      setFeedback("Return request submitted. Our desk will arrange pickup.");
      setReturnOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not request return.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      <nav aria-label="Breadcrumb" className="mb-3 text-[11px] uppercase tracking-[0.18em] text-inkMuted">
        <Link to="/account/orders" className="hover:text-ink">
          My Orders
        </Link>{" "}
        / <span>{order.id}</span>
      </nav>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-ruleLine">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-3xl sm:text-4xl text-ink">{order.id}</h1>
            <StatusBadge status={order.status} />
          </div>
          <p className="text-xs text-inkMuted mt-1">
            Placed on {formatDateTimeIN(order.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canPayOnline && (
            <button
              type="button"
              disabled={paying}
              onClick={() => void handlePayNow()}
              className="min-h-[40px] px-4 py-2 rounded bg-rust hover:bg-rustHover text-newsprint text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {paying ? "Opening Razorpay..." : `Pay ${formatINR(order.total)} with Razorpay`}
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded border border-rose-300 text-rose-800 hover:bg-rose-50 text-xs font-medium cursor-pointer"
            >
              Cancel Order
            </button>
          )}
          {canReturn && (
            <button
              type="button"
              onClick={() => setReturnOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded border border-ink text-ink hover:bg-newsprintWarm text-xs font-medium cursor-pointer"
            >
              Request Return
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <p className="mt-5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded">
          {feedback}
        </p>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="mt-5 text-xs text-[#8A3912] bg-[#F7EAD9] border border-[#DFC09C] p-3 rounded"
        >
          {errorMsg}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Tracking Timeline & Courier */}
        <div className="lg:col-span-5 space-y-6">
          {(order.courier || order.trackingNumber || order.expectedDelivery) && (
            <div className="bg-newsprintWarm border border-ruleLine rounded p-5 space-y-2 text-xs">
              <h2 className="font-serif text-xl text-ink mb-2">Dispatch Details</h2>
              {order.courier && (
                <p>
                  <span className="text-inkMuted">Courier:</span>{" "}
                  <strong className="text-ink">{order.courier}</strong>
                </p>
              )}
              {order.trackingNumber && (
                <p>
                  <span className="text-inkMuted">Tracking Number:</span>{" "}
                  <strong className="font-mono text-ink">{order.trackingNumber}</strong>
                </p>
              )}
              {order.expectedDelivery && (
                <p>
                  <span className="text-inkMuted">Expected Delivery:</span>{" "}
                  <strong className="text-ink">{formatDateIN(order.expectedDelivery)}</strong>
                </p>
              )}
            </div>
          )}

          <div className="bg-newsprint border border-ruleLine rounded p-6">
            <h2 className="font-serif text-2xl text-ink mb-5">Tracking Timeline</h2>
            <OrderTimeline order={order} />
          </div>
        </div>

        {/* Right: Items, Address & Payment Summary */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-newsprint border border-ruleLine rounded p-6">
            <h2 className="font-serif text-2xl text-ink pb-3 border-b border-ruleLine">
              Items ({order.items.reduce((s, i) => s + i.qty, 0)})
            </h2>
            <div className="divide-y divide-ruleLine">
              {order.items.map((item, idx) => {
                const productTitle =
                  products.find((product) => product.id === item.productId)?.title?.trim() ||
                  item.title?.trim() ||
                  "Product";

                return (
                  <div key={`${item.productId}-${idx}`} className="py-4 flex items-center gap-4">
                    <img
                      src={item.image}
                      alt={productTitle}
                      className="w-16 h-20 object-cover rounded border border-ruleLine bg-newsprintWarm shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <h3 className="font-serif text-lg text-ink truncate">{productTitle}</h3>
                      <p className="text-xs text-inkMuted">
                        Waist: {item.size}" &bull; Qty: {item.qty}
                      </p>
                      <p className="text-xs text-inkMuted mt-0.5">
                        {formatINR(item.price)} each
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-ink">
                      {formatINR(item.price * item.qty)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-newsprint border border-ruleLine rounded p-5 text-xs space-y-1.5">
              <h2 className="font-serif text-xl text-ink mb-2">Shipping Address</h2>
              <p className="font-semibold text-ink">{order.address.fullName}</p>
              <p className="text-inkMuted">+91 {order.address.mobile}</p>
              <p className="text-inkMuted">
                {order.address.line1}
                {order.address.line2 ? `, ${order.address.line2}` : ""}
              </p>
              <p className="text-inkMuted">
                {order.address.city}, {order.address.state} &ndash; {order.address.pincode}
              </p>
            </div>

            <div className="bg-newsprint border border-ruleLine rounded p-5 text-xs space-y-2">
              <h2 className="font-serif text-xl text-ink mb-2">Payment &amp; Totals</h2>
              <div className="flex justify-between text-inkMuted">
                <span>Payment</span>
                <span className="text-ink font-medium">
                  {order.paymentMethod} ({order.paymentStatus})
                </span>
              </div>
              {order.razorpayPaymentId && (
                <div className="flex justify-between text-inkMuted">
                  <span>Payment Ref</span>
                  <span className="font-mono text-[11px] text-ink">
                    {order.razorpayPaymentId}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-inkMuted">
                <span>Subtotal</span>
                <span className="text-ink">{formatINR(order.subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount {order.couponCode ? `(${order.couponCode})` : ""}</span>
                  <span>&minus;{formatINR(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-inkMuted">
                <span>Shipping</span>
                <span className="text-ink">
                  {order.shipping === 0 ? "Free" : formatINR(order.shipping)}
                </span>
              </div>
              <div className="pt-2 border-t border-ruleLine flex justify-between font-semibold text-ink text-sm">
                <span>Total</span>
                <span>{formatINR(order.total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel this order?"
        description="Cancelling will immediately restore item stock and mark this dispatch as cancelled."
        confirmLabel="Cancel Order"
        danger
        reasonLabel="Reason for cancellation (optional)"
        reasonPlaceholder="Changed size, ordered by mistake..."
        busy={busy}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelOpen(false)}
      />

      <ConfirmDialog
        open={returnOpen}
        title="Request 7-Day Return"
        description="Tell us why you would like to return or exchange this order."
        confirmLabel="Submit Return Request"
        reasonLabel="Reason for return"
        reasonRequired
        reasonPlaceholder="Waist fit too tight / prefer different shade..."
        busy={busy}
        onConfirm={handleConfirmReturn}
        onCancel={() => setReturnOpen(false)}
      />
    </section>
  );
}
