import { NextRequest, NextResponse } from "next/server";
import { AgentError, agentGate } from "../../../agent";
import { BookError, writePrep } from "../../../books";
import { loadDict } from "../../../dictfile";
import { body } from "../../../params";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST { id, model?, words: [{ word, tier: must|nice|skip, note, keep }],
 * names, questions: [{ zh, en }] }: a chapter made ready (books.ts). A part
 * left out stays as it was. The first 30 must-words are filed as the list
 * Muse/<book>/预习/<chapter>; `list.skipped` has those neither the corpus nor
 * the dictionary knows. Same token as agent/lists.
 */
export async function POST(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  try {
    return NextResponse.json(await writePrep(g.sql, g.owner, loadDict(), (await body<Record<string, unknown>>(req)) ?? {}));
  } catch (e) {
    if (e instanceof AgentError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof BookError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}
