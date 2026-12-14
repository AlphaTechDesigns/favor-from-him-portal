import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { audit } from "@/lib/audit";
import { RuleBody } from "@/lib/email/rule-schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  const rules = await db.emailRule.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { template: { select: { id: true, name: true, key: true } } },
  });
  return NextResponse.json(rules);
}

export async function POST(req: Request) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const p = RuleBody.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid", issues: p.error.issues }, { status: 400 });
  const max = await db.emailRule.aggregate({ _max: { sortOrder: true } });
  const r = await db.emailRule.create({ data: { ...p.data, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  await audit({ action: "email_rule.create", actorId: owner.id, actorEmail: owner.email, entity: "email_rule", entityId: r.id });
  return NextResponse.json(r);
}
