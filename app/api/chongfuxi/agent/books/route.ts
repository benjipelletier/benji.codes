import { NextRequest, NextResponse } from "next/server";
import { AgentError, agentGate } from "../../agent";
import { BookError, chapterMaterial, listBooks, writeChapter } from "../../books";
import { loadDict } from "../../dictfile";
import { FetchError } from "../../fetchtext";
import { body } from "../../params";

export const dynamic = "force-dynamic";
// A chapter split into words and measured against the deck.
export const maxDuration = 60;

/**
 * Book chapters, for the owner's agent (Muse) to bring in and get ready to
 * read (books.ts). Same token as agent/lists.
 *
 * GET: every chapter, by book, with its share known, whether it is prepped
 *   and annotated, which versions it has, and how far each is read.
 * GET ?id=: the material: a brief, the chunks, the words not known (count,
 *   chunks, pinyin, gloss), trouble words, likely names, the measured shares.
 * POST { title, chapterTitle, text | sourceUrl, author?, index?, replace? }:
 *   a chapter of the book `title`. With no text the server fetches the link
 *   and drops the site's own lines; check the answer's `chars`. The same
 *   chapter with another text needs replace: true, and starts it over.
 * Then agent/books/prep, agent/books/annotations and agent/books/levels.
 */
export async function GET(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const id = Number(req.nextUrl.searchParams.get("id"));
  try {
    if (id) return NextResponse.json(await chapterMaterial(g.sql, g.owner, loadDict(), id));
    return NextResponse.json({ chapters: await listBooks(g.sql, g.owner) });
  } catch (e) {
    if (e instanceof BookError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}

export async function POST(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  try {
    return NextResponse.json(await writeChapter(g.sql, g.owner, loadDict(), (await body<Record<string, unknown>>(req)) ?? {}));
  } catch (e) {
    if (e instanceof AgentError || e instanceof BookError || e instanceof FetchError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
