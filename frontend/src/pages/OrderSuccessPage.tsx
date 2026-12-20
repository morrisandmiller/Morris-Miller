import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useProducts } from "../context/ProductsContext";
import { getOrderById } from "../lib/db";
import { formatDateTimeIN, formatINR } from "../lib/format";
import type { Order } from "../types";
import { NotFoundPage } from "./NotFoundPage";

export function OrderSuccessPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { products } = useProducts();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);

  useEffect(() => {
    document.title = "Order Confirmed — MORRIS MILLER";
  }, []);

  useEffect(() => {
    let active = true;
    if (!orderId) {
      setOrder(null);
      return;
    }
    getOrderById(orderId).then((res) => {
      if (active) setOrder(res);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  if (order === undefined) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center text-xs text-inkMuted">
        Loading your order summary...
      </section>
    );
  }

  if (!order || !user || order.userId !== user.id) {
    return <NotFoundPage />;
  }

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="bg-newsprint border border-ruleLine rounded p-6 sm:p-8 space-y-6">
        <div className="space-y-2 border-b border-ruleLine pb-5">
          <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
            ORDER CONFIRMED
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-ink">
            Thank you, {order.customerName}
          </h1>
          <p className="text-xs text-inkMuted">
            Order <strong className="text-ink">{order.id}</strong> placed on{" "}
            {formatDateTimeIN(order.createdAt)}.
          </p>
        </div>

        <div className="space-y-3 divide-y divide-ruleLine">
          {order.items.map((item, idx) => {
            const productTitle =
              products.find((product) => product.id === item.productId)?.title?.trim() ||
              item.title?.trim() ||
              "Product";
            return (
              <div key={`${item.productId}-${idx}`} className="pt-3 first:pt-0 flex items-center gap-3">
                <img
                  src={item.image}
                  alt={productTitle}
                  className="w-12 h-16 object-cover rounded border border-ruleLine bg-newsprintWarm"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-serif text-base text-ink truncate">{productTitle}</p>
                  <p className="text-xs text-inkMuted">
                    Waist {item.size}" &times; {item.qty}
                  </p>
                </div>
                <span className="text-xs font-semibold text-ink">
                  {formatINR(item.price * item.qty)}
                </span>
              </div>
            );
          })}
        </div>

        <div className="p-4 rounded bg-newsprintWarm border border-ruleLine text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-inkMuted">Payment</span>
            <span className="font-medium text-ink">
              {order.paymentMethod} ({order.paymentStatus})
            </span>
          </div>
          {order.razorpayPaymentId && (
            <div className="flex justify-between">
              <span className="text-inkMuted">Razorpay Ref</span>
              <span className="font-mono text-[11px] text-ink">
                {order.razorpayPaymentId}
              </span>
            </div>
          )}
          {order.discount > 0 && (
            <div className="flex justify-between text-emerald-800">
              <span>Discount ({order.couponCode})</span>
              <span>&minus;{formatINR(order.discount)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-inkMuted">Shipping</span>
            <span className="font-medium text-ink">
              {order.shipping === 0 ? "Free" : formatINR(order.shipping)}
            </span>
          </div>
          <div className="flex justify-between pt-2 border-t border-ruleLine font-semibold text-ink">
            <span>Total Paid / Due</span>
            <span>{formatINR(order.total)}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            to={`/account/orders/${order.id}`}
            className="flex-1 inline-flex items-center justify-center py-3 px-5 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium transition-colors"
          >
            Track this order
          </Link>
          <Link
            to="/"
            className="flex-1 inline-flex items-center justify-center py-3 px-5 rounded border border-ruleLine hover:border-ink text-xs uppercase tracking-wider font-medium text-ink transition-colors"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </section>
  );
}
