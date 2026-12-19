"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { t } from "../data/strings";
import type { ActivityDay } from "../lib/activity";
import { SECTION_GAP } from "../lib/spacing";

type Source = "github" | "client" | "freelance" | "software" | "leetcode" | "goal" | "drawer";

/** Strongest first: a day shows the colour of the first source that was active. GitHub keeps the orange. */
const SOURCES: { key: Source; color: string; label: () => string }[] = [
  { key: "github", color: "#FC6E20", label: () => t("pow.legend.github") },
  { key: "client", color: "#C084FC", label: () => t("pow.legend.client") },
  { key: "freelance", color: "#F472B6", label: () => t("pow.legend.freelance") },
  { key: "software", color: "#2DD4BF", label: () => t("pow.legend.software") },
  { key: "leetcode", color: "#FFC94A", label: () => t("pow.legend.leetcode") },
  { key: "goal", color: "#1DB954", label: () => t("pow.legend.goals") },
  { key: "drawer", color: "#7AA2F7", label: () => t("pow.legend.drawer") },
];

const EMPTY_FILL = "color-mix(in oklab, var(--background) 12%, transparent)";

const amount = (d: ActivityDay, key: Source) =>
  key === "github" || key === "leetcode" || key === "drawer" ? d[key] : d.logs[key].length;

/** Cell colour: the leading source's colour, stronger the more happened that day. */
function cellFill(d: ActivityDay): string {
  const lead = SOURCES.find((s) => amount(d, s.key) > 0);
  if (!lead) return EMPTY_FILL;
  const total = SOURCES.reduce((n, s) => n + amount(d, s.key), 0);
  const strength = total >= 6 ? 100 : total >= 3 ? 80 : 60;
  return strength === 100 ? lead.color : `color-mix(in oklab, ${lead.color} ${strength}%, transparent)`;
}

function cellTitle(d: ActivityDay): string {
  const parts = [
    d.github && `${d.github} on github`,
    d.leetcode && `${d.leetcode} on leetcode`,
    d.logs.client.length > 0 && `client: ${d.logs.client.join(", ")}`,
    d.logs.freelance.length > 0 && `freelance: ${d.logs.freelance.join(", ")}`,
    d.logs.software.length > 0 && `software: ${d.logs.software.join(", ")}`,
    d.logs.goal.length > 0 && d.logs.goal.join(", "),
    d.drawer && `${d.drawer} drawer post${d.drawer > 1 ? "s" : ""}`,
  ].filter(Boolean);
  return `${d.date}: ${parts.length ? parts.join(" · ") : "rest day"}`;
}

function ActivityStrip({ days }: { days: ActivityDay[] }) {
  const weeks = Math.ceil(days.length / 7);
  const activeDays = days.filter((d) => SOURCES.some((s) => amount(d, s.key) > 0)).length;
  // Only list sources that show up in the grid, so the legend never names an empty colour.
  const shown = SOURCES.filter((s) => days.some((d) => amount(d, s.key) > 0));
  const caption = t("pow.activity").replace("{count}", String(activeDays)).replace("{weeks}", String(weeks));

  return (
    <div style={{ marginTop: 16 }}>
      {/* Columns share the card width, so cells scale from phone to desktop */}
      <div
        className="grid w-full"
        style={{
          gridTemplateRows: "repeat(7, auto)",
          gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`,
          gridAutoFlow: "column",
          gap: 3,
        }}
        role="img"
        aria-label={caption}
      >
        {days.map((d) => (
          <div
            key={d.date}
            title={cellTitle(d)}
            className="aspect-square rounded-[2px]"
            style={{ backgroundColor: cellFill(d) }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5" style={{ marginTop: 8 }}>
        <p className="font-outfit font-medium opacity-90" style={{ fontSize: 12, letterSpacing: "-0.04em" }}>
          {caption}
        </p>
        {shown.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
            {shown.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5 font-outfit opacity-90" style={{ fontSize: 12 }}>
                <span className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: s.color }} aria-hidden />
                {s.label()}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

type PowFeed = {
  days: Array<{
    day: string; // YYYY-MM-DD
    events: Array<{
      occurredAt: string;
      repo: string;
      type: string;
      url: string;
    }>;
  }>;
  eventLimit: number;
  eventCount: number;
  calendarId: string | null;
};

function typeLabel(type: string) {
  switch (type) {
    case "commit":
      return "commit";
    case "pull_request_opened":
      return "pr opened";
    case "pull_request_merged":
      return "pr merged";
    case "pull_request_closed":
      return "pr closed";
    case "workflow_run":
      return "ci";
    case "release":
      return "release";
    default:
      return type;
  }
}

export default function ProofOfWorkSection({ activity }: { activity: ActivityDay[] }) {
  const [feed, setFeed] = useState<PowFeed | null>(null);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/pow/feed", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as PowFeed;
        if (!cancelled) setFeed(json);
      } catch {
        // ignore
      }
    };
    poll();
    const id = setInterval(poll, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <section className="w-full max-w-[562px]" style={{ marginTop: SECTION_GAP }}>
      <div
        className="w-full rounded-[10px] bg-[#323232] px-5 py-4 text-background"
        style={{ borderRadius: 10 }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p
              className="font-outfit font-medium"
              style={{ fontSize: "clamp(26px, 7.5vw, 34px)", letterSpacing: "-0.08em" }}
            >
              {t("pow.title")}
            </p>
            <p
              className="font-outfit font-medium opacity-90"
              style={{ marginTop: 6, fontSize: 14, letterSpacing: "-0.04em" }}
            >
              {t("pow.summary")
                .replace("{limit}", String(feed?.eventLimit ?? 4))
                .replace("{count}", String(feed?.eventCount ?? 0))}
            </p>
          </div>

          <Link
            href={t("pow.calendarUrl")}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-[10px] px-3 py-2 font-outfit font-medium no-underline transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-background focus-visible:ring-offset-2 focus-visible:ring-offset-[#323232]"
            style={{
              fontSize: 14,
              letterSpacing: "-0.04em",
              backgroundColor: "color-mix(in oklab, var(--background) 18%, transparent)",
              color: "var(--background)",
            }}
          >
            {t("pow.openCalendar")}
          </Link>
        </div>

        {activity.length > 0 && <ActivityStrip days={activity} />}

        <div
          className="mt-4 grid gap-3"
          style={{ gridTemplateColumns: "minmax(0, 1fr)", marginTop: 16 }}
        >
          {!feed || feed.days.length === 0 ? (
            <div
              className="rounded-[10px] px-4 py-3"
              style={{
                backgroundColor:
                  "color-mix(in oklab, var(--background) 10%, transparent)",
              }}
            >
              <p
                className="font-outfit font-medium opacity-90"
                style={{ fontSize: 14, letterSpacing: "-0.04em" }}
              >
                {t("pow.empty")}
              </p>
            </div>
          ) : (
            <div
              className="rounded-[10px] px-4 py-3"
              style={{
                backgroundColor:
                  "color-mix(in oklab, var(--background) 10%, transparent)",
              }}
            >
              <div className="flex max-h-[220px] flex-col gap-3 overflow-auto pr-1">
                {feed.days.map((d) => (
                  <div key={d.day}>
                    <p
                      className="font-outfit font-medium opacity-90"
                      style={{
                        fontSize: 12,
                        letterSpacing: "-0.04em",
                        marginBottom: 6,
                      }}
                    >
                      {d.day}
                    </p>
                    <ul className="m-0 list-none p-0">
                      {d.events.map((e) => (
                        <li key={`${e.occurredAt}-${e.url}`} className="py-1">
                          <a
                            href={e.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-w-0 no-underline transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-background focus-visible:ring-offset-2 focus-visible:ring-offset-[#323232]"
                            style={{ color: "var(--background)" }}
                          >
                            <span
                              className="shrink-0 font-outfit font-medium"
                              style={{ fontSize: 14, letterSpacing: "-0.04em" }}
                            >
                              {typeLabel(e.type)}
                            </span>
                            <span
                              className="min-w-0 truncate font-outfit font-medium opacity-90"
                              style={{
                                marginLeft: 10,
                                fontSize: 14,
                                letterSpacing: "-0.04em",
                              }}
                            >
                              {e.repo}
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

