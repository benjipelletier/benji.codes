import { NextRequest, NextResponse } from "next/server";
import { activityOf, recordActivity } from "../activity";
import { ownerOnly } from "../guard";
import { body } from "../params";

export const dynamic = "force-dynamic";

/** ?days=&screen=&word=: what the owner did, newest first, with counts (activity.ts). Owner only: their sentences stand in it. */
export async function GET(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const q = req.nextUrl.searchParams;
  return NextResponse.json(await activityOf(gate.sql, gate.owner, { days: Number(q.get("days")) || 7, screen: q.get("screen"), word: q.get("word") }));
}

/** { events: [...] }: a batch of things done in the app (lib/activity.ts sends them). Owner only. */
export async function POST(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const input = (await body<{ events?: unknown }>(req)) ?? {};
  return NextResponse.json(await recordActivity(gate.sql, gate.owner, input.events));
}
