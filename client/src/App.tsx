import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioEngine, type EngineListener, type MixLayer } from './audio/AudioEngine';
import { useTimeOfDay } from './inputs/useTimeOfDay';
import { useArea } from './inputs/useArea';
import { useWeather, type WeatherPlace } from './inputs/useWeather';
import { useActivity } from './inputs/useActivity';
import { useRecorder } from './inputs/useRecorder';
import { useWakeLock } from './inputs/useWakeLock';
import { useLightning } from './inputs/useLightning';
import { useMediaSession } from './inputs/useMediaSession';
import { useSleepTimer } from './inputs/useSleepTimer';
import { applyFocusMode } from './mapping/focusMode';
import { SLEEP_FADE_MS, formatCountdown } from './lib/sleepTimer';
import { mapInputsToParams } from './mapping/parameterMapping';
import { dayOfYear } from './lib/localHour';
import { moonPhase } from './lib/moon';
import { winterness } from './lib/seasons';
import { detectLowPowerDevice, resolveLowPower, type LowPowerSetting } from './lib/lowPower';
import { formatElapsed } from './lib/formatTime';
import { keyName } from './audio/musicTheory';
import { isThunderstorm } from './lib/weatherCode';
import { pickCelestialBody } from './sky/skyMath';
import { listPresets, savePreset, deletePreset } from './lib/presetsStore';
import { canReadPositionSilently, getDevicePosition } from './lib/locate';
import { buildShareUrl, readShareParamsFromLocation } from './lib/shareLink';
import { copyToClipboard } from './lib/clipboard';
import {
  hasSeenOnboarding,
  loadStoredFocus,
  loadStoredLowPower,
  saveStoredLowPower,
  loadStoredLocation,
  loadStoredMix,
  loadStoredVolume,
  markOnboardingSeen,
  saveStoredFocus,
  saveStoredLocation,
  saveStoredMix,
  saveStoredVolume,
  type StoredLocation,
} from './lib/localSettings';
import { SkyScene } from './components/SkyScene';
import { NowPlayingTray } from './components/NowPlayingTray';
import { OnboardingHint } from './components/OnboardingHint';
import { HorizonBand } from './components/HorizonBand';
import { ImmersiveOverlay } from './components/ImmersiveOverlay';
import { weatherLabel } from './lib/weatherLabel';
import { ControlPanel, type SimState, type StudioSection } from './components/ControlPanel';
import { StatusPanel } from './components/StatusPanel';
import type { AmbientParams, LiveInputs, Preset, WeatherSnapshot } from './types';
import './App.css';

const DEFAULT_SIM: SimState = {
  hour: 21,
  precipitationMm: 1.5,
  cloudCoverPct: 70,
  windSpeedKmh: 15,
  temperatureC: 12,
  activity: 0.3,
  weatherCode: 0,
};

const STUDIO_TABS: { key: StudioSection; label: string }[] = [
  { key: 'sound', label: 'Sound' },
  { key: 'source', label: 'Source' },
  { key: 'presets', label: 'Presets' },
  { key: 'record', label: 'Record' },
];

const DEFAULT_MIX: Record<MixLayer, number> = {
  pad: 1,
  bass: 1,
  arp: 1,
  melody: 1,
  hihat: 1,
  drums: 1,
  rain: 1,
  nature: 1,
};

export default function App() {
  const engineRef = useRef<AudioEngine | null>(null);
  if (!engineRef.current) engineRef.current = new AudioEngine();

  const mainRegionRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const drawerToggleRef = useRef<HTMLButtonElement>(null);
  const drawerHasMounted = useRef(false);
  const immersiveToggleRef = useRef<HTMLButtonElement>(null);
  const immersiveRef = useRef<HTMLDivElement>(null);
  const immersiveHasMounted = useRef(false);

  const [started, setStarted] = useState(false);
  const [volume, setVolume] = useState(() => loadStoredVolume(0.85));
  const [simulate, setSimulate] = useState(false);
  const [sim, setSim] = useState<SimState>(DEFAULT_SIM);
  const [mix, setMix] = useState<Record<MixLayer, number>>(() => loadStoredMix(DEFAULT_MIX));
  const [manualParams, setManualParams] = useState<AmbientParams | null>(null);
  const [presets, setPresets] = useState<Preset[]>(() => listPresets());
  const [presetName, setPresetName] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [locationOverride, setLocationOverride] = useState<StoredLocation | null>(() =>
    loadStoredLocation(),
  );
  const [showOnboarding, setShowOnboarding] = useState(() => !hasSeenOnboarding());
  const [focus, setFocus] = useState(() => loadStoredFocus());
  const [lowPowerSetting, setLowPowerSetting] = useState<LowPowerSetting>(() =>
    loadStoredLowPower(),
  );
  const lowPowerDetected = useMemo(
    () => detectLowPowerDevice(navigator as Parameters<typeof detectLowPowerDevice>[0]),
    [],
  );
  const lowPower = resolveLowPower(lowPowerSetting, lowPowerDetected);
  useEffect(() => saveStoredLowPower(lowPowerSetting), [lowPowerSetting]);
  const [fading, setFading] = useState(false);
  const [chord, setChord] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState<StudioSection>('sound');
  const [immersive, setImmersive] = useState(false);
  const reducedMotion = useMemo(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    [],
  );
  const [keyCue, setKeyCue] = useState(0);

  const subscribeEngine = useCallback(
    (listener: EngineListener) => engineRef.current?.onEvent(listener) ?? (() => {}),
    [],
  );

  useEffect(
    () =>
      subscribeEngine((event) => {
        if (event.type !== 'chord') return;
        setChord(event.name);
        if (event.keyChanged) setKeyCue((n) => n + 1);
      }),
    [subscribeEngine],
  );

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    markOnboardingSeen();
  };

  useWakeLock(started);

  // A shared sound in the URL loads once as a manual override, same as a
  // preset, then the URL is cleaned up so refreshing doesn't re-trigger it.
  useEffect(() => {
    const shared = readShareParamsFromLocation();
    if (shared) {
      setManualParams(shared);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // Only one of the main view or the drawer is reachable by keyboard/screen
  // reader at a time, matching what's visible. Without this, the drawer's
  // controls stay tabbable while slid off-screen and closed, and the sky's
  // controls stay reachable behind the open drawer's backdrop.
  // Immersive view: Escape returns, focus moves into the overlay on entry
  // and back to its toggle on exit, and the hidden tray can't be tabbed to.
  useEffect(() => {
    if (!immersive) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setImmersive(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [immersive]);

  useEffect(() => {
    if (!immersiveHasMounted.current) {
      immersiveHasMounted.current = true;
      return;
    }
    // Unlock the main view before focusing back into it; an inert element can't take focus.
    if (mainRegionRef.current) mainRegionRef.current.inert = drawerOpen || immersive;
    if (immersive) immersiveRef.current?.focus();
    else immersiveToggleRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus must move only when the immersive view opens or closes
  }, [immersive]);

  useEffect(() => {
    if (mainRegionRef.current) mainRegionRef.current.inert = drawerOpen || immersive;
    if (drawerRef.current) drawerRef.current.inert = !drawerOpen;

    if (!drawerHasMounted.current) {
      drawerHasMounted.current = true;
      return;
    }
    if (drawerOpen) drawerCloseRef.current?.focus();
    else drawerToggleRef.current?.focus();
    // Focus only follows the drawer; immersive mode manages its own focus below.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus must move only when the drawer opens or closes
  }, [drawerOpen]);

  useEffect(() => {
    if (mainRegionRef.current) mainRegionRef.current.inert = drawerOpen || immersive;
  }, [drawerOpen, immersive]);

  const simWeather: WeatherSnapshot | null = simulate
    ? {
        temperatureC: sim.temperatureC,
        precipitationMm: sim.precipitationMm,
        cloudCoverPct: sim.cloudCoverPct,
        windSpeedKmh: sim.windSpeedKmh,
        weatherCode: sim.weatherCode,
        isDay: sim.hour > 6 && sim.hour < 20,
        source: 'simulated',
      }
    : null;
  // A place the visitor chose always wins; the area estimated from their
  // connection is only looked up when they haven't chosen one.
  const area = useArea(!simulate && !locationOverride);
  const place: WeatherPlace | null = locationOverride
    ? { ...locationOverride, source: locationOverride.device ? 'device' : 'picked' }
    : area;
  const { weather, status: weatherStatus } = useWeather(simWeather, place);

  // An exact location is re-read on each visit so it follows a traveller, but
  // only where the browser has already allowed it: never prompt on load.
  useEffect(() => {
    if (!locationOverride?.device) return undefined;
    let cancelled = false;
    canReadPositionSilently()
      .then((ok) => (ok ? getDevicePosition() : null))
      .then((loc) => {
        if (cancelled || !loc) return;
        setLocationOverride((prev) => (prev?.device ? loc : prev));
        saveStoredLocation(loc);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const activity = useActivity(simulate ? sim.activity : null);
  // When a location override is active, the hour reflects that place's
  // actual local time (from the weather response's UTC offset), not
  // wherever the browser happens to be.
  const liveHour = useTimeOfDay(
    simulate ? sim.hour : null,
    !simulate ? (weather?.utcOffsetSeconds ?? null) : null,
  );

  // Recomputed whenever the hour ticks, so the key rolls over at midnight
  // (at the picked location's midnight when a location override is active).
  const utcOffset = !simulate ? (weather?.utcOffsetSeconds ?? null) : null;
  const inputs: LiveInputs = useMemo(() => {
    const day = dayOfYear(Date.now(), utcOffset);
    return {
      hour: liveHour,
      weather,
      activity,
      dayOfYear: day,
      moonPhase: moonPhase(Date.now()),
      winterness: winterness(day, weather?.lat),
    };
  }, [liveHour, weather, activity, utcOffset]);
  const liveParams = useMemo(() => mapInputsToParams(inputs), [inputs]);
  const effectiveParams = manualParams ?? liveParams;
  // What the engine actually plays. Presets and share links keep the
  // un-focused sound, so focus mode stays a listening preference rather than
  // something baked into a saved sound.
  const playedParams = useMemo(
    () => (focus ? applyFocusMode(effectiveParams) : effectiveParams),
    [focus, effectiveParams],
  );

  useEffect(() => {
    engineRef.current?.setFocusMode(focus);
    saveStoredFocus(focus);
  }, [focus]);

  const lightningTrigger = useLightning(isThunderstorm(inputs.weather?.weatherCode));
  useEffect(() => {
    if (lightningTrigger === 0) return;
    engineRef.current?.triggerThunder();
  }, [lightningTrigger]);

  // A swell in the music when the sun actually rises or sets while playing
  // (also when the Simulate hour is dragged across the horizon).
  const celestialBody = pickCelestialBody(inputs.hour, inputs.weather?.isDay);
  const previousBody = useRef(celestialBody);
  useEffect(() => {
    if (previousBody.current !== celestialBody && started) {
      engineRef.current?.triggerHorizonSwell(celestialBody === 'sun' ? 'sunrise' : 'sunset');
    }
    previousBody.current = celestialBody;
  }, [celestialBody, started]);

  const getRecordingStream = useCallback(() => engineRef.current?.getRecordingStream() ?? null, []);
  const recorder = useRecorder(getRecordingStream);

  // Elapsed time of the running recording, ticking once a second.
  const [recordStartedAt, setRecordStartedAt] = useState<number | null>(null);
  const [recordNow, setRecordNow] = useState(() => Date.now());
  useEffect(() => {
    if (!recorder.isRecording) {
      setRecordStartedAt(null);
      return undefined;
    }
    const startedAt = Date.now();
    setRecordStartedAt(startedAt);
    setRecordNow(startedAt);
    const id = setInterval(() => setRecordNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [recorder.isRecording]);
  const recordingElapsed =
    recordStartedAt === null ? null : formatElapsed(recordNow - recordStartedAt);

  useEffect(() => {
    engineRef.current?.updateParams(playedParams);
  }, [playedParams]);

  useEffect(() => {
    engineRef.current?.setMasterVolume(volume);
    saveStoredVolume(volume);
  }, [volume]);

  useEffect(
    () => () => {
      engineRef.current?.dispose();
    },
    [],
  );

  const handleStart = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.start();
    setFading(false);
    engine.setMasterVolume(volume);
    engine.updateParams(playedParams);
    Object.entries(mix).forEach(([layer, level]) => engine.setLayerMix(layer as MixLayer, level));
    setStarted(true);
    if (showOnboarding) dismissOnboarding();
  };

  const handleStop = () => {
    if (recorder.isRecording) recorder.stop();
    engineRef.current?.stop();
    setStarted(false);
    setFading(false);
    setChord(null);
  };

  // Refs so the Space-bar listener below always calls the freshest
  // handleStart/handleStop (closing over current volume/mix/params)
  // without having to re-subscribe the listener on every render.
  const handleStartRef = useRef(handleStart);
  const handleStopRef = useRef(handleStop);
  handleStartRef.current = handleStart;
  handleStopRef.current = handleStop;

  const sleepTimer = useSleepTimer(started, SLEEP_FADE_MS, (remainingMs) => {
    setFading(true);
    engineRef.current?.fadeOut(remainingMs / 1000).then(() => handleStopRef.current());
  });
  const placeLabel = simulate
    ? 'Simulated weather'
    : (locationOverride?.label ??
      (weather?.source === 'default'
        ? `${weather.city} (couldn't find your area)`
        : (weather?.city ?? null)));

  const sleepLabel = fading
    ? 'FADING OUT'
    : sleepTimer.endsAt !== null
      ? `SLEEP ${formatCountdown(sleepTimer.remainingMs)}`
      : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      e.preventDefault();
      if (started) handleStopRef.current();
      else handleStartRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started]);

  const scaleLabel = `${keyName(playedParams.rootNote)} ${playedParams.scaleMode}`;
  useMediaSession(
    started,
    { title: `${scaleLabel} · ${Math.round(playedParams.tempo)} BPM`, artist: 'Petrichor' },
    handleStart,
    handleStop,
  );

  const handleMixChange = (layer: MixLayer, level: number) => {
    setMix((prev) => {
      const next = { ...prev, [layer]: level };
      saveStoredMix(next);
      return next;
    });
    engineRef.current?.setLayerMix(layer, level);
  };

  const handleSavePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    setPresets(savePreset(presets, name, effectiveParams));
    setPresetName('');
  };

  const handleLoadPreset = (name: string) => {
    const preset = presets.find((p) => p.name === name);
    if (preset) setManualParams(preset.params);
  };

  const handleDeletePreset = (name: string) => setPresets(deletePreset(presets, name));

  const handleCopyShareLink = async () => {
    const ok = await copyToClipboard(buildShareUrl(effectiveParams));
    if (ok) {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    }
  };

  const handleSelectLocation = (loc: StoredLocation) => {
    setLocationOverride(loc);
    saveStoredLocation(loc);
  };

  const handleClearLocation = () => {
    setLocationOverride(null);
    saveStoredLocation(null);
  };

  return (
    <div
      className={['app', immersive && 'app--immersive', lowPower && 'app--lowpower']
        .filter(Boolean)
        .join(' ')}
    >
      <div ref={mainRegionRef}>
        <SkyScene
          hour={inputs.hour}
          winterness={inputs.winterness}
          moonPhase={inputs.moonPhase}
          weather={inputs.weather}
          lightningTrigger={lightningTrigger}
          subscribe={lowPower ? undefined : subscribeEngine}
        />

        <div className="brand">Petrichor</div>

        <main className="stage">
          {showOnboarding && <OnboardingHint onDismiss={dismissOnboarding} />}
          <NowPlayingTray
            hour={inputs.hour}
            weather={inputs.weather}
            weatherOffline={weatherStatus === 'offline'}
            place={placeLabel}
            chord={started ? chord : null}
            keyCue={keyCue}
            params={playedParams}
            isManual={manualParams !== null}
            focus={focus}
            sleepLabel={sleepLabel}
            analyser={engineRef.current.getAnalyser()}
            lowPower={lowPower}
            started={started}
            onStart={handleStart}
            onStop={handleStop}
            volume={volume}
            onVolumeChange={setVolume}
            recordingLabel={recorder.isRecording ? recordingElapsed : null}
            onOpenRecording={() => {
              setStudioTab('record');
              setDrawerOpen(true);
            }}
            drawerOpen={drawerOpen}
            onToggleDrawer={() => setDrawerOpen((v) => !v)}
            drawerToggleRef={drawerToggleRef}
            onEnterImmersive={() => {
              setDrawerOpen(false);
              setImmersive(true);
              if (showOnboarding) dismissOnboarding();
            }}
            immersiveToggleRef={immersiveToggleRef}
          />
        </main>
      </div>

      {immersive && !reducedMotion && !lowPower && (
        <HorizonBand analyser={engineRef.current.getAnalyser()} active={started} />
      )}
      {immersive && (
        <ImmersiveOverlay
          containerRef={immersiveRef}
          chord={chord}
          keyLabel={scaleLabel}
          place={placeLabel}
          weather={weatherLabel(inputs.weather, weatherStatus === 'offline')}
          hour={inputs.hour}
          started={started}
          keyCue={keyCue}
          onExit={() => setImmersive(false)}
        />
      )}

      {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />}

      <aside
        ref={drawerRef}
        className={`drawer${drawerOpen ? ' drawer--open' : ''}`}
        aria-hidden={!drawerOpen}
        role="dialog"
        aria-modal="true"
        aria-label="Studio"
      >
        <div className="drawer-inner">
          <div className="drawer-header">
            <span>Studio</span>
            <button
              ref={drawerCloseRef}
              className="drawer-close"
              onClick={() => setDrawerOpen(false)}
            >
              ✕ Close
            </button>
          </div>

          <div className="studio-tabs" role="tablist" aria-label="Studio sections">
            {STUDIO_TABS.map(({ key, label }, index) => (
              <button
                key={key}
                id={`studio-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={studioTab === key}
                aria-controls="studio-panel"
                tabIndex={studioTab === key ? 0 : -1}
                className={studioTab === key ? 'studio-tab studio-tab--active' : 'studio-tab'}
                onClick={() => setStudioTab(key)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                  e.preventDefault();
                  const next =
                    STUDIO_TABS[
                      (index + (e.key === 'ArrowRight' ? 1 : -1) + STUDIO_TABS.length) %
                        STUDIO_TABS.length
                    ];
                  setStudioTab(next.key);
                  document.getElementById(`studio-tab-${next.key}`)?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            id="studio-panel"
            role="tabpanel"
            aria-labelledby={`studio-tab-${studioTab}`}
            className="studio-panel"
          >
            <ControlPanel
              section={studioTab}
              simulate={simulate}
              onToggleSimulate={(v) => {
                setSimulate(v);
                setManualParams(null);
              }}
              sim={sim}
              onSimChange={(patch) => setSim((prev) => ({ ...prev, ...patch }))}
              mix={mix}
              onMixChange={handleMixChange}
              presets={presets}
              presetName={presetName}
              onPresetNameChange={setPresetName}
              onSavePreset={handleSavePreset}
              onLoadPreset={handleLoadPreset}
              onDeletePreset={handleDeletePreset}
              manualActive={manualParams !== null}
              onClearManual={() => setManualParams(null)}
              onCopyShareLink={handleCopyShareLink}
              linkCopied={linkCopied}
              chosenPlace={locationOverride}
              area={area}
              onSelectLocation={handleSelectLocation}
              onClearLocation={handleClearLocation}
              started={started}
              focus={focus}
              onFocusChange={setFocus}
              sleepEndsAt={sleepTimer.endsAt}
              sleepMinutes={sleepTimer.minutes}
              sleepRemainingMs={sleepTimer.remainingMs}
              fading={fading}
              onSetSleep={sleepTimer.set}
              lowPowerSetting={lowPowerSetting}
              lowPowerActive={lowPower}
              onLowPowerChange={setLowPowerSetting}
              isRecording={recorder.isRecording}
              recordingElapsed={recordingElapsed}
              recordingUrl={recorder.recordingUrl}
              recordingError={recorder.error}
              onStartRecording={recorder.start}
              onStopRecording={recorder.stop}
            />

            {studioTab === 'source' && (
              <>
                <StatusPanel
                  inputs={inputs}
                  weatherOffline={weatherStatus === 'offline'}
                  params={playedParams}
                  isManual={manualParams !== null}
                />

                <p className="drawer-footnote">
                  Synthesis engine built on Tone.js oscillators, filters, and envelopes (no
                  samples). Weather via Open-Meteo.
                </p>
                <p className="drawer-footnote">
                  Location: your rough area is estimated from your internet connection by GeoJS (or
                  ipwho.is if GeoJS doesn't answer), then remembered in this browser only and
                  checked again on each visit. Your exact location is read only after you press "Use
                  my location". Coordinates are rounded to about 1 km before they are saved or sent
                  to Open-Meteo for the weather.
                </p>
              </>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
