import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { env } from "../src/lib/env";
import { prisma } from "../src/lib/prisma";

const app = createApp();

describe("Orders, Server Pricing, Ownership, Atomic Stock Concurrency & Razorpay Webhook", () => {
  const suffix = Date.now().toString(36);
  const productId = `test-cargo-${suffix}`;
  const createdOrderIds: string[] = [];
  let tokenA = "";
  let userAId = "";
  let tokenB = "";
  let userBId = "";
  let adminToken = "";

  beforeAll(async () => {
    const [resA, resB, adminRes] = await Promise.all([
      request(app).post("/api/auth/signup").send({
        name: "Buyer One",
        email: `buyer-a-${suffix}@example.com`,
        mobile: `91${String(Math.floor(10000000 + Math.random() * 89999999))}`,
        password: "Password1"
      }),
      request(app).post("/api/auth/signup").send({
        name: "Buyer Two",
        email: `buyer-b-${suffix}@example.com`,
        mobile: `92${String(Math.floor(10000000 + Math.random() * 89999999))}`,
        password: "Password1"
      }),
      request(app).post("/api/auth/login").send({
        identifier: "admin@morrisandmiller.com",
        password: "Admin@123"
      })
    ]);

    tokenA = resA.body.accessToken;
    userAId = resA.body.user.id;
    tokenB = resB.body.accessToken;
    userBId = resB.body.user.id;
    adminToken = adminRes.body.accessToken;

    await prisma.product.create({
      data: {
        id: productId,
        slug: productId,
        title: `Concurrency Test Cargo ${suffix}`,
        category: "men",
        color: "Olive",
        price: 1500,
        specs: "Test Ripstop",
        description: "Test product",
        image: "https://example.com/cargo.jpg",
        sizes: ["32", "34"],
        featured: false,
        published: true,
        stockEntries: {
          create: [
            { size: "32", qty: 2 },
            { size: "34", qty: 10 }
          ]
        }
      }
    });
  });

  afterAll(async () => {
    await prisma.order.deleteMany({
      where: {
        OR: [
          ...(createdOrderIds.length > 0 ? [{ id: { in: createdOrderIds } }] : []),
          ...(userAId || userBId
            ? [{ userId: { in: [userAId, userBId].filter(Boolean) } }]
            : [])
        ]
      }
    });
    await prisma.product.deleteMany({ where: { id: productId } });
    if (userAId || userBId) {
      await prisma.user.deleteMany({
        where: { id: { in: [userAId, userBId].filter(Boolean) } }
      });
    }
    await prisma.$disconnect();
  });

  it("ignores client prices and computes subtotal, coupon, shipping, and total on the server", async () => {
    const orderRes = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        items: [{ productId, size: "34", qty: 2, price: 1, title: "Hacked", total: 1 }],
        subtotal: 1,
        total: 1,
        couponCode: "WELCOME10",
        paymentMethod: "UPI",
        address: {
          fullName: "Buyer One",
          mobile: "9820112233",
          line1: "123 Hill Road",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400050"
        }
      });

    expect(orderRes.status).toBe(201);
    const order = orderRes.body;
    createdOrderIds.push(order.id);

    expect(order.id).toMatch(/^MC-\d{4}-\d{5}$/);
    expect(order.subtotal).toBe(3000); // 2 * 1500
    expect(order.discount).toBe(300); // 10% of 3000
    expect(order.shipping).toBe(0); // >= 1999 threshold
    expect(order.total).toBe(2700);
    // Online orders must start as pending until verified webhook
    expect(order.paymentStatus).toBe("pending");
  });

  it("enforces ownership checks returning 404 for another user and prevents overselling under concurrency", async () => {
    // 5 concurrent orders for size 32 which only has qty = 2
    const address = {
      fullName: "Buyer One",
      mobile: "9820112233",
      line1: "45 Marine Drive",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400020"
    };

    const attempts = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        request(app)
          .post("/api/orders")
          .set("Authorization", `Bearer ${i % 2 === 0 ? tokenA : tokenB}`)
          .send({
            items: [{ productId, size: "32", qty: 1 }],
            paymentMethod: "COD",
            address,
            saveAddress: false
          })
      )
    );

    const succeeded = attempts.filter((r) => r.status === 201);
    const outOfStock = attempts.filter((r) => r.status === 409);
    const other = attempts.filter((r) => r.status !== 201 && r.status !== 409);
    if (other.length > 0) {
      throw new Error(
        `Unexpected statuses: ${JSON.stringify(other.map((r) => ({ status: r.status, body: r.body })))}`
      );
    }

    for (const r of succeeded) {
      createdOrderIds.push(r.body.id);
    }

    expect(succeeded).toHaveLength(2);
    expect(outOfStock).toHaveLength(3);

    // Unique sequence-generated IDs
    expect(new Set(succeeded.map((r) => r.body.id)).size).toBe(2);

    const stockRow = await prisma.productStock.findUniqueOrThrow({
      where: { productId_size: { productId, size: "32" } }
    });
    expect(stockRow.qty).toBe(0);

    // Ownership check: user B cannot view or cancel user A's order
    const userAOrder = succeeded.find((r) => r.body.userId === userAId)!.body;
    const forbiddenView = await request(app)
      .get(`/api/me/orders/${userAOrder.id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(forbiddenView.status).toBe(404);

    const forbiddenCancel = await request(app)
      .post(`/api/me/orders/${userAOrder.id}/cancel`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ reason: "Steal" });
    expect(forbiddenCancel.status).toBe(404);

    // Concurrent cancel by owner restores stock only ONCE
    const [cancel1, cancel2] = await Promise.all([
      request(app)
        .post(`/api/me/orders/${userAOrder.id}/cancel`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ reason: "Changed mind" }),
      request(app)
        .post(`/api/me/orders/${userAOrder.id}/cancel`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ reason: "Changed mind" })
    ]);

    const cancelStatuses = [cancel1.status, cancel2.status].sort();
    expect(cancelStatuses).toEqual([200, 400]);

    const stockAfterCancel = await prisma.productStock.findUniqueOrThrow({
      where: { productId_size: { productId, size: "32" } }
    });
    expect(stockAfterCancel.qty).toBe(1);
  });

  it("marks online orders paid only via verified Razorpay webhook and hides adminNotes on guest track", async () => {
    const orderId = createdOrderIds[0];

    // Admin cannot manually mark an online UPI order paid
    const manualPaid = await request(app)
      .patch(`/api/admin/orders/${orderId}/payment`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ paymentStatus: "paid" });
    expect(manualPaid.status).toBe(400);

    // Create Razorpay order stub
    const rzpRes = await request(app)
      .post("/api/payments/razorpay/order")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ orderId });
    expect(rzpRes.status).toBe(200);
    const { razorpayOrderId, amount } = rzpRes.body;

    // Set adminNotes to verify guest track never leaks it
    await request(app)
      .patch(`/api/admin/orders/${orderId}/notes`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ adminNotes: "VIP internal note - must remain secret" });

    const webhookPayload = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: `pay_test_${suffix}`,
            order_id: razorpayOrderId,
            amount,
            currency: "INR"
          }
        }
      }
    });

    // Invalid signature rejected
    const badSig = await request(app)
      .post("/api/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", "deadbeef")
      .send(webhookPayload);
    expect(badSig.status).toBe(401);

    // Valid HMAC-SHA256 signature succeeds
    const validSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(webhookPayload)
      .digest("hex");

    const okWebhook = await request(app)
      .post("/api/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", validSig)
      .set("x-razorpay-event-id", `evt_${suffix}`)
      .send(webhookPayload);
    expect(okWebhook.status).toBe(200);

    // Duplicate webhook is idempotent
    const dupWebhook = await request(app)
      .post("/api/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", validSig)
      .set("x-razorpay-event-id", `evt_${suffix}`)
      .send(webhookPayload);
    expect(dupWebhook.status).toBe(200);
    expect(dupWebhook.body.duplicate).toBe(true);

    // Verify order is now paid and guest track omits adminNotes
    const trackRes = await request(app).post("/api/track").send({
      orderId,
      contact: `buyer-a-${suffix}@example.com`
    });
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.paymentStatus).toBe("paid");
    expect(trackRes.body.adminNotes).toBeUndefined();
  });

  it("exposes Razorpay public config and verifies checkout HMAC signatures", async () => {
    const prevKeyId = env.RAZORPAY_KEY_ID;
    const prevKeySecret = env.RAZORPAY_KEY_SECRET;
    env.RAZORPAY_KEY_ID = "";
    env.RAZORPAY_KEY_SECRET = "";
    try {
      const cfgRes = await request(app).get("/api/payments/razorpay/config");
      expect(cfgRes.status).toBe(200);
      expect(cfgRes.body.enabled).toBe(false);

      const orderRes = await request(app)
        .post("/api/orders")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          items: [{ productId, size: "34", qty: 1 }],
          paymentMethod: "CARD",
          address: {
            fullName: "Buyer One",
            mobile: "9820112233",
            line1: "123 Hill Road",
            city: "Mumbai",
            state: "Maharashtra",
            pincode: "400050"
          },
          saveAddress: false
        });
      expect(orderRes.status).toBe(201);
      const cardOrderId = orderRes.body.id;
      createdOrderIds.push(cardOrderId);

      const rzpRes = await request(app)
        .post("/api/payments/razorpay/order")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ orderId: cardOrderId });
      expect(rzpRes.status).toBe(200);
      const { razorpayOrderId } = rzpRes.body;

      env.RAZORPAY_KEY_ID = "rzp_test_local123";
      env.RAZORPAY_KEY_SECRET = "rzp_test_secret_123456";
      const paymentId = `pay_checkout_${suffix}`;
      const badVerify = await request(app)
        .post("/api/payments/razorpay/verify")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          orderId: cardOrderId,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: "invalid_sig"
        });
      expect(badVerify.status).toBe(401);

      const validCheckoutSig = crypto
        .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
        .update(`${razorpayOrderId}|${paymentId}`)
        .digest("hex");

      const wrongOwner = await request(app)
        .post("/api/payments/razorpay/verify")
        .set("Authorization", `Bearer ${tokenB}`)
        .send({
          orderId: cardOrderId,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validCheckoutSig
        });
      expect(wrongOwner.status).toBe(404);

      const okVerify = await request(app)
        .post("/api/payments/razorpay/verify")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          orderId: cardOrderId,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validCheckoutSig
        });
      expect(okVerify.status).toBe(200);
      expect(okVerify.body.ok).toBe(true);
      expect(okVerify.body.order.paymentStatus).toBe("paid");
      expect(okVerify.body.order.razorpayPaymentId).toBe(paymentId);
    } finally {
      env.RAZORPAY_KEY_ID = prevKeyId;
      env.RAZORPAY_KEY_SECRET = prevKeySecret;
    }
  });
});

