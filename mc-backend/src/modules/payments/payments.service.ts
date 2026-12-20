import crypto from "crypto";
import { z } from "zod";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { prisma } from "../../lib/prisma";
import { serializeOrder, type OrderDto } from "../orders/orders.service";

export const CreateRazorpayOrderSchema = z.object({
  orderId: z.string().trim().min(1)
});

export const VerifyRazorpayPaymentSchema = z.object({
  orderId: z.string().trim().min(1),
  razorpay_order_id: z.string().trim().min(1),
  razorpay_payment_id: z.string().trim().min(1),
  razorpay_signature: z.string().trim().min(1)
});

export function getRazorpayPublicConfig() {
  const enabled = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  return {
    enabled,
    mode: enabled ? ("live" as const) : ("mock" as const),
    keyId: enabled ? env.RAZORPAY_KEY_ID : null
  };
}

export async function createRazorpayOrderForCustomer(orderIdInput: string, userId: string) {
  const orderId = orderIdInput.trim().toUpperCase();
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId }
  });
  if (!order) {
    throw new HttpError(404, "Order not found.");
  }
  if (order.paymentMethod === "COD") {
    throw new HttpError(400, "Cash on Delivery orders do not require online payment.");
  }
  if (order.status === "cancelled") {
    throw new HttpError(400, "Cancelled orders cannot be paid.");
  }
  if (order.paymentStatus === "paid") {
    throw new HttpError(400, "Order is already paid.");
  }

  const hasLiveKeys = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

  if (
    order.razorpayOrderId &&
    (!hasLiveKeys || !order.razorpayOrderId.startsWith("order_test_"))
  ) {
    return {
      mode: hasLiveKeys ? ("live" as const) : ("mock" as const),
      razorpayOrderId: order.razorpayOrderId,
      amount: order.total * 100,
      currency: "INR",
      keyId: hasLiveKeys ? env.RAZORPAY_KEY_ID : null
    };
  }

  const amountPaise = order.total * 100;
  if (amountPaise < 100) {
    throw new HttpError(400, "Online payment requires an order total of at least ₹1.");
  }

  if (hasLiveKeys) {
    const authHeader = Buffer.from(
      `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
    ).toString("base64");

    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: order.id,
        notes: {
          mcOrderId: order.id,
          userId
        }
      })
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      logger.error({ status: response.status, body }, "Razorpay order creation failed");
      throw new HttpError(502, "Payment gateway unavailable.");
    }

    const data = (await response.json()) as { id: string };
    await prisma.order.update({
      where: { id: order.id },
      data: { razorpayOrderId: data.id }
    });

    return {
      mode: "live" as const,
      razorpayOrderId: data.id,
      amount: amountPaise,
      currency: "INR",
      keyId: env.RAZORPAY_KEY_ID
    };
  }

  // Local test stub order ID (payment still requires a verified webhook to become paid)
  const stubRazorpayOrderId = `order_test_${crypto.randomBytes(8).toString("hex")}`;
  await prisma.order.update({
    where: { id: order.id },
    data: { razorpayOrderId: stubRazorpayOrderId }
  });

  return {
    mode: "mock" as const,
    razorpayOrderId: stubRazorpayOrderId,
    amount: amountPaise,
    currency: "INR",
    keyId: null
  };
}

export function verifyRazorpaySignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!secret || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const sigBuf = Buffer.from(signatureHeader.trim(), "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function verifyRazorpayPaymentForCustomer(
  input: z.infer<typeof VerifyRazorpayPaymentSchema>,
  userId: string
): Promise<{ ok: true; order: OrderDto }> {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new HttpError(503, "Razorpay credentials are not configured on the server.");
  }

  const orderId = input.orderId.trim().toUpperCase();
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: {
      items: true,
      timeline: { orderBy: { at: "asc" } }
    }
  });
  if (!order) {
    throw new HttpError(404, "Order not found.");
  }
  if (order.paymentMethod === "COD") {
    throw new HttpError(400, "Cash on Delivery orders cannot be verified as Razorpay payments.");
  }
  if (order.status === "cancelled") {
    throw new HttpError(400, "Cancelled orders cannot be paid.");
  }
  if (order.razorpayOrderId !== input.razorpay_order_id) {
    throw new HttpError(400, "Razorpay order ID does not match this order.");
  }

  const payload = Buffer.from(
    `${input.razorpay_order_id}|${input.razorpay_payment_id}`,
    "utf8"
  );
  const valid = verifyRazorpaySignature(
    payload,
    input.razorpay_signature,
    env.RAZORPAY_KEY_SECRET
  );
  if (!valid) {
    throw new HttpError(401, "Invalid Razorpay payment signature.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const fresh = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });

    if (fresh.paymentStatus === "paid") {
      return fresh;
    }

    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "paid",
        razorpayPaymentId: input.razorpay_payment_id,
        timeline: {
          create: {
            status: fresh.status,
            note: "Payment verified via Razorpay",
            by: "system"
          }
        }
      },
      include: {
        items: true,
        timeline: { orderBy: { at: "asc" } }
      }
    });
    return saved;
  });

  return {
    ok: true,
    order: serializeOrder(updated, { includeAdminNotes: false })
  };
}

export async function handleRazorpayWebhook(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  eventIdHeader: string | undefined
) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    throw new HttpError(503, "Razorpay webhook secret is not configured.");
  }

  const valid = verifyRazorpaySignature(
    rawBody,
    signatureHeader,
    env.RAZORPAY_WEBHOOK_SECRET
  );
  if (!valid) {
    throw new HttpError(401, "Invalid Razorpay webhook signature.");
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          notes?: { mcOrderId?: string };
        };
      };
      refund?: {
        entity?: {
          id?: string;
          payment_id?: string;
        };
      };
    };
  };

  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid webhook JSON payload.");
  }

  const eventType = payload.event || "unknown";
  const paymentEntity = payload.payload?.payment?.entity;
  const refundEntity = payload.payload?.refund?.entity;

  const dedupeId =
    eventIdHeader ||
    crypto
      .createHash("sha256")
      .update(`${eventType}:${paymentEntity?.id ?? refundEntity?.id ?? rawBody.toString("utf8")}`)
      .digest("hex");

  return prisma.$transaction(async (tx) => {
    const existingEvent = await tx.webhookEvent.findUnique({ where: { id: dedupeId } });
    if (existingEvent) {
      return { ok: true, duplicate: true };
    }

    await tx.webhookEvent.create({
      data: {
        id: dedupeId,
        provider: "razorpay",
        eventType
      }
    });

    if (eventType === "payment.captured" || eventType === "order.paid") {
      const rzpOrderId = paymentEntity?.order_id;
      const mcOrderId = paymentEntity?.notes?.mcOrderId?.toUpperCase();
      const order = await tx.order.findFirst({
        where: rzpOrderId
          ? { razorpayOrderId: rzpOrderId }
          : mcOrderId
            ? { id: mcOrderId }
            : { id: "__none__" }
      });

      if (!order) {
        logger.warn({ rzpOrderId, mcOrderId }, "Razorpay webhook order not found");
        return { ok: true, ignored: true };
      }

      if (order.paymentMethod === "COD") {
        throw new HttpError(400, "COD order cannot be paid via Razorpay webhook.");
      }

      const expectedPaise = order.total * 100;
      if (
        paymentEntity?.amount !== expectedPaise ||
        (paymentEntity?.currency && paymentEntity.currency !== "INR")
      ) {
        throw new HttpError(400, "Payment amount or currency mismatch.");
      }

      if (order.paymentStatus !== "paid") {
        await tx.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: "paid",
            razorpayPaymentId: paymentEntity?.id ?? order.razorpayPaymentId
          }
        });
        await tx.orderTimelineEntry.create({
          data: {
            orderId: order.id,
            status: order.status,
            note: "Payment verified via Razorpay",
            by: "system"
          }
        });
      }
    } else if (eventType === "refund.processed" || eventType === "payment.refunded") {
      const paymentId = refundEntity?.payment_id ?? paymentEntity?.id;
      if (paymentId) {
        await tx.order.updateMany({
          where: { razorpayPaymentId: paymentId },
          data: { paymentStatus: "refunded" }
        });
      }
    }

    return { ok: true };
  });
}
