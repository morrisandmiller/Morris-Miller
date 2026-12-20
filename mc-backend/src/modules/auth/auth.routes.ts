import { Router, type Request, type Response } from "express";
import { REFRESH_COOKIE_NAME } from "../../lib/constants";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import { parseSchema } from "../../lib/validate";
import { authRateLimiter, otpRateLimiter } from "../../middleware/rateLimit";
import {
  ForgotPasswordSchema,
  LoginSchema,
  OtpRequestSchema,
  OtpVerifySchema,
  ResetPasswordSchema,
  SignupSchema
} from "./auth.schemas";
import {
  loginUser,
  logoutSession,
  refreshSession,
  requestOtpChallenge,
  requestPasswordReset,
  resetPasswordWithCode,
  signupUser,
  verifyOtpChallenge
} from "./auth.service";
import {
  createOAuthState,
  getOAuthAuthorizationUrl,
  loginWithOAuth,
  type OAuthProvider
} from "./oauth.service";

export const authRouter = Router();
const OAUTH_STATE_COOKIE_NAME = "mc_oauth_state";

function setRefreshCookie(res: Response, token: string, expiresAt: Date, persistent = true) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: env.COOKIE_SECURE ? "none" : "lax",
    secure: env.COOKIE_SECURE,
    path: "/api/auth",
    ...(persistent ? { expires: expiresAt } : {})
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: env.COOKIE_SECURE ? "none" : "lax",
    secure: env.COOKIE_SECURE,
    path: "/api/auth"
  });
}

function setOAuthStateCookie(res: Response, state: string) {
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE,
    path: "/api/auth",
    maxAge: 10 * 60 * 1000
  });
}

function clearOAuthStateCookie(res: Response) {
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE,
    path: "/api/auth"
  });
}

function frontendRedirect(res: Response, path: string) {
  res.redirect(`${env.FRONTEND_URL.replace(/\/+$/, "")}${path}`);
}

function redirectOAuthError(res: Response, message: string) {
  frontendRedirect(res, `/login?oauth_error=${encodeURIComponent(message)}`);
}

async function handleOAuthCallback(
  provider: OAuthProvider,
  req: Request,
  res: Response
) {
  clearOAuthStateCookie(res);
  const rawState = req.cookies?.[OAUTH_STATE_COOKIE_NAME] as string | undefined;
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const providerError = typeof req.query.error === "string" ? req.query.error : "";

  if (providerError) {
    redirectOAuthError(res, "Social login was cancelled.");
    return;
  }
  if (!rawState || !state || rawState !== state || !code) {
    redirectOAuthError(res, "Social login could not be verified.");
    return;
  }

  try {
    const result = await loginWithOAuth(provider, code);
    setRefreshCookie(res, result.refreshToken, result.expiresAt, true);
    frontendRedirect(
      res,
      `/oauth/callback#access_token=${encodeURIComponent(result.accessToken)}`
    );
  } catch (err) {
    const message =
      err instanceof HttpError
        ? err.message
        : "Social login could not be completed. Please try again.";
    redirectOAuthError(res, message);
  }
}

authRouter.post("/signup", authRateLimiter, async (req, res) => {
  const input = parseSchema(SignupSchema, req.body);
  const result = await signupUser(input);
  setRefreshCookie(res, result.refreshToken, result.expiresAt, true);
  res.status(201).json({
    user: result.user,
    accessToken: result.accessToken
  });
});

authRouter.post("/login", authRateLimiter, async (req, res) => {
  const input = parseSchema(LoginSchema, req.body);
  const result = await loginUser(input);
  setRefreshCookie(res, result.refreshToken, result.expiresAt, input.rememberMe);
  res.json({
    user: result.user,
    accessToken: result.accessToken
  });
});

authRouter.post("/refresh", async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  try {
    const result = await refreshSession(rawToken);
    setRefreshCookie(res, result.refreshToken, result.expiresAt, true);
    res.json({
      user: result.user,
      accessToken: result.accessToken
    });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
});

authRouter.post("/logout", async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await logoutSession(rawToken);
  clearRefreshCookie(res);
  res.json({ ok: true });
});

authRouter.post("/otp/request", otpRateLimiter, async (req, res) => {
  const input = parseSchema(OtpRequestSchema, req.body);
  const result = await requestOtpChallenge(input.identifier);
  res.json(result);
});

authRouter.post("/otp/verify", otpRateLimiter, async (req, res) => {
  const input = parseSchema(OtpVerifySchema, req.body);
  const result = await verifyOtpChallenge(input.identifier, input.code);
  setRefreshCookie(res, result.refreshToken, result.expiresAt, true);
  res.json({
    user: result.user,
    accessToken: result.accessToken
  });
});

authRouter.post("/forgot-password", otpRateLimiter, async (req, res) => {
  const input = parseSchema(ForgotPasswordSchema, req.body);
  const result = await requestPasswordReset(input.identifier);
  res.json(result);
});

authRouter.post("/reset-password", otpRateLimiter, async (req, res) => {
  const input = parseSchema(ResetPasswordSchema, req.body);
  const result = await resetPasswordWithCode(
    input.identifier,
    input.code,
    input.newPassword
  );
  res.json(result);
});

function handleOAuthStart(provider: OAuthProvider, res: Response) {
  try {
    const state = createOAuthState();
    const url = getOAuthAuthorizationUrl(provider, state);
    setOAuthStateCookie(res, state);
    res.redirect(url);
  } catch (err) {
    const message =
      err instanceof HttpError ? err.message : "Social login is unavailable right now.";
    redirectOAuthError(res, message);
  }
}

authRouter.get("/google/start", authRateLimiter, (_req, res) => {
  handleOAuthStart("google", res);
});

authRouter.get("/facebook/start", authRateLimiter, (_req, res) => {
  handleOAuthStart("facebook", res);
});

authRouter.get("/google/callback", async (req, res) => {
  await handleOAuthCallback("google", req, res);
});

authRouter.get("/facebook/callback", async (req, res) => {
  await handleOAuthCallback("facebook", req, res);
});
