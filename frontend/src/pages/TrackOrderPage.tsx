import { useEffect, useRef, useState, type FormEvent } from "react";
import { OrderTimeline } from "../components/ui/OrderTimeline";
import { StatusBadge } from "../components/ui/StatusBadge";
import { findOrderForGuestTrack } from "../lib/db";
import { formatDateIN, formatDateTimeIN, formatINR } from "../lib/format";
import type { Order } from "../types";

export function TrackOrderPage() {
  const [orderId, setOrderId] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Omit<Order, "adminNotes"> | null>(null);

  const orderIdRef = useRef<HTMLInputElement>(null);
  const contactRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Track Order — MORRIS MILLER";
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!orderId.trim()) {
      setError("Enter your Order ID (for example MC-2026-00001).");
      orderIdRef.current?.focus();
      return;
    }
    if (!contact.trim()) {
      setError("Enter the email or 10-digit mobile number used for the order.");
      contactRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const found = await findOrderForGuestTrack(orderId, contact);
      if (!found) {
        setResult(null);
        setError("No order matched that Order ID and email/mobile.");
      } else {
        setResult(found);
      }
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Could not look up order.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8">
      <div className="bg-newsprint border border-ruleLine rounded p-6 sm:p-8 space-y-5">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold">
            DISPATCH TRACKER
          </span>
          <h1 className="font-serif text-3xl text-ink mt-1">Track Your Order</h1>
          <p className="text-xs text-inkMuted mt-1">
            Enter your Order ID and the email or +91 mobile number used at checkout.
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

        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-order-id" className="block text-xs font-medium text-ink mb-1.5">
              Order ID
            </label>
            <input
              ref={orderIdRef}
              id="track-order-id"
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="MC-2026-00010"
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
          </div>
          <div>
            <label htmlFor="track-contact" className="block text-xs font-medium text-ink mb-1.5">
              Email or Mobile Number
            </label>
            <input
              ref={contactRef}
              id="track-contact"
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="email@example.com or 9876543210"
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-6 py-3 rounded bg-rust hover:bg-rustHover text-newsprint text-xs uppercase tracking-wider font-medium cursor-pointer disabled:opacity-50"
            >
              {loading ? "Checking..." : "Track Order"}
            </button>
          </div>
        </form>
      </div>

      {result && (
        <div className="bg-newsprint border border-ruleLine rounded p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ruleLine">
            <div>
              <h2 className="font-serif text-2xl text-ink">{result.id}</h2>
              <p className="text-xs text-inkMuted">
                Placed {formatDateTimeIN(result.createdAt)} &bull; Total{" "}
                {formatINR(result.total)}
              </p>
            </div>
            <StatusBadge status={result.status} />
          </div>

          {(result.courier || result.trackingNumber || result.expectedDelivery) && (
            <div className="p-4 rounded bg-newsprintWarm border border-ruleLine text-xs space-y-1">
              {result.courier && (
                <p>
                  <span className="text-inkMuted">Courier:</span>{" "}
                  <strong>{result.courier}</strong>
                </p>
              )}
              {result.trackingNumber && (
                <p>
                  <span className="text-inkMuted">Tracking Number:</span>{" "}
                  <strong className="font-mono">{result.trackingNumber}</strong>
                </p>
              )}
              {result.expectedDelivery && (
                <p>
                  <span className="text-inkMuted">Expected Delivery:</span>{" "}
                  <strong>{formatDateIN(result.expectedDelivery)}</strong>
                </p>
              )}
            </div>
          )}

          <OrderTimeline order={result} />
        </div>
      )}
    </section>
  );
}
