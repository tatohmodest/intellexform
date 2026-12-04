import { createSign } from 'node:crypto';

/**
 * Alerts to the Android app through Firebase Cloud Messaging (HTTP v1). The server signs in as a Firebase service
 * account kept in FIREBASE_SERVICE_ACCOUNT_JSON (the whole JSON on one line, or base64 of it). Android shows the
 * alert itself on the app's "intellex_alerts" channel, with the InTelleX sound, even when the app is closed.
 */

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

let cachedAccount: ServiceAccount | null | undefined;
let cachedToken: { value: string; expires: number } | null = null;

function serviceAccount(): ServiceAccount | null {
  if (cachedAccount !== undefined) return cachedAccount;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return (cachedAccount = null);
  try {
    const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const j = JSON.parse(text) as ServiceAccount;
    cachedAccount = j.project_id && j.client_email && j.private_key ? j : null;
  } catch {
    cachedAccount = null;
  }
  return cachedAccount;
}

export const fcmReady = () => Boolean(serviceAccount());

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url');

async function accessToken(sa: ServiceAccount): Promise<string | null> {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(
    JSON.stringify({
      iss: sa.client_email,
      sub: sa.client_email,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
    }),
  )}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  if (!r.ok) {
    console.error('[push] firebase token', r.status);
    return null;
  }
  const j = (await r.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) return null;
  cachedToken = { value: j.access_token, expires: Date.now() + (j.expires_in || 3600) * 1000 };
  return j.access_token;
}

/** Sends one alert to one phone. Returns 'gone' when Firebase says the token no longer exists. */
export async function sendFcm(
  token: string,
  m: { title: string; body: string; url?: string | null; tag?: string },
): Promise<'ok' | 'gone' | 'error'> {
  const sa = serviceAccount();
  if (!sa) return 'error';
  const bearer = await accessToken(sa);
  if (!bearer) return 'error';
  const href = m.url && m.url.startsWith('/') ? m.url : '/dashboard/notifications';
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: m.title, body: m.body },
        data: { href },
        android: {
          priority: 'high',
          notification: {
            channel_id: 'intellex_alerts',
            icon: 'ic_stat_intellex',
            color: '#00b369',
            sound: 'intellex_alert',
            ...(m.tag ? { tag: m.tag } : {}),
          },
        },
      },
    }),
  });
  if (r.ok) return 'ok';
  const text = await r.text();
  if (r.status === 404 || /UNREGISTERED|registration-token-not-registered/i.test(text)) return 'gone';
  console.error('[push] fcm', r.status, text.slice(0, 200));
  return 'error';
}
