import "server-only";
import { config } from "./config";
import { getRepo } from "./db";
import { GMAIL_TOKENS_KEY } from "./settings";
import type { GmailTokens } from "./types";

/**
 * Gmail integration (OAuth 2.0 web flow, REST API via fetch).
 * Scope gmail.compose = create drafts + send them. Nothing is ever sent
 * without the explicit approval step implemented in the send route.
 */
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.compose", "openid", "email"];

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export class GmailError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "GmailError";
  }
}

export function redirectUriFor(origin: string): string {
  return config.google.redirectUri ?? `${origin}/api/gmail/callback`;
}

export function buildAuthUrl(redirectUri: string, state: string): string {
  const p = new URLSearchParams({
    client_id: config.google.clientId!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${p}`;
}

function emailFromIdToken(idToken: string | undefined): string | null {
  if (!idToken) return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.google.clientId!,
      client_secret: config.google.clientSecret!,
      ...body,
    }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    id_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new GmailError(`Google token error: ${json.error_description ?? json.error ?? res.status}`, res.status);
  }
  return json;
}

export async function exchangeCode(code: string, redirectUri: string): Promise<GmailTokens> {
  const json = await tokenRequest({ code, redirect_uri: redirectUri, grant_type: "authorization_code" });
  if (!json.refresh_token) {
    throw new GmailError("Google did not return a refresh token. Remove the app's access at myaccount.google.com/permissions and connect again.");
  }
  const tokens: GmailTokens = {
    refreshToken: json.refresh_token,
    accessToken: json.access_token!,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
    email: emailFromIdToken(json.id_token),
    connectedAt: new Date().toISOString(),
  };
  await getRepo().setSetting(GMAIL_TOKENS_KEY, tokens);
  return tokens;
}

export async function getGmailConnection(): Promise<GmailTokens | null> {
  return getRepo().getSetting<GmailTokens>(GMAIL_TOKENS_KEY);
}

async function accessToken(): Promise<string> {
  const tokens = await getGmailConnection();
  if (!tokens) throw new GmailError("Gmail is not connected", 401);
  if (tokens.accessToken && tokens.expiresAt && tokens.expiresAt > Date.now() + 60_000) return tokens.accessToken;
  let json;
  try {
    json = await tokenRequest({ refresh_token: tokens.refreshToken, grant_type: "refresh_token" });
  } catch (err) {
    throw new GmailError(
      `Gmail session expired (${(err as Error).message}). Reconnect Gmail in Settings. ` +
        "Note: Google OAuth apps in 'Testing' mode issue refresh tokens valid for 7 days.",
      401,
    );
  }
  await getRepo().setSetting<GmailTokens>(GMAIL_TOKENS_KEY, {
    ...tokens,
    accessToken: json.access_token!,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  });
  return json.access_token!;
}

async function gmailFetch<T>(path: string, init: RequestInit): Promise<T> {
  const token = await accessToken();
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new GmailError(`Gmail API error (${res.status}): ${json.error?.message ?? "unknown"}`, res.status);
  return json;
}

/** Create a draft, or replace the content of an existing one. */
export async function upsertDraft(raw: string, draftId?: string | null): Promise<{ draftId: string; messageId: string }> {
  const body = JSON.stringify({ ...(draftId ? { id: draftId } : {}), message: { raw } });
  if (draftId) {
    try {
      const d = await gmailFetch<{ id: string; message: { id: string } }>(`/drafts/${encodeURIComponent(draftId)}`, {
        method: "PUT",
        body,
      });
      return { draftId: d.id, messageId: d.message.id };
    } catch (err) {
      // Draft deleted in Gmail meanwhile → create a new one.
      if (!(err instanceof GmailError && err.status === 404)) throw err;
    }
  }
  const d = await gmailFetch<{ id: string; message: { id: string } }>("/drafts", {
    method: "POST",
    body: JSON.stringify({ message: { raw } }),
  });
  return { draftId: d.id, messageId: d.message.id };
}

export async function sendDraft(draftId: string): Promise<{ messageId: string }> {
  const m = await gmailFetch<{ id: string }>("/drafts/send", { method: "POST", body: JSON.stringify({ id: draftId }) });
  return { messageId: m.id };
}

export async function disconnectGmail(): Promise<void> {
  const tokens = await getGmailConnection();
  if (tokens?.refreshToken) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokens.refreshToken)}`, {
      method: "POST",
    }).catch(() => undefined);
  }
  await getRepo().deleteSetting(GMAIL_TOKENS_KEY);
}
