import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, checkCsrf, isResponse } from "@/lib/session";
import { audit, clientIp } from "@/lib/audit";
import { decrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";

/** Reveal encrypted fields for one record. Every reveal is audited. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  if (!checkCsrf(req)) return NextResponse.json({ error: "bad csrf" }, { status: 403 });
  const app = await db.application.findUnique({ where: { id: params.id }, select: { id: true, dobEnc: true, ssnLast4Enc: true, secretsEnc: true } });
  if (!app) return NextResponse.json({ error: "not found" }, { status: 404 });
  await audit({ action: "application.reveal", actorId: owner.id, actorEmail: owner.email, entity: "application", entityId: app.id, ip: clientIp(req) });
  return NextResponse.json({
    dateOfBirth: decrypt(app.dobEnc),
    ssnLast4: decrypt(app.ssnLast4Enc),
    secrets: app.secretsEnc ? JSON.parse(decrypt(app.secretsEnc) ?? "{}") : {},
  });
}
