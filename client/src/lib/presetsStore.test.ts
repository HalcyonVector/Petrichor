import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { listPresets, savePreset, deletePreset } from './presetsStore';
import type { AmbientParams } from '../types';

const PARAMS: AmbientParams = {
  tempo: 70,
  scaleMode: 'major',
  rootNote: 48,
  octaveShift: 0,
  brightness: 0.5,
  padVoices: 3,
  arpDensity: 0.3,
  hihatDensity: 0.1,
  rainAmount: 0,
  windModulation: 0.2,
  warmth: 0.5,
  reverbWet: 0.4,
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('presets', () => {
  it('starts empty, and survives garbage in storage', () => {
    expect(listPresets()).toEqual([]);
    localStorage.setItem('ambient-weather-engine:presets', '{broken');
    expect(listPresets()).toEqual([]);
    localStorage.setItem('ambient-weather-engine:presets', '{"not":"a list"}');
    expect(listPresets()).toEqual([]);
  });

  it('saves a preset that the next visit can read', () => {
    savePreset([], 'rainy-night', PARAMS);
    expect(listPresets().map((x) => x.name)).toEqual(['rainy-night']);
  });

  it('overwrites a preset saved again under the same name', () => {
    const first = savePreset([], 'dup', { ...PARAMS, tempo: 60 });
    savePreset(first, 'dup', { ...PARAMS, tempo: 90 });
    expect(listPresets()).toHaveLength(1);
    expect(listPresets()[0].params.tempo).toBe(90);
  });

  it('deletes a preset', () => {
    deletePreset(savePreset([], 'temp', PARAMS), 'temp');
    expect(listPresets()).toEqual([]);
  });

  it('still returns the new list when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(savePreset([], 'kept', PARAMS)).toHaveLength(1);
  });
});
