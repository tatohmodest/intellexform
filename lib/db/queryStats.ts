import { AsyncLocalStorage } from 'node:async_hooks';

/** Per-request database counters, reported in a Server-Timing header on slow auth routes. */
export type QueryStats = { count: number; ms: number; slowest: { label: string; ms: number } };

const store = new AsyncLocalStorage<QueryStats>();

export function withQueryStats<T>(fn: () => Promise<T>): Promise<{ result: T; stats: QueryStats; totalMs: number }> {
  const stats: QueryStats = { count: 0, ms: 0, slowest: { label: '', ms: 0 } };
  const start = Date.now();
  return store.run(stats, async () => {
    const result = await fn();
    return { result, stats, totalMs: Date.now() - start };
  });
}

export async function timedQuery<T>(label: string, run: () => Promise<T>): Promise<T> {
  const stats = store.getStore();
  if (!stats) return run();
  const start = Date.now();
  try {
    return await run();
  } finally {
    const ms = Date.now() - start;
    stats.count += 1;
    stats.ms += ms;
    if (ms > stats.slowest.ms) stats.slowest = { label, ms };
  }
}

export function serverTiming(stats: QueryStats, totalMs: number): string {
  const label = stats.slowest.label.replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 60);
  return `total;dur=${totalMs}, db;dur=${stats.ms};desc="${stats.count} queries", slowest;dur=${stats.slowest.ms};desc="${label}"`;
}
