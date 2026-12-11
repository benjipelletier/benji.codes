import { NextRequest, NextResponse } from "next/server";
import { AgentError } from "../agent";
import { catalogDetail, listCatalog, markCatalog } from "../catalog";
import { loadDict } from "../dictfile";
import { ownerOnly } from "../guard";
import { bad, body } from "../params";

export const dynamic = "force-dynamic";

/**
 * The catalogue Muse fills (catalog.ts). Owner only: the titles and summaries
 * are other people's. GET: every item levelled now; ?id= one with its summary
 * and new words. POST { id, status: "want" | "hidden" | "new" }: the owner's mark.
 */
export async function GET(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (id) {
    const item = await catalogDetail(gate.sql, gate.owner, loadDict(), id);
    return item ? NextResponse.json({ item }) : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ items: await listCatalog(gate.sql, gate.owner, loadDict()) });
}

export async function POST(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const b = await body<{ id?: number; status?: unknown }>(req);
  if (!b || !Number.isInteger(b.id)) return bad("id is required");
  try {
    const ok = await markCatalog(gate.sql, gate.owner, b.id!, b.status);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
  } catch (e) {
    if (e instanceof AgentError) return bad(e.message);
    throw e;
  }
}
