import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, isResponse } from "@/lib/session";
import { addDays, parseFilters, whereFrom } from "@/lib/portal-query";
import { todayISO } from "@/lib/form/logic";
import { OPEN_STATUSES, programInsights, workQueue, type InsightApp } from "@/lib/insights";
import type { Answers } from "@/lib/form/types";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

const DECISIONS = ["approved", "denied", "waitlisted", "paid"] as const;

async function load(where: Prisma.ApplicationWhereInput): Promise<InsightApp[]> {
  const rows = await db.application.findMany({
    where,
    select: {
      id: true, trackingNumber: true, legalFirstName: true, legalLastName: true, status: true, priority: true,
      submittedAt: true, totalRequested: true, county: true, householdSize: true, wasReferred: true, answers: true,
      assignedTo: { select: { name: true, email: true } },
      review: { select: { approvedAmount: true } },
      statusHistory: { select: { toStatus: true, changedAt: true }, orderBy: { changedAt: "asc" } },
    },
  });
  return rows.map((r) => {
    const last = r.statusHistory.at(-1);
    const decided = r.statusHistory.find((h) => (DECISIONS as readonly string[]).includes(h.toStatus));
    return {
      id: r.id,
      trackingNumber: r.trackingNumber,
      name: `${r.legalFirstName} ${r.legalLastName}`,
      status: r.status,
      priority: r.priority,
      submittedAt: r.submittedAt,
      totalRequested: Number(r.totalRequested),
      county: r.county,
      householdSize: r.householdSize,
      wasReferred: r.wasReferred,
      assignedTo: r.assignedTo ? r.assignedTo.name || r.assignedTo.email : null,
      answers: r.answers as Answers,
      lastStatusAt: last?.changedAt ?? r.submittedAt,
      decidedAt: decided?.changedAt ?? null,
      approvedAmount: r.review?.approvedAmount != null ? Number(r.review.approvedAmount) : null,
    };
  });
}

/**
 * Admin dashboard data.
 *  - queue: every open application, whatever the date range — work that needs someone today.
 *  - insights: applications submitted in the selected range (status/priority filters apply).
 */
export async function GET(req: Request) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;

  const f = parseFilters(new URL(req.url));
  const to = f.to ?? todayISO();
  const from = f.from ?? addDays(to, -29);

  const [open, inRange] = await Promise.all([
    load({ status: { in: [...OPEN_STATUSES] } }),
    load(whereFrom({ ...f, q: undefined, from, to })),
  ]);

  return NextResponse.json({ range: { from, to }, queue: workQueue(open), insights: programInsights(inRange) });
}
