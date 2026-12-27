import { useEffect, useState } from 'react';
import { DEFAULT_AREA, MOVED_KM, distanceKm, lookupArea } from '../lib/locate';
import { loadStoredArea, saveStoredArea, type StoredLocation } from '../lib/localSettings';
import { retryDelayMs } from './retry';

/** Coming back to an open tab only looks again after this long. */
const RECHECK_MS = 30 * 60 * 1000;

export interface Area extends StoredLocation {
  source: 'ip' | 'default';
}

/**
 * The visitor's rough area, found without a prompt. A return visit starts on
 * the remembered area at once, then looks it up again in the background and
 * moves over only if they have really travelled. The lookup also repeats when
 * the connection comes back or an old tab is reopened, so a laptop carried to
 * another city catches up. Null while a first visit is still being looked up.
 */
export function useArea(enabled: boolean): Area | null {
  const [area, setArea] = useState<Area | null>(() => {
    const stored = loadStoredArea();
    return stored ? { ...stored, source: 'ip' } : null;
  });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let running = false;
    let failures = 0;
    let lastSuccess = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function check() {
      if (running) return;
      running = true;
      clearTimeout(timer);
      const found = await lookupArea();
      running = false;
      if (cancelled) return;
      if (!found) {
        setArea((prev) => prev ?? { ...DEFAULT_AREA, source: 'default' });
        failures++;
        timer = setTimeout(check, retryDelayMs(failures));
        return;
      }
      failures = 0;
      lastSuccess = Date.now();
      setArea((prev) =>
        prev && prev.source === 'ip' && distanceKm(prev, found) < MOVED_KM
          ? prev
          : { ...found, source: 'ip' },
      );
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSuccess > RECHECK_MS) check();
    };

    check();
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);

  // Delhi as a stand-in is never remembered as the visitor's own area.
  useEffect(() => {
    if (area?.source === 'ip') saveStoredArea({ lat: area.lat, lon: area.lon, label: area.label });
  }, [area]);

  return area;
}
