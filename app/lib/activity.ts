import { neon } from "@neondatabase/serverless";
import type { ContributionDay } from "./github";
import { LEETCODE_URL, LEETCODE_USERNAME } from "./leetcode";
import { HOME } from "./home";

/** Things logged by hand with /did. Work kinds cover what private repos hide from GitHub. */
export const LOG_KINDS = ["client", "freelance", "software", "goal"] as const;
export type LogKind = (typeof LOG_KINDS)[number];

/** One day on the homepage activity grid. Every entry is real activity from its source. */
export type ActivityDay = {
  /** YYYY-MM-DD, in HOME's time zone */
  date: string;
  github: number;
  leetcode: number;
  drawer: number;
  /** Notes logged that day with /did, by kind, e.g. { goal: ["gym"], client: ["acme dashboard"] } */
  logs: Record<LogKind, string[]>;
};

const MAX_NOTE_LENGTH = 40;
/** Longest range one /did can backfill, so a typo can't paint a whole year. */
export const MAX_BACKFILL_DAYS = 62;

function sql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

/** Today in HOME's time zone, as YYYY-MM-DD. */
export function todayAtHome(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: HOME.timeZone });
}

/** Log one note of one kind on each of the given days. Returns how many days were logged. */
export async function logActivity(kind: LogKind, note: string, days: string[]): Promise<number> {
  const clean = note.trim().replace(/\s+/g, " ").toLowerCase().slice(0, MAX_NOTE_LENGTH) || kind;
  if (days.length === 0) return 0;
  await sql()`
    insert into activity_logs (kind, note, day)
    select ${kind}, ${clean}, d::date from unnest(${days}::text[]) as d;
  `;
  return days.length;
}

/** Accepted LeetCode submissions per day (UTC days, as LeetCode reports them). */
async function leetCodeDays(): Promise<Map<string, number>> {
  try {
    const res = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "content-type": "application/json", referer: LEETCODE_URL },
      body: JSON.stringify({
        query: "query($u: String!) { matchedUser(username: $u) { userCalendar { submissionCalendar } } }",
        variables: { u: LEETCODE_USERNAME },
      }),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return new Map();
    const json = (await res.json()) as {
      data?: { matchedUser: { userCalendar: { submissionCalendar: string } | null } | null };
    };
    const raw = json.data?.matchedUser?.userCalendar?.submissionCalendar;
    if (!raw) return new Map();
    // {"1733097600": 3, ...}: unix seconds at the start of each UTC day.
    const calendar = JSON.parse(raw) as Record<string, number>;
    return new Map(
      Object.entries(calendar).map(([ts, n]) => [new Date(Number(ts) * 1000).toISOString().slice(0, 10), n])
    );
  } catch {
    return new Map();
  }
}

/** Public drawer posts per day. Empty if the database is unreachable. */
async function drawerDays(since: string): Promise<Map<string, number>> {
  try {
    const rows = (await sql()`
      select (created_at at time zone ${HOME.timeZone})::date::text as day, count(*)::int as n
      from drawer_items
      where visibility = 'public' and created_at >= ${since}::date - interval '1 day'
      group by 1;
    `) as { day: string; n: number }[];
    return new Map(rows.map((r) => [r.day, r.n]));
  } catch {
    return new Map();
  }
}

const emptyLogs = (): Record<LogKind, string[]> => ({ client: [], freelance: [], software: [], goal: [] });

/** Hand-logged activity per day. Empty if the table doesn't exist yet. */
async function loggedDays(since: string): Promise<Map<string, Record<LogKind, string[]>>> {
  try {
    const rows = (await sql()`
      select day::text as day, kind, note
      from activity_logs
      where day >= ${since}::date
      order by created_at;
    `) as { day: string; kind: LogKind; note: string }[];
    const days = new Map<string, Record<LogKind, string[]>>();
    for (const r of rows) {
      const logs = days.get(r.day) ?? emptyLogs();
      if (LOG_KINDS.includes(r.kind) && !logs[r.kind].includes(r.note)) logs[r.kind].push(r.note);
      days.set(r.day, logs);
    }
    return days;
  } catch {
    return new Map();
  }
}

/** The last `weeks` weeks, Sunday-aligned so columns are calendar weeks, ending today in HOME's time zone. */
function dateRange(weeks: number): string[] {
  const today = todayAtHome();
  const end = new Date(`${today}T00:00:00Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay() - (weeks - 1) * 7);
  const dates: string[] = [];
  for (const d = start; d <= end; d.setUTCDate(d.getUTCDate() + 1)) dates.push(d.toISOString().slice(0, 10));
  return dates;
}

/** GitHub, LeetCode, drawer posts and hand-logged work and goals, merged day by day. */
export async function getActivity(github: ContributionDay[], weeks = 26): Promise<ActivityDay[]> {
  const dates = dateRange(weeks);
  const since = dates[0];
  const [leetcode, drawer, logged] = await Promise.all([leetCodeDays(), drawerDays(since), loggedDays(since)]);
  const gh = new Map(github.map((d) => [d.date, d.count]));
  return dates.map((date) => ({
    date,
    github: gh.get(date) ?? 0,
    leetcode: leetcode.get(date) ?? 0,
    drawer: drawer.get(date) ?? 0,
    logs: logged.get(date) ?? emptyLogs(),
  }));
}

const KIND_ALIASES: Record<string, LogKind> = {
  client: "client",
  work: "client",
  freelance: "freelance",
  gig: "freelance",
  software: "software",
  build: "software",
  goal: "goal",
};

const shiftDay = (day: string, by: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};

function parseDay(token: string, today: string): string | null {
  if (token === "today") return today;
  if (token === "yesterday") return shiftDay(today, -1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(token)) return null;
  return Number.isNaN(Date.parse(`${token}T00:00:00Z`)) ? null : token;
}

/** Every day from `from` to `to` (inclusive), checked against the backfill rules. */
export function expandDays(
  from: string,
  to: string,
  weekdaysOnly: boolean,
  today = todayAtHome()
): { days: string[] } | { error: string } {
  if (!parseDay(from, today) || !parseDay(to, today)) return { error: "Dates look like 2026-11-01." };
  if (from > to) return { error: "That range ends before it starts." };
  if (to > today) return { error: "That's in the future: log it once it's done." };
  let days: string[] = [];
  for (let d = from; d <= to && days.length <= 400; d = shiftDay(d, 1)) days.push(d);
  if (weekdaysOnly) days = days.filter((d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()));
  if (days.length === 0) return { error: "No days left in that range." };
  if (days.length > MAX_BACKFILL_DAYS) return { error: `That's ${days.length} days; log at most ${MAX_BACKFILL_DAYS} at a time.` };
  return { days };
}

export type ParsedDid = { kind: LogKind; note: string; days: string[] } | { error: string };

/**
 * Read the text after /did:
 *   gym                                   → goal "gym", today
 *   client acme dashboard yesterday       → client work, yesterday
 *   freelance logo site 2026-11-03        → one past day
 *   client acme 2026-11-01..2026-11-20 weekdays → each weekday in the range
 */
export function parseDid(args: string, today = todayAtHome()): ParsedDid {
  const tokens = args.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { error: "What did you do? Try /did gym or /did client acme dashboard." };

  let weekdaysOnly = false;
  if (tokens.at(-1)?.toLowerCase() === "weekdays") {
    weekdaysOnly = true;
    tokens.pop();
  }

  let from = today;
  let to = today;
  const last = tokens.at(-1)?.toLowerCase() ?? "";
  const range = last.match(/^(\S+)\.\.(\S+)$/);
  if (range) {
    const a = parseDay(range[1], today);
    const b = parseDay(range[2], today);
    if (!a || !b) return { error: "Dates look like 2026-11-01..2026-11-20." };
    [from, to] = [a, b];
    tokens.pop();
  } else {
    const day = parseDay(last, today);
    if (day) {
      from = to = day;
      tokens.pop();
    }
  }
  const expanded = expandDays(from, to, weekdaysOnly, today);
  if ("error" in expanded) return expanded;
  const { days } = expanded;

  const kind = KIND_ALIASES[tokens[0]?.toLowerCase() ?? ""];
  if (kind) tokens.shift();
  const note = tokens.join(" ");
  if (!kind && !note) return { error: "What did you do? Try /did gym." };
  return { kind: kind ?? "goal", note: note || (kind ?? "goal"), days };
}

export type ActivityLog = { id: string; kind: LogKind; note: string; day: string };

/** Latest hand-logged entries, newest day first, for the admin. */
export async function listRecentLogs(limit = 30): Promise<ActivityLog[]> {
  const rows = (await sql()`
    select id::text, kind, note, day::text
    from activity_logs
    order by day desc, created_at desc
    limit ${limit};
  `) as ActivityLog[];
  return rows;
}

export async function deleteLog(id: string): Promise<boolean> {
  const rows = (await sql()`delete from activity_logs where id = ${id}::bigint returning id;`) as unknown[];
  return rows.length > 0;
}
