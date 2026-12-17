import { neon } from "@neondatabase/serverless";

/** The latest drink, plus when every cup in the last ~36h was logged (the client counts "today" itself, so a cached page doesn't carry yesterday's count). */
export type DrinkStatus = { name: string; since: string; recent: string[] };

function sql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

const MAX_NAME_LENGTH = 40;

/** Log a cup. With no name, it's another cup of the last drink. Returns what was logged, or null when there's nothing to repeat. */
export async function logDrink(name?: string): Promise<string | null> {
  let drink = name?.trim().replace(/\s+/g, " ").slice(0, MAX_NAME_LENGTH);
  if (!drink) {
    const rows = (await sql()`select name from drinks order by created_at desc limit 1;`) as { name: string }[];
    drink = rows[0]?.name;
    if (!drink) return null;
  }
  await sql()`insert into drinks (name) values (${drink});`;
  return drink;
}

export async function getDrinkStatus(): Promise<DrinkStatus | null> {
  const rows = (await sql()`
    select name, created_at::text as at
    from drinks
    where created_at > now() - interval '36 hours'
       or id = (select id from drinks order by created_at desc limit 1)
    order by created_at desc;
  `) as { name: string; at: string }[];
  if (rows.length === 0) return null;
  // Postgres text timestamps ("2026-12-17 09:40:00+00") aren't ISO; normalise so every browser parses them.
  const iso = (s: string) => new Date(s.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")).toISOString();
  return { name: rows[0].name, since: iso(rows[0].at), recent: rows.map((r) => iso(r.at)) };
}
