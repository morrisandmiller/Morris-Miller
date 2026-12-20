import crypto from "crypto";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import { loginOAuthUser } from "./auth.service";

export type OAuthProvider = "google" | "facebook";

interface OAuthProfile {
  name: string;
  email: string;
}

interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

function getOAuthConfig(provider: OAuthProvider): OAuthConfig {
  const isGoogle = provider === "google";
  const clientId = isGoogle ? env.GOOGLE_CLIENT_ID : env.FACEBOOK_APP_ID;
  const clientSecret = isGoogle ? env.GOOGLE_CLIENT_SECRET : env.FACEBOOK_APP_SECRET;
  const configuredRedirectUri = isGoogle
    ? env.GOOGLE_REDIRECT_URI
    : env.FACEBOOK_REDIRECT_URI;
  const providerName = isGoogle ? "Google" : "Facebook";

  if (!clientId || !clientSecret) {
    throw new HttpError(503, `${providerName} login is not configured.`);
  }

  const redirectUri =
    configuredRedirectUri ||
    `${env.FRONTEND_URL.replace(/\/+$/, "")}/api/auth/${provider}/callback`;

  return { clientId, clientSecret, redirectUri };
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  try {
    const response = await fetch(url, init);
    if (!response.ok) {
      throw new HttpError(502, "Could not verify your social login.");
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof HttpError) {
      throw err;
    }
    throw new HttpError(502, "Could not verify your social login.");
  }
}

export function createOAuthState(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function getOAuthAuthorizationUrl(provider: OAuthProvider, state: string): string {
  const config = getOAuthConfig(provider);

  if (provider === "google") {
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", config.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    url.searchParams.set("prompt", "select_account");
    return url.toString();
  }

  const url = new URL("https://www.facebook.com/v20.0/dialog/oauth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "email");
  url.searchParams.set("state", state);
  return url.toString();
}

async function getGoogleProfile(code: string): Promise<OAuthProfile> {
  const config = getOAuthConfig("google");
  const tokenBody = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code"
  });
  const token = await fetchJson<{ access_token?: string }>(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenBody
    }
  );
  if (!token.access_token) {
    throw new HttpError(502, "Could not verify your Google login.");
  }

  const profile = await fetchJson<{
    email?: string;
    email_verified?: boolean;
    name?: string;
  }>("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` }
  });
  if (!profile.email || profile.email_verified !== true) {
    throw new HttpError(400, "Your Google account does not have a verified email address.");
  }

  return { email: profile.email, name: profile.name || "" };
}

async function getFacebookProfile(code: string): Promise<OAuthProfile> {
  const config = getOAuthConfig("facebook");
  const tokenUrl = new URL("https://graph.facebook.com/v20.0/oauth/access_token");
  tokenUrl.searchParams.set("client_id", config.clientId);
  tokenUrl.searchParams.set("client_secret", config.clientSecret);
  tokenUrl.searchParams.set("redirect_uri", config.redirectUri);
  tokenUrl.searchParams.set("code", code);
  const token = await fetchJson<{ access_token?: string }>(tokenUrl.toString());
  if (!token.access_token) {
    throw new HttpError(502, "Could not verify your Facebook login.");
  }

  const profileUrl = new URL("https://graph.facebook.com/v20.0/me");
  profileUrl.searchParams.set("fields", "id,name,email");
  profileUrl.searchParams.set("access_token", token.access_token);
  const profile = await fetchJson<{ email?: string; name?: string }>(
    profileUrl.toString()
  );
  if (!profile.email) {
    throw new HttpError(400, "Your Facebook account does not provide an email address.");
  }

  return { email: profile.email, name: profile.name || "" };
}

export async function loginWithOAuth(provider: OAuthProvider, code: string) {
  const profile =
    provider === "google"
      ? await getGoogleProfile(code)
      : await getFacebookProfile(code);
  return loginOAuthUser(profile);
}
