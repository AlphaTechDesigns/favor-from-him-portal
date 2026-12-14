import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { apiOwner, isResponse } from "@/lib/session";
import { addDays, localDayStart, parseFilters, whereFrom } from "@/lib/portal-query";
import { todayISO } from "@/lib/form/logic";

export const dynamic = "force-dynamic";

/** Totals + per-day and per-month series for the dashboard charts. Days/months are America/New_York. */
export async function GET(req: Request) {
  const owner = await apiOwner();
  if (isResponse(owner)) return owner;

  const f = parseFilters(new URL(req.url));
  const today = todayISO();
  const to = f.to ?? today;
  const from = f.from ?? addDays(to, -29);
  const tz = config.timezone;
  const start = localDayStart(from);
  const end = localDayStart(addDays(to, 1));
  const statusSql = f.status?.length ? Prisma.sql`AND status::text IN (${Prisma.join(f.status)})` : Prisma.empty;
  const prioSql = f.priority?.length ? Prisma.sql`AND priority::text IN (${Prisma.join(f.priority)})` : Prisma.empty;

  const [daily, monthly, totals, byStatus, byPriority] = await Promise.all([
    db.$queryRaw<{ day: string; count: number }[]>`
      SELECT to_char(d, 'YYYY-MM-DD') AS day, coalesce(c.count, 0)::int AS count
      FROM generate_series(${from}::date, ${to}::date, interval '1 day') d
      LEFT JOIN (
        SELECT (submitted_at AT TIME ZONE ${tz})::date AS day, count(*) AS count
        FROM applications WHERE submitted_at >= ${start} AND submitted_at < ${end} ${statusSql} ${prioSql}
        GROUP BY 1
      ) c ON c.day = d::date
      ORDER BY d`,
    db.$queryRaw<{ month: string; count: number; approved: number }[]>`
      SELECT to_char(m, 'YYYY-MM') AS month, coalesce(c.count, 0)::int AS count, coalesce(c.approved, 0)::int AS approved
      FROM generate_series(date_trunc('month', ${from}::date), date_trunc('month', ${to}::date), interval '1 month') m
      LEFT JOIN (
        SELECT date_trunc('month', submitted_at AT TIME ZONE ${tz}) AS month, count(*) AS count,
               count(*) FILTER (WHERE status IN ('approved','paid')) AS approved
        FROM applications WHERE submitted_at >= ${start} AND submitted_at < ${end} ${statusSql} ${prioSql}
        GROUP BY 1
      ) c ON c.month = m
      ORDER BY m`,
    db.$queryRaw<{ all_time: number; today: number; this_month: number; open: number }[]>`
      SELECT count(*)::int AS all_time,
             count(*) FILTER (WHERE (submitted_at AT TIME ZONE ${tz})::date = ${today}::date)::int AS today,
             count(*) FILTER (WHERE date_trunc('month', submitted_at AT TIME ZONE ${tz}) = date_trunc('month', ${today}::date))::int AS this_month,
             count(*) FILTER (WHERE status NOT IN ('closed','withdrawn','denied','paid'))::int AS open
      FROM applications`,
    db.application.groupBy({ by: ["status"], _count: true, where: whereFrom({ ...f, from, to }) }),
    db.application.groupBy({ by: ["priority"], _count: true, where: whereFrom({ ...f, from, to }) }),
  ]);

  const inRange = daily.reduce((s, d) => s + d.count, 0);
  const failedEmails = await db.emailEvent.count({ where: { status: "failed" } });
  return NextResponse.json({
    range: { from, to },
    totals: { ...totals[0], inRange },
    daily,
    monthly,
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count])),
    byPriority: Object.fromEntries(byPriority.map((r) => [r.priority, r._count])),
    failedEmails,
  });
}
