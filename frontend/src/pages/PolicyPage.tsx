import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useSettings } from "../context/SettingsContext";
import { formatINR } from "../lib/format";

export type PolicyKind = "privacy" | "terms" | "shipping-returns";

interface PolicySection {
  heading: string;
  body: string[];
}

export function PolicyPage({ kind }: { kind: PolicyKind }) {
  const { settings } = useSettings();

  const meta: Record<
    PolicyKind,
    { eyebrow: string; title: string; subtitle: string; sections: PolicySection[] }
  > = {
    privacy: {
      eyebrow: "CUSTOMER LEDGER • PRIVACY",
      title: "Privacy Policy",
      subtitle: `How ${settings.storeName} collects, stores, and protects your order and account information.`,
      sections: [
        {
          heading: "1. Information We Collect",
          body: [
            "When you create an account, place an order, submit a product review, or start a support conversation, we collect the contact and shipping details you provide (such as your name, email address, +91 mobile number, and delivery address).",
            "For online card and UPI payments, transactions are processed directly through Razorpay. We never store raw card numbers, CVV codes, or UPI PINs on our servers."
          ]
        },
        {
          heading: "2. How We Use Your Data",
          body: [
            "Your information is used strictly to fulfill orders, verify payments, provide shipment tracking updates, handle 7-day size exchanges or returns, and respond to support messages.",
            "Authentication sessions use signed HTTP-only refresh cookies and short-lived access tokens."
          ]
        },
        {
          heading: "3. Data Requests & Contact",
          body: [
            `You can review or update your profile details and saved addresses anytime from your account page. For deletion or privacy inquiries, email ${settings.supportEmail} or call ${settings.supportPhone}.`
          ]
        }
      ]
    },
    terms: {
      eyebrow: "CUSTOMER LEDGER • TERMS",
      title: "Terms of Service",
      subtitle: `Terms governing orders, pricing, payments, and returns with ${settings.storeName}.`,
      sections: [
        {
          heading: "1. Orders & Pricing",
          body: [
            "All listed prices are in Indian Rupees (INR). Applicable shipping fees and valid coupon discounts are calculated and verified on the server at checkout before payment capture.",
            "Inventory is reserved upon order placement. In rare cases of stock discrepancies, cancelled orders receive an immediate full refund."
          ]
        },
        {
          heading: "2. Payments & Cash on Delivery",
          body: [
            "We accept UPI, Credit/Debit Cards via Razorpay, and Cash on Delivery (COD) where available. Online orders remain pending until payment verification is confirmed."
          ]
        },
        {
          heading: "3. Cancellations & Returns",
          body: [
            "Orders in Placed or Confirmed status may be cancelled directly from My Orders. Delivered garments are eligible for a 7-day return or size exchange provided tags and packaging are intact."
          ]
        }
      ]
    },
    "shipping-returns": {
      eyebrow: "DISPATCH & EXCHANGES",
      title: "Shipping & 7-Day Returns",
      subtitle: "Weekday dispatch timelines, complimentary shipping thresholds, and doorstep size swaps.",
      sections: [
        {
          heading: "1. Dispatch & Delivery Timelines",
          body: [
            "In-stock orders placed on business days are dispatched within 24 hours via Blue Dart, Delhivery, DTDC, or India Post.",
            `Orders of ${formatINR(settings.freeShippingThreshold)} or more qualify for free standard express shipping unless a garment carries a custom shipping override. Standard shipping below this threshold is ${formatINR(settings.shippingFee)}.`
          ]
        },
        {
          heading: "2. Order Tracking",
          body: [
            "Once shipped, courier details and tracking numbers appear in your My Orders timeline as well as on the guest Track Order page using your Order ID and registered email or mobile number."
          ]
        },
        {
          heading: "3. 7-Day Hassle-Free Return or Exchange",
          body: [
            `Within 7 days of delivery, open your order under My Orders and choose Request Return. Refunds for prepaid orders are initiated to your original payment method, or contact ${settings.supportEmail} for assistance.`
          ]
        }
      ]
    }
  };

  const doc = meta[kind];

  useEffect(() => {
    document.title = `${doc.title} — ${settings.storeName}`;
  }, [doc.title, settings.storeName]);

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16">
      <div className="bg-newsprint border border-ruleLine rounded p-6 sm:p-10 space-y-8">
        <header className="pb-6 border-b border-ruleLine space-y-2">
          <span className="text-[11px] uppercase tracking-[0.2em] text-rust font-semibold block">
            {doc.eyebrow}
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-ink">{doc.title}</h1>
          <p className="text-xs text-inkMuted leading-relaxed">{doc.subtitle}</p>
        </header>

        <div className="space-y-6">
          {doc.sections.map((sec) => (
            <div key={sec.heading} className="space-y-2">
              <h2 className="font-serif text-xl text-ink">{sec.heading}</h2>
              {sec.body.map((para, idx) => (
                <p key={idx} className="text-xs sm:text-sm text-inkMuted leading-relaxed">
                  {para}
                </p>
              ))}
            </div>
          ))}
        </div>

        <footer className="pt-6 border-t border-ruleLine flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap gap-4 text-inkMuted">
            <Link to="/shipping-returns" className="hover:text-ink underline underline-offset-4">
              Shipping &amp; Returns
            </Link>
            <Link to="/privacy" className="hover:text-ink underline underline-offset-4">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-ink underline underline-offset-4">
              Terms of Service
            </Link>
          </div>
          <Link to="/" className="text-rust font-medium underline underline-offset-4">
            Back to Storefront &rarr;
          </Link>
        </footer>
      </div>
    </section>
  );
}
