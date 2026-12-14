import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiOwner, isResponse } from "@/lib/session";
import { parseFilters, whereFrom } from "@/lib/portal-query";
import { missingRequiredDocs } from "@/lib/form/logic";

export const dynamic = "force-dynamic";

const SORTS = { submittedAt: "submittedAt", priority: "priority", status: "status", totalRequested: "totalRequested", name: "legalLastName" } as const;

export async function GET(req: Request) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;
  const url = new URL(req.url);
  const f = parseFilters(url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const size = Math.min(100, Math.max(10, Number(url.searchParams.get("size") ?? 25)));
  const sortKey = (url.searchParams.get("sort") ?? "submittedAt") as keyof typeof SORTS;
  const dir = url.searchParams.get("dir") === "asc" ? "asc" : "desc";
  const where = whereFrom(f);

  const [total, rows] = await Promise.all([
    db.application.count({ where }),
    db.application.findMany({
      where,
      orderBy: [{ [SORTS[sortKey] ?? "submittedAt"]: dir }, { submittedAt: "desc" }],
      skip: (page - 1) * size,
      take: size,
      select: {
        id: true, trackingNumber: true, status: true, priority: true, submittedAt: true, legalFirstName: true,
        legalLastName: true, email: true, county: true, householdSize: true, totalRequested: true, wasReferred: true,
        answers: true, _count: { select: { files: true } },
      },
    }),
  ]);

  return NextResponse.json({
    total,
    page,
    size,
    rows: rows.map(({ answers, _count, ...r }) => ({
      ...r,
      totalRequested: Number(r.totalRequested),
      files: _count.files,
      missingDocs: missingRequiredDocs(answers as Record<string, unknown>).length,
      phone: (answers as Record<string, unknown>).phone ?? "",
    })),
  });
}
