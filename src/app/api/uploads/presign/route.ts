import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { clientIp } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";
import { hmac, randomToken, sha256 } from "@/lib/crypto";
import { allFields } from "@/lib/form/logic";
import { ALLOWED_MIME, MAX_FILE_BYTES } from "@/lib/storage";

export const dynamic = "force-dynamic";

const DOC_TYPES = new Set(allFields.filter((f) => f.type === "file").map((f) => f.id));

const Body = z.object({
  docType: z.string(),
  name: z.string().min(1).max(200),
  mime: z.string(),
  size: z.number().int().positive(),
  uploadSession: z.string().min(16).max(64).optional(),
  token: z.string().min(20).max(100).optional(), // info-request link
});

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit(`presign:${sha256(ip ?? "unknown")}`, 60, 3600)))
    return NextResponse.json({ error: "Too many uploads. Please try again later." }, { status: 429 });

  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  const { docType, name, mime, size, uploadSession, token } = p.data;

  if (!DOC_TYPES.has(docType)) return NextResponse.json({ error: "Unknown document type." }, { status: 400 });
  if (!ALLOWED_MIME[mime]) return NextResponse.json({ error: "Please upload a PDF, JPG, PNG or HEIC file." }, { status: 415 });
  if (size > MAX_FILE_BYTES) return NextResponse.json({ error: "Files must be 10 MB or smaller." }, { status: 413 });

  let applicationId: string | null = null;
  let session = uploadSession;
  if (token) {
    const t = await db.uploadToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!t || t.expiresAt < new Date()) return NextResponse.json({ error: "This upload link has expired." }, { status: 410 });
    applicationId = t.applicationId;
    session = `token:${t.id}`;
  }
  if (!session) return NextResponse.json({ error: "Missing upload session." }, { status: 400 });

  const key = `${config.period}/${applicationId ?? "pending"}/${docType}/${randomToken(16)}${ALLOWED_MIME[mime]}`;
  const file = await db.applicationFile.create({
    data: {
      applicationId,
      uploadSession: session,
      docType,
      storageKey: key,
      originalName: name,
      mime,
      sizeBytes: size,
      uploadedVia: token ? "info_request" : "form",
    },
  });

  // The browser PUTs the bytes to our own API, which stores them in the private bucket.
  // The signature ties this one-time URL to this file record.
  const url = `/api/uploads/put/${file.id}?sig=${hmac(`upload:${file.id}`)}`;
  return NextResponse.json({ fileId: file.id, url, headers: { "Content-Type": mime } });
}
