"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { motion } from "framer-motion";
import { t } from "../data/strings";
import { HOME } from "../lib/home";
import type { WeatherResponse } from "../api/weather/route";
import type { Track } from "../api/spotify/now-playing/route";
import WeatherScene, { sceneColors, weatherKind, type WeatherKind } from "./WeatherScene";

const SLIDE_MS = 6000;

type Weather = Exclude<WeatherResponse, { error: string }>;


/** GET a JSON endpoint on mount and then every `refreshMs`; null until it answers. A failed refresh keeps the last value. */
function useJson<T>(url: string, pick: (json: unknown) => T | null, refreshMs: number): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (!cancelled && json) {
            const picked = pick(json);
            if (picked) setValue(picked);
          }
        })
        .catch(() => {});
    load();
    const id = setInterval(load, refreshMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // pick is a module-level function; only the url and interval matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, refreshMs]);
  return value;
}

const pickWeather = (json: unknown): Weather | null =>
  json && typeof (json as Weather).tempC === "number" ? (json as Weather) : null;

const pickTopTracks = (json: unknown): Track[] | null => {
  const tracks = (json as { tracks?: Track[] }).tracks;
  return tracks && tracks.length > 0 ? tracks.slice(0, 3) : null;
};

function describeWeather(kind: WeatherKind, isDay: boolean): string {
  const words: Record<WeatherKind, string> = {
    clear: isDay ? "clear skies" : "clear night",
    partly: "partly cloudy",
    cloudy: "overcast",
    fog: "foggy",
    drizzle: "drizzling",
    rain: "raining",
    snow: "snowing",
    storm: "thunderstorms",
  };
  return words[kind];
}

/** Card colours that follow the sky in HOME's time zone. */
function skyFor(hour: number): { bg: string; fg: string; muted: string } {
  if (hour >= 5 && hour < 8) return { bg: "#FFB677", fg: "#323232", muted: "rgba(50,50,50,0.7)" }; // dawn
  if (hour >= 8 && hour < 17) return { bg: "#FC6E20", fg: "#FFE7D0", muted: "rgba(50,50,50,0.75)" }; // day
  if (hour >= 17 && hour < 19) return { bg: "#E2557A", fg: "#FFE7D0", muted: "rgba(255,231,208,0.75)" }; // dusk
  return { bg: "#2E2B4A", fg: "#FFE7D0", muted: "rgba(255,231,208,0.65)" }; // night
}

function Slide({
  active,
  bg,
  backdrop,
  children,
}: {
  active: boolean;
  bg: string;
  backdrop?: ReactNode;
  children: ReactNode;
}) {
  return (
    <motion.div
      className="relative col-start-1 row-start-1 flex min-w-0 flex-col justify-center rounded-[10px] px-4 pb-6 pt-3"
      style={{ pointerEvents: active ? "auto" : "none" }}
      initial={false}
      animate={{ opacity: active ? 1 : 0, backgroundColor: bg }}
      transition={{ duration: 0.5, ease: "easeInOut" }}
      aria-hidden={!active}
    >
      {backdrop}
      <div className="relative min-w-0">{children}</div>
    </motion.div>
  );
}

const PREVIEW_KINDS: WeatherKind[] = ["clear", "partly", "cloudy", "fog", "drizzle", "rain", "snow", "storm"];

/** ?weather=rain (and &day=1 or &day=0) previews a scene, to check every one without waiting for the sky. */
function usePreviewWeather(): { kind: WeatherKind; isDay: boolean | null } | null {
  // The query string never changes without a navigation, so there's nothing to subscribe to.
  const search = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => ""
  );
  const params = new URLSearchParams(search);
  const kind = params.get("weather") as WeatherKind | null;
  if (!kind || !PREVIEW_KINDS.includes(kind)) return null;
  const day = params.get("day");
  return { kind, isDay: day === null ? null : day === "1" };
}

/** Right of the Spotify card: Bengaluru's time and weather, alternating with my most-played tracks lately. */
export default function NowSlides({ now }: { now: number | null }) {
  // Matches each endpoint's own cache: weather every 15 minutes, top tracks hourly.
  const weather = useJson("/api/weather", pickWeather, 15 * 60_000);
  const topTracks = useJson("/api/spotify/top-tracks", pickTopTracks, 60 * 60_000);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const slideCount = topTracks ? 2 : 1;
  const current = index % slideCount;

  useEffect(() => {
    if (paused || slideCount < 2) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % slideCount), SLIDE_MS);
    return () => clearInterval(id);
  }, [paused, slideCount]);

  // `now` is null in the cached server HTML: keep the space, fill it in the browser.
  const date = now === null ? null : new Date(now);
  const hour = date
    ? Number(date.toLocaleString("en-GB", { timeZone: HOME.timeZone, hour: "2-digit", hour12: false })) % 24
    : 12;
  const time = date
    ? date.toLocaleTimeString("en-IN", { timeZone: HOME.timeZone, hour: "numeric", minute: "2-digit" }).toLowerCase()
    : "\u00a0";
  const preview = usePreviewWeather();
  const kind = preview?.kind ?? (weather ? weatherKind(weather.code) : null);
  const isDay = preview?.isDay ?? weather?.isDay ?? (hour >= 6 && hour < 18);
  const clearSky = preview?.isDay != null ? skyFor(isDay ? 12 : 22) : skyFor(hour);
  // Until the browser knows the time, a neutral card instead of guessing day or night.
  const sky =
    date || preview
      ? sceneColors(kind, isDay, clearSky)
      : { bg: "#323232", fg: "#FFE7D0", muted: "rgba(255,231,208,0.65)" };
  // Dark dots on the light dawn card, cream everywhere else.
  const dotColor = current === 0 ? sky.fg : "#FFE7D0";
  const weatherText = kind
    ? [weather ? `${weather.tempC}°` : null, describeWeather(kind, isDay)].filter(Boolean).join(" · ")
    : null;

  return (
    <div
      // One column that never grows past the card: long song titles truncate instead of widening it.
      className="relative grid h-full grid-cols-[minmax(0,1fr)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Slide active={current === 0} bg={sky.bg} backdrop={kind && <WeatherScene kind={kind} isDay={isDay} />}>
        <p className="font-outfit uppercase tracking-wider" style={{ fontSize: 11, color: sky.muted }}>
          {t("now.localTime")}
        </p>
        <p
          className="font-outfit font-medium leading-none"
          style={{ fontSize: 32, letterSpacing: "-0.05em", color: sky.fg, marginTop: 4 }}
        >
          {time}
        </p>
        <p className="font-outfit" style={{ fontSize: 14, color: sky.fg, marginTop: 6, lineHeight: 1.3 }}>
          in {HOME.city}
          {weatherText && <span style={{ color: sky.muted }}> · {weatherText}</span>}
        </p>
      </Slide>

      {topTracks && (
        <Slide active={current === 1} bg="#323232">
          <p className="font-outfit uppercase tracking-wider text-[#FFE7D0]/60" style={{ fontSize: 11 }}>
            {t("now.onRepeat")}
          </p>
          <ol className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0">
            {topTracks.map((track, i) => (
              <li key={`${track.track}-${i}`} className="flex min-w-0 items-center gap-2">
                {track.albumArtUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Spotify CDN art, already sized
                  <img src={track.albumArtUrl} alt="" width={20} height={20} className="h-5 w-5 shrink-0 rounded-[3px] object-cover" />
                ) : (
                  <span className="h-5 w-5 shrink-0 rounded-[3px] bg-[#FFE7D0]/15" />
                )}
                <a
                  href={track.trackUrl ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={current === 1 ? 0 : -1}
                  className="min-w-0 truncate font-outfit text-[#FFE7D0] no-underline hover:underline"
                  style={{ fontSize: 14, lineHeight: 1.3 }}
                >
                  {track.track}
                  <span className="text-[#FFE7D0]/55"> · {track.artists.split(", ")[0]}</span>
                </a>
              </li>
            ))}
          </ol>
        </Slide>
      )}

      {slideCount > 1 && (
        <div className="absolute bottom-1 left-4 flex gap-1.5">
          {Array.from({ length: slideCount }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={i === 0 ? t("now.showTime") : t("now.showOnRepeat")}
              aria-pressed={current === i}
              onClick={() => setIndex(i)}
              className="flex h-4 cursor-pointer items-center"
            >
              <span
                className="block h-1.5 rounded-full transition-all"
                style={{ width: current === i ? 16 : 6, backgroundColor: dotColor, opacity: current === i ? 1 : 0.4 }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
