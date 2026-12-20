import { env } from "./env";
import { HttpError } from "./errors";
import { logger } from "./logger";
import {
  buildOtpEmail,
  buildPasswordResetEmail,
  sendEmail,
  sendSmsViaMsg91
} from "./notifications";

export interface OtpDeliveryPayload {
  identifier: string;
  channel: "sms" | "email";
  code: string;
}

export async function deliverOtp(payload: OtpDeliveryPayload): Promise<void> {
  if (payload.channel === "sms") {
    const sent = await sendSmsViaMsg91(payload.identifier, payload.code);
    if (sent) return;
  }

  if (payload.channel === "email") {
    const mail = buildOtpEmail(payload.code);
    const sent = await sendEmail({
      to: payload.identifier,
      subject: mail.subject,
      text: mail.text,
      html: mail.html
    });
    if (sent) return;
  }

  // Local development / test fallback: log OTP instead of sending external SMS/email.
  logger.info(
    {
      channel: payload.channel,
      identifier: payload.identifier,
      otp: env.NODE_ENV === "production" ? "[SUPPRESSED]" : payload.code
    },
    "OTP generated (local dev delivery)"
  );
}

export async function deliverPasswordReset(payload: {
  identifier: string;
  channel: "sms" | "email";
  code: string;
  resetUrl: string;
}): Promise<void> {
  if (payload.channel === "sms") {
    const sent = await sendSmsViaMsg91(payload.identifier, payload.code);
    if (sent) return;
  }

  if (payload.channel === "email") {
    const mail = buildPasswordResetEmail(payload.code, payload.resetUrl);
    const sent = await sendEmail({
      to: payload.identifier,
      subject: mail.subject,
      text: mail.text,
      html: mail.html
    });
    if (sent) return;
  }

  if (env.NODE_ENV === "production") {
    throw new HttpError(
      503,
      "Password reset delivery is unavailable. Please contact support or try again later."
    );
  }

  logger.info(
    {
      channel: payload.channel,
      identifier: payload.identifier,
      code: payload.code
    },
    "Password reset code generated (local dev delivery)"
  );
}
