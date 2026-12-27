import type { MixLayer } from '../audio/AudioEngine';

const VOLUME_KEY = 'ambient-weather-engine:volume';
const MIX_KEY = 'ambient-weather-engine:mix';
const LOCATION_KEY = 'ambient-weather-engine:location';
const AREA_KEY = 'ambient-weather-engine:area';
const ONBOARDED_KEY = 'ambient-weather-engine:onboarded';
const MIX_LAYERS: MixLayer[] = ['pad', 'bass', 'arp', 'melody', 'hihat', 'drums', 'rain', 'nature'];

export interface StoredLocation {
  lat: number;
  lon: number;
  label: string;
  /** Set when it came from the browser's own position rather than the city search. */
  device?: boolean;
}

/** Small persisted-settings helpers: local-only, best-effort, never throw. A blocked or full
 * localStorage just means the app falls back to defaults instead of crashing. */

export function loadStoredVolume(fallback: number): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw === null) return fallback;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
  } catch {
    return fallback;
  }
}

export function saveStoredVolume(volume: number): void {
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // quota exceeded or storage disabled; not worth surfacing to the user
  }
}

export function loadStoredMix(fallback: Record<MixLayer, number>): Record<MixLayer, number> {
  try {
    const raw = localStorage.getItem(MIX_KEY);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    // Layer by layer, so a mix saved before a layer existed keeps its other
    // levels and the new layer just starts at its default.
    const merged = { ...fallback };
    MIX_LAYERS.forEach((layer) => {
      const value = parsed[layer];
      if (typeof value === 'number' && Number.isFinite(value)) merged[layer] = value;
    });
    return merged;
  } catch {
    return fallback;
  }
}

export function saveStoredMix(mix: Record<MixLayer, number>): void {
  try {
    localStorage.setItem(MIX_KEY, JSON.stringify(mix));
  } catch {
    // quota exceeded or storage disabled; not worth surfacing to the user
  }
}

function loadPlace(key: string): StoredLocation | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const valid =
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lon === 'number' &&
      Number.isFinite(parsed.lon) &&
      typeof parsed.label === 'string';
    return valid ? (parsed as unknown as StoredLocation) : null;
  } catch {
    return null;
  }
}

/** A place the visitor chose (a searched city or their exact location). */
export function loadStoredLocation(): StoredLocation | null {
  return loadPlace(LOCATION_KEY);
}

/** The area last estimated from their connection. Kept apart, so it never outranks a choice. */
export function loadStoredArea(): StoredLocation | null {
  return loadPlace(AREA_KEY);
}

export function saveStoredArea(area: StoredLocation): void {
  try {
    localStorage.setItem(AREA_KEY, JSON.stringify(area));
  } catch {
    // quota exceeded or storage disabled; the next visit just looks it up first
  }
}

export function saveStoredLocation(location: StoredLocation | null): void {
  try {
    if (location) localStorage.setItem(LOCATION_KEY, JSON.stringify(location));
    else localStorage.removeItem(LOCATION_KEY);
  } catch {
    // quota exceeded or storage disabled; not worth surfacing to the user
  }
}

export function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDED_KEY, 'true');
  } catch {
    // quota exceeded or storage disabled; the hint just reappears next visit
  }
}

const FOCUS_KEY = 'ambient-weather-engine:focus';

export function loadStoredFocus(): boolean {
  try {
    return localStorage.getItem(FOCUS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveStoredFocus(focus: boolean): void {
  try {
    localStorage.setItem(FOCUS_KEY, String(focus));
  } catch {
    // quota exceeded or storage disabled; focus mode just resets next visit
  }
}

const LOW_POWER_KEY = 'ambient-weather-engine:lowpower';

export function loadStoredLowPower(): 'auto' | 'on' | 'off' {
  try {
    const raw = localStorage.getItem(LOW_POWER_KEY);
    return raw === 'on' || raw === 'off' ? raw : 'auto';
  } catch {
    return 'auto';
  }
}

export function saveStoredLowPower(setting: 'auto' | 'on' | 'off'): void {
  try {
    localStorage.setItem(LOW_POWER_KEY, setting);
  } catch {
    // quota exceeded or storage disabled; the setting just resets next visit
  }
}
