import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { apiOwner, isResponse } from "@/lib/session";
import { audit, clientIp } from "@/lib/audit";
import { DEV_UPLOAD_DIR, presignDownload, storageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Portal-only download: short-lived signed URL (5 min), audited. */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  const file = await db.applicationFile.findUnique({ where: { id: params.id } });
  if (!file?.applicationId) return NextResponse.json({ error: "not found" }, { status: 404 });
  await audit({ action: "file.download", actorId: owner.id, actorEmail: owner.email, entity: "file", entityId: file.id, ip: clientIp(req) });

  if (!storageConfigured()) {
    const buf = await readFile(path.join(DEV_UPLOAD_DIR, file.id)).catch(() => null);
    if (!buf) return NextResponse.json({ error: "file not stored (dev mode)" }, { status: 404 });
    return new NextResponse(buf, {
      headers: { "Content-Type": file.mime, "Content-Disposition": `inline; filename="${file.originalName.replace(/"/g, "")}"`, "Cache-Control": "no-store" },
    });
  }
  return NextResponse.redirect(await presignDownload(file.storageKey, file.originalName), { headers: { "Cache-Control": "no-store" } });
}
