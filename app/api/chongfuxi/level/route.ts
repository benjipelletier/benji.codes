import { NextResponse } from "next/server";
import { getViewer } from "@chongfuxi/lib/session";
import { ownersLog } from "../guard";
import { levelMilestones, levelReport } from "../level";

export const dynamic = "force-dynamic";

/**
 * The owner's Mandarin level (level.ts): readable by anyone, like Stats.
 * For the owner it first keeps any level milestone reached since (words
 * suspended or learnt elsewhere move it too); others see no milestone dates,
 * milestones being the owner's to read.
 */
export async function GET() {
  const gate = ownersLog();
  if ("refused" in gate) return gate.refused;
  const { isOwner } = await getViewer();
  if (isOwner) {
    try {
      await levelMilestones(gate.sql, gate.owner, null);
    } catch (e) {
      console.error("level milestones failed", e);
    }
  }
  const report = await levelReport(gate.sql, gate.owner);
  return NextResponse.json(isOwner ? report : { ...report, reached: {} });
}
