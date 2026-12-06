import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { loadDict } from "../dictfile";
import { ownerOnly, ownersLog } from "../guard";
import { bad, body } from "../params";
import { TopicError, buildTopic, growNode, listTopics, removeTopic, topicTree } from "../topics";

export const dynamic = "force-dynamic";
// A model call to build a topic or grow one a level.
export const maxDuration = 120;

/** The topics with their fluency; ?id= one topic whole. Readable like the lists. */
export async function GET(req: NextRequest) {
  const gate = ownersLog();
  if ("refused" in gate) return gate.refused;
  const id = Number(req.nextUrl.searchParams.get("id"));
  try {
    if (id) return NextResponse.json({ topic: await topicTree(gate.sql, gate.owner, loadDict(), id) });
    return NextResponse.json({ topics: await listTopics(gate.sql, gate.owner, loadDict()) });
  } catch (e) {
    if (e instanceof TopicError) return bad(e.message, 404);
    throw e;
  }
}

/** { topic }: build one; { grow: id }: a node a level deeper; { remove: id }: a topic or node gone. Owner only: building costs money. */
export async function POST(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const input = (await body<{ topic?: unknown; grow?: unknown; remove?: unknown }>(req)) ?? {};
  try {
    if (typeof input.topic === "string") return NextResponse.json(await buildTopic(gate.sql, gate.owner, loadDict(), input.topic));
    if (typeof input.grow === "number") return NextResponse.json(await growNode(gate.sql, gate.owner, loadDict(), input.grow));
    if (typeof input.remove === "number") return NextResponse.json(await removeTopic(gate.sql, gate.owner, input.remove));
    return bad("give { topic }, { grow: id } or { remove: id }");
  } catch (e) {
    if (e instanceof TopicError) return bad(e.message, 422);
    console.error("topics failed", e);
    if (e instanceof Anthropic.APIError) {
      const detail = (e.error as { error?: { message?: string } } | undefined)?.error?.message ?? e.message;
      return bad(`The model call failed (${e.status ?? "no status"}): ${detail}`, 502);
    }
    throw e;
  }
}
