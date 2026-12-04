/** Browser-only Web Push helpers. Safe to import from client components. */
import { isNativeApp, nativeBridge } from '@/lib/nativeApp';

export type PushPermission = 'granted' | 'denied' | 'default';

/** In the Android app: Firebase push, through Capacitor's push-notifications plugin. */
function nativePush() {
  return isNativeApp() ? nativeBridge() : null;
}

/** Whether this app build has Firebase (google-services.json); without it, registering would fail. */
async function nativePushReady(): Promise<boolean> {
  const cap = nativePush();
  if (!cap) return false;
  const info = await cap.nativePromise('IntellexNative', 'info').catch(() => ({}) as Record<string, unknown>);
  return Boolean((info as { push?: boolean }).push);
}

/** The notification permission, in a browser or in the app. */
export async function pushPermission(): Promise<PushPermission> {
  const cap = nativePush();
  if (cap) {
    const p = await cap.nativePromise('PushNotifications', 'checkPermissions').catch(() => ({ receive: 'prompt' }));
    const r = String((p as { receive?: string }).receive || 'prompt');
    return r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'default';
  return Notification.permission as PushPermission;
}

let nativeWired = false;
let tokenWaiters: Array<(token: string | null) => void> = [];

function wireNative(cap: NonNullable<ReturnType<typeof nativePush>>) {
  if (nativeWired) return;
  nativeWired = true;
  cap.addListener('PushNotifications', 'registration', (d) => {
    const token = String(d.value || '');
    tokenWaiters.forEach((w) => w(token || null));
    tokenWaiters = [];
  });
  cap.addListener('PushNotifications', 'registrationError', () => {
    tokenWaiters.forEach((w) => w(null));
    tokenWaiters = [];
  });
  // Tapping an alert opens its page.
  cap.addListener('PushNotifications', 'pushNotificationActionPerformed', (d) => {
    const n = (d.notification || {}) as { data?: Record<string, string> };
    const href = n.data?.href || n.data?.url;
    if (href && href.startsWith('/')) window.location.assign(href);
  });
}

async function subscribeNative(): Promise<{ ok: boolean; error?: string }> {
  const cap = nativePush();
  if (!cap) return { ok: false, error: 'Alerts are not available.' };
  if (!(await nativePushReady())) {
    return { ok: false, error: 'Update the InTelleX app to turn on alerts.' };
  }
  wireNative(cap);
  const p = await cap.nativePromise('PushNotifications', 'requestPermissions').catch(() => ({ receive: 'denied' }));
  if ((p as { receive?: string }).receive !== 'granted') {
    return { ok: false, error: 'Alerts are blocked. Allow notifications for InTelleX in the phone settings.' };
  }
  const token = await new Promise<string | null>((resolve) => {
    tokenWaiters.push(resolve);
    setTimeout(() => resolve(null), 15000);
    cap.nativePromise('PushNotifications', 'register').catch(() => resolve(null));
  });
  if (!token) return { ok: false, error: 'Could not turn on alerts on this phone. Try again.' };
  const save = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fcm: token }),
  }).catch(() => null);
  if (!save?.ok) return { ok: false, error: 'Could not save this phone for alerts.' };
  return { ok: true };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function pushSupported(): boolean {
  if (nativePush()) return true;
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia('(display-mode: standalone)').matches;
  const ios = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return mq || ios;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua);
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return iOS || iPadOs;
}

export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return navigator.serviceWorker.ready.catch(() => null);
  }
}

export async function subscribeToPush(): Promise<{ ok: boolean; error?: string }> {
  if (nativePush()) return subscribeNative();
  if (!pushSupported()) {
    return { ok: false, error: 'This browser does not support push alerts.' };
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, error: 'Permission was not granted.' };
  }

  const registration = await ensureServiceWorker();
  if (!registration) return { ok: false, error: 'Could not register the app worker.' };
  await navigator.serviceWorker.ready;

  const keyRes = await fetch('/api/push/public-key');
  if (!keyRes.ok) return { ok: false, error: 'Could not load push keys.' };
  const { publicKey } = (await keyRes.json()) as { publicKey?: string };
  if (!publicKey) return { ok: false, error: 'Push keys are not configured.' };

  let subscription = await registration.pushManager.getSubscription();
  const keyBytes = urlBase64ToUint8Array(publicKey);
  const applicationServerKey = keyBytes.buffer.slice(
    keyBytes.byteOffset,
    keyBytes.byteOffset + keyBytes.byteLength,
  ) as ArrayBuffer;
  if (subscription) {
    const currentKey = subscription.options.applicationServerKey
      ? new Uint8Array(subscription.options.applicationServerKey as ArrayBuffer)
      : null;
    const sameKey =
      currentKey &&
      currentKey.length === keyBytes.length &&
      currentKey.every((b, i) => b === keyBytes[i]);
    if (!sameKey) {
      await subscription.unsubscribe().catch(() => undefined);
      subscription = null;
    }
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
  }

  const json = subscription.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) {
    return { ok: false, error: 'The browser did not return a complete subscription.' };
  }

  const save = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint,
      keys: { p256dh, auth },
      expirationTime: json.expirationTime ?? null,
    }),
  });
  if (!save.ok) {
    const data = await save.json().catch(() => ({}));
    return { ok: false, error: (data as { error?: string }).error || 'Could not save subscription.' };
  }
  return { ok: true };
}

export async function showDeviceNotification(opts: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options = {
    body: opts.body,
    icon: '/pwa/icon-192.png',
    badge: '/pwa/icon-192.png',
    tag: opts.tag || `intellex-${Date.now()}`,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [200, 80, 200, 80, 400],
    data: { url: opts.url || '/dashboard/notifications' },
  } as NotificationOptions;

  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (reg) {
      await reg.showNotification(opts.title, options);
      return;
    }
  } catch {
    /* fall through to Notification constructor */
  }
  try {
    new Notification(opts.title, options);
  } catch {
    /* ignore */
  }
}
