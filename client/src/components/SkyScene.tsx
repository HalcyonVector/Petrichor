import { useMemo, useRef, type CSSProperties } from 'react';
import { useSkyReactions, type EngineSubscribe } from '../sky/useSkyReactions';
import { auroraAmount, fogAmount, rippleCount } from '../sky/sceneMath';
import { moonIllumination, moonLitPath } from '../lib/moon';
import { nightness } from '../mapping/parameterMapping';
import { rainIntensity } from '../lib/weatherIntensity';
import { isSnowing } from '../lib/weatherCode';
import {
  celestialPosition,
  horizonGlowIntensity,
  horizonSilhouetteColor,
  pickCelestialBody,
  skyGradientStops,
  starFieldOpacity,
} from '../sky/skyMath';
import type { WeatherSnapshot } from '../types';

interface SkyProps {
  hour: number;
  weather: WeatherSnapshot | null;
  /** Increments on each lightning strike; 0 means "none yet". See useLightning. */
  lightningTrigger?: number;
  /** 0..1, 1 = midwinter: tints the sky a little cooler in winter, warmer in summer. */
  winterness?: number;
  /** 0..1 lunar cycle position; the moon is drawn at this phase. */
  moonPhase?: number;
  /** Engine event subscription, so the sky can react to kicks, notes and chords. */
  subscribe?: EngineSubscribe;
}

const STAR_COUNT = 70;
const CLOUD_COUNT = 5;
const PARTICLE_COUNT = 18;
const HORIZON_POINTS = 14;

interface Star {
  left: number;
  top: number;
  size: number;
  twinkleDelay: number;
}

interface Cloud {
  left: number;
  top: number;
  width: number;
  driftDuration: number;
  driftDelay: number;
  baseOpacity: number;
}

interface Particle {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
}

function seededStars(): Star[] {
  return Array.from({ length: STAR_COUNT }, () => ({
    left: Math.random() * 100,
    top: Math.random() * 58,
    size: 1 + Math.random() * 1.6,
    twinkleDelay: Math.random() * 6,
  }));
}

function seededClouds(): Cloud[] {
  return Array.from({ length: CLOUD_COUNT }, (_, i) => ({
    left: (i / CLOUD_COUNT) * 90 + Math.random() * 10,
    top: 6 + Math.random() * 26,
    width: 26 + Math.random() * 22,
    driftDuration: 50 + Math.random() * 40,
    driftDelay: -Math.random() * 60,
    baseOpacity: 0.35 + Math.random() * 0.3,
  }));
}

function seededParticles(): Particle[] {
  return Array.from({ length: PARTICLE_COUNT }, () => ({
    left: Math.random() * 100,
    size: 1.5 + Math.random() * 2.5,
    duration: 16 + Math.random() * 20,
    delay: -Math.random() * 30,
    drift: (Math.random() - 0.5) * 40,
  }));
}

/** A gentle rolling-hills silhouette — a smoothed random walk so peaks don't jump wildly between neighbors. */
function seededHorizonHeights(): number[] {
  const heights: number[] = [];
  let h = 28 + Math.random() * 18;
  for (let i = 0; i < HORIZON_POINTS; i++) {
    h += (Math.random() - 0.5) * 22;
    h = Math.max(8, Math.min(78, h));
    heights.push(h);
  }
  return heights;
}

function horizonPolygonPoints(heights: number[]): string {
  const step = 100 / (heights.length - 1);
  const ridge = heights.map((h, i) => `${(i * step).toFixed(2)},${(100 - h).toFixed(2)}`);
  return ['0,100', ...ridge, '100,100'].join(' ');
}

/**
 * Fixed full-viewport background: the sky isn't decoration here, it's a
 * direct read-out of the real hour and weather feeding the audio engine —
 * sun/moon position, star density, and rain all move because the inputs
 * moved, the same way the sound does.
 */
export function SkyScene({
  hour,
  weather,
  lightningTrigger = 0,
  moonPhase = 0.5,
  winterness = 0.5,
  subscribe,
}: SkyProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const starsRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<HTMLDivElement>(null);
  const washRef = useRef<HTMLDivElement>(null);
  useSkyReactions(subscribe, {
    body: bodyRef,
    stars: starsRef,
    particles: particlesRef,
    wash: washRef,
  });

  const stars = useMemo(seededStars, []);
  const clouds = useMemo(seededClouds, []);
  const particles = useMemo(seededParticles, []);
  const horizonHeights = useMemo(seededHorizonHeights, []);

  const night = nightness(hour);
  const cloudCoverPct = weather?.cloudCoverPct ?? 40;
  const precipitationMm = weather?.precipitationMm ?? 0;

  const body = pickCelestialBody(hour, weather?.isDay);
  const pos = celestialPosition(hour, body);
  const gradient = skyGradientStops(night, cloudCoverPct);
  const starOpacity = starFieldOpacity(night, cloudCoverPct);
  const rain = rainIntensity(precipitationMm);
  const horizonColor = horizonSilhouetteColor(night);
  const duskGlow = horizonGlowIntensity(body, pos.arc);
  // A thin crescent gives off far less light than a full moon.
  const moonLight = body === 'moon' ? 0.25 + 0.75 * moonIllumination(moonPhase) : 1;

  const snowing = isSnowing(weather?.weatherCode);
  const fog = fogAmount(cloudCoverPct, weather?.weatherCode);
  const aurora = auroraAmount(night, cloudCoverPct, precipitationMm);
  const ripplesWanted = rippleCount(precipitationMm, snowing);
  const precipCount = precipitationMm > 0.05 ? Math.round((8 + rain * 34) / 5) * 5 : 0;
  const dropCount = snowing ? 0 : precipCount;
  const flakeCount = snowing ? precipCount : 0;

  const drops = useMemo(
    () =>
      Array.from({ length: dropCount }, () => ({
        left: Math.random() * 100,
        duration: 0.5 + Math.random() * 0.5,
        delay: Math.random() * 1.6,
        height: 14 + Math.random() * 14,
      })),
    [dropCount],
  );

  const flakes = useMemo(
    () =>
      Array.from({ length: flakeCount }, () => ({
        left: Math.random() * 100,
        duration: 7 + Math.random() * 7,
        delay: -Math.random() * 12,
        size: 3 + Math.random() * 3,
      })),
    [flakeCount],
  );

  const ripples = useMemo(
    () =>
      Array.from({ length: ripplesWanted }, () => ({
        left: 3 + Math.random() * 94,
        bottom: 0.4 + Math.random() * 4.5,
        size: 18 + Math.random() * 34,
        duration: 1.6 + Math.random() * 1.2,
        delay: -Math.random() * 3,
      })),
    [ripplesWanted],
  );

  return (
    <div
      className="sky-scene"
      style={{ background: `linear-gradient(180deg, ${gradient.top} 0%, ${gradient.bottom} 100%)` }}
      aria-hidden="true"
    >
      <div ref={starsRef} className="sky-stars" style={{ opacity: starOpacity }}>
        {stars.map((s, i) => (
          <span
            key={i}
            className="sky-star"
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              animationDelay: `${s.twinkleDelay}s`,
            }}
          />
        ))}
      </div>

      {aurora > 0.02 && (
        <div className="sky-aurora" style={{ opacity: aurora }}>
          <span className="sky-aurora-band sky-aurora-band--1" />
          <span className="sky-aurora-band sky-aurora-band--2" />
          <span className="sky-aurora-band sky-aurora-band--3" />
        </div>
      )}

      {clouds.map((c, i) => (
        <div
          key={i}
          className="sky-cloud"
          style={{
            left: `${c.left}%`,
            top: `${c.top}%`,
            width: `${c.width}vw`,
            opacity: (cloudCoverPct / 100) * c.baseOpacity,
            animationDuration: `${c.driftDuration}s`,
            animationDelay: `${c.driftDelay}s`,
          }}
        />
      ))}

      <div
        ref={bodyRef}
        className={`sky-body sky-body--${body}`}
        style={{
          left: `${pos.xPct}%`,
          top: `${pos.yPct}%`,
          opacity: 0.5 + pos.glow * 0.5,
          boxShadow: `0 0 ${(20 + pos.glow * 50) * moonLight}px ${(6 + pos.glow * 14) * moonLight}px ${
            body === 'sun'
              ? 'rgba(255, 220, 150, 0.35)'
              : `rgba(233, 217, 172, ${(0.28 * moonLight).toFixed(3)})`
          }`,
        }}
      >
        {body === 'moon' && (
          <svg className="sky-moon" viewBox="-1 -1 2 2" aria-hidden="true">
            <defs>
              <radialGradient id="sky-moon-lit" cx="35%" cy="32%" r="75%">
                <stop offset="0%" stopColor="#fbf3dd" />
                <stop offset="60%" stopColor="#e9d9ac" />
                <stop offset="100%" stopColor="#cdb27f" />
              </radialGradient>
            </defs>
            <circle r="1" className="sky-moon-earthshine" />
            <path d={moonLitPath(moonPhase)} fill="url(#sky-moon-lit)" />
          </svg>
        )}
        <span className="sky-body-pulse" />
      </div>

      <div ref={washRef} className="sky-chord-wash" data-tone="warm" />

      <div
        className="sky-season"
        data-season={winterness >= 0.5 ? 'winter' : 'summer'}
        style={{ opacity: Math.abs(winterness - 0.5) * 2 * 0.18 }}
      />

      {dropCount > 0 && (
        <div className="sky-rain">
          {drops.map((d, i) => (
            <span
              key={i}
              className="sky-raindrop"
              style={{
                left: `${d.left}%`,
                height: d.height,
                animationDuration: `${d.duration}s`,
                animationDelay: `${d.delay}s`,
              }}
            />
          ))}
        </div>
      )}

      {flakeCount > 0 && (
        <div className="sky-snow">
          {flakes.map((f, i) => (
            <span
              key={i}
              className="sky-snowflake"
              style={{
                left: `${f.left}%`,
                width: f.size,
                height: f.size,
                animationDuration: `${f.duration}s`,
                animationDelay: `${f.delay}s`,
              }}
            />
          ))}
        </div>
      )}

      {lightningTrigger > 0 && <div key={lightningTrigger} className="sky-lightning" />}

      {duskGlow > 0.03 && (
        <div
          className="sky-horizon-glow"
          style={{ left: `${pos.xPct}%`, opacity: duskGlow * 0.85 }}
        />
      )}

      <svg
        className="sky-horizon"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ fill: horizonColor }}
      >
        <polygon points={horizonPolygonPoints(horizonHeights)} />
      </svg>

      {ripples.length > 0 && (
        <div className="sky-wet">
          <div
            className="sky-reflection"
            style={{
              left: `${pos.xPct}%`,
              opacity: (body === 'sun' ? 0.35 : 0.28) * (0.4 + pos.glow * 0.6),
            }}
          />
          {ripples.map((r, i) => (
            <span
              key={i}
              className="sky-ripple"
              style={{
                left: `${r.left}%`,
                bottom: `${r.bottom}vh`,
                width: r.size,
                height: r.size * 0.28,
                animationDuration: `${r.duration}s`,
                animationDelay: `${r.delay}s`,
              }}
            />
          ))}
        </div>
      )}

      <div className="sky-horizon-fade" />

      {fog > 0.02 && (
        <div className="sky-fog" style={{ opacity: fog }}>
          <span className="sky-fog-bank sky-fog-bank--1" />
          <span className="sky-fog-bank sky-fog-bank--2" />
          <span className="sky-fog-bank sky-fog-bank--3" />
        </div>
      )}

      <div ref={particlesRef} className="sky-particles">
        {particles.map((p, i) => (
          <span
            key={i}
            className="sky-particle"
            style={
              {
                left: `${p.left}%`,
                width: p.size,
                height: p.size,
                animationDuration: `${p.duration}s`,
                animationDelay: `${p.delay}s`,
                '--drift': `${p.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
