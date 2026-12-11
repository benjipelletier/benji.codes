import { NextRequest, NextResponse } from "next/server";
import type { CatalogStatus } from "@chongfuxi/lib/api";
import { AgentError, agentGate } from "../../agent";
import { catalogMaterial, removeCatalog, writeCatalog } from "../../catalog";
import { loadDict } from "../../dictfile";
import { body } from "../../params";

export const dynamic = "force-dynamic";
// A sample given as a link is fetched as it is handed in.
export const maxDuration = 300;

const STATUSES = ["new", "want", "hidden", "done"];

/**
 * The catalogue, filled by the owner's agent (Muse). Same token as agent/lists.
 *
 * GET (?status=want): { brief, bands, kinds, count, max, items }, each levelled now.
 * POST { items: [{ url, source, kind, title, sample: { label, text | url }, … }] }:
 *   add or replace, levelled from the sample; { done: [url] }: brought into Watch.
 *   Answers { written, failed, done }.
 * DELETE { urls }: take items out.
 */
export async function GET(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const status = req.nextUrl.searchParams.get("status");
  return NextResponse.json(
    await catalogMaterial(g.sql, g.owner, loadDict(), status && STATUSES.includes(status) ? (status as CatalogStatus) : undefined),
  );
}

export async function POST(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const input = await body<Record<string, unknown>>(req);
  try {
    return NextResponse.json(await writeCatalog(g.sql, g.owner, loadDict(), input ?? {}));
  } catch (e) {
    if (e instanceof AgentError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

export async function DELETE(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const input = (await body<Record<string, unknown>>(req)) ?? {};
  const url = req.nextUrl.searchParams.get("url");
  try {
    return NextResponse.json(await removeCatalog(g.sql, g.owner, url ? { url } : input));
  } catch (e) {
    if (e instanceof AgentError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
