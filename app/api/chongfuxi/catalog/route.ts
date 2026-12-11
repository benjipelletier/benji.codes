import { NextRequest, NextResponse } from "next/server";
import type { CatalogBand, CatalogQuery, CatalogSort, CatalogStatus, ExploreQuery } from "@chongfuxi/lib/api";
import { AgentError } from "../agent";
import { CATALOG_BANDS, LEVEL_AT_ONCE, addLink, catalogDetail, crawlCatalog, exploreJj, levelItems, listCatalog, markCatalog, searchJj } from "../catalog";
import { loadDict } from "../dictfile";
import { ownerOnly } from "../guard";
import { bad, body } from "../params";

export const dynamic = "force-dynamic";
// Levelling fetches from 晋江 (two or three pages a novel, spaced out); a crawl run by hand more.
export const maxDuration = 300;

const SORTS: CatalogSort[] = ["easy", "popular", "new"];
const STATUSES: Array<CatalogStatus | "open"> = ["open", "new", "want", "hidden", "done"];

/**
 * The catalogue (catalog.ts). Owner only: titles, blurbs and covers are other
 * people's.
 *
 * GET ?q&band&source&status&sort&offset: a page, its items levelled now;
 *   ?id= one with its blurb, names and new words.
 * POST { id, status: "want" | "hidden" | "new" }: the owner's mark.
 *      { level: [ids] }: level up to LEVEL_AT_ONCE items not levelled yet (scrolled to).
 *      { search: "q" }: 晋江's title search, its results put in the index.
 *      { crawl: true }: a short crawl now (what the nightly one does, smaller).
 *      { add: { url, title? } }: a link added by hand (a page, a PDF, a 晋江 novel), levelled now.
 *      { explore: { xx, sd, lx, isfinish, keywords, sort, page } }: a page of 晋江's
 *        library filtered live, its novels put in the index (ExplorePage).
 */
export async function GET(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const p = req.nextUrl.searchParams;
  const id = Number(p.get("id"));
  if (id) {
    const item = await catalogDetail(gate.sql, gate.owner, loadDict(), id);
    return item ? NextResponse.json({ item }) : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const band = p.get("band");
  const sort = p.get("sort");
  const status = p.get("status");
  const query: CatalogQuery = {
    q: p.get("q") ?? undefined,
    band: band === "unlevelled" || CATALOG_BANDS.some((b) => b.key === band) ? (band as CatalogBand | "unlevelled") : undefined,
    source: p.get("source") ?? undefined,
    status: STATUSES.includes(status as CatalogStatus) ? (status as CatalogStatus | "open") : undefined,
    sort: SORTS.includes(sort as CatalogSort) ? (sort as CatalogSort) : undefined,
    offset: Number(p.get("offset")) || 0,
  };
  return NextResponse.json(await listCatalog(gate.sql, gate.owner, loadDict(), query));
}

export async function POST(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const b = await body<{ id?: number; status?: unknown; level?: unknown; search?: unknown; crawl?: unknown; explore?: unknown; add?: { url?: unknown; title?: unknown } }>(req);
  if (!b) return bad("give a body");
  try {
    if (Array.isArray(b.level)) {
      const ids = b.level.map(Number).filter((x) => Number.isInteger(x) && x > 0);
      if (!ids.length || ids.length > LEVEL_AT_ONCE) return bad(`level 1 to ${LEVEL_AT_ONCE} items`);
      return NextResponse.json({ items: await levelItems(gate.sql, gate.owner, loadDict(), ids) });
    }
    if (b.add && typeof b.add === "object") return NextResponse.json(await addLink(gate.sql, gate.owner, loadDict(), b.add));
    if (b.explore && typeof b.explore === "object") {
      const e = b.explore as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : undefined);
      const q: ExploreQuery = {
        xx: str(e.xx),
        sd: str(e.sd),
        lx: str(e.lx),
        isfinish: str(e.isfinish),
        keywords: str(e.keywords),
        sort: str(e.sort),
        page: Number(e.page) || 1,
      };
      return NextResponse.json(await exploreJj(gate.sql, gate.owner, loadDict(), q));
    }
    if (typeof b.search === "string") return NextResponse.json(await searchJj(gate.sql, gate.owner, b.search));
    if (b.crawl === true) {
      return NextResponse.json({ report: await crawlCatalog(gate.sql, gate.owner, loadDict(), { pages: 2, level: 20, budget: 120_000 }) });
    }
    if (!Number.isInteger(b.id)) return bad("id is required");
    const ok = await markCatalog(gate.sql, gate.owner, b.id!, b.status);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
  } catch (e) {
    if (e instanceof AgentError) return bad(e.message);
    throw e;
  }
}
