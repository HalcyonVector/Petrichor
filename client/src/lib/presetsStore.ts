import type { AmbientParams, Preset } from '../types';

const LOCAL_KEY = 'ambient-weather-engine:presets';

/** Presets are saved in this browser only: best-effort, never throws. */
export function listPresets(): Preset[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as Preset[]) : [];
  } catch {
    return [];
  }
}

function write(presets: Preset[]): Preset[] {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(presets));
  } catch {
    // quota exceeded or storage disabled: the preset lasts until the page closes
  }
  return presets;
}

/** Saves over any preset with the same name and returns the new list. */
export function savePreset(presets: Preset[], name: string, params: AmbientParams): Preset[] {
  return write([
    ...presets.filter((p) => p.name !== name),
    { name, params, savedAt: new Date().toISOString() },
  ]);
}

export function deletePreset(presets: Preset[], name: string): Preset[] {
  return write(presets.filter((p) => p.name !== name));
}
