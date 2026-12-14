import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { hmac } from "@/lib/crypto";
import { DEV_UPLOAD_DIR, MAX_FILE_BYTES, putObject, storageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Receives one file for a record created by /api/uploads/presign and stores it:
 * in the private S3 bucket when configured, otherwise in a temporary local folder
 * (development, or production with ALLOW_DEV_STORAGE=true for testing only).
 */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const sig = new URL(req.url).searchParams.get("sig") ?? "";
  const want = hmac(`upload:${params.id}`);
  if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want)))
    return NextResponse.json({ error: "Invalid upload link." }, { status: 403 });

  const file = await db.applicationFile.findUnique({ where: { id: params.id } });
  if (!file) return NextResponse.json({ error: "Unknown file." }, { status: 404 });
  if (Date.now() - file.uploadedAt.getTime() > 15 * 60_000)
    return NextResponse.json({ error: "Upload link expired. Please choose the file again." }, { status: 410 });
  if ((req.headers.get("content-type") ?? "").split(";")[0] !== file.mime)
    return NextResponse.json({ error: "File type changed during upload." }, { status: 415 });

  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_FILE_BYTES) return NextResponse.json({ error: "Files must be 10 MB or smaller." }, { status: 413 });
  const body = Buffer.from(await req.arrayBuffer());
  if (body.length > MAX_FILE_BYTES || body.length === 0) return NextResponse.json({ error: "File is empty or larger than 10 MB." }, { status: 413 });

  if (storageConfigured()) {
    await putObject(file.storageKey, file.mime, body);
  } else if (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEV_STORAGE === "true") {
    await mkdir(DEV_UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(DEV_UPLOAD_DIR, file.id), body);
  } else {
    console.error(JSON.stringify({ message: "upload.no_storage · bucket not configured", level: "error", event: "upload.no_storage", fileId: file.id }));
    return NextResponse.json({ error: "Uploads are not available right now. Please try again later." }, { status: 503 });
  }
  await db.applicationFile.update({ where: { id: file.id }, data: { sizeBytes: body.length } });
  return new NextResponse(null, { status: 200 });
}
