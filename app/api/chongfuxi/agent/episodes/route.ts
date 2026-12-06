import { NextRequest, NextResponse } from "next/server";
import { AgentError, agentGate } from "../../agent";
import { loadDict } from "../../dictfile";
import { deleteEpisode, EpisodeError, episodeMaterial, listEpisodes, setEpisodeVideo, writeEpisode } from "../../episodes";
import { body } from "../../params";

export const dynamic = "force-dynamic";
// An episode's lines split into words and measured against the deck.
export const maxDuration = 60;

/**
 * Episodes of dramas, for the owner's agent (Muse) to bring in and prep
 * (episodes.ts). Same token as agent/lists.
 *
 * GET: every episode, with whether it is prepped. GET ?id=: the material to
 *   prep it from: brief, lines (i, at, zh) and the words not known (count,
 *   pinyin, gloss, the lines they are said in).
 * POST { show, episode, subtitles, english?, title?, source?, video? }: the episode's
 *   Chinese subtitles (SRT best; WebVTT, ASS, or a line each), and English
 *   ones of the same release to pair with them by time (a bilingual file
 *   needs none); the same show and episode again replaces them. `video` is the
 *   episode on YouTube (else the source, when it is a YouTube link), played in
 *   the app with the script following it. Answers with the material,
 *   `english` saying how many lines got a translation.
 * POST { id, video } or { id, offset }: an episode's YouTube video, or video
 *   time minus subtitle time in ms when they are timed differently.
 * DELETE ?id= (or a body { id } or { show, episode }; ?dry=1 or { dry: true }
 *   only counts): the episode and everything kept about it (subtitles, prep,
 *   line notes, blurbs, video, offset, practice, progress, chapters,
 *   retellings, words prepped, lines previewed, its milestone), in one
 *   transaction. Words it added to the deck stay. Answers with the rows
 *   removed per table.
 */
export async function GET(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const id = Number(req.nextUrl.searchParams.get("id"));
  try {
    if (id) return NextResponse.json(await episodeMaterial(g.sql, g.owner, loadDict(), id));
    return NextResponse.json({ episodes: await listEpisodes(g.sql, g.owner, loadDict()) });
  } catch (e) {
    if (e instanceof EpisodeError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}

export async function POST(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const input = (await body<Record<string, unknown>>(req)) ?? {};
  try {
    if (typeof input.id === "number" && input.subtitles === undefined) return NextResponse.json(await setEpisodeVideo(g.sql, g.owner, input));
    return NextResponse.json(await writeEpisode(g.sql, g.owner, loadDict(), input));
  } catch (e) {
    if (e instanceof AgentError || e instanceof EpisodeError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

export async function DELETE(req: NextRequest) {
  const g = agentGate(req);
  if ("refused" in g) return g.refused;
  const q = req.nextUrl.searchParams;
  const input = { ...((await body<Record<string, unknown>>(req)) ?? {}) };
  if (q.get("id")) input.id = q.get("id");
  if (q.get("show")) input.show = q.get("show");
  if (q.get("episode")) input.episode = q.get("episode");
  if (q.get("dry")) input.dry = q.get("dry");
  try {
    return NextResponse.json(await deleteEpisode(g.sql, g.owner, input));
  } catch (e) {
    if (e instanceof EpisodeError) return NextResponse.json({ error: e.message }, { status: e.message.startsWith("Give") ? 400 : 404 });
    throw e;
  }
}
