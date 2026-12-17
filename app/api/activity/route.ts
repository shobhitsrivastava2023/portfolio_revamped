import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdmin } from "../../lib/drawer/auth";
import { deleteLog, expandDays, listRecentLogs, logActivity, LOG_KINDS, type LogKind } from "../../lib/activity";

const unauthorized = () => NextResponse.json({ error: "Not logged in" }, { status: 401 });

/** Admin: the latest logged days. */
export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  try {
    return NextResponse.json({ logs: await listRecentLogs() });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

type LogBody = {
  entries?: { kind?: string; note?: string }[];
  from?: string;
  to?: string;
  weekdaysOnly?: boolean;
};

/** Admin: log what I did on a day, or on every day of a range. */
export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as LogBody;

  const entries = (body.entries ?? []).filter((e): e is { kind: LogKind; note?: string } =>
    LOG_KINDS.includes(e.kind as LogKind)
  );
  if (entries.length === 0) return NextResponse.json({ error: "Pick at least one thing you did." }, { status: 400 });
  if (!body.from) return NextResponse.json({ error: "Pick a day." }, { status: 400 });

  const range = expandDays(body.from, body.to || body.from, Boolean(body.weekdaysOnly));
  if ("error" in range) return NextResponse.json({ error: range.error }, { status: 400 });

  try {
    for (const e of entries) await logActivity(e.kind, e.note ?? "", range.days);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
  revalidatePath("/");
  return NextResponse.json({ days: range.days.length, logs: await listRecentLogs() });
}

/** Admin: remove one logged entry (?id=). */
export async function DELETE(request: NextRequest) {
  if (!(await isAdmin())) return unauthorized();
  const id = request.nextUrl.searchParams.get("id");
  if (!id || !/^\d+$/.test(id)) return NextResponse.json({ error: "Bad id" }, { status: 400 });
  if (!(await deleteLog(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  revalidatePath("/");
  return NextResponse.json({ ok: true });
}
