import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const Body = z.object({
  name: z.string().min(1).max(120),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(20_000),
});

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const t = await db.emailTemplate.update({ where: { id: params.id }, data: p.data });
  await audit({ action: "email_template.update", actorId: owner.id, actorEmail: owner.email, entity: "email_template", entityId: t.id });
  return NextResponse.json(t);
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const t = await db.emailTemplate.findUnique({ where: { id: params.id }, include: { _count: { select: { rules: true } } } });
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (t.system) return NextResponse.json({ error: "Built-in templates can be edited but not deleted." }, { status: 409 });
  if (t._count.rules) return NextResponse.json({ error: "This template is used by a rule. Change or delete the rule first." }, { status: 409 });
  await db.emailTemplate.delete({ where: { id: t.id } });
  await audit({ action: "email_template.delete", actorId: owner.id, actorEmail: owner.email, entity: "email_template", entityId: t.id });
  return NextResponse.json({ ok: true });
}
