import { readFileSync } from "node:fs";
import { join } from "node:path";
import { HZ_DIR, dayFile, nyDate, secondsToNyMidnight } from "../api/hanzillion/day";

// Hanzillion is one self-contained page: the template in hanzillion/src with
// today's day file (hanzillion/days/YYYY-MM-DD.json, New York date) put in its
// __DATA__ slot. The CDN keeps a copy until midnight in New York at most, so
// everyone gets the new dig when the date turns.
export const dynamic = "force-dynamic";

let template: string | null = null;

export function GET() {
  const f = dayFile(nyDate());
  if (!f) return new Response("No dig yet.", { status: 503 });
  // "<" escaped so nothing in the data can close the script tag it sits in
  const data = readFileSync(join(HZ_DIR, "days", f), "utf8").replace(/</g, "\\u003c");
  template ??= readFileSync(join(HZ_DIR, "src", "page.html"), "utf8");
  const html = template.replace("__DATA__", () => data);
  const ttl = Math.max(1, Math.min(3600, secondsToNyMidnight()));
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": `public, max-age=0, s-maxage=${ttl}` },
  });
}
