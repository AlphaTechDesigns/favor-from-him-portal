import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Outbox / delivery log for the Emails page. */
export async function GET(req: Request) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  const status = new URL(req.url).searchParams.get("status");
  const events = await db.emailEvent.findMany({
    where: status ? { status: status as "queued" | "sent" | "failed" | "cancelled" } : {},
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { application: { select: { trackingNumber: true } }, rule: { select: { name: true } } },
  });
  const counts = await db.emailEvent.groupBy({ by: ["status"], _count: true });
  return NextResponse.json({ events, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
}

/** Retry a failed email or cancel a queued one. */
export async function POST(req: Request) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const { id, action } = (await req.json().catch(() => ({}))) as { id?: string; action?: string };
  if (!id) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (action === "retry")
    await db.emailEvent.updateMany({ where: { id, status: "failed" }, data: { status: "queued", attempts: 0, scheduledFor: new Date(), error: null } });
  else if (action === "cancel")
    await db.emailEvent.updateMany({ where: { id, status: { in: ["queued", "failed"] } }, data: { status: "cancelled", error: `dismissed by ${owner.email}` } });
  return NextResponse.json({ ok: true });
}
