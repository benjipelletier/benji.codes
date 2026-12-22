import { NextRequest } from "next/server";
import { ensureSchema, getDb, hasDb } from "../db";
import { nyDate } from "../day";

// The day's real score distribution: totals[k] is how many players scored
// 5*k points (0 to 700). The page switches from its estimate to this once at
// least 30 people have played.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!hasDb()) return Response.json({ n: 0 }); // not collecting yet; the page keeps its estimate
  const date = req.nextUrl.searchParams.get("date") || nyDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Response.json({ n: 0 }, { status: 400 });
  await ensureSchema();
  const sql = getDb();
  const rows = (await sql`select total / 5 as k, count(*)::int as c from hanzillion_plays where day = ${date} group by 1`) as { k: number; c: number }[];
  const month = (await sql`select count(*)::int as c from hanzillion_plays
    where day >= date_trunc('month', ${date}::date) and day <= ${date}::date`) as { c: number }[];
  const totals = new Array(141).fill(0);
  let n = 0;
  for (const r of rows) { totals[Math.min(140, Number(r.k))] += r.c; n += r.c; }
  return Response.json({ date, n, month: month[0]?.c ?? 0, totals }, { headers: { "cache-control": "public, s-maxage=60" } });
}
