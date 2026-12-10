import { NextRequest, NextResponse } from "next/server";
import { ownerOnly } from "../guard";
import { bad, body } from "../params";
import { SaidError, recordSaid } from "../saidinstead";

export const dynamic = "force-dynamic";

/**
 * "I said another word" on a Recall card's back: { cardId, said } keeps the
 * pair, so each card names the other on its front; { cardId, said, remove:
 * true } takes it back. Owner only.
 */
export async function POST(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const b = await body<{ cardId?: number; said?: unknown; remove?: unknown }>(req);
  if (!b || !Number.isInteger(b.cardId) || typeof b.said !== "string") return bad("cardId and said are required");
  try {
    const r = await recordSaid(gate.sql, gate.owner, b.cardId!, b.said.slice(0, 40), b.remove === true);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof SaidError) return bad(e.message);
    throw e;
  }
}
