import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { audit } from "@/lib/audit";
import { RuleBody } from "@/lib/email/rule-schema";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const p = RuleBody.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid", issues: p.error.issues }, { status: 400 });
  const r = await db.emailRule.update({ where: { id: params.id }, data: p.data });
  await audit({ action: "email_rule.update", actorId: owner.id, actorEmail: owner.email, entity: "email_rule", entityId: r.id });
  return NextResponse.json(r);
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  // Cancel this rule's pending sequence emails, then remove it.
  await db.emailEvent.updateMany({ where: { ruleId: params.id, status: "queued" }, data: { status: "cancelled", error: "rule deleted" } });
  await db.emailRule.delete({ where: { id: params.id } });
  await audit({ action: "email_rule.delete", actorId: owner.id, actorEmail: owner.email, entity: "email_rule", entityId: params.id });
  return NextResponse.json({ ok: true });
}
