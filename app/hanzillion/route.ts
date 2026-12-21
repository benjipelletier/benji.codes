import { readFileSync } from "node:fs";
import { join } from "node:path";

// Hanzillion is one self-contained page (canvas, data and all), built from
// hanzillion/src by hanzillion/scripts/build.py. Served as-is at /hanzillion.
export const dynamic = "force-static";

export function GET() {
  const html = readFileSync(join(process.cwd(), "hanzillion", "index.html"), "utf8");
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
