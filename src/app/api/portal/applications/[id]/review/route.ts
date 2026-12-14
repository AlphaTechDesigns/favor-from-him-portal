import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { audit, clientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

const Body = z.object({
  checklist: z.array(z.string()).optional(),
  eligibility: z.enum(["eligible", "ineligible", "pending"]).nullable().optional(),
  locationOutcome: z.enum(["referred", "located", "pending", "closed"]).nullable().optional(),
  financialOutcome: z.enum(["approved", "denied", "waitlisted"]).nullable().optional(),
  fundingSource: z.string().max(200).nullable().optional(),
  approvedPayee: z.string().max(200).nullable().optional(),
  approvedAmount: z.number().nonnegative().max(1_000_000).nullable().optional(),
  paymentRef: z.string().max(200).nullable().optional(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  resourcesProvided: z.string().max(4000).nullable().optional(),
  denialReason: z.string().max(4000).nullable().optional(),
  decisionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  assignedToId: z.string().uuid().nullable().optional(),
  staffSign: z.boolean().optional(),
  ceoApprove: z.boolean().optional(), // stamp or clear the Founder/CEO approval
});

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid", issues: p.error.issues }, { status: 400 });
  const { staffSign, ceoApprove, assignedToId, paymentDate, decisionDate, ...fields } = p.data;

  if (ceoApprove !== undefined && owner.role !== "owner")
    return NextResponse.json({ error: "Only an owner can record the Founder/CEO approval." }, { status: 403 });

  const data = {
    ...fields,
    ...(paymentDate !== undefined ? { paymentDate: paymentDate ? new Date(paymentDate) : null } : {}),
    ...(decisionDate !== undefined ? { decisionDate: decisionDate ? new Date(decisionDate) : null } : {}),
    ...(staffSign ? { staffSignedBy: owner.email, staffSignedAt: new Date() } : {}),
    ...(ceoApprove === true ? { ceoApprovedBy: owner.email, ceoApprovedAt: new Date() } : {}),
    ...(ceoApprove === false ? { ceoApprovedBy: null, ceoApprovedAt: null } : {}),
  };
  const review = await db.officeReview.upsert({
    where: { applicationId: params.id },
    update: data,
    create: { applicationId: params.id, ...data },
  });
  if (assignedToId !== undefined) await db.application.update({ where: { id: params.id }, data: { assignedToId } });
  await audit({
    action: "application.review", actorId: owner.id, actorEmail: owner.email, entity: "application", entityId: params.id,
    ip: clientIp(req), details: { fields: Object.keys(p.data) },
  });
  return NextResponse.json({ ...review, approvedAmount: review.approvedAmount ? Number(review.approvedAmount) : null });
}
