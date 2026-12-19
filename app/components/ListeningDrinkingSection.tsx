"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { t } from "../data/strings";
import type { NowPlayingResponse, Track } from "../api/spotify/now-playing/route";
import type { DrinkStatus } from "../lib/drink";
import { HOME } from "../lib/home";
import NowSlides from "./NowSlides";
import { SECTION_GAP } from "../lib/spacing";

const POLL_MS = 20_000;

/** The latest now-playing answer, and when it arrived (so progress can tick on between polls). */
function useNowPlaying() {
  const [data, setData] = useState<{ np: NowPlayingResponse; at: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      let np: NowPlayingResponse = { state: "none" };
      try {
        const res = await fetch("/api/spotify/now-playing", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (!json.error) np = json;
        }
      } catch {
        // Offline or Spotify down: show the empty state.
      }
      if (cancelled) return;
      setData({ np, at: Date.now() });
      // Check again when the song ends, so the next one shows up straight away.
      const untilEnd = np.state === "playing" ? np.durationMs - np.progressMs + 1500 : Infinity;
      timer = setTimeout(poll, Math.max(2000, Math.min(POLL_MS, untilEnd)));
    };

    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return data;
}

/** Calls `onTick` on every whole second, so clocks change exactly when the second (and minute) does. */
function subscribeToSeconds(onTick: () => void) {
  let id: ReturnType<typeof setTimeout>;
  const next = () => {
    id = setTimeout(() => {
      onTick();
      next();
    }, 1000 - (Date.now() % 1000));
  };
  next();
  return () => clearTimeout(id);
}

/**
 * The current time to the second, or null while rendering on the server.
 * The homepage HTML is cached, so a time baked into it would be stale; rendering
 * nothing there lets the browser fill in its own clock straight away.
 */
function useClock(): number | null {
  return useSyncExternalStore(
    subscribeToSeconds,
    () => Math.floor(Date.now() / 1000) * 1000,
    () => null
  );
}

function timeAgo(iso: string, now: number): string {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: HOME.timeZone });

/** "since 9:40 am · cup #3 today", or null when nothing was logged today. */
function drinkLine(drink: DrinkStatus, now: number): string | null {
  const today = dayKey(new Date(now));
  const cups = drink.recent.filter((s) => dayKey(new Date(s)) === today).length;
  if (cups === 0) return null;
  const time = new Date(drink.since)
    .toLocaleTimeString("en-IN", { timeZone: HOME.timeZone, hour: "numeric", minute: "2-digit" })
    .toLowerCase();
  return `since ${time} · cup #${cups} today`;
}

const EQ_BARS = [
  { delay: 0, duration: 0.9, still: 0.55 },
  { delay: 0.25, duration: 0.75, still: 1 },
  { delay: 0.1, duration: 1.05, still: 0.4 },
  { delay: 0.4, duration: 0.85, still: 0.8 },
];

function Equalizer() {
  const reduceMotion = useReducedMotion();
  return (
    <span className="flex h-3.5 items-end gap-[2px] rounded-sm bg-black/45 px-[3px] py-[2px]" aria-hidden>
      {EQ_BARS.map((bar, i) => (
        <motion.span
          key={i}
          className="block h-full w-[3px] origin-bottom rounded-[1px] bg-[#FFE7D0]"
          initial={{ scaleY: bar.still }}
          animate={reduceMotion ? { scaleY: bar.still } : { scaleY: [0.25, 1, 0.45, 0.85, 0.25] }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: bar.duration * 1.6, delay: bar.delay, repeat: Infinity, ease: "easeInOut" }
          }
        />
      ))}
    </span>
  );
}

/** Play button that opens the song in the visitor's music app of choice. */
function ListenOn({ track }: { track: Track }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Only Spotify has the exact track; the others get a search for "artist song".
  const q = encodeURIComponent(`${track.artists.split(", ")[0]} ${track.track}`);
  const links = [
    { label: "Spotify", color: "#1DB954", href: track.trackUrl ?? `https://open.spotify.com/search/${q}` },
    { label: "Apple Music", color: "#FA243C", href: `https://music.apple.com/search?term=${q}` },
    { label: "YouTube Music", color: "#FF0000", href: `https://music.youtube.com/search?q=${q}` },
  ];

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={t("listening.openMenu")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
      >
        <PlayButtonSvg />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 w-48 rounded-[10px] bg-[#FFF6EC] p-1.5 shadow-lg ring-1 ring-black/5"
        >
          <p className="px-2 pb-1 pt-0.5 font-outfit text-[11px] uppercase tracking-wider text-[#323232]/60">
            {t("listening.openIn")}
          </p>
          {links.map((l) => (
            <a
              key={l.label}
              role="menuitem"
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-2 font-outfit text-[15px] text-[#323232] no-underline hover:bg-[#FFE7D0]"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: l.color }} />
              {l.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
function PlayButtonSvg() {
  return (
    <svg
      width="38"
      height="38"
      viewBox="0 0 38 38"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden
    >
      <path
        d="M16.8626 24.9375L24.5813 19.9896C24.9508 19.7521 25.1355 19.4222 25.1355 19C25.1355 18.5778 24.9508 18.2479 24.5813 18.0104L16.8626 13.0625C16.4667 12.7986 16.0641 12.7786 15.6545 13.0023C15.2449 13.2261 15.0407 13.576 15.0418 14.0521V23.9479C15.0418 24.4229 15.2465 24.7728 15.6561 24.9977C16.0656 25.2225 16.4678 25.2025 16.8626 24.9375ZM19.0001 34.8333C16.8098 34.8333 14.7515 34.4175 12.8251 33.5857C10.8987 32.7539 9.223 31.626 7.798 30.2021C6.373 28.7782 5.24514 27.1025 4.41442 25.175C3.58369 23.2476 3.16781 21.1892 3.16675 19C3.16569 16.8108 3.58158 14.7525 4.41442 12.825C5.24725 10.8976 6.37511 9.22187 7.798 7.79792C9.22089 6.37398 10.8966 5.24612 12.8251 4.41434C14.7536 3.58256 16.8119 3.16667 19.0001 3.16667C21.1882 3.16667 23.2466 3.58256 25.1751 4.41434C27.1036 5.24612 28.7793 6.37398 30.2022 7.79792C31.6251 9.22187 32.7534 10.8976 33.5873 12.825C34.4212 14.7525 34.8366 16.8108 34.8334 19C34.8303 21.1892 34.4144 23.2476 33.5858 25.175C32.7571 27.1025 31.6293 28.7782 30.2022 30.2021C28.7751 31.626 27.0994 32.7544 25.1751 33.5873C23.2508 34.4201 21.1925 34.8355 19.0001 34.8333Z"
        fill="#FFE7D0"
      />
    </svg>
  );
}

function CoffeeIconSvg({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
      className="shrink-0"
      aria-hidden
    >
      <rect width="24" height="24" fill="url(#pattern0_9_69)" />
      <defs>
        <pattern
          id="pattern0_9_69"
          patternContentUnits="objectBoundingBox"
          width="1"
          height="1"
        >
          <use
            xlinkHref="#image0_9_69"
            transform="scale(0.0111111)"
          />
        </pattern>
        <image
          id="image0_9_69"
          width="90"
          height="90"
          preserveAspectRatio="none"
          xlinkHref="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFoAAABaCAYAAAA4qEECAAAACXBIWXMAAAsTAAALEwEAmpwYAAADvElEQVR4nO2du2tUQRSHP41uMIJCLDWG2Fn4FxgLLdXWwiiipWIiiqI2goXiAxWFBBUrjWClRYKF6QwYLSQqWIhNxNf6AsVHocXIwATC5e7mztzd5JzZ+eAHYTPPH5u5c8+5cwOJRCKRSCQSCT+WA2uBTcBO4AhwCbgDPAReAz+Bd8ApYLFn+9GzvICBvwHjqdO0CEuANUAvsA04AJwBbgJjwEvge4CBRfWBiKkA54DPTTTQR9FyXoC5LWF0VYC5LWG0EaZoMcIULUaY1O4ozrptk1Gu926raeckjjMCDDINlp2TOGL4JpuMPiIQE6nEMd+GmGQ0qiWO+TbEJKNRLXHMtyGmVYxOJBKJRCKRmHuamb02TZYduxpeCDDMBOo5ihgVYJgJ1AiKGBJgmAnUIIo4LsAwE6hjKGKHAMNMoPpQxAYBhplA2WcB1bBagGEmUF0oog34J8A04yk75kUo440A44ynplDIuADjjKfsg+3quC3AOOOpYRRyukGTfwtcALYA3UCHU7f77IIr04i+VB632Fty0h+AXQUP9Sx2Zcs+LWXHrI4tJSZ8F+gM6LPT1Q3t145ZHesCJ3sVWFhya3k9sG87ZnUsC5joaEmTp7Ft3A/o3445+gRANXC5qMUK4FOsAf8yCYB9ddppBwaAx8AvJ/tzv/tdLfZ79G/HqpaiCYCvdXYXK4FndepOujJ5VFzbRZcttQwWnOS1GvXbZzF5ptm1vtlXYwz4ZzmWM6HDHvUHPP707TJRlN3aA/5Z+nImdNmj/hMPoyc82j2hPeCfpTdnQvc86v/0MNqWLcqNnPrrUUxeAuBpk4z+4dHumPaAf5ZFOQmALwKWjlcxBPyLJAA6Ctbtb8LFcAHwJ1PXjlE9DwuYZLdgebS7rdts9SfrnHK9FmvAP8twA25YJkvcsHyLNeAfmgDYV6eNilsaJtwF0uqR+6zSgKVHZcA/NAFQbUJQ6XPMAf8yCYAHLp4812HSzUTAOo8JG3fxKmN2W40bkugC/nnvrTNzlMpa4e48ffuzY2zZEwAfXfCnyMtJbJk9gS/HUh3wz/I8wICZb4O5CGwFeoClTj3us0uuTEs84a/5BMAIETEkwNAoA/5FEgBGiI4SEX0CDK2l7URErwBDa0l1wF/TCYAuIqJN6AmAKAL+Gk4ATBEh4wKMjTLgn+WWAGOzsmOKjkMCjM3qIBGyCvgrwNxp/a2TAlPPSQEGT8s+rRQtC4ArAky+7MYSPRtdcH8u/7lC1fVp+04kEolEIpFIJBKJBI7/i7quQNYXB9cAAAAASUVORK5CYII="
        />
      </defs>
    </svg>
  );
}



const LISTENING_MIN_HEIGHT = 96; // Enough for title + 2-line track; min 44px touch
const MAX_TRACK_LABEL_LENGTH = 40;

export default function ListeningDrinkingSection({ drink }: { drink: DrinkStatus | null }) {
  const data = useNowPlaying();
  const np = data?.np ?? null;
  const playing = np?.state === "playing" ? np : null;
  const now = useClock();
  const track = np && np.state !== "none" ? np : null;

  let trackLabel: string;
  if (np === null) {
    trackLabel = t("listening.loading");
  } else if (track) {
    // First artist only: features and soundtrack credits push the song name off the card.
    const full = `${track.artists.split(", ")[0]} : ${track.track}`;
    trackLabel = full.length > MAX_TRACK_LABEL_LENGTH ? `${full.slice(0, MAX_TRACK_LABEL_LENGTH - 1)}…` : full;
  } else {
    trackLabel = t("listening.notListening");
  }

  const progress =
    playing && data
      ? Math.min(1, (playing.progressMs + Math.max(0, (now ?? data.at) - data.at)) / Math.max(1, playing.durationMs))
      : 0;

  const drinkName = drink?.name ?? t("listening.drink");
  const drinkDetail = drink && now !== null ? drinkLine(drink, now) : null;

  return (
    <section className="w-full max-w-[562px]" style={{ marginTop: SECTION_GAP }}>
      {/* Equal halves, like the cards above. A grid, not flex: with flex-basis 0 the green card's
          padding was added on top of its share, making it ~32px wider than the slides. */}
      <div className="grid grid-cols-2 gap-x-5 max-[562px]:grid-cols-1 max-[562px]:gap-y-5">
        {/* Left: what's playing, or the last song played */}
        <div
          className={`relative flex min-w-0 items-center justify-between gap-3 rounded-[10px] px-4 pt-3 ${playing ? "pb-5" : "pb-3"}`}
          style={{ minHeight: LISTENING_MIN_HEIGHT, backgroundColor: "#1DB954" }}
        >
          <div className="min-w-0 flex-1 flex items-center gap-3">
            {track && (
              <div className="relative h-10 w-10 shrink-0">
                {track.albumArtUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Spotify CDN art, already sized
                  <img
                    src={track.albumArtUrl}
                    alt=""
                    width={40}
                    height={40}
                    className={`h-10 w-10 rounded object-cover ${playing ? "" : "opacity-80"}`}
                  />
                ) : (
                  <div className="h-10 w-10 rounded bg-black/15" />
                )}
                {playing && (
                  <span className="absolute bottom-1 left-1">
                    <Equalizer />
                  </span>
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p
                // Small label, matching the slides next to it, so the song gets the room.
                className="font-outfit uppercase tracking-wider text-[#323232]/75"
                style={{ fontSize: 11, lineHeight: 1.4 }}
              >
                {np?.state === "recent" ? t("listening.lastPlayed") : t("listening.title")}
              </p>
              {track?.trackUrl ? (
                <a
                  href={track.trackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-outfit font-medium block hover:underline line-clamp-2 wrap-break-word"
                  style={{ fontSize: 17, color: "var(--background)", lineHeight: 1.3, marginTop: 2 }}
                >
                  {trackLabel}
                </a>
              ) : (
                <p
                  className="font-outfit font-medium line-clamp-2 wrap-break-word"
                  style={{ fontSize: 17, color: "var(--background)", lineHeight: 1.3, marginTop: 2 }}
                >
                  {trackLabel}
                </p>
              )}
              {np?.state === "recent" && (
                <p className="font-outfit text-[#323232]/70" style={{ fontSize: 13, lineHeight: 1.3 }}>
                  {now !== null ? timeAgo(np.playedAt, now) : "\u00a0"}
                </p>
              )}
            </div>
          </div>
          {track ? <ListenOn track={track} /> : <PlayButtonSvg />}

          {playing && (
            <div
              className="absolute bottom-2.5 left-4 right-4 h-[3px] overflow-hidden rounded-full bg-black/15"
              role="progressbar"
              aria-label="Song progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
            >
              <div
                className="h-full rounded-full bg-[#FFE7D0]"
                style={{ width: `${progress * 100}%`, transition: "width 1s linear" }}
              />
            </div>
          )}
        </div>

        {/* Right: local time and weather, alternating with what I'm building */}
        <div className="min-w-0" style={{ minHeight: LISTENING_MIN_HEIGHT }}>
          <NowSlides now={now} />
        </div>
      </div>

      {/* Under both cards: the drink, as a quiet footnote */}
      <p
        className="mt-3 flex items-center gap-2 font-outfit text-[#323232]/80"
        style={{ fontSize: 14, lineHeight: 1.3 }}
      >
        <CoffeeIconSvg size={18} />
        <span>
          {t("listening.fuelledBy")} <span className="font-medium text-[#FC6E20]">{drinkName}</span>
          {drinkDetail && <span className="text-[#323232]/60"> · {drinkDetail}</span>}
        </span>
      </p>
    </section>
  );
}
