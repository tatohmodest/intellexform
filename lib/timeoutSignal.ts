/**
 * AbortSignal that fires after `ms`. Older phones (Safari before iOS 16, Chrome before 103) have no
 * AbortSignal.timeout; calling it there throws before the request is even sent, so fall back to a timer.
 */
export function timeoutSignal(ms: number): AbortSignal | undefined {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof (AbortSignal as { timeout?: unknown }).timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
    if (typeof AbortController === 'undefined') return undefined;
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  } catch {
    return undefined;
  }
}

/** True when a fetch failed because its timeout fired (either kind of signal above). */
export function isTimeout(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === 'TimeoutError' || name === 'AbortError';
}
