// Email Automation Engine.
//
// 1. queueForEvent()  — called inside the same DB transaction as the event
//    (submit, status change, upload). Matches enabled EmailRules and writes
//    EmailEvent rows (the outbox) with scheduledFor = now + rule.delayMinutes.
// 2. processOutbox()  — the worker sends due rows, re-reading the application
//    so emails always show current data; cancels sequence steps whose guard
//    status no longer holds; retries failures 3× with backoff.
// 3. runScheduled()   — daily digest (07:00) and monthly summary (1st, 07:00),
//    once per day/month thanks to idempotency keys.
import type { AppStatus, EmailTrigger, Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { config, STATUS_LABELS } from "@/lib/config";
import { applicationContext, longDate, usd } from "./context";
import { renderEmail } from "./render";
import { deliver, EmailSendError } from "./send";

/** One JSON line per outcome, so hosting logs (Railway, etc.) can be searched and alerted on. */
function log(level: "info" | "warn" | "error", event: string, data: Record<string, unknown>) {
  // `message` is what Railway (and most log viewers) show as the line's text.
  const summary = [event, data.workflow, data.code, data.error].filter(Boolean).join(" · ");
  const line = JSON.stringify({ message: summary, level, event, at: new Date().toISOString(), ...data });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
import type { Context } from "./variables";

type Tx = Prisma.TransactionClient | PrismaClient;

const SAFE_TEMPLATE_KEY = "safe_neutral";
const MAX_ATTEMPTS = 3;
const LEASE_MS = 5 * 60_000;

export interface EventInput {
  trigger: EmailTrigger;
  applicationId?: string;
  /** Unique per occurrence: status_history id, upload batch id, "submit"… */
  eventRef: string;
  toStatus?: AppStatus;
  fromStatus?: AppStatus | null;
  notifyApplicant?: boolean;
  /** Extra context values captured at event time (statusNote, uploadLink…). */
  extra?: Record<string, string>;
  /** Override the applicant address (duplicate-blocked emails have no application row). */
  applicantEmail?: string;
  priority?: "safety" | "urgent" | "standard";
}

export async function queueForEvent(tx: Tx, e: EventInput): Promise<number> {
  const rules = await tx.emailRule.findMany({
    where: { enabled: true, trigger: e.trigger },
    include: { template: true },
    orderBy: { sortOrder: "asc" },
  });
  const app = e.applicationId ? await tx.application.findUnique({ where: { id: e.applicationId } }) : null;
  const priority = app?.priority ?? e.priority ?? "standard";
  const owners = await tx.ownerUser.findMany({ where: { active: true }, select: { email: true } });
  let queued = 0;

  for (const rule of rules) {
    if (rule.statusFilter.length && (!e.toStatus || !rule.statusFilter.includes(e.toStatus))) continue;
    if (rule.priorityFilter.length && !rule.priorityFilter.includes(priority)) continue;
    if (rule.trigger === "status_changed" && rule.recipient === "applicant" && rule.respectNotifyToggle && e.notifyApplicant === false)
      continue;

    const recipients: string[] =
      rule.recipient === "applicant"
        ? [e.applicantEmail ?? app?.email ?? ""]
        : rule.recipient === "owners"
          ? owners.map((o) => o.email)
          : rule.recipient === "referral_worker"
            ? [app?.referralEmail ?? ""]
            : [rule.customEmail ?? ""];

    for (const to of recipients.filter(Boolean)) {
      const key = `${rule.id}:${e.applicationId ?? "none"}:${e.eventRef}:${to.toLowerCase()}`;
      await tx.emailEvent.upsert({
        where: { idempotencyKey: key },
        update: {},
        create: {
          applicationId: e.applicationId,
          ruleId: rule.id,
          workflow: `${rule.trigger}${e.toStatus ? `:${e.toStatus}` : ""}`,
          recipient: to,
          templateKey: rule.template.key,
          idempotencyKey: key,
          scheduledFor: new Date(Date.now() + rule.delayMinutes * 60_000),
          guardStatus: rule.requireSameStatus ? (e.toStatus ?? app?.status) : null,
          context: { ...(e.extra ?? {}), previousStatus: e.fromStatus ? STATUS_LABELS[e.fromStatus] : "", _recipientType: rule.recipient },
        },
      });
      queued++;
    }
  }
  return queued;
}

// ── Outbox worker ──────────────────────────────────────

export async function processOutbox(limit = 25): Promise<{ sent: number; failed: number; cancelled: number }> {
  const due = await db.emailEvent.findMany({
    where: { status: "queued", scheduledFor: { lte: new Date() } },
    orderBy: { scheduledFor: "asc" },
    take: limit,
  });
  const result = { sent: 0, failed: 0, cancelled: 0 };

  for (const ev of due) {
    // Claim with a lease: pushing scheduledFor 5 minutes out hides the row from every
    // other worker while this one sends. If this process dies mid-send, the lease
    // expires and the row is retried — the Resend idempotency key then prevents a
    // second delivery. The attempts/scheduledFor match makes the claim atomic.
    const claimed = await db.emailEvent.updateMany({
      where: { id: ev.id, status: "queued", attempts: ev.attempts, scheduledFor: { lte: new Date() } },
      data: { attempts: { increment: 1 }, scheduledFor: new Date(Date.now() + LEASE_MS) },
    });
    if (!claimed.count) continue;

    try {
      const app = ev.applicationId
        ? await db.application.findUnique({ where: { id: ev.applicationId }, include: { review: true } })
        : null;

      if (ev.guardStatus && app && app.status !== ev.guardStatus) {
        await db.emailEvent.update({ where: { id: ev.id }, data: { status: "cancelled", error: `status moved to ${app.status}` } });
        result.cancelled++;
        continue;
      }

      const stored = (ev.context ?? {}) as Record<string, string>;
      const toApplicantSide = stored._recipientType === "applicant" || stored._recipientType === "referral_worker";
      const neutral = !!app?.safetyMode && stored._recipientType === "applicant";
      const templateKey = neutral ? SAFE_TEMPLATE_KEY : ev.templateKey;
      const template = await db.emailTemplate.findUnique({ where: { key: templateKey } });
      if (!template) throw new Error(`template ${templateKey} missing`);

      let ctx: Context = app ? applicationContext(app, stored) : { ...stored };
      if (ev.workflow.startsWith("daily_digest") || ev.workflow.startsWith("monthly_summary"))
        ctx = { ...ctx, ...(await digestContext(ev.workflow, stored)) };
      if (toApplicantSide) delete ctx.portalLink; // never leak the portal URL to applicants
      for (const k of Object.keys(ctx)) if (k.startsWith("_")) delete ctx[k];

      const rendered = renderEmail(template, ctx, { neutral, appUrl: config.appUrl });
      const { id } = await deliver({ to: ev.recipient, ...rendered, neutral, idempotencyKey: ev.idempotencyKey });
      await db.emailEvent.update({
        where: { id: ev.id },
        data: { status: "sent", sentAt: new Date(), providerMessageId: id, subject: rendered.subject, error: null },
      });
      log("info", "email.sent", { emailId: ev.id, applicationId: ev.applicationId, workflow: ev.workflow, template: templateKey, providerMessageId: id, attempt: ev.attempts + 1 });
      result.sent++;
    } catch (err) {
      const attempts = ev.attempts + 1;
      const retryable = err instanceof EmailSendError ? err.retryable : true;
      const final = !retryable || attempts >= MAX_ATTEMPTS;
      const code = err instanceof EmailSendError ? err.code : "internal_error";
      const message = String((err as Error).message ?? err).slice(0, 500);
      await db.emailEvent
        .update({
          where: { id: ev.id },
          data: {
            status: final ? "failed" : "queued",
            error: `[${code}] ${message}`,
            scheduledFor: new Date(Date.now() + 2 ** attempts * 60_000), // 2, 4 min backoff
          },
        })
        .catch((e) => log("error", "email.state_update_failed", { emailId: ev.id, error: String(e) }));
      log(final ? "error" : "warn", final ? "email.failed" : "email.retry", {
        emailId: ev.id, applicationId: ev.applicationId, workflow: ev.workflow, recipientDomain: ev.recipient.split("@")[1],
        attempt: attempts, maxAttempts: MAX_ATTEMPTS, retryable, code, error: message,
      });
      if (final) result.failed++;
    }
  }
  return result;
}

// ── Scheduled: digest & monthly summary ────────────────

function localParts(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: config.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, ym: `${p.year}-${p.month}`, day: Number(p.day), hour: Number(p.hour) };
}

export async function runScheduled(now = new Date()): Promise<number> {
  const t = localParts(now);
  if (t.hour < 7) return 0;
  let n = 0;
  n += await queueForEvent(db, { trigger: "daily_digest", eventRef: `digest:${t.date}`, extra: { _for: t.date } });
  if (t.day === 1) n += await queueForEvent(db, { trigger: "monthly_summary", eventRef: `monthly:${t.ym}`, extra: { _for: t.ym } });
  return n;
}

async function digestContext(workflow: string, stored: Record<string, string>): Promise<Context> {
  const tz = config.timezone;
  if (workflow.startsWith("daily_digest")) {
    const [y] = await db.$queryRaw<{ yesterday: bigint; mtd: bigint }[]>`
      SELECT
        count(*) FILTER (WHERE (submitted_at AT TIME ZONE ${tz})::date = (now() AT TIME ZONE ${tz})::date - 1) AS yesterday,
        count(*) FILTER (WHERE date_trunc('month', submitted_at AT TIME ZONE ${tz}) = date_trunc('month', now() AT TIME ZONE ${tz})) AS mtd
      FROM applications`;
    const open = await db.application.groupBy({
      by: ["status"],
      _count: true,
      where: { status: { notIn: ["closed", "withdrawn", "denied", "paid"] } },
    });
    const apps = await db.application.findMany({
      where: { status: { notIn: ["closed", "withdrawn", "denied", "paid"] } },
      select: { trackingNumber: true, answers: true },
    });
    const today = Date.now();
    const deadlines: string[] = [];
    for (const a of apps) {
      const ans = a.answers as Record<string, unknown>;
      const dates: [string, unknown][] = [["payment deadline", ans.prop_payment_deadline]];
      for (const u of (ans.utilities as Record<string, unknown>[] | undefined) ?? []) dates.push(["shutoff", u.shutoff_deadline]);
      for (const [label, d] of dates) {
        if (typeof d !== "string" || !d) continue;
        const days = (Date.parse(d) - today) / 864e5;
        if (days >= -1 && days <= 7) deadlines.push(`- ${a.trackingNumber} · ${label} ${longDate(d)}`);
      }
    }
    const failedEmails = await db.emailEvent.count({ where: { status: "failed", createdAt: { gte: new Date(Date.now() - 864e5) } } });
    // Section 10: the verification authorization lasts 12 months from signing (= submission).
    const expiring = await db.application.findMany({
      where: {
        status: { notIn: ["closed", "withdrawn", "denied", "paid"] },
        submittedAt: { lte: new Date(Date.now() - 335 * 864e5) },
      },
      select: { trackingNumber: true, submittedAt: true },
      take: 20,
    });
    return {
      "digest.failedEmails": failedEmails
        ? `- ${failedEmails} email${failedEmails === 1 ? "" : "s"} could not be delivered in the last 24 hours. See Email automation → Delivery log.`
        : "- All emails delivered",
      "digest.authExpiring": expiring.length
        ? expiring.map((a) => `- ${a.trackingNumber} · expires ${longDate(new Date(a.submittedAt.getTime() + 365 * 864e5))}`).join("\n")
        : "- None in the next 30 days",
      "digest.date": longDate(new Date(Date.now() - 864e5)),
      "digest.yesterday": String(y?.yesterday ?? 0),
      "digest.monthToDate": String(y?.mtd ?? 0),
      "digest.openByStatus": open.length ? open.map((o) => `- ${STATUS_LABELS[o.status]}: ${o._count}`).join("\n") : "- None open",
      "digest.deadlines": deadlines.length ? deadlines.join("\n") : "- No deadlines in the next 7 days",
    };
  }
  // monthly summary for the previous month
  const [row] = await db.$queryRaw<{ month: Date; submissions: bigint; approved: bigint; approved_usd: string | null }[]>`
    SELECT date_trunc('month', (now() AT TIME ZONE ${tz}) - interval '1 month')::date AS month,
           count(*) AS submissions,
           count(*) FILTER (WHERE a.status IN ('approved','paid')) AS approved,
           coalesce(sum(r.approved_amount), 0)::text AS approved_usd
    FROM applications a LEFT JOIN office_review r ON r.application_id = a.id
    WHERE date_trunc('month', a.submitted_at AT TIME ZONE ${tz}) = date_trunc('month', (now() AT TIME ZONE ${tz}) - interval '1 month')`;
  return {
    "digest.month": row?.month
      ? new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(row.month)
      : stored._for ?? "",
    "digest.monthSubmissions": String(row?.submissions ?? 0),
    "digest.monthApproved": String(row?.approved ?? 0),
    "digest.monthApprovedUsd": usd(row?.approved_usd ?? 0),
  };
}
