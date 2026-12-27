import type { StoredLocation } from './localSettings';

const LOOKUP_TIMEOUT_MS = 3000;
/** Smaller moves than this are lookup noise (the same connection can land in a neighbouring town), not travel. */
export const MOVED_KM = 50;

/** Where the page opens when no lookup works and nothing is remembered. */
export const DEFAULT_AREA: StoredLocation = { lat: 28.61, lon: 77.21, label: 'Delhi, India' };

/** About 1 km. Weather doesn't need more, so nothing finer is stored or sent. */
export function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

function toCoord(value: unknown, limit: number): number | null {
  // GeoJS sends coordinates as strings, and "nil" when it doesn't know them.
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= limit ? roundCoord(n) : null;
}

/** Reads a GeoJS or ipwho.is reply (they share field names). Null when it holds no usable place. */
export function parseArea(data: unknown): StoredLocation | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const lat = toCoord(d.latitude, 90);
  const lon = toCoord(d.longitude, 180);
  if (lat === null || lon === null) return null;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() && v !== 'nil' ? v.trim() : null);
  const place = text(d.city) ?? text(d.region);
  const label = [place, text(d.country)].filter(Boolean).join(', ');
  return { lat, lon, label: label || 'Your area' };
}

const SERVICES = ['https://get.geojs.io/v1/ip/geo.json', 'https://ipwho.is/'];

/** The visitor's rough area from their internet connection. No browser prompt. Null if no service answers. */
export async function lookupArea(): Promise<StoredLocation | null> {
  for (const url of SERVICES) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
      const area = res.ok ? parseArea(await res.json()) : null;
      if (area) return area;
    } catch {
      // unreachable, slow or blocked: try the next service
    }
  }
  return null;
}

export function distanceKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The browser's own position. This is what shows the permission prompt, so only call it from a click. */
export function getDevicePosition(): Promise<StoredLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: roundCoord(pos.coords.latitude),
          lon: roundCoord(pos.coords.longitude),
          label: 'Your location',
          device: true,
        }),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable')),
      { timeout: 15000, maximumAge: 10 * 60 * 1000 },
    );
  });
}

/** True only when reading the position again is certain not to show a prompt. */
export async function canReadPositionSilently(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false;
  }
}
