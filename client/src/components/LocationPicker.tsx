import { useState } from 'react';
import { searchCities, formatCityLabel, type CityResult } from '../lib/geocode';

import { getDevicePosition } from '../lib/locate';
import type { StoredLocation } from '../lib/localSettings';
import type { Area } from '../inputs/useArea';

interface LocationPickerProps {
  /** A searched city or the exact location, if the visitor chose one. */
  chosen: StoredLocation | null;
  /** Otherwise, the area estimated from their connection. */
  area: Area | null;
  onSelect: (place: StoredLocation) => void;
  onClear: () => void;
}

/**
 * Corrects a wrong estimate of where you are, or lets you listen to weather
 * somewhere else, e.g. "what does 3am in Reykjavik sound like right now."
 * "Use my location" is the only thing in the app that makes the browser ask
 * for permission.
 */
export function LocationPicker({ chosen, area, onSelect, onClear }: LocationPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CityResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const handleSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const found = await searchCities(trimmed);
      setResults(found);
      if (found.length === 0) setError('No matches.');
    } catch {
      setError('Search failed. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePick = (city: CityResult) => {
    onSelect({ lat: city.latitude, lon: city.longitude, label: formatCityLabel(city) });
    setResults([]);
    setQuery('');
    setError(null);
  };

  const handleLocate = async () => {
    setLocating(true);
    setError(null);
    try {
      onSelect(await getDevicePosition());
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'denied'
          ? 'Your browser is blocking location for this page. Search for your city instead.'
          : "Couldn't get your location. Search for your city instead.",
      );
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="hud-card">
      <h3>Location</h3>

      <div className="location-active">
        <span>{chosen?.label ?? area?.label ?? 'Finding your area…'}</span>
        {chosen && (
          <button className="ghost" onClick={onClear}>
            Back to automatic
          </button>
        )}
        {!chosen?.device && (
          <button className="ghost" onClick={handleLocate} disabled={locating}>
            {locating ? 'Locating…' : 'Use my location'}
          </button>
        )}
      </div>
      {!chosen && area && (
        <p className="location-hint">
          {area.source === 'ip'
            ? 'Estimated from your internet connection. Wrong place? Use your location or search below.'
            : "Couldn't find your area, so this is Delhi for now. Use your location or search below."}
        </p>
      )}

      <div className="preset-save-row">
        <input
          type="text"
          placeholder="Search a city…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && query.trim()) handleSearch();
          }}
        />
        <button onClick={handleSearch} disabled={!query.trim() || loading}>
          {loading ? '…' : 'Search'}
        </button>
      </div>

      {error && (
        <div className="location-error" role="alert">
          {error}
        </div>
      )}

      {results.length > 0 && (
        <ul className="location-results">
          {results.map((city, i) => (
            <li key={i}>
              <button className="location-result-btn" onClick={() => handlePick(city)}>
                <span className="location-result-name">{city.name}</span>
                <span className="location-result-detail">
                  {[city.admin1, city.country].filter(Boolean).join(', ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
