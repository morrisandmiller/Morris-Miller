export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", cb: (res: RazorpayFailureResponse) => void) => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export class RazorpayDismissedError extends Error {
  constructor(message = "Payment window was closed before completing payment.") {
    super(message);
    this.name = "RazorpayDismissedError";
  }
}

const CHECKOUT_SCRIPT_URL = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise: Promise<RazorpayConstructor> | null = null;

export function loadRazorpayCheckout(): Promise<RazorpayConstructor> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser environment."));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  if (!scriptPromise) {
    scriptPromise = new Promise<RazorpayConstructor>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${CHECKOUT_SCRIPT_URL}"]`
      );
      if (existing) {
        existing.addEventListener("load", () => {
          if (window.Razorpay) resolve(window.Razorpay);
          else {
            scriptPromise = null;
            reject(new Error("Razorpay SDK loaded without initializing."));
          }
        });
        existing.addEventListener("error", () => {
          scriptPromise = null;
          reject(new Error("Failed to load Razorpay Checkout SDK."));
        });
        return;
      }

      const script = document.createElement("script");
      script.src = CHECKOUT_SCRIPT_URL;
      script.async = true;
      script.onload = () => {
        if (window.Razorpay) {
          resolve(window.Razorpay);
        } else {
          scriptPromise = null;
          reject(new Error("Razorpay SDK loaded without initializing."));
        }
      };
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("Unable to load Razorpay Checkout. Check your network connection."));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

export async function openRazorpayCheckout(options: {
  keyId: string;
  amount: number;
  currency: string;
  razorpayOrderId: string;
  storeName: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  preferredMethod?: "upi" | "card";
}): Promise<RazorpaySuccessResponse> {
  const Razorpay = await loadRazorpayCheckout();

  return new Promise<RazorpaySuccessResponse>((resolve, reject) => {
    let settled = false;

    const prefill: Record<string, string> = {
      name: options.customerName,
      email: options.customerEmail,
      contact: options.customerMobile
    };
    if (options.preferredMethod) {
      prefill.method = options.preferredMethod;
    }

    const rzp = new Razorpay({
      key: options.keyId,
      amount: options.amount,
      currency: options.currency,
      name: options.storeName || "MORRIS MILLER",
      description: `Order ${options.orderId}`,
      order_id: options.razorpayOrderId,
      prefill,
      notes: {
        mcOrderId: options.orderId
      },
      theme: {
        color: "#B84A1A"
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new RazorpayDismissedError());
        }
      },
      handler: (response: RazorpaySuccessResponse) => {
        if (settled) return;
        settled = true;
        resolve(response);
      }
    });

    rzp.on("payment.failed", (failure) => {
      if (settled) return;
      settled = true;
      reject(
        new Error(
          failure?.error?.description ||
            failure?.error?.reason ||
            "Razorpay payment failed. Please try again."
        )
      );
    });

    rzp.open();
  });
}
