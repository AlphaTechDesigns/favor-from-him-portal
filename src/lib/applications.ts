import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { encrypt, hmac, sha256 } from "@/lib/crypto";
import {
  allFields, asArray, computePriority, computed, normalizePhone, pruneHidden, validateAll,
} from "@/lib/form/logic";
import type { Answers, UploadedFileRef } from "@/lib/form/types";
import { queueForEvent } from "@/lib/email/engine";
import { schema } from "@/lib/form/logic";

const FILE_FIELDS = allFields.filter((f) => f.type === "file").map((f) => f.id);
const SECRET_REPEATER_KEYS: Record<string, string[]> = {
  financial_line_items: ["account_reference"],
  utilities: ["account_number"],
};

export class DuplicateError extends Error {
  constructor(public existingId: string) {
    super("duplicate");
  }
}
export class ValidationError extends Error {
  constructor(public errors: Record<string, string>) {
    super("invalid");
  }
}

async function nextTrackingNumber(tx: Prisma.TransactionClient): Promise<string> {
  const name = `tracking:${config.period}`;
  const row = await tx.counter.upsert({ where: { name }, update: { value: { increment: 1 } }, create: { name, value: 1 } });
  const yy = config.period.replace(/\D/g, "").slice(2, 6); // "2026-27" → "2627"
  return `FFH-${yy}-${String(row.value).padStart(5, "0")}`;
}

/** Validates, de-duplicates, encrypts and stores a submission, then queues E1–E3 in the same transaction. */
export async function createApplication(input: {
  answers: Answers;
  uploadSession: string;
  ip: string | null;
  userAgent: string | null;
}) {
  const answers = pruneHidden(input.answers);
  const errors = validateAll(answers);
  if (Object.keys(errors).length) throw new ValidationError(errors);

  const email = String(answers.email).trim().toLowerCase();
  const phoneNorm = normalizePhone(answers.phone);
  const lastName = String(answers.legal_last_name).trim();
  const dob = String(answers.date_of_birth);
  const dobHash = hmac(dob);

  const existing = await db.application.findFirst({
    where: {
      period: config.period,
      status: { not: "withdrawn" },
      OR: [
        { email },
        { phoneNorm },
        { legalLastName: { equals: lastName, mode: "insensitive" }, dobHash },
      ],
    },
    select: { id: true },
  });
  if (existing) {
    await queueForEvent(db, {
      trigger: "duplicate_blocked",
      applicationId: existing.id,
      applicantEmail: email,
      eventRef: `dup:${sha256(email + new Date().toISOString().slice(0, 13))}`,
    });
    throw new DuplicateError(existing.id);
  }

  // Split out sensitive values.
  const stored: Answers = { ...answers };
  delete stored.date_of_birth;
  delete stored.ssn_last4;
  const secrets: Record<string, unknown> = {};
  for (const [rep, keys] of Object.entries(SECRET_REPEATER_KEYS)) {
    if (!Array.isArray(stored[rep])) continue;
    secrets[rep] = (stored[rep] as Answers[]).map((row) => Object.fromEntries(keys.map((k) => [k, row[k] ?? null])));
    stored[rep] = (stored[rep] as Answers[]).map((row) => {
      const r = { ...row };
      for (const k of keys) if (r[k]) r[k] = `•••• ${String(r[k]).slice(-4)}`;
      return r;
    });
  }

  // Attach uploaded files that belong to this browser's upload session.
  const fileIds = FILE_FIELDS.flatMap((id) => asArray(stored[id]).map((r) => (r as unknown as UploadedFileRef).id));
  const files = fileIds.length
    ? await db.applicationFile.findMany({ where: { id: { in: fileIds }, uploadSession: input.uploadSession, applicationId: null } })
    : [];
  const ok = new Set(files.map((f) => f.id));
  for (const id of FILE_FIELDS) {
    if (!Array.isArray(stored[id])) continue;
    stored[id] = (stored[id] as unknown as UploadedFileRef[]).filter((r) => ok.has(r.id));
  }

  const priority = computePriority(answers);
  const situation = asArray(answers.current_situation);

  return db.$transaction(async (tx) => {
    const trackingNumber = await nextTrackingNumber(tx);
    const app = await tx.application.create({
      data: {
        trackingNumber,
        period: config.period,
        priority,
        legalFirstName: String(answers.legal_first_name).trim(),
        legalLastName: lastName,
        email,
        phoneNorm,
        dobEnc: encrypt(dob),
        dobHash,
        ssnLast4Enc: answers.ssn_last4 ? encrypt(String(answers.ssn_last4)) : null,
        county: String(answers.county ?? ""),
        householdSize: Number(computed("household_size", answers)) || 1,
        totalRequested: Number(computed("total_requested", answers)) || 0,
        wasReferred: answers.was_referred === "yes",
        referralEmail: answers.was_referred === "yes" && answers.ref_email ? String(answers.ref_email).toLowerCase() : null,
        safetyMode: situation.includes("dv_unsafe"),
        answers: stored as Prisma.InputJsonValue,
        secretsEnc: Object.keys(secrets).length ? encrypt(JSON.stringify(secrets)) : null,
        schemaVersion: schema.$schemaVersion,
        ipHash: input.ip ? sha256(input.ip) : null,
        userAgent: input.userAgent?.slice(0, 300) ?? null,
        statusHistory: { create: { toStatus: "submitted", note: "Submitted online", notifyApplicant: true } },
        review: { create: { checklist: ["received"] } },
      },
    });
    if (files.length) {
      await tx.applicationFile.updateMany({ where: { id: { in: [...ok] } }, data: { applicationId: app.id } });
    }
    await queueForEvent(tx, { trigger: "submitted", applicationId: app.id, eventRef: "submit" });
    return app;
  });
}
