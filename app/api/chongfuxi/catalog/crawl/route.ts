import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { crawlCatalog } from "../../catalog";
import { loadDict } from "../../dictfile";
import { ownersLog } from "../../guard";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * The nightly crawl of the catalogue (catalog.ts, crawlCatalog), run by
 * Vercel Cron (vercel.json), which sends `Authorization: Bearer CRON_SECRET`.
 * With CRON_SECRET unset or short, nothing gets in.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (secret.length < 16) return NextResponse.json({ error: "CRON_SECRET not set on the server" }, { status: 503 });
  if (given.length !== want.length || !timingSafeEqual(given, want)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const log = ownersLog();
  if ("refused" in log) return log.refused;
  const report = await crawlCatalog(log.sql, log.owner, loadDict());
  console.log("catalogue crawl", JSON.stringify(report));
  return NextResponse.json({ report });
}
