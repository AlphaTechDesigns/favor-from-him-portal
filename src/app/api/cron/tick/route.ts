import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { processOutbox, runScheduled } from "@/lib/email/engine";

export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

/**
 * Alternative to the long-running worker for platforms with HTTP cron
 * (Railway cron, Vercel cron, GitHub Actions): call every 1–5 minutes with
 *   Authorization: Bearer $CRON_SECRET
 */
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const scheduled = await runScheduled();
  const outbox = await processOutbox(50);
  return NextResponse.json({ scheduled, ...outbox });
}
export const GET = POST;
