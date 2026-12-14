import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const TemplateBody = z.object({
  name: z.string().min(1).max(120),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(20_000),
});

export async function GET() {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  const templates = await db.emailTemplate.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { rules: true } } } });
  return NextResponse.json(templates);
}

export async function POST(req: Request) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const p = TemplateBody.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const key = `custom_${Date.now().toString(36)}`;
  const t = await db.emailTemplate.create({ data: { ...p.data, key } });
  await audit({ action: "email_template.create", actorId: owner.id, actorEmail: owner.email, entity: "email_template", entityId: t.id });
  return NextResponse.json(t);
}
