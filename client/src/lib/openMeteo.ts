import type { WeatherSnapshot } from '../types';

const CURRENT_FIELDS =
  'temperature_2m,precipitation,cloud_cover,wind_speed_10m,weather_code,is_day';

/** Current conditions straight from Open-Meteo, which allows calls from any page. Throws on failure. */
export async function fetchCurrentWeather(
  lat: number,
  lon: number,
): Promise<Omit<WeatherSnapshot, 'source' | 'city'>> {
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=${CURRENT_FIELDS}&timezone=auto`,
    { signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
  const data = await res.json();
  const c = data.current;
  if (typeof c?.temperature_2m !== 'number') throw new Error('Open-Meteo sent no current weather');
  return {
    temperatureC: c.temperature_2m,
    precipitationMm: c.precipitation ?? 0,
    cloudCoverPct: c.cloud_cover ?? 0,
    windSpeedKmh: c.wind_speed_10m ?? 0,
    weatherCode: c.weather_code ?? 0,
    isDay: Boolean(c.is_day),
    utcOffsetSeconds: data.utc_offset_seconds,
    lat,
  };
}
