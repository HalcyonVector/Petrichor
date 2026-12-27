import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchCurrentWeather } from './openMeteo';

afterEach(() => vi.unstubAllGlobals());

const stub = (body: unknown, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: status === 200, status, json: async () => body })),
  );

describe('fetchCurrentWeather', () => {
  it("maps the reply, keeping the place's own UTC offset", async () => {
    stub({
      utc_offset_seconds: 19800,
      current: {
        temperature_2m: 14.2,
        precipitation: 0.3,
        cloud_cover: 80,
        wind_speed_10m: 9,
        weather_code: 61,
        is_day: 0,
      },
    });
    expect(await fetchCurrentWeather(28.61, 77.21)).toEqual({
      temperatureC: 14.2,
      precipitationMm: 0.3,
      cloudCoverPct: 80,
      windSpeedKmh: 9,
      weatherCode: 61,
      isDay: false,
      utcOffsetSeconds: 19800,
      lat: 28.61,
    });
  });

  it('throws on a refusal or a reply without weather', async () => {
    stub({}, 429);
    await expect(fetchCurrentWeather(1, 2)).rejects.toThrow('429');
    stub({ utc_offset_seconds: 0 });
    await expect(fetchCurrentWeather(1, 2)).rejects.toThrow();
  });
});
