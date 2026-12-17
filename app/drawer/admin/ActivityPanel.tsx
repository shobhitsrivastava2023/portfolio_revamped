"use client";

import { useEffect, useMemo, useState } from "react";
import { HOME } from "../../lib/home";
import type { ActivityLog, LogKind } from "../../lib/activity";

/** Same colours as the homepage grid. */
const KINDS: { kind: LogKind; label: string; color: string; placeholder: string }[] = [
  { kind: "client", label: "client work", color: "#C084FC", placeholder: "which client / project" },
  { kind: "freelance", label: "freelance", color: "#F472B6", placeholder: "what gig" },
  { kind: "software", label: "software", color: "#2DD4BF", placeholder: "what you built" },
  { kind: "goal", label: "goal", color: "#1DB954", placeholder: "gym, read, run…" },
];

const buttonClass =
  "min-h-[40px] rounded-[10px] border-0 px-4 font-outfit font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const inputClass =
  "min-h-[40px] rounded-[8px] border-0 bg-[#FFE7D0]/10 px-3 font-outfit text-[#FFE7D0] outline-none placeholder:text-[#FFE7D0]/40 focus:bg-[#FFE7D0]/15 [color-scheme:dark]";

const todayAtHome = () => new Date().toLocaleDateString("en-CA", { timeZone: HOME.timeZone });

type Picked = Record<LogKind, { on: boolean; note: string }>;
const nothingPicked = (): Picked => ({
  client: { on: false, note: "" },
  freelance: { on: false, note: "" },
  software: { on: false, note: "" },
  goal: { on: false, note: "" },
});

/** Admin: tick what you did on a day (or a run of days) and it lands on the homepage grid. */
export default function ActivityPanel() {
  const [today] = useState(todayAtHome);
  const [from, setFrom] = useState(today);
  const [useRange, setUseRange] = useState(false);
  const [to, setTo] = useState(today);
  const [weekdaysOnly, setWeekdaysOnly] = useState(false);
  const [picked, setPicked] = useState<Picked>(nothingPicked);
  const [logs, setLogs] = useState<ActivityLog[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/activity")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error ?? `HTTP ${r.status}`);
        setLogs(json.logs);
      })
      .catch((err: Error) => {
        setLogs([]);
        setMessage(`Couldn't load logged days: ${err.message}. Has neon/activity_logs.sql been run?`);
      });
  }, []);

  // Notes you've used before, per kind, one tap to reuse.
  const recentNotes = useMemo(() => {
    const byKind: Record<LogKind, string[]> = { client: [], freelance: [], software: [], goal: [] };
    for (const l of logs ?? []) {
      if (byKind[l.kind] && !byKind[l.kind].includes(l.note) && byKind[l.kind].length < 4) byKind[l.kind].push(l.note);
    }
    return byKind;
  }, [logs]);

  const set = (kind: LogKind, patch: Partial<Picked[LogKind]>) =>
    setPicked((p) => ({ ...p, [kind]: { ...p[kind], ...patch } }));

  const chosen = KINDS.filter((k) => picked[k.kind].on);

  const submit = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/activity", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entries: chosen.map((k) => ({ kind: k.kind, note: picked[k.kind].note })),
          from,
          to: useRange ? to : from,
          weekdaysOnly: useRange && weekdaysOnly,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setLogs(json.logs);
      setPicked(nothingPicked());
      setMessage(`Logged ${chosen.map((k) => k.label).join(", ")} on ${json.days} day${json.days > 1 ? "s" : ""}.`);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (log: ActivityLog) => {
    const res = await fetch(`/api/activity?id=${log.id}`, { method: "DELETE" });
    if (res.ok) setLogs((all) => (all ?? []).filter((l) => l.id !== log.id));
    else setMessage("Couldn't delete that entry.");
  };

  const colorOf = (kind: LogKind) => KINDS.find((k) => k.kind === kind)?.color ?? "#FFE7D0";

  return (
    <section className="mt-6 rounded-[10px] bg-[#323232] p-4 text-[#FFE7D0]">
      <p className="font-outfit font-medium" style={{ fontSize: 18, letterSpacing: "-0.04em" }}>
        log your day
      </p>
      <p className="mt-1 opacity-70" style={{ fontSize: 13, lineHeight: 1.5 }}>
        Tick what you actually did. It shows on the homepage grid; GitHub, LeetCode and drawer posts fill in on their own.
      </p>

      {/* When */}
      <div className="mt-4 flex flex-wrap items-center gap-2" style={{ fontSize: 14 }}>
        <input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className={inputClass} aria-label="Day" />
        <button type="button" onClick={() => setFrom(today)} className="cursor-pointer border-0 bg-transparent p-1 font-outfit text-[#FFE7D0]/70 underline">
          today
        </button>
        <label className="ml-auto flex cursor-pointer items-center gap-2 font-outfit">
          <input type="checkbox" checked={useRange} onChange={(e) => setUseRange(e.target.checked)} />
          a run of days
        </label>
      </div>
      {useRange && (
        <div className="mt-2 flex flex-wrap items-center gap-2" style={{ fontSize: 14 }}>
          <span className="font-outfit opacity-70">through</span>
          <input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className={inputClass} aria-label="Last day" />
          <label className="flex cursor-pointer items-center gap-2 font-outfit">
            <input type="checkbox" checked={weekdaysOnly} onChange={(e) => setWeekdaysOnly(e.target.checked)} />
            weekdays only
          </label>
        </div>
      )}

      {/* What */}
      <div className="mt-4 flex flex-wrap gap-2">
        {KINDS.map((k) => {
          const on = picked[k.kind].on;
          return (
            <button
              key={k.kind}
              type="button"
              aria-pressed={on}
              onClick={() => set(k.kind, { on: !on })}
              className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border-2 px-3 font-outfit font-medium transition-colors"
              style={{
                fontSize: 14,
                borderColor: k.color,
                backgroundColor: on ? k.color : "transparent",
                color: on ? "#1B1B1B" : "#FFE7D0",
              }}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: on ? "#1B1B1B" : k.color }} />
              {k.label}
            </button>
          );
        })}
      </div>

      {chosen.map((k) => (
        <div key={k.kind} className="mt-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: k.color }} />
            <input
              value={picked[k.kind].note}
              onChange={(e) => set(k.kind, { note: e.target.value })}
              placeholder={k.placeholder}
              maxLength={40}
              className={`${inputClass} w-full`}
              style={{ fontSize: 14 }}
              aria-label={`${k.label} note`}
            />
          </div>
          {recentNotes[k.kind].length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5 pl-[18px]">
              {recentNotes[k.kind].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => set(k.kind, { note: n })}
                  className="cursor-pointer rounded-full border-0 bg-[#FFE7D0]/10 px-2.5 py-1 font-outfit text-[#FFE7D0]/80 hover:bg-[#FFE7D0]/20"
                  style={{ fontSize: 12 }}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={busy || chosen.length === 0}
          className={`${buttonClass} bg-[#FC6E20] text-[#1B1B1B]`}
          style={{ fontSize: 14 }}
        >
          {busy ? "logging…" : "log it"}
        </button>
        {message && (
          <p className="font-outfit opacity-85" style={{ fontSize: 13 }}>
            {message}
          </p>
        )}
      </div>

      {/* Recently logged, newest day first */}
      {logs && logs.length > 0 && (
        <ul className="m-0 mt-5 flex max-h-[240px] list-none flex-col gap-1 overflow-auto border-t border-[#FFE7D0]/10 p-0 pt-3">
          {logs.map((l) => (
            <li key={l.id} className="flex items-center gap-2 font-outfit" style={{ fontSize: 13 }}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: colorOf(l.kind) }} />
              <span className="shrink-0 opacity-60">{l.day}</span>
              <span className="min-w-0 flex-1 truncate">{l.note}</span>
              <button
                type="button"
                onClick={() => remove(l)}
                className="shrink-0 cursor-pointer border-0 bg-transparent p-1 font-outfit text-[#FC6E20] hover:underline"
                style={{ fontSize: 12 }}
                aria-label={`Delete ${l.note} on ${l.day}`}
              >
                delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
