import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, isResponse } from "@/lib/session";
import { audit, clientIp } from "@/lib/audit";
import { missingRequiredDocs } from "@/lib/form/logic";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  const app = await db.application.findUnique({
    where: { id: params.id },
    include: {
      files: { orderBy: { uploadedAt: "asc" } },
      statusHistory: { orderBy: { changedAt: "desc" }, include: { changedBy: { select: { email: true, name: true } } } },
      review: true,
      emails: { orderBy: { createdAt: "desc" }, take: 50 },
      assignedTo: { select: { id: true, email: true, name: true } },
    },
  });
  if (!app) return NextResponse.json({ error: "not found" }, { status: 404 });
  await audit({ action: "application.view", actorId: owner.id, actorEmail: owner.email, entity: "application", entityId: app.id, ip: clientIp(req) });

  const { dobEnc, ssnLast4Enc, secretsEnc, dobHash, ipHash, ...safe } = app;
  void dobEnc; void dobHash; void ipHash;
  return NextResponse.json({
    ...safe,
    totalRequested: Number(app.totalRequested),
    hasSsn: !!ssnLast4Enc,
    hasSecrets: !!secretsEnc,
    missingDocs: missingRequiredDocs(app.answers as Record<string, unknown>).map((f) => ({ id: f.id, label: f.label })),
    review: app.review ? { ...app.review, approvedAmount: app.review.approvedAmount ? Number(app.review.approvedAmount) : null } : null,
  });
}
