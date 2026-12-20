import { signAwsRequest } from "./awsSigV4";
import { env } from "./env";
import { logger } from "./logger";

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapEmailHtml(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#F8F8F7;font-family:Inter,Arial,sans-serif;color:#1D1D1D;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E5E5;border-radius:4px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #E5E5E5;background:#FFFFFF;">
      <p style="margin:0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#B84A1A;font-weight:600;">MORRIS &amp; MILLER</p>
      <h1 style="margin:6px 0 0;font-size:22px;font-weight:500;color:#1D1D1D;">${escapeHtml(title)}</h1>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;color:#333333;">
      ${bodyHtml}
    </div>
    <div style="padding:16px 24px;border-top:1px solid #E5E5E5;background:#F8F8F7;font-size:12px;color:#666666;">
      Morris &amp; Miller &bull; Engineered Cargos &amp; Utility Trousers
    </div>
  </div>
</body>
</html>`;
}

export async function sendEmail(payload: EmailPayload): Promise<boolean> {
  if (!payload.to) return false;
  if (env.NODE_ENV === "test") return false;

  const fromEmail = (env.EMAIL_FROM || env.SES_FROM_EMAIL).trim();

  if (env.RESEND_API_KEY && fromEmail) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
        html: payload.html
      })
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      logger.error({ status: response.status, body }, "Resend email delivery failed");
      throw new Error("Could not send email via Resend.");
    }
    return true;
  }

  if (
    env.SES_FROM_EMAIL &&
    env.AWS_ACCESS_KEY_ID &&
    env.AWS_SECRET_ACCESS_KEY
  ) {
    const region = env.AWS_REGION || "ap-south-1";
    const endpoint = `https://email.${region}.amazonaws.com/v2/email/outbound-emails`;
    const body = JSON.stringify({
      FromEmailAddress: env.SES_FROM_EMAIL,
      Destination: { ToAddresses: [payload.to] },
      Content: {
        Simple: {
          Subject: { Data: payload.subject, Charset: "UTF-8" },
          Body: {
            Text: { Data: payload.text, Charset: "UTF-8" },
            Html: { Data: payload.html, Charset: "UTF-8" }
          }
        }
      }
    });

    const headers = signAwsRequest({
      method: "POST",
      url: endpoint,
      service: "ses",
      region,
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      sessionToken: env.AWS_SESSION_TOKEN || undefined,
      body,
      headers: { "content-type": "application/json" }
    });

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      logger.error({ status: response.status, body: errBody }, "AWS SES email delivery failed");
      throw new Error("Could not send email via AWS SES.");
    }
    return true;
  }

  logger.info(
    { to: payload.to, subject: payload.subject },
    "Email notification skipped (no RESEND_API_KEY or AWS SES credentials configured)"
  );
  return false;
}

export async function sendSmsViaMsg91(mobile: string, code: string): Promise<boolean> {
  if (env.NODE_ENV === "test") return false;
  if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID) return false;

  const response = await fetch("https://control.msg91.com/api/v5/flow/", {
    method: "POST",
    headers: {
      authkey: env.MSG91_AUTH_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      template_id: env.MSG91_TEMPLATE_ID,
      recipients: [
        {
          mobiles: `91${mobile}`,
          var1: code
        }
      ]
    })
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    logger.error({ status: response.status, body }, "MSG91 SMS delivery failed");
    throw new Error("Could not deliver verification code via SMS.");
  }
  return true;
}

export function buildOtpEmail(code: string): { subject: string; text: string; html: string } {
  const subject = `${code} is your Morris & Miller verification code`;
  const text = `Your Morris & Miller one-time verification code is ${code}. It expires in 5 minutes.`;
  const html = wrapEmailHtml(
    "One-Time Verification Code",
    `<p>Use this 6-digit verification code to sign in to your Morris &amp; Miller account:</p>
     <p style="margin:18px 0;font-size:28px;font-weight:700;letter-spacing:6px;color:#1D1D1D;">${escapeHtml(code)}</p>
     <p style="color:#555555;font-size:13px;">This code expires in 5 minutes. If you did not request it, you can ignore this message.</p>`
  );
  return { subject, text, html };
}

export function buildPasswordResetEmail(
  code: string,
  resetUrl: string
): { subject: string; text: string; html: string } {
  const subject = `Reset your Morris & Miller password (${code})`;
  const text = `Your Morris & Miller password reset code is ${code}. It expires in 15 minutes.\n\nReset link: ${resetUrl}`;
  const html = wrapEmailHtml(
    "Reset Your Password",
    `<p>Enter this 6-digit reset code to choose a new password:</p>
     <p style="margin:18px 0;font-size:28px;font-weight:700;letter-spacing:6px;color:#1D1D1D;">${escapeHtml(code)}</p>
     <p style="margin:18px 0;">
       <a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:12px 20px;background:#B84A1A;color:#FFFFFF;text-decoration:none;border-radius:3px;font-size:13px;font-weight:600;">Reset Password</a>
     </p>
     <p style="color:#555555;font-size:13px;">This code expires in 15 minutes.</p>`
  );
  return { subject, text, html };
}

export async function notifyOrderPlaced(order: {
  id: string;
  customerName: string;
  customerEmail: string;
  total: number;
  paymentMethod: string;
  items: Array<{ title: string; size: string; qty: number; price: number }>;
}): Promise<void> {
  if (!order.customerEmail) return;
  const frontendUrl = env.FRONTEND_URL.replace(/\/+$/, "");
  const orderLink = `${frontendUrl}/account/orders/${encodeURIComponent(order.id)}`;
  const itemsListHtml = order.items
    .map(
      (i) =>
        `<li>${escapeHtml(i.title)} (Size ${escapeHtml(i.size)} &times; ${i.qty}) — ₹${(i.price * i.qty).toLocaleString("en-IN")}</li>`
    )
    .join("");
  const itemsListText = order.items
    .map((i) => `- ${i.title} (Size ${i.size} x ${i.qty}) - Rs.${i.price * i.qty}`)
    .join("\n");

  await sendEmail({
    to: order.customerEmail,
    subject: `Order Confirmed: ${order.id} — Morris & Miller`,
    text: `Thank you ${order.customerName}! Your order ${order.id} (Total: Rs.${order.total}, Payment: ${order.paymentMethod}) has been placed.\n\nItems:\n${itemsListText}\n\nTrack your order: ${orderLink}`,
    html: wrapEmailHtml(
      `Order Confirmed — ${order.id}`,
      `<p>Hi ${escapeHtml(order.customerName)},</p>
       <p>We have received your order <strong>${escapeHtml(order.id)}</strong>.</p>
       <ul style="padding-left:18px;">${itemsListHtml}</ul>
       <p><strong>Total:</strong> ₹${order.total.toLocaleString("en-IN")} (${escapeHtml(order.paymentMethod)})</p>
       <p style="margin-top:18px;">
         <a href="${escapeHtml(orderLink)}" style="display:inline-block;padding:10px 18px;background:#B84A1A;color:#FFFFFF;text-decoration:none;border-radius:3px;font-size:13px;font-weight:600;">View &amp; Track Order</a>
       </p>`
    )
  });
}

export async function notifyOrderStatusChanged(
  order: {
    id: string;
    customerName: string;
    customerEmail: string;
    status: string;
    courier?: string;
    trackingNumber?: string;
  },
  note?: string
): Promise<void> {
  if (!order.customerEmail) return;
  const frontendUrl = env.FRONTEND_URL.replace(/\/+$/, "");
  const orderLink = `${frontendUrl}/account/orders/${encodeURIComponent(order.id)}`;
  const statusLabel = order.status.replace(/_/g, " ").toUpperCase();
  const trackingLine =
    order.courier && order.trackingNumber
      ? `<p><strong>Dispatch:</strong> ${escapeHtml(order.courier)} &bull; Tracking: <code>${escapeHtml(order.trackingNumber)}</code></p>`
      : "";

  await sendEmail({
    to: order.customerEmail,
    subject: `Order ${order.id} Update: ${statusLabel}`,
    text: `Hi ${order.customerName}, your order ${order.id} status is now ${statusLabel}.${
      order.trackingNumber ? ` Tracking: ${order.courier || ""} ${order.trackingNumber}.` : ""
    }${note ? ` Note: ${note}` : ""}\n\nTrack order: ${orderLink}`,
    html: wrapEmailHtml(
      `Order ${order.id} — ${statusLabel}`,
      `<p>Hi ${escapeHtml(order.customerName)},</p>
       <p>Your order <strong>${escapeHtml(order.id)}</strong> status has been updated to <strong>${escapeHtml(statusLabel)}</strong>.</p>
       ${trackingLine}
       ${note ? `<p><strong>Note:</strong> ${escapeHtml(note)}</p>` : ""}
       <p style="margin-top:18px;">
         <a href="${escapeHtml(orderLink)}" style="display:inline-block;padding:10px 18px;background:#1D1D1D;color:#FFFFFF;text-decoration:none;border-radius:3px;font-size:13px;font-weight:600;">Track Order</a>
       </p>`
    )
  });
}
