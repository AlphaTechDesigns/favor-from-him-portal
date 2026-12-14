import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { config, STATUSES } from "@/lib/config";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { audit, clientIp } from "@/lib/audit";
import { randomToken, sha256 } from "@/lib/crypto";
import { fieldById } from "@/lib/form/logic";
import { queueForEvent, processOutbox } from "@/lib/email/engine";
import { longDate } from "@/lib/email/context";
import type { AppStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const Body = z.object({
  toStatus: z.enum(STATUSES as [string, ...string[]]),
  note: z.string().max(4000).optional(),
  notifyApplicant: z.boolean(),
  requestedDocs: z.array(z.string()).max(12).optional(),
});

/** Manual status change: history + status + (upload token) + email queue in ONE transaction. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const toStatus = p.data.toStatus as AppStatus;

  const app = await db.application.findUnique({ where: { id: params.id }, include: { review: true } });
  if (!app) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (app.status === toStatus) return NextResponse.json({ error: "Already in that status." }, { status: 409 });

  // Final Review Reminder: approval must be documented before any promise or commitment.
  if (toStatus === "approved") {
    if (!app.review?.ceoApprovedAt) return NextResponse.json({ error: "Record the Founder/CEO approval in Office review before approving." }, { status: 422 });
    if (!app.review.approvedAmount || !app.review.approvedPayee)
      return NextResponse.json({ error: "Enter the approved amount and payee in Office review first." }, { status: 422 });
  }
  if (toStatus === "paid" && (!app.review?.paymentDate || !app.review?.paymentRef))
    return NextResponse.json({ error: "Enter the payment date and confirmation in Office review first." }, { status: 422 });
  if (["denied", "waitlisted", "closed"].includes(toStatus) && !app.review?.denialReason?.trim())
    return NextResponse.json({ error: "Enter the reason for denial, waitlist or closure in Office review first." }, { status: 422 });

  const docs = (p.data.requestedDocs ?? []).filter((d) => fieldById.get(d)?.type === "file");
  if (toStatus === "info_requested" && !docs.length)
    return NextResponse.json({ error: "Choose at least one document to request." }, { status: 422 });

  const result = await db.$transaction(async (tx) => {
    const hist = await tx.statusHistory.create({
      data: { applicationId: app.id, fromStatus: app.status, toStatus, changedById: owner.id, note: p.data.note, notifyApplicant: p.data.notifyApplicant },
    });
    await tx.application.update({ where: { id: app.id }, data: { status: toStatus } });

    const extra: Record<string, string> = { statusNote: p.data.note ?? "" };
    if (toStatus === "info_requested") {
      const token = randomToken(24);
      const expiresAt = new Date(Date.now() + 14 * 864e5);
      await tx.uploadToken.create({ data: { applicationId: app.id, tokenHash: sha256(token), requestedDocs: docs, expiresAt } });
      extra.uploadLink = `${config.appUrl}/apply/upload/${token}`;
      extra.uploadLinkExpires = longDate(expiresAt);
      extra.requestedDocuments = docs.map((d) => `- ${fieldById.get(d)!.label}`).join("\n");
    }
    const queued = await queueForEvent(tx, {
      trigger: "status_changed",
      applicationId: app.id,
      eventRef: hist.id,
      toStatus,
      fromStatus: app.status,
      notifyApplicant: p.data.notifyApplicant,
      extra,
    });
    return { historyId: hist.id, queued };
  });

  await audit({
    action: "application.status", actorId: owner.id, actorEmail: owner.email, entity: "application", entityId: app.id,
    ip: clientIp(req), details: { from: app.status, to: toStatus, notify: p.data.notifyApplicant },
  });
  void processOutbox().catch(() => {});
  return NextResponse.json({ ok: true, ...result });
}
