import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { loadDict } from "../dictfile";
import { EpisodeError, addEpisodeLine, deleteEpisode, answerEpisodeCard, chapterStep, gradeEpisodeAnswer, heardIn, learnEpisodeWord, lineWords, listEpisodes, openEpisode, previewLine, setEpisodeVideo } from "../episodes";
import { ownerOnly, ownersLog } from "../guard";
import { bad, body, dayFrom } from "../params";
import { CLIP_MODES, clipFeed } from "../clipfeed";
import type { ClipMode } from "@chongfuxi/lib/api";
import { ReadingError } from "../reading";

export const dynamic = "force-dynamic";
// An episode measured against the deck, and a model call to grade an answer.
export const maxDuration = 120;

/** The episodes (names and figures: readable by anyone); with ?id=, one opened for study, and with &line=, that line's words in the corpus (owner only: the subtitles aren't ours to serve). */
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  // ?heard=<word>: the lines it is said in across the episodes, for a card being reviewed (owner only).
  const heard = req.nextUrl.searchParams.get("heard");
  if (heard) {
    const gate = await ownerOnly();
    if ("refused" in gate) return gate.refused;
    return NextResponse.json({ heard: await heardIn(gate.sql, gate.owner, heard.slice(0, 12)) });
  }
  // ?feed=due|recent|trouble|learnt|episode[&id=]&day=&cutoff=: clips to scroll through (owner only).
  const feed = req.nextUrl.searchParams.get("feed");
  if (feed) {
    if (!CLIP_MODES.includes(feed as ClipMode)) return bad(`feed is one of ${CLIP_MODES.join(", ")}`);
    const day = dayFrom(req);
    if (!day) return bad("day and cutoff are required");
    const gate = await ownerOnly();
    if ("refused" in gate) return gate.refused;
    try {
      return NextResponse.json(await clipFeed(gate.sql, gate.owner, feed as ClipMode, day, id || undefined));
    } catch (e) {
      if (e instanceof EpisodeError) return bad(e.message, 404);
      throw e;
    }
  }
  if (!id) {
    const gate = ownersLog();
    if ("refused" in gate) return gate.refused;
    return NextResponse.json({ episodes: await listEpisodes(gate.sql, gate.owner, loadDict()) });
  }
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const line = req.nextUrl.searchParams.get("line");
  try {
    // A line's words as they live in the corpus.
    if (line !== null) return NextResponse.json({ words: await lineWords(gate.sql, gate.owner, loadDict(), id, Number(line)) });
    return NextResponse.json({ episode: await openEpisode(gate.sql, gate.owner, loadDict(), id) });
  } catch (e) {
    if (e instanceof EpisodeError) return bad(e.message, 404);
    throw e;
  }
}

/**
 * { id, q, answer }: an answer to one of the episode's questions, graded;
 * { id, card, result }: a practice line answered; { id, learnt, keep, day }:
 * a word learnt in Practice, to the deck (keep) or for the show only;
 * { id, video } or { id, offset }: its YouTube video, or how the subtitles'
 * clock sits against it; { id, chapter, done } or { id, chapter, answer }:
 * a chapter of the chapter-by-chapter round done, or retold; { id, delete:
 * true }: the episode and everything kept about it gone (deleteEpisode).
 * Owner only.
 */
export async function POST(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const input = (await body<Record<string, unknown>>(req)) ?? {};
  if (typeof input.id === "number" && input.delete === true) {
    try {
      return NextResponse.json(await deleteEpisode(gate.sql, gate.owner, { id: input.id }));
    } catch (e) {
      if (e instanceof EpisodeError) return bad(e.message, 404);
      throw e;
    }
  }
  if (typeof input.id === "number" && (typeof input.video === "string" || typeof input.offset === "number")) {
    try {
      return NextResponse.json(await setEpisodeVideo(gate.sql, gate.owner, input));
    } catch (e) {
      if (e instanceof EpisodeError) return bad(e.message, 422);
      throw e;
    }
  }
  // A line added to the owner's sentences, tagged with the show and episode (Before you watch).
  if (typeof input.id === "number" && typeof input.addLine === "number") {
    try {
      return NextResponse.json(await addEpisodeLine(gate.sql, gate.owner, loadDict(), input));
    } catch (e) {
      if (e instanceof EpisodeError) return bad(e.message, 422);
      throw e;
    }
  }
  // A hard line looked over before watching (Preview).
  if (typeof input.id === "number" && typeof input.previewed === "number") {
    try {
      return NextResponse.json(await previewLine(gate.sql, gate.owner, input));
    } catch (e) {
      if (e instanceof EpisodeError) return bad(e.message, 422);
      throw e;
    }
  }
  if (typeof input.id === "number" && typeof input.chapter === "number") {
    try {
      return NextResponse.json(await chapterStep(gate.sql, gate.owner, input));
    } catch (e) {
      if (e instanceof EpisodeError || e instanceof ReadingError) return bad(e.message, 422);
      if (e instanceof Anthropic.APIError) return bad(`The model call failed (${e.status ?? "no status"}): ${e.message}`, 502);
      throw e;
    }
  }
  if (typeof input.id === "number" && typeof input.learnt === "string") {
    try {
      return NextResponse.json(await learnEpisodeWord(gate.sql, gate.owner, loadDict(), input));
    } catch (e) {
      if (e instanceof EpisodeError) return bad(e.message, 422);
      throw e;
    }
  }
  if (typeof input.id === "number" && typeof input.card === "number") {
    try {
      return NextResponse.json(await answerEpisodeCard(gate.sql, gate.owner, input.id, input.card, input.result));
    } catch (e) {
      if (e instanceof EpisodeError) return bad(e.message, 422);
      throw e;
    }
  }
  if (typeof input.id !== "number" || typeof input.q !== "number" || typeof input.answer !== "string") return bad("give { id, q, answer }");
  try {
    return NextResponse.json({ retell: await gradeEpisodeAnswer(gate.sql, gate.owner, input.id, input.q, input.answer) });
  } catch (e) {
    if (e instanceof ReadingError || e instanceof EpisodeError) return bad(e.message, 422);
    if (e instanceof Anthropic.APIError) return bad(`The model call failed (${e.status ?? "no status"}): ${e.message}`, 502);
    throw e;
  }
}
