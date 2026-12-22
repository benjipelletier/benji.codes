import { NextRequest } from "next/server";
import { ensureSchema, getDb, hasDb } from "../db";
import { loadDay, nyDate, tierMaps, POINTS } from "../day";

// One finished dig. The server re-scores every answer from the day's file and
// ignores the total the page sends, so a doctored request can't post a score
// the answers don't earn. Tries that aren't on the list are kept as a review
// queue for growing the answer lists.
export const dynamic = "force-dynamic";

const HAN = /^[\u3400-\u9fff]{1,12}$/;

export async function POST(req: NextRequest) {
  if (!hasDb()) return Response.json({ ok: false, reason: "not collecting yet" });
  let body: { date?: unknown; res?: unknown };
  try { body = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  const date = typeof body.date === "string" ? body.date : "";
  // today's dig, or yesterday's for someone who finished just after midnight
  const today = nyDate(), yesterday = nyDate(new Date(Date.now() - 86400_000));
  if (date !== today && date !== yesterday) return Response.json({ ok: false }, { status: 400 });
  const day = loadDay(date);
  if (!day || !Array.isArray(body.res) || body.res.length !== day.rounds.length) return Response.json({ ok: false }, { status: 400 });

  const maps = tierMaps(day);
  const tiers: number[] = [], hits: [number, string, number][] = [], misses: [number, string][] = [];
  body.res.forEach((x: any, q: number) => {
    const a = typeof x?.a === "string" ? x.a : "";
    const t = HAN.test(a) && maps[q].has(a) ? maps[q].get(a)! : -1;
    tiers.push(t);
    if (t >= 0) hits.push([q, a, t]);
    const tries = Array.isArray(x?.tries) ? x.tries.slice(0, 8) : [];
    for (const w of new Set<string>(tries.filter((w: unknown) => typeof w === "string" && HAN.test(w)))) if (!maps[q].has(w)) misses.push([q, w]);
  });
  const total = tiers.reduce((s, t) => s + (t >= 0 ? POINTS[t] : 0), 0);

  await ensureSchema();
  const sql = getDb();
  await sql`insert into hanzillion_plays (day, total, tiers) values (${date}, ${total}, ${tiers})`;
  for (const [q, a, t] of hits)
    await sql`insert into hanzillion_answers (day, q, answer, tier, n) values (${date}, ${q}, ${a}, ${t}, 1)
      on conflict (day, q, answer) do update set n = hanzillion_answers.n + 1`;
  for (const [q, w] of misses)
    await sql`insert into hanzillion_misses (day, q, answer, n) values (${date}, ${q}, ${w}, 1)
      on conflict (day, q, answer) do update set n = hanzillion_misses.n + 1`;
  return Response.json({ ok: true, total });
}
