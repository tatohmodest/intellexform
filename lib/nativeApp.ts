/**
 * The InTelleX Android app (android-app/) is a Capacitor shell around this website. Pages can tell they are inside
 * it from `window.IntellexApp` (set by the app before any page script runs) or `IntellexApp/` in the user agent
 * (also visible to the server and the middleware).
 */

export const APP_UA = 'IntellexApp/';

type CapacitorBridge = {
  nativePromise: (plugin: string, method: string, options?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  addListener: (plugin: string, event: string, cb: (data: Record<string, unknown>) => void) => unknown;
};

declare global {
  interface Window {
    IntellexApp?: { platform: string; version: number };
    Capacitor?: CapacitorBridge;
  }
}

/** True on the server for requests from the app, using the user agent. */
export function isAppUserAgent(ua: string | null | undefined): boolean {
  return Boolean(ua && ua.includes(APP_UA));
}

/** True in the browser when the page runs inside the Android app. */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.IntellexApp) || isAppUserAgent(navigator.userAgent);
}

/** The Capacitor bridge, when the app has one ready. */
export function nativeBridge(): CapacitorBridge | null {
  if (typeof window === 'undefined') return null;
  const c = window.Capacitor;
  return c && typeof c.nativePromise === 'function' ? c : null;
}
