import { asArray, fieldById, missingRequiredDocs, num, todayISO } from "@/lib/form/logic";
import type { Answers } from "@/lib/form/types";

/**
 * Pure aggregation for the admin dashboard's "Needs attention" queue and program
 * insights. Kept free of database access so it can be unit-tested with plain objects.
 */

export const OPEN_STATUSES = ["submitted", "under_review", "info_requested", "pending_decision", "approved", "waitlisted"] as const;
const DECIDED = new Set(["approved", "denied", "waitlisted", "paid"]);

export interface InsightApp {
  id: string;
  trackingNumber: string;
  name: string;
  status: string;
  priority: string;
  submittedAt: Date;
  totalRequested: number;
  county: string;
  householdSize: number;
  wasReferred: boolean;
  assignedTo: string | null; // display name or email
  answers: Answers;
  /** Most recent status change (or submittedAt). */
  lastStatusAt: Date;
  /** First move into approved / denied / waitlisted / paid. */
  decidedAt: Date | null;
  approvedAmount: number | null;
}

export interface Deadline {
  id: string;
  trackingNumber: string;
  name: string;
  priority: string;
  kind: string;
  date: string;
  daysLeft: number;
}

const DEADLINE_LABELS: Record<string, string> = {
  eviction_moveout_date: "Eviction / move-out",
  shutoff_deadline: "Utility shutoff",
  prop_payment_deadline: "Landlord payment due",
};

const dayDiff = (iso: string, today: string) => Math.round((Date.parse(iso) - Date.parse(today)) / 864e5);
const isIso = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Every dated deadline an applicant gave, with days remaining (negative = passed). */
export function deadlinesFor(a: InsightApp, today = todayISO()): Deadline[] {
  const out: Deadline[] = [];
  const push = (kind: string, date: unknown) => {
    if (!isIso(date)) return;
    out.push({ id: a.id, trackingNumber: a.trackingNumber, name: a.name, priority: a.priority, kind: DEADLINE_LABELS[kind], date, daysLeft: dayDiff(date, today) });
  };
  push("eviction_moveout_date", a.answers.eviction_moveout_date);
  push("prop_payment_deadline", a.answers.prop_payment_deadline);
  if (Array.isArray(a.answers.utilities)) for (const u of a.answers.utilities as Answers[]) push("shutoff_deadline", u?.shutoff_deadline);
  return out;
}

export interface QueueItem { id: string; trackingNumber: string; name: string; priority: string; status: string; detail: string }

export function workQueue(open: InsightApp[], now = new Date(), today = todayISO()) {
  const ageDays = (d: Date) => Math.floor((now.getTime() - d.getTime()) / 864e5);
  const item = (a: InsightApp, detail: string): QueueItem => ({ id: a.id, trackingNumber: a.trackingNumber, name: a.name, priority: a.priority, status: a.status, detail });
  const byPriority = (x: InsightApp, y: InsightApp) => rank(x.priority) - rank(y.priority) || x.submittedAt.getTime() - y.submittedAt.getTime();

  // Deadlines: the soonest upcoming (or up to 3 days past) per application, inside 14 days.
  const deadlines = open
    .map((a) => deadlinesFor(a, today).filter((d) => d.daysLeft >= -3 && d.daysLeft <= 14).sort((x, y) => x.daysLeft - y.daysLeft)[0])
    .filter((d): d is Deadline => Boolean(d))
    .sort((x, y) => x.daysLeft - y.daysLeft);

  const undecided = open.filter((a) => !DECIDED.has(a.status));
  const safetyUrgent = undecided.filter((a) => a.priority !== "standard").sort(byPriority);
  const unassigned = undecided.filter((a) => !a.assignedTo).sort(byPriority);
  const waiting = open
    .filter((a) => a.status === "info_requested" && ageDays(a.lastStatusAt) >= 7)
    .sort((x, y) => x.lastStatusAt.getTime() - y.lastStatusAt.getTime());
  const missing = undecided
    .map((a) => ({ a, n: missingRequiredDocs(a.answers).length }))
    .filter((x) => x.n > 0)
    .sort((x, y) => byPriority(x.a, y.a));
  const pendingDecision = open.filter((a) => a.status === "pending_decision").sort(byPriority);
  const approvedUnpaid = open.filter((a) => a.status === "approved").sort((x, y) => x.lastStatusAt.getTime() - y.lastStatusAt.getTime());

  const aging = [
    { label: "0–2 days", min: 0, max: 2 },
    { label: "3–7 days", min: 3, max: 7 },
    { label: "8–14 days", min: 8, max: 14 },
    { label: "15–30 days", min: 15, max: 30 },
    { label: "Over 30 days", min: 31, max: Infinity },
  ].map((b) => ({ label: b.label, count: undecided.filter((a) => ageDays(a.submittedAt) >= b.min && ageDays(a.submittedAt) <= b.max).length }));

  const workload = new Map<string, { open: number; urgent: number }>();
  for (const a of undecided) {
    const k = a.assignedTo ?? "Unassigned";
    const w = workload.get(k) ?? { open: 0, urgent: 0 };
    w.open++;
    if (a.priority !== "standard") w.urgent++;
    workload.set(k, w);
  }

  const LIMIT = 8;
  return {
    deadlines: { count: deadlines.length, items: deadlines.slice(0, LIMIT) },
    safetyUrgent: { count: safetyUrgent.length, items: safetyUrgent.slice(0, LIMIT).map((a) => item(a, `${ageDays(a.submittedAt)}d since submitted`)) },
    unassigned: { count: unassigned.length, items: unassigned.slice(0, LIMIT).map((a) => item(a, `${ageDays(a.submittedAt)}d since submitted`)) },
    waitingOnApplicant: { count: waiting.length, items: waiting.slice(0, LIMIT).map((a) => item(a, `asked ${ageDays(a.lastStatusAt)}d ago`)) },
    missingDocs: { count: missing.length, items: missing.slice(0, LIMIT).map(({ a, n }) => item(a, `${n} document${n === 1 ? "" : "s"} missing`)) },
    pendingDecision: { count: pendingDecision.length, items: pendingDecision.slice(0, LIMIT).map((a) => item(a, `$${a.totalRequested.toLocaleString("en-US")} requested`)) },
    approvedUnpaid: { count: approvedUnpaid.length, items: approvedUnpaid.slice(0, LIMIT).map((a) => item(a, `approved ${ageDays(a.lastStatusAt)}d ago`)) },
    aging,
    workload: [...workload.entries()]
      .map(([who, w]) => ({ who, ...w }))
      .sort((x, y) => (x.who === "Unassigned" ? -1 : y.who === "Unassigned" ? 1 : y.open - x.open)),
    openUndecided: undecided.length,
  };
}

const rank = (p: string) => (p === "safety" ? 0 : p === "urgent" ? 1 : 2);

function optionLabel(fieldId: string, value: string): string {
  const f = fieldById.get(fieldId) as { options?: { value: string; label: string }[] } | undefined;
  return f?.options?.find((o) => o.value === value)?.label ?? value;
}

function countMulti(apps: InsightApp[], fieldId: string) {
  const m = new Map<string, number>();
  for (const a of apps) for (const v of asArray(a.answers[fieldId])) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].map(([value, count]) => ({ value, label: optionLabel(fieldId, value), count })).sort((x, y) => y.count - x.count);
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Program insights over the applications submitted in the selected range. */
export function programInsights(apps: InsightApp[]) {
  const n = apps.length;

  // Money: the line items applicants entered, grouped by assistance type.
  const byType = new Map<string, number>();
  for (const a of apps) {
    const items = Array.isArray(a.answers.financial_line_items) ? (a.answers.financial_line_items as Answers[]) : [];
    for (const li of items) {
      const t = typeof li?.assistance_type === "string" && li.assistance_type ? li.assistance_type : "other";
      byType.set(t, (byType.get(t) ?? 0) + num(li?.amount_requested));
    }
  }
  const requested = apps.reduce((s, a) => s + a.totalRequested, 0);
  const approvedApps = apps.filter((a) => a.status === "approved" || a.status === "paid");
  const approved = approvedApps.reduce((s, a) => s + (a.approvedAmount ?? 0), 0);
  const paid = apps.filter((a) => a.status === "paid").reduce((s, a) => s + (a.approvedAmount ?? 0), 0);

  // Speed and outcomes.
  const decided = apps.filter((a) => a.decidedAt);
  const daysToDecision = decided.map((a) => (a.decidedAt!.getTime() - a.submittedAt.getTime()) / 864e5);
  const outcome = (s: string[]) => apps.filter((a) => s.includes(a.status)).length;

  // Who is applying.
  const characteristics = countMulti(apps, "household_characteristics");
  const extra = [
    { value: "interpreter", label: "Needs an interpreter", count: apps.filter((a) => a.answers.interpreter_needed === "yes").length },
    { value: "referred", label: "Referred by an agency", count: apps.filter((a) => a.wasReferred).length },
    { value: "co_applicant", label: "Has a co-applicant", count: apps.filter((a) => a.answers.has_co_applicant === "yes").length },
  ];
  const counties = new Map<string, number>();
  for (const a of apps) {
    const c = (a.county || "Not given").trim().replace(/\s+county$/i, "");
    const k = c.charAt(0).toUpperCase() + c.slice(1).toLowerCase();
    counties.set(k, (counties.get(k) ?? 0) + 1);
  }
  const incomes = apps.map((a) => num(a.answers.total_household_monthly_income)).filter((x) => x > 0);
  const rents = apps.map((a) => num(a.answers.current_monthly_rent)).filter((x) => x > 0);

  return {
    count: n,
    money: {
      requested,
      approved,
      paid,
      averageRequest: n ? requested / n : 0,
      byType: [...byType.entries()]
        .map(([value, amount]) => ({ value, label: optionLabel("financial_types", value), amount }))
        .sort((x, y) => y.amount - x.amount),
    },
    outcomes: {
      decided: decided.length,
      medianDaysToDecision: median(daysToDecision),
      approved: outcome(["approved", "paid"]),
      waitlisted: outcome(["waitlisted"]),
      denied: outcome(["denied"]),
      closedOrWithdrawn: outcome(["closed", "withdrawn"]),
    },
    applicants: {
      assistance: countMulti(apps, "assistance_requested"),
      situation: countMulti(apps, "current_situation"),
      characteristics: [...characteristics, ...extra].filter((x) => x.count > 0),
      counties: [...counties.entries()].map(([label, count]) => ({ label, count })).sort((x, y) => y.count - x.count).slice(0, 8),
      averageHousehold: n ? apps.reduce((s, a) => s + a.householdSize, 0) / n : 0,
      medianMonthlyIncome: median(incomes),
      medianRent: median(rents),
    },
  };
}
