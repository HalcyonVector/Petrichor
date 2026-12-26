import { useEffect, useState } from 'react';
import { fetchCurrentWeather } from '../lib/openMeteo';
import type { StoredLocation } from '../lib/localSettings';
import type { WeatherSnapshot } from '../types';
import { REFRESH_MS, retryDelayMs } from './retry';

/** 'offline' means the last attempt failed and there's no earlier reading to fall back on. */
export type WeatherStatus = 'loading' | 'live' | 'offline' | 'simulated';

export interface WeatherPlace extends StoredLocation {
  source: WeatherSnapshot['source'];
}

/**
 * Polls live weather for `place`, or waits while it is null (the visitor's
 * area is still being looked up). The last reading stays up while a new place
 * loads, so the music shifts over instead of dropping out. Pass a non-null
 * `overrideWeather` to freeze a weather state (the UI's "simulate" mode).
 */
export function useWeather(overrideWeather: WeatherSnapshot | null, place: WeatherPlace | null) {
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const simulated = overrideWeather !== null;
  const { lat, lon, label, source } = place ?? {};

  useEffect(() => {
    if (simulated || lat === undefined || lon === undefined || !source) return undefined;
    let cancelled = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function fetchWeather(atLat: number, atLon: number, from: WeatherSnapshot['source']) {
      setLoading(true);
      try {
        const reading = await fetchCurrentWeather(atLat, atLon);
        if (cancelled) return;
        setWeather({ ...reading, source: from, city: label });
        setError(null);
        failures = 0;
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'weather fetch failed');
        failures++;
      } finally {
        if (!cancelled) {
          setLoading(false);
          timer = setTimeout(
            () => fetchWeather(atLat, atLon, from),
            failures > 0 ? retryDelayMs(failures) : REFRESH_MS,
          );
        }
      }
    }

    fetchWeather(lat, lon, source);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [simulated, lat, lon, label, source]);

  const status: WeatherStatus = simulated
    ? 'simulated'
    : weather
      ? 'live'
      : error && !loading
        ? 'offline'
        : 'loading';

  return {
    weather: overrideWeather ?? weather,
    loading: simulated ? false : loading,
    error,
    status,
  };
}
