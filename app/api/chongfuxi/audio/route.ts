import { NextRequest, NextResponse } from "next/server";
import { ownerOnly } from "../guard";
import { bad } from "../params";
import { VoiceError, speakSentence } from "../tts";

export const dynamic = "force-dynamic";

/**
 * A sentence said aloud: GET ?sentence=<id> gives its MP3. Owner only, as a
 * first hearing costs money. 503 when no voice is set up, so the phone's own
 * voice can speak instead.
 */
export async function GET(req: NextRequest) {
  const gate = await ownerOnly();
  if ("refused" in gate) return gate.refused;
  const id = Number(req.nextUrl.searchParams.get("sentence"));
  if (!Number.isInteger(id) || id <= 0) return bad("sentence is required");
  try {
    const mp3 = await speakSentence(gate.sql, gate.owner, id);
    return new NextResponse(new Uint8Array(mp3), {
      headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=2592000" },
    });
  } catch (e) {
    if (e instanceof VoiceError) return bad(e.message, e.status);
    throw e;
  }
}
