import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import { logger } from "../../lib/logger";

export async function refundRazorpayPaymentIfLive(
  razorpayPaymentId: string | null | undefined,
  options?: { amountRupees?: number; orderId?: string }
): Promise<{ refunded: boolean; razorpayRefundId?: string }> {
  if (!razorpayPaymentId) {
    return { refunded: false };
  }
  if (
    env.NODE_ENV === "test" ||
    !env.RAZORPAY_KEY_ID ||
    !env.RAZORPAY_KEY_SECRET ||
    razorpayPaymentId.startsWith("pay_test_")
  ) {
    return { refunded: false };
  }

  const authHeader = Buffer.from(
    `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
  ).toString("base64");

  const body: Record<string, unknown> = {
    speed: "normal",
    ...(options?.orderId ? { notes: { mcOrderId: options.orderId } } : {})
  };
  if (options?.amountRupees && options.amountRupees > 0) {
    body.amount = Math.round(options.amountRupees * 100);
  }

  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    if (errText.toLowerCase().includes("already been fully refunded")) {
      return { refunded: true };
    }
    logger.error(
      { status: response.status, body: errText, razorpayPaymentId },
      "Razorpay refund failed"
    );
    throw new HttpError(502, "Could not issue refund via Razorpay.");
  }

  const data = (await response.json()) as { id?: string };
  return { refunded: true, razorpayRefundId: data.id };
}
