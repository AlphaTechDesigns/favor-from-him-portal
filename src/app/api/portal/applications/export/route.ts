import { db } from "@/lib/db";
import { apiOwner, isResponse } from "@/lib/session";
import { parseFilters, whereFrom } from "@/lib/portal-query";
import { audit, clientIp } from "@/lib/audit";
import { allFields } from "@/lib/form/logic";
import { STATUS_LABELS, PRIORITY_LABELS, config } from "@/lib/config";

export const dynamic = "force-dynamic";

// Spreadsheet-safe CSV cell: quote, double quotes, and neutralise formula injection (=, +, -, @).
function cell(v: unknown): string {
  let s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Owner-only CSV export of the filtered table. Never includes DOB, SSN or account numbers. */
export async function GET(req: Request) {
  const owner = await apiOwner({ role: "owner" });
  if (isResponse(owner)) return owner;
  const f = parseFilters(new URL(req.url));
  const rows = await db.application.findMany({
    where: whereFrom(f),
    orderBy: { submittedAt: "desc" },
    include: { review: true },
    take: 10_000,
  });

  const answerCols = allFields.filter(
    (x) => !x.sensitive && !["content_block", "file", "repeater", "computed", "signature"].includes(x.type),
  );
  const head = [
    "Tracking", "Submitted (ET)", "Status", "Priority", "First name", "Last name", "Email", "County", "Household size",
    "Total requested", "Approved amount", "Approved payee", "Financial outcome", ...answerCols.map((c) => c.label),
  ];
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: config.timezone, dateStyle: "short", timeStyle: "short" });
  const lines = [head.map(cell).join(",")];
  for (const r of rows) {
    const a = r.answers as Record<string, unknown>;
    lines.push(
      [
        r.trackingNumber, fmt.format(r.submittedAt), STATUS_LABELS[r.status], PRIORITY_LABELS[r.priority], r.legalFirstName,
        r.legalLastName, r.email, r.county, r.householdSize, Number(r.totalRequested).toFixed(2),
        r.review?.approvedAmount ? Number(r.review.approvedAmount).toFixed(2) : "", r.review?.approvedPayee, r.review?.financialOutcome,
        ...answerCols.map((c) => a[c.id]),
      ].map(cell).join(","),
    );
  }
  await audit({ action: "applications.export", actorId: owner.id, actorEmail: owner.email, ip: clientIp(req), details: { count: rows.length, filters: JSON.parse(JSON.stringify(f)) } });
  const name = `ffh-applications-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response("﻿" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
}
