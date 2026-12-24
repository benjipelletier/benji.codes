import { NextRequest, NextResponse } from "next/server";
import { activityOf } from "../../activity";
import { agentGate } from "../../agent";

export const dynamic = "force-dynamic";

/** GET ?days=&screen=&word=&limit=: what the owner did in the app, for the owner's agent to read back (activity.ts). Same token as agent/lists. */
export async function GET(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const q = req.nextUrl.searchParams;
  return NextResponse.json(
    await activityOf(g.sql, g.owner, { days: Number(q.get("days")) || 7, screen: q.get("screen"), word: q.get("word"), limit: Number(q.get("limit")) || 200 }),
  );
}
