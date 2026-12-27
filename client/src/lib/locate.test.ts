import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOVED_KM, distanceKm, lookupArea, parseArea } from './locate';

afterEach(() => vi.unstubAllGlobals());

const NOIDA = {
  latitude: '28.58191',
  longitude: '77.32673',
  city: 'Noida',
  region: 'Uttar Pradesh',
  country: 'India',
};
const reply = (body: unknown, ok = true) => ({ ok, json: async () => body });

describe('parseArea', () => {
  it('reads GeoJS text coordinates, rounded to about 1 km', () => {
    expect(parseArea(NOIDA)).toEqual({ lat: 28.58, lon: 77.33, label: 'Noida, India' });
  });

  it('falls back to region, then country, for the name', () => {
    expect(parseArea({ ...NOIDA, city: undefined })?.label).toBe('Uttar Pradesh, India');
    expect(parseArea({ latitude: 1, longitude: 2, country: 'Kenya' })?.label).toBe('Kenya');
  });

  it('rejects unknown, empty or impossible coordinates instead of using 0,0', () => {
    for (const latitude of ['nil', '', null, undefined, 91])
      expect(parseArea({ ...NOIDA, latitude })).toBeNull();
    expect(parseArea({ success: false })).toBeNull();
    expect(parseArea(null)).toBeNull();
  });
});

describe('lookupArea', () => {
  it('uses the backup only when the first service fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply({}, false))
      .mockResolvedValueOnce(
        reply({ latitude: 19.07, longitude: 72.88, city: 'Mumbai', country: 'India' }),
      );
    vi.stubGlobal('fetch', fetchMock);
    expect((await lookupArea())?.label).toBe('Mumbai, India');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns null when neither answers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await lookupArea()).toBeNull();
  });
});

describe('distanceKm', () => {
  it('tells a neighbouring town from a real trip', () => {
    const delhi = { lat: 28.61, lon: 77.21 };
    expect(distanceKm(delhi, { lat: 28.58, lon: 77.33 })).toBeLessThan(MOVED_KM);
    expect(distanceKm(delhi, { lat: 19.07, lon: 72.88 })).toBeGreaterThan(MOVED_KM);
  });
});
