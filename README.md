# Petrichor: Procedural Generative Music from Live Weather, Time & Activity

A generative ambient/lo-fi music engine that composes and synthesizes music **in real time, with no sample playback**: every pad, bass note, arpeggio, hi-hat, and rain texture is built from oscillators, filters, and envelopes via the Web Audio API, continuously reshaped by the time of day, the live weather where you are, and how actively you're using the page. The same inputs drive a full-viewport animated sky: sun/moon position, stars, and rain are the visual read-out of exactly what the audio engine is reacting to, not a themed skin bolted on afterward. Built with React, TypeScript and Tone.js.

> **What it's for:** a self-playing soundscape you leave running in a tab while you work. The sound engine, not just a themed music player, is the thing that was built here.

**Live demo:** [halcyonvector.github.io/Petrichor](https://halcyonvector.github.io/Petrichor/)

![Player: live weather, time and key, with the animated sky behind it](docs/screenshots/overview.png)

---

## Disclaimer

This project is for personal and educational use. It is **not a medical, therapeutic, or clinical audio tool**: it makes no claims about focus, sleep, or wellness outcomes. Generated audio is unbounded and probabilistic; volume and intensity can vary as inputs change, so use your device's volume controls and don't rely on it in situations requiring undivided auditory attention. Live weather is sourced from a public API and may be delayed or (rarely) unavailable, in which case the engine falls back to sensible defaults rather than failing silently.

---

## Features

### Synthesis Engine (no samples)

- **Pad layer**: `PolySynth` of detuned fat-sawtooth voices through an LFO-modulated lowpass filter into reverb; chords follow a weighted functional-harmony table (ii and IV lead to V, V resolves to I or deceptively to vi), so progressions build tension and resolve instead of wandering at random
- **Sub bass**: `MonoSynth` sine voice with its own filter envelope, playing each chord's own root an octave down, so the progression is audible underneath the pad
- **Arpeggio**: `PluckSynth`, probability-gated per 8th note by a live-driven density parameter
- **Hi-hat**: `NoiseSynth` (white noise, fast decay), probability-gated per 16th note, density driven by rain
- **Rain texture**: continuous pink noise through a bandpass filter, gain driven by live precipitation
- **Wind-driven drift**: slow pan LFO and filter-cutoff LFO both modulated by live wind speed
- **Lo-fi drum groove**: a synthesized kick (`MembraneSynth`, low-passed) and rim click (band-passed noise) on a probabilistic 16-step pattern (`drumPattern.ts`). A downbeat kick anchors it; the "and of 3" kick, 2-and-4 rims and ghost notes fade in as density rises, so a quiet night is a lone heartbeat and a busy afternoon is a full groove. 16th-note swing on the transport gives drums and hi-hat a lo-fi lilt
- **Melody** (`melody.ts`, pure and unit-tested): now and then a short phrase of 3 to 6 notes is sung over the chord on a soft triangle voice with vibrato and a dotted-eighth echo. Phrases rise then fall, mostly by step, start and end on chord tones and never repeat a note back to back. More often when you're active or in the daytime, half as often in focus mode
- **Nature sounds** (`NatureVoices.ts`): wind gusts that swell and sweep with the wind speed, crickets on warm dry nights, birdsong around dawn (and a little at dusk), and a high bell-like shimmer while it snows, all synthesized, on a shared "Nature" mixer channel. When the sun rises or sets while playing, a slow, wide chord swells in
- **Phrase-safe harmony changes**: key and mode changes from the live inputs are held until the next chord change and land on the new tonic, so the pad and arp never disagree mid-phrase
- **Per-layer mixer**: independent 0–150% mix controls for pad/bass/arp/melody/hihat/drums/rain/nature, layered on top of (not replacing) the automatic weather/time/activity mapping
- **Music theory core**: scale/mode selection (lydian → major → mixolydian → dorian → minor → phrygian), chord-stacking, chord progressions and the daily key cycle live in a dependency-free module (`musicTheory.ts`)

### Live Inputs

- **Time of day**: tempo, register (octave), and scale/mode drift from bright major/lydian at midday to slower minor/phrygian tonalities at night, on a continuous day/night curve (not hard cutoffs). The key changes daily, stepping one fifth around the circle of fifths so neighbouring days sit in related keys and all 12 come round every 12 days; a picked location uses its own local date. The groove is busier by day and with activity, sparse at night
- **Seasons** (`lib/seasons.ts`): winter is a few BPM slower, a little darker, more reverberant and sparser; summer the opposite, with a faint cool or warm tint on the sky. Uses the weather location's latitude, so the southern hemisphere's seasons are flipped; neutral near the equator
- **Moon phase** (`lib/moon.ts`): the moon is drawn at its real phase over a faint earthshine disc, and on clear nights a full moon lifts the tone a touch while a new moon darkens it. The Studio readout shows the phase and season
- **Live weather** (via [Open-Meteo](https://open-meteo.com), no API key required): precipitation, cloud cover, wind speed, and temperature each map to a distinct synthesis parameter
- **Temperature**: colder weather spreads the pad's detune wider and makes plucks glassier; warmer weather swells in more slowly and rounds the plucks off
- **Weather-type classification**: Open-Meteo's WMO weather code (`lib/weatherCode.ts`) distinguishes snow and thunderstorms from ordinary rain, driving both the sky visuals and the "now playing" weather label ("SNOW", "THUNDERSTORM") instead of treating every kind of precipitation as generic rain
- **Interaction activity**: keyboard/mouse/scroll cadence and tab-visibility state on the page itself, used as an honest, documented proxy for "system activity" since a browser sandbox can't read real OS/CPU telemetry
- **Simulate mode**: sliders for hour, rain, cloud cover, wind, temperature, and activity, plus a Clear/Rain/Snow/Storm weather-type picker, so you can preview "3am + heavy rain" (or a thunderstorm) without waiting for it to actually happen
- **Your own area, without a prompt** (`lib/locate.ts`, `inputs/useArea.ts`): the page estimates your rough area from your internet connection with [GeoJS](https://www.geojs.io/), or [ipwho.is](https://ipwhois.io/) if GeoJS doesn't answer. The area is remembered in your browser, so a return visit starts on it at once, and is checked again in the background on each visit, on reconnecting, and when a tab is reopened after half an hour. It moves only if you are at least 50 km away, so a trip changes the music but lookup noise doesn't. If nothing answers on a first visit it plays Delhi's weather, says so, and keeps retrying
- **Use my location**: reads the browser's exact position, and is the only thing that makes the browser ask for permission. It is remembered, and re-read on later visits only where permission is already granted
- **Location picker**: search any city (Open-Meteo's free geocoding API) to deliberately listen to weather somewhere other than wherever you are. The sky's sun/moon position and the tempo/scale mapping follow *that place's* real local time (computed from the location's UTC offset, `lib/localHour.ts`), not the browser's own clock, so a picked city's night actually looks like night there. A picked city always wins over the estimate and persists until you change it; "Back to automatic" returns to your own area

### Session Controls

- **Sleep timer**: 15, 30, 60 or 90 minutes from the Studio's Session card. The music fades out over the final 30 seconds and stops on time, with a live countdown in the tray. It cancels itself if playback stops
- **Focus mode**: the same live sound with the attention-grabbing parts held down. The arp stops reacting to typing, drums and hi-hat thin to a soft pulse, the top end is rounded off, chords stay on I/IV/vi and are held longer, and thunder is skipped. Key, mode, tempo and weather textures still follow the live inputs. It's applied on top of the sound (`mapping/focusMode.ts`), so presets and share links keep the unfocused version. Remembered across reloads

### Session Capture

- **Recording** (Studio → Record): taps the master bus into a `MediaStreamAudioDestinationNode` and records it with `MediaRecorder` (WebM/Opus where supported), with a running timer and a REC badge on the now-playing card; stop recording and a download button appears. Purely local capture, nothing is ever uploaded.

### Presets

- Save, load and delete named snapshots of the resolved synthesis parameters, so a sound you liked can be recalled as a manual override independent of live or simulated inputs. They are kept in `localStorage`, in your browser only; a share link carries a sound to another device

### Sharing

- **Copy share link** encodes the currently resolved sound (not the raw weather/time inputs, the actual `AmbientParams`) into a `?sound=` URL query param (`lib/shareLink.ts`). Opening that link loads it as a one-time manual override, same mechanism as loading a preset, then the URL is cleaned up so a refresh doesn't reapply it. The decoder validates every field before trusting it, so a malformed or tampered link just fails quietly instead of crashing the app.

### PWA

- Installable app shell (`manifest.webmanifest` + a minimal same-origin service worker that only handles the app's own files, so weather is always live), with an SVG icon plus rasterized 192×192/512×512 PNGs for install flows that need them, and a maskable variant (full-bleed background, artwork inside the safe zone) so Android's circle/squircle masks don't clip it
- **Screen Wake Lock** while the engine is playing, so a phone or tablet doesn't fall asleep mid-session, with automatic re-acquisition if the tab regains visibility

### UI/UX: "Living Sky"

- The background **is** the interface, not decoration on top of one: a full-viewport sky whose gradient, sun/moon arc position, star density, and rain streaks are computed directly from the real hour and weather (`sky/skyMath.ts`, pure and unit-tested). These are the same inputs driving the synthesis engine, rendered instead of just logged
- Atmospheric depth beyond the flat gradient: a distant rolling-hills silhouette (tinted with the same day→night blend as the sky), a warm horizon glow that blooms in specifically around real sunrise/sunset and fades once the sun clears the horizon, and a field of slow-drifting ambient particles so the scene stays alive even on a still, clear, cloudless day
- **The sky answers the music** (`sky/useSkyReactions.ts`): the engine emits chord, arp-note and kick events in sync with the audio, and the sun/moon glow pulses with each kick, a star (or a drifting mote by day) flares on arp notes, and the light washes warm on major chords and cool on minor ones. Driven by the Web Animations API, so it never re-renders React; off under `prefers-reduced-motion`
- **Weather scenes** (`sky/sceneMath.ts`, pure and unit-tested): an aurora of tilted green/blue/violet light curtains on dark, clear, dry nights; fog banks rolling along the hills on a WMO fog code (or as a haze above 75% cloud); and in rain, ripples spreading on the ground with a soft, broken reflection of the sun or moon. Simulate mode has a "Fog" weather type to preview it
- **Immersive view** (the expand button in the tray): the tray fades away, leaving the sky, the current chord and key in large type, and a wide aurora-like band of light along the horizon (`components/HorizonBand.tsx`) whose ribbons rise and sway with the music's loudness and waveform. The cursor and exit hint fade after a few idle seconds; click anywhere or press Escape to return. Space still plays/stops
- Precipitation renders as rain or snow depending on the actual weather type, and a thunderstorm brings a randomized screen-flash lightning strike (`useLightning.ts`) paired with a low rumbling boom from the audio engine (`AudioEngine.triggerThunder()`); both are skipped under `prefers-reduced-motion` for the visual side
- A single glass "now playing" card floats at the bottom: where the weather is from with the conditions and temperature, the chord playing now, the time, the key/mode and tempo (the key briefly lights up when it changes), a glowing auto-gained waveform that gently "breathes" while stopped, and just play, volume, immersive and Studio controls. While a recording runs, a red "REC 0:42" badge appears; clicking it opens the Record tab. If the weather can't be fetched it says WEATHER OFFLINE and retries (30s, 60s, 120s...) instead of loading forever
- Every other control lives in the **Studio**, a centered glass panel over a blurred sky (a bottom sheet on phones), split into four tabs (arrow keys move between them): **Sound** (focus mode, sleep timer | mixer), **Source** (Live/Simulate, location | input and parameter readout), **Presets** and **Record**. Two columns on desktop, one on phones. Closeable three ways (the close button, clicking outside, or Escape)
- Start/Stop gated behind a user gesture (per browser autoplay policy), with a Space-bar shortcut once the page has focus (ignored while typing in a text field, so it doesn't hijack the preset-name input). A small "or press Space" hint shows under the tray on devices with a keyboard
- **OS media controls** (`useMediaSession.ts`): publishes "Scale · Tempo" as now-playing metadata with real play/pause controls to the lock screen, notification shade, Control Center, or Chrome's media widget, so a session can be controlled after the screen locks or the tab is backgrounded, not just from inside the page
- **Volume and mixer levels persist** across reloads (`lib/localSettings.ts`); a "leave it running" tool shouldn't make you re-balance the mix every time you open the tab
- Deliberately single dark visual world (no light-mode toggle). A night sky doesn't make sense re-skinned light, so the app commits to one presentation instead of following the OS theme preference
- **First-run onboarding hint**: a one-time callout explaining what the app is reacting to and where the Studio lives, dismissed on "Got it" or automatically on first Start; the dismissal persists across reloads (`lib/localSettings.ts`)

### Resilience & Accessibility

- **Low-power visuals** (Studio → Sound; Auto/On/Off): solid panels instead of blur, a calmer sky without particles, ripples or music reactions, and a lighter waveform, for older phones and battery life. Auto turns on with the data saver or on modest hardware; the music is unchanged
- **Crackle-free playback**: the audio runs on a "playback" latency context (a larger buffer than Tone's low-latency default) with a 0.25 s lookahead, so a busy page can't starve the audio thread, plus a -1 dB limiter on the output to catch thunder and chord peaks
- **React error boundary** (`components/ErrorBoundary.tsx`): a top-level class component wraps the whole app, so a thrown error during render doesn't blank the page. Shows a plain-language fallback with a Refresh button instead of a white screen
- **Studio drawer is a real focus trap, not just a visual overlay**: the main view and the drawer toggle native `inert` on each other based on which is open, so a closed drawer's controls are fully unreachable by Tab (not just visually hidden), and an open drawer keeps focus from leaking back to the page behind it. Opening the drawer moves focus to its close button; closing it returns focus to the toggle
- **Disambiguated per-item labels**: repeated "Load"/"Delete" buttons in the presets list carry item-specific `aria-label`s (e.g. "Load preset Rainy Night") instead of generic, indistinguishable ones
- **Visible focus retained everywhere inputs suppress the native outline**: the preset name field's focus ring comes from `:focus-within` on its parent row instead of disappearing

---

## Tech Stack

| Layer | Technology | Details |
|-------|-----------|---------|
| **Frontend Framework** | React 18 + TypeScript | Vite dev server + build, strict TS config |
| **Audio Synthesis** | Tone.js 15 (Web Audio API) | Oscillators, filters, envelopes, LFOs, noise generators (no sample playback) |
| **Recording** | `MediaRecorder` + `MediaStreamAudioDestinationNode` | Local-only capture of the live master bus |
| **State** | React hooks | `useTimeOfDay`, `useArea`, `useWeather`, `useActivity`, `useRecorder`, `useWakeLock`; no external state library needed |
| **PWA** | Web App Manifest + Service Worker + Wake Lock API | Installable shell, offline app cache, screen-sleep prevention |
| **OS Media Controls** | Media Session API | Lock-screen/notification play-pause + now-playing metadata |
| **Weather Data** | Open-Meteo | Keyless current-conditions API, called from the browser |
| **Geocoding** | Open-Meteo Geocoding API | Keyless city search for the location picker, called directly from the client |
| **Area Estimate** | GeoJS, ipwho.is as backup | Keyless lookup of the visitor's rough area, called from the browser |
| **Persistence** | `localStorage` | Settings, presets, the remembered area and a chosen place |
| **Testing** | Vitest | Pure-logic unit tests |
| **Hosting** | GitHub Pages | Static build, deployed by GitHub Actions after the tests pass |

---

## Prerequisites

- **Node.js 20+**: [Download here](https://nodejs.org/) (the app itself needs global `fetch`; the Vitest test runner needs 20+)

No API keys, no database, no Docker required.

---

## Quick Start

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5273` and click **Start** (audio requires a user gesture). `npm run build` writes the static site to `client/dist`, with relative paths, so it can be served from any folder.

Every push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes `client/dist` to GitHub Pages.

### Tests

```bash
npm test   # from client/
```

---

## Project Structure

```
ambient-weather-engine/
├── README.md
├── LICENSE
├── .github/workflows/pages.yml  # tests, builds and publishes the client
├── .github/workflows/ci.yml     # tests and build on every push/PR
│
├── server/                      # earlier Express host, kept so the old address still works; the app doesn't need it
│
└── client/
    ├── package.json
    ├── vite.config.ts           # relative base path, dev port
    ├── vitest.config.ts
    ├── tsconfig.json
    ├── index.html
    ├── public/
    │   ├── manifest.webmanifest
    │   ├── sw.js                 # app-shell service worker (this app's own files only)
    │   ├── icon.svg
    │   ├── icon-192.png
    │   ├── icon-512.png
    │   ├── icon-maskable.svg     # padded variant for OS icon masks
    │   ├── icon-maskable-192.png
    │   └── icon-maskable-512.png
    └── src/
        ├── main.tsx              # SW registration (production builds only), wraps <App> in <ErrorBoundary>
        ├── App.tsx               # wires inputs → mapping → engine → sky/tray/drawer
        ├── types.ts
        ├── audio/
        │   ├── AudioEngine.ts        # the DSP: layers, loops, mixer, recording tap, thunder
        │   ├── musicTheory.ts        # scales, chords, chord progressions, daily key
        │   ├── musicTheory.test.ts
        │   ├── drumPattern.ts        # probabilistic 16-step lo-fi groove (pure)
        │   └── drumPattern.test.ts
        ├── sky/
        │   ├── skyMath.ts            # sun/moon arc, sky gradient, star opacity (pure)
        │   ├── sceneMath.ts          # fog / aurora / rain-ripple amounts (pure)
        │   ├── sceneMath.test.ts
        │   ├── useSkyReactions.ts    # sky pulses/flares/washes on engine events
        │   └── skyMath.test.ts
        ├── inputs/
        │   ├── useTimeOfDay.ts       # accepts a UTC-offset override for a picked location
        │   ├── useArea.ts            # remembered area, checked again in the background
        │   ├── useWeather.ts         # polls Open-Meteo for the current place
        │   ├── retry.ts              # refresh interval and back-off
        │   ├── useActivity.ts
        │   ├── useRecorder.ts        # MediaRecorder lifecycle → downloadable blob URL
        │   ├── useWakeLock.ts
        │   ├── useLightning.ts       # randomized strike timing for storm sky/audio
        │   ├── useLightning.test.ts
        │   ├── useMediaSession.ts    # OS lock-screen/notification play-pause + metadata
        │   └── useSleepTimer.ts      # countdown that triggers the final fade-out
        ├── lib/
        │   ├── locate.ts             # area lookup, exact position, distance
        │   ├── locate.test.ts
        │   ├── openMeteo.ts          # current weather for a coordinate
        │   ├── openMeteo.test.ts
        │   ├── presetsStore.ts       # presets in localStorage
        │   ├── presetsStore.test.ts
        │   ├── weatherIntensity.ts   # shared rain-mm → 0..1 intensity (audio + sky)
        │   ├── weatherIntensity.test.ts
        │   ├── weatherLabel.ts       # short weather word for the tray ("LIGHT RAIN")
        │   ├── weatherLabel.test.ts
        │   ├── weatherCode.ts        # WMO code classifiers: isSnowing, isThunderstorm
        │   ├── weatherCode.test.ts
        │   ├── formatTime.ts         # fractional hour → "HH:MM"
        │   ├── formatTime.test.ts
        │   ├── localHour.ts          # a location's local hour and day of year (for the daily key)
        │   ├── sleepTimer.ts         # sleep timer options, countdown formatting
        │   ├── sleepTimer.test.ts
        │   ├── localHour.test.ts
        │   ├── geocode.ts            # city name search (Open-Meteo geocoding, client-side)
        │   ├── geocode.test.ts
        │   ├── localSettings.ts      # localStorage load/save for volume, mix, area, chosen place and other settings
        │   ├── localSettings.test.ts
        │   ├── shareLink.ts          # AmbientParams ↔ URL query param, validated
        │   ├── shareLink.test.ts
        │   └── clipboard.ts          # copy-to-clipboard with a legacy fallback
        ├── mapping/
        │   ├── parameterMapping.ts   # pure function: inputs → AmbientParams (+ nightness)
        │   ├── parameterMapping.test.ts
        │   ├── focusMode.ts          # pure: calmer version of resolved params
        │   └── focusMode.test.ts
        └── components/
            ├── SkyScene.tsx          # full-viewport animated background
            ├── NowPlayingTray.tsx    # primary glass panel: time, meta, transport
            ├── ImmersiveOverlay.tsx  # immersive view: large chord/key over the sky
            ├── HorizonBand.tsx       # immersive visualizer: aurora band on the horizon
            ├── ControlPanel.tsx      # Studio drawer: session (focus, sleep), simulate sliders, mixer, presets
            ├── ControlIcons.tsx      # its icons
            ├── LocationPicker.tsx    # exact location and city search, inside the Studio drawer
            ├── StatusPanel.tsx       # compact input/parameter readout, inside the drawer
            ├── Visualizer.tsx
            ├── ErrorBoundary.tsx     # top-level render-error fallback
            └── OnboardingHint.tsx    # one-time first-run callout
```

---

## Architecture

```
  GeoJS / ipwho.is      Open-Meteo            Browser
  (rough area)          (weather, cities)     (clock, activity, moon, season)
        │                     │                     │
        └────── place ───────►│                     │
                              ▼                     ▼
                 ┌──────────────────────────────────────┐
                 │  parameterMapping: inputs to sound    │
                 └───────┬───────────────────────┬──────┘
                         ▼                       ▼
                 Tone.js engine           Animated sky
                         │                       ▲
                         └── chords, kicks ──────┘
```

There is no server. The page is static files, each visitor's browser calls the data services itself, and everything it remembers stays in that browser.

---

## Testing

```bash
cd client
npm test
```

Coverage is intentionally scoped to deterministic, side-effect-free logic: pure functions (`musicTheory.ts`, `drumPattern.ts`, `parameterMapping.ts`, `focusMode.ts`, `sleepTimer.ts`, `skyMath.ts`, `weatherIntensity.ts`, `weatherLabel.ts`, `formatTime.ts`), the preset store, and the area and weather lookups (with `fetch` mocked), including unusable replies and the switch to the backup service. The stateful, Tone.js-dependent `AudioEngine` and the DOM-heavy `SkyScene`/`NowPlayingTray` components are exercised by manual/browser testing rather than unit tests, since they wrap live Web Audio nodes and CSS animation respectively. That's also exactly how a real bug got caught during development: a color-mixing helper was accidentally fed an already-stringified `rgb(...)` value back into a hex-only parser, silently producing `NaN` channels that the browser's CSSOM rejected outright (an empty inline style, sky rendered black) while the original loose regex-based unit test didn't notice. The fix keeps color math in an `{r,g,b}` object until the final CSS-string conversion, and the test now asserts well-formed, in-range `rgb()` output across the whole input range instead of a loose brightness proxy.

---

## Honest Limitations

- **"System activity" is not real OS telemetry.** A browser sandbox can't read CPU/process load, so this is a deliberate proxy built from keyboard/mouse/scroll cadence and tab-visibility, documented as such rather than dressed up as something it isn't.
- **The area estimate can be wrong.** It places an internet connection, not a person, so a VPN or mobile network can put you in another city. The Studio's Source tab names the place in use, with an exact-location button and city search to correct it.
- ~~The sky can show the "wrong" sun/moon if the weather location's timezone doesn't match the browser's clock~~ **Fixed**: adding the location picker meant computing a location's real local hour from its UTC offset (`lib/localHour.ts`) rather than trusting the browser's own clock, and that fix applies universally, not just when a location is deliberately picked. Whatever location the weather ends up resolving to (your own, an IP guess, or the Delhi default), the sky's sun/moon now follows that place's actual time.
- **The estimate is automatic, not opt-in.** On each visit without a chosen place, GeoJS (and ipwho.is, if GeoJS fails) receives your IP address, as any site you connect to does. This is disclosed in the Studio drawer. Picking a city stops the lookups.
- **Coordinates are sent to Open-Meteo** to get the weather, rounded to about 1 km first. An exact location is also rounded before it is saved.
- **An exact location doesn't follow you unless the browser remembers the permission.** Where it doesn't, the last exact location stays in use until you press the button again or go back to automatic.
- ~~The PWA icons aren't maskable-safe~~ **Fixed**: a padded maskable variant (`icon-maskable.svg` plus 192/512 PNGs) is now registered alongside the original icons.
- React's `<StrictMode>` is intentionally omitted: its dev-mode double effect invocation tears down and rebuilds the live Tone.js audio graph mid-session, which is more confusing than useful here.

---

## Suggested Future Features

- **Sparse melody line**: an occasional lead phrase over the pads, more frequent when you're active
- **More weather textures**: wind gusts, a snowfall shimmer, crickets on warm nights, birdsong around sunrise, and a musical swell when the real sun crosses the horizon
- **Additional live inputs**: season and moon phase for longer-period variety
- **Forecast preview**: "listen to tonight's storm" ahead of time from Open-Meteo's forecast data
- **Browser tests**: Playwright checks that the app starts, the Studio opens, and presets and the sleep timer work
- **Multi-listener sync**: a WebSocket relay so multiple browser tabs/people hear the same generative session in phase, for shared "listening rooms"

---

## Author

**Sagnik**

GitHub: [@HalcyonVector](https://github.com/HalcyonVector)

---

## License

MIT License. See [LICENSE](./LICENSE). Free to use, modify, and distribute, with no warranty.
