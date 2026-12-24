import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { AgentError } from "../agent";
import { rewriteStep } from "../bookrewrite";
import { BookError, actOnWord, deleteChapter, gradeChapterAnswer, listBooks, openChapter, savePrefs, saveProgress, writeChapter } from "../books";
import { loadDict } from "../dictfile";
import { FetchError } from "../fetchtext";
import { ownerOnly, ownersLog } from "../guard";
import { bad, body } from "../params";
import { ReadingError } from "../reading";

export const dynamic = "force-dynamic";
// A chapter split into words and measured, and a model call to write an easy version or grade an answer.
export const maxDuration = 300;

/** The books, a row a chapter (names and figures: readable by anyone); with ?id=, one opened to read (owner only: the text isn't ours to serve). */
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) {
    const gate = ownersLog();
    if ("refused" in gate) return gate.refused;
    return NextResponse.json({ chapters: await listBooks(gate.sql, gate.owner) });
  }
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  try {
    return NextResponse.json({ chapter: await openChapter(gate.sql, gate.owner, loadDict(), id) });
  } catch (e) {
    if (e instanceof BookError) return bad(e.message, 404);
    throw e;
  }
}

/**
 * { title, chapterTitle, text | sourceUrl, author?, replace? }: a chapter
 * brought in. With { id }: { level, chunk, read, done?, again? } how far it
 * is read at a level; { prefs: { level?, mode?, repeats? } }; { word, action }
 * what to do with a word; { write: level, from? | step? } one try at writing
 * the easy version (bookrewrite.ts); { q, answer } a retelling, graded;
 * { delete: true }. Owner only.
 */
export async function POST(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const { sql, owner } = gate;
  const input = (await body<Record<string, unknown>>(req)) ?? {};
  try {
    if (typeof input.id !== "number") return NextResponse.json(await writeChapter(sql, owner, loadDict(), input));
    if (input.delete === true) return NextResponse.json(await deleteChapter(sql, owner, input.id));
    if (input.write !== undefined) return NextResponse.json(await rewriteStep(sql, owner, loadDict(), input));
    if (input.prefs && typeof input.prefs === "object") return NextResponse.json(await savePrefs(sql, owner, { ...(input.prefs as object), id: input.id }));
    if (typeof input.word === "string") return NextResponse.json(await actOnWord(sql, owner, loadDict(), input));
    if (typeof input.q === "number" && typeof input.answer === "string") return NextResponse.json({ retell: await gradeChapterAnswer(sql, owner, input.id, input.q, input.answer) });
    if (typeof input.level === "number") return NextResponse.json(await saveProgress(sql, owner, input));
    return bad("Nothing to do.");
  } catch (e) {
    if (e instanceof BookError || e instanceof AgentError || e instanceof FetchError || e instanceof ReadingError) return bad(e.message, 422);
    if (e instanceof Anthropic.APIError) return bad(`The model call failed (${e.status ?? "no status"}): ${e.message}`, 502);
    throw e;
  }
}
