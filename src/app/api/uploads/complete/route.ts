// Applicant finished uploading through an info-request link (E10).
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { queueForEvent, processOutbox } from "@/lib/email/engine";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

const Body = z.object({ token: z.string().min(20).max(100), fileIds: z.array(z.string().uuid()).min(1).max(30) });

export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const t = await db.uploadToken.findUnique({ where: { tokenHash: sha256(p.data.token) }, include: { application: true } });
  if (!t || t.expiresAt < new Date()) return NextResponse.json({ error: "This upload link has expired." }, { status: 410 });

  const files = await db.applicationFile.findMany({
    where: { id: { in: p.data.fileIds }, applicationId: t.applicationId, uploadSession: `token:${t.id}` },
  });
  if (!files.length) return NextResponse.json({ error: "No files received." }, { status: 400 });

  await db.$transaction(async (tx) => {
    // Add the new files to the application's answers so they appear under the right document.
    const answers = { ...(t.application.answers as Record<string, unknown>) };
    for (const f of files) {
      const list = Array.isArray(answers[f.docType]) ? (answers[f.docType] as unknown[]) : [];
      answers[f.docType] = [...list, { id: f.id, name: f.originalName, size: f.sizeBytes, mime: f.mime }];
    }
    const moveBack = t.application.status === "info_requested";
    const hist = moveBack
      ? await tx.statusHistory.create({
          data: { applicationId: t.applicationId, fromStatus: "info_requested", toStatus: "under_review", note: `Applicant uploaded ${files.length} file(s)`, notifyApplicant: false },
        })
      : null;
    await tx.application.update({
      where: { id: t.applicationId },
      data: { answers: answers as Prisma.InputJsonValue, ...(moveBack ? { status: "under_review" } : {}) },
    });
    await tx.uploadToken.update({ where: { id: t.id }, data: { usedAt: new Date() } });
    await queueForEvent(tx, { trigger: "files_uploaded", applicationId: t.applicationId, eventRef: `upload:${hist?.id ?? files[0].id}` });
  });
  void processOutbox().catch(() => {});
  return NextResponse.json({ ok: true, count: files.length });
}
