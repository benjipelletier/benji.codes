import { NextRequest, NextResponse } from "next/server";
import { AgentError, agentGate } from "../../../agent";
import { BookError, writeAnnotations } from "../../../books";
import { body } from "../../../params";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST { id, annotations: [{ chunkIndex, quote, word?, tier: must|nice, kind,
 * pinyin?, gloss, note, keep }], replace? }: the highlights and their cards
 * (books.ts). Those for a chunk replace that chunk's; `failed` has those not
 * taken, and why. Same token as agent/lists.
 */
export async function POST(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  try {
    return NextResponse.json(await writeAnnotations(g.sql, g.owner, (await body<Record<string, unknown>>(req)) ?? {}));
  } catch (e) {
    if (e instanceof AgentError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof BookError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}
