export const REFRESH_MS = 10 * 60 * 1000;

/** After a failed fetch, retry sooner than the normal refresh: 30s, 60s, 120s... capped at REFRESH_MS. */
export function retryDelayMs(consecutiveFailures: number): number {
  return Math.min(REFRESH_MS, 30_000 * 2 ** Math.max(0, consecutiveFailures - 1));
}
