// Local development only: stands in for the S3 bucket when S3_* is not configured.
import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { DEV_UPLOAD_DIR, MAX_FILE_BYTES, storageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  if (storageConfigured() || (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_STORAGE !== "true"))
    return NextResponse.json({ error: "not available" }, { status: 404 });
  const file = await db.applicationFile.findUnique({ where: { id: params.id } });
  if (!file) return NextResponse.json({ error: "unknown file" }, { status: 404 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > MAX_FILE_BYTES) return NextResponse.json({ error: "too large" }, { status: 413 });
  await mkdir(DEV_UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(DEV_UPLOAD_DIR, file.id), buf);
  return new NextResponse(null, { status: 200 });
}
