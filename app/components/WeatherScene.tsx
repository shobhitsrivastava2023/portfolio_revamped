"use client";

import { motion, useReducedMotion } from "framer-motion";

export type WeatherKind = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "storm";

/** WMO weather codes, as Open-Meteo reports them, grouped into the scenes below. */
export function weatherKind(code: number): WeatherKind {
  if (code <= 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "cloudy";
}

/** Same numbers on server and client, so scenes look the same on every visit. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

type SceneProps = { still: boolean; isDay: boolean };

function Sun({ still, size = 46, right = 18, top = 12 }: { still: boolean; size?: number; right?: number; top?: number }) {
  return (
    <div className="absolute" style={{ right, top, width: size, height: size }}>
      {/* Rays turn slowly behind the disc */}
      <motion.svg
        viewBox="0 0 100 100"
        className="absolute"
        style={{ inset: -size * 0.45, width: size * 1.9, height: size * 1.9 }}
        animate={still ? undefined : { rotate: 360 }}
        transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x="48.5"
            y="2"
            width="3"
            height={i % 2 ? 10 : 15}
            rx="1.5"
            fill="#FFE29A"
            opacity={0.7}
            transform={`rotate(${i * 30} 50 50)`}
          />
        ))}
      </motion.svg>
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background: "radial-gradient(circle at 35% 35%, #FFF3C4, #FFD36E 55%, #FFB347)",
          boxShadow: "0 0 24px 6px rgba(255, 211, 110, 0.55)",
        }}
        animate={still ? undefined : { scale: [1, 1.06, 1] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

function Moon({ still, right = 22, top = 14 }: { still: boolean; right?: number; top?: number }) {
  return (
    <motion.div
      className="absolute rounded-full"
      style={{
        right,
        top,
        width: 38,
        height: 38,
        // A crescent: a transparent disc with its lit edge drawn as an inset shadow.
        boxShadow: "inset -11px 5px 0 0 #F6EBD9, 0 0 22px 2px rgba(246, 235, 217, 0.18)",
        transform: "rotate(-20deg)",
      }}
      animate={still ? undefined : { y: [0, -3, 0] }}
      transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

function Stars({ still, count = 14 }: { still: boolean; count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const size = 1.5 + rand(i, 1) * 2;
        return (
          <motion.span
            key={i}
            className="absolute rounded-full bg-[#FFF6E5]"
            style={{ left: `${35 + rand(i, 2) * 62}%`, top: `${6 + rand(i, 3) * 70}%`, width: size, height: size }}
            initial={{ opacity: 0.3 + rand(i, 4) * 0.5 }}
            animate={still ? undefined : { opacity: [0.15, 0.95, 0.15] }}
            transition={{ duration: 2 + rand(i, 5) * 3, delay: rand(i, 6) * 3, repeat: Infinity, ease: "easeInOut" }}
          />
        );
      })}
    </>
  );
}

/** A soft cloud from three overlapping blobs. */
function Cloud({ width, color, opacity = 1 }: { width: number; color: string; opacity?: number }) {
  const h = width * 0.42;
  return (
    <div className="relative" style={{ width, height: h, opacity }}>
      <span className="absolute bottom-0 left-0 rounded-full" style={{ width, height: h * 0.62, background: color }} />
      <span
        className="absolute rounded-full"
        style={{ left: width * 0.14, bottom: h * 0.28, width: width * 0.42, height: width * 0.42, background: color }}
      />
      <span
        className="absolute rounded-full"
        style={{ left: width * 0.44, bottom: h * 0.18, width: width * 0.34, height: width * 0.34, background: color }}
      />
    </div>
  );
}

/** Clouds that cross the card from left to right, one after another. */
function DriftingClouds({
  still,
  count,
  color,
  minWidth = 50,
  band = [4, 45],
}: {
  still: boolean;
  count: number;
  color: string;
  minWidth?: number;
  band?: [number, number];
}) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const duration = 26 + rand(i, 7) * 18;
        const top = band[0] + rand(i, 8) * (band[1] - band[0]);
        return (
          <motion.div
            key={i}
            className="absolute"
            style={{ top: `${top}%`, left: still ? `${20 + rand(i, 9) * 60}%` : 0 }}
            animate={still ? undefined : { left: ["-30%", "105%"] }}
            transition={{ duration, delay: -rand(i, 10) * duration, repeat: Infinity, ease: "linear" }}
          >
            <Cloud width={minWidth + rand(i, 11) * 40} color={color} opacity={0.55 + rand(i, 12) * 0.4} />
          </motion.div>
        );
      })}
    </>
  );
}

function Rain({ still, count, heavy }: { still: boolean; count: number; heavy: boolean }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const duration = (heavy ? 0.55 : 0.9) + rand(i, 13) * 0.35;
        return (
          <motion.span
            key={i}
            className="absolute rounded-full"
            style={{
              left: `${rand(i, 14) * 100}%`,
              top: still ? `${rand(i, 15) * 90}%` : "-20%",
              width: heavy ? 1.6 : 1.2,
              height: heavy ? 14 : 9,
              background: "linear-gradient(to bottom, rgba(220,232,255,0), rgba(220,232,255,0.75))",
              rotate: 12,
            }}
            animate={still ? undefined : { top: ["-20%", "115%"], x: [0, -10] }}
            transition={{ duration, delay: -rand(i, 16) * duration, repeat: Infinity, ease: "linear" }}
          />
        );
      })}
    </>
  );
}

function Snow({ still, count }: { still: boolean; count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const duration = 5 + rand(i, 17) * 4;
        const size = 2.5 + rand(i, 18) * 3;
        return (
          <motion.span
            key={i}
            className="absolute rounded-full bg-white"
            style={{
              left: `${rand(i, 19) * 100}%`,
              top: still ? `${rand(i, 20) * 90}%` : "-10%",
              width: size,
              height: size,
              opacity: 0.6 + rand(i, 21) * 0.4,
            }}
            animate={still ? undefined : { top: ["-10%", "110%"], x: [0, 8, -6, 4, 0] }}
            transition={{
              top: { duration, delay: -rand(i, 22) * duration, repeat: Infinity, ease: "linear" },
              x: { duration: duration / 2, repeat: Infinity, ease: "easeInOut" },
            }}
          />
        );
      })}
    </>
  );
}

function Fog({ still }: { still: boolean }) {
  return (
    <>
      {[18, 40, 62, 82].map((top, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{
            top: `${top}%`,
            left: "-20%",
            width: "90%",
            height: 12,
            background: "rgba(255, 246, 236, 0.22)",
            filter: "blur(6px)",
          }}
          animate={still ? undefined : { x: ["0%", "45%", "0%"] }}
          transition={{ duration: 14 + i * 3, delay: -i * 4, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </>
  );
}

function Lightning({ still }: { still: boolean }) {
  if (still) return null;
  return (
    <>
      {/* The whole card lights up for a moment... */}
      <motion.span
        className="absolute inset-0 bg-white"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0, 0.55, 0, 0.3, 0, 0] }}
        transition={{ duration: 6, times: [0, 0.7, 0.72, 0.75, 0.78, 0.82, 1], repeat: Infinity }}
      />
      {/* ...and a bolt drops from the cloud. */}
      <motion.svg
        viewBox="0 0 24 48"
        className="absolute"
        style={{ right: 52, top: 30, width: 16, height: 32 }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0, 1, 0, 1, 0, 0] }}
        transition={{ duration: 6, times: [0, 0.7, 0.72, 0.75, 0.78, 0.82, 1], repeat: Infinity }}
      >
        <path d="M14 0 L2 26 H11 L7 48 L22 18 H13 Z" fill="#FFF3B0" />
      </motion.svg>
    </>
  );
}

/** Animated sky behind the local-time slide. Sits under the text, ignores the pointer. */
export default function WeatherScene({ kind, isDay }: { kind: WeatherKind; isDay: boolean }) {
  const still = !!useReducedMotion();
  const props: SceneProps = { still, isDay };
  const darkCloud = "#5A6178";
  const lightCloud = "#F3EEE8";

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[10px]" aria-hidden>
      {kind === "clear" && (props.isDay ? <Sun still={still} /> : <><Stars still={still} /><Moon still={still} /></>)}

      {kind === "partly" && (
        <>
          {isDay ? <Sun still={still} size={40} right={34} top={10} /> : <><Stars still={still} count={8} /><Moon still={still} right={40} /></>}
          <motion.div
            className="absolute"
            style={{ right: 6, top: 34 }}
            animate={still ? undefined : { x: [0, -14, 0] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          >
            <Cloud width={74} color={isDay ? lightCloud : "#8A8FA8"} opacity={0.95} />
          </motion.div>
          <DriftingClouds still={still} count={1} color={isDay ? lightCloud : "#8A8FA8"} minWidth={40} band={[55, 70]} />
        </>
      )}

      {kind === "cloudy" && <DriftingClouds still={still} count={5} color={isDay ? "#D9D4D0" : "#6B7089"} band={[0, 60]} />}

      {kind === "fog" && (
        <>
          <DriftingClouds still={still} count={2} color={isDay ? "#E7E2DC" : "#7A7F96"} band={[0, 30]} />
          <Fog still={still} />
        </>
      )}

      {(kind === "drizzle" || kind === "rain" || kind === "storm") && (
        <>
          <Rain still={still} count={kind === "drizzle" ? 16 : 34} heavy={kind !== "drizzle"} />
          <DriftingClouds still={still} count={kind === "drizzle" ? 2 : 4} color={darkCloud} minWidth={60} band={[-10, 20]} />
        </>
      )}
      {kind === "storm" && <Lightning still={still} />}

      {kind === "snow" && (
        <>
          <DriftingClouds still={still} count={2} color={isDay ? lightCloud : "#8A8FA8"} band={[-10, 15]} />
          <Snow still={still} count={26} />
        </>
      )}
    </div>
  );
}

/** Card colour for each scene: the time-of-day sky on clear days, weather colours otherwise. */
export function sceneColors(
  kind: WeatherKind | null,
  isDay: boolean,
  clearSky: { bg: string; fg: string; muted: string }
): { bg: string; fg: string; muted: string } {
  const cream = "#FFE7D0";
  const soft = "rgba(255,231,208,0.7)";
  if (!kind || kind === "clear" || kind === "partly") return clearSky;
  if (kind === "storm") return { bg: "#262838", fg: cream, muted: soft };
  if (kind === "rain" || kind === "drizzle") return { bg: isDay ? "#4B5672" : "#262A3B", fg: cream, muted: soft };
  if (kind === "snow") return { bg: isDay ? "#7E95B8" : "#34405A", fg: "#FFFFFF", muted: "rgba(255,255,255,0.75)" };
  if (kind === "fog") return { bg: isDay ? "#8E8A93" : "#3A3A4A", fg: cream, muted: soft };
  return { bg: isDay ? "#7A8196" : "#30324A", fg: cream, muted: soft }; // cloudy
}
