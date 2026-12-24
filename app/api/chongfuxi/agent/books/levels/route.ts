import { NextRequest, NextResponse } from "next/server";
import { AgentError, agentGate } from "../../../agent";
import { BookError, writeLevels } from "../../../books";
import { loadDict } from "../../../dictfile";
import { body } from "../../../params";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST { id, model?, chunks: [{ index, level1 }], again? }: the easy version,
 * chunk for chunk (books.ts). Each post is measured against the deck and
 * kept if it is nearer the band than what was there; the answer has the
 * share known, whether it fits, what was too hard, and whether to try again
 * (three tries, the nearest stands). Same token as agent/lists.
 */
export async function POST(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  try {
    return NextResponse.json(await writeLevels(g.sql, g.owner, loadDict(), (await body<Record<string, unknown>>(req)) ?? {}));
  } catch (e) {
    if (e instanceof AgentError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof BookError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}
