import type { AppStatus, Prisma, Priority } from "@prisma/client";
import { config, STATUSES } from "@/lib/config";

function tzOffsetMinutes(at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: config.timezone, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value; // e.g. "GMT-05:00"
  const m = name?.match(/GMT([+-])(\d{2}):(\d{2})/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/**
 * UTC instant at which `isoDate` 00:00 begins in the configured time zone.
 * Two passes: the offset must be read AT local midnight, not at noon, or the
 * boundary is an hour off on daylight-saving changeover days.
 */
export function localDayStart(isoDate: string): Date {
  const naive = Date.parse(`${isoDate}T00:00:00Z`);
  let t = naive - tzOffsetMinutes(new Date(naive)) * 60_000;
  t = naive - tzOffsetMinutes(new Date(t)) * 60_000;
  return new Date(t);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface Filters {
  q?: string;
  status?: AppStatus[];
  priority?: Priority[];
  from?: string; // YYYY-MM-DD local
  to?: string; // inclusive
}

export function parseFilters(url: URL): Filters {
  const sp = url.searchParams;
  const list = (k: string) => (sp.get(k) ?? "").split(",").filter(Boolean);
  const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(sp.get(k) ?? "") ? sp.get(k)! : undefined);
  return {
    q: sp.get("q")?.trim().slice(0, 100) || undefined,
    status: list("status").filter((s) => STATUSES.includes(s)) as AppStatus[],
    priority: list("priority").filter((p) => ["safety", "urgent", "standard"].includes(p)) as Priority[],
    from: date("from"),
    to: date("to"),
  };
}

export function whereFrom(f: Filters): Prisma.ApplicationWhereInput {
  const where: Prisma.ApplicationWhereInput = {};
  if (f.status?.length) where.status = { in: f.status };
  if (f.priority?.length) where.priority = { in: f.priority };
  if (f.from || f.to) {
    where.submittedAt = {
      ...(f.from ? { gte: localDayStart(f.from) } : {}),
      ...(f.to ? { lt: localDayStart(addDays(f.to, 1)) } : {}),
    };
  }
  if (f.q) {
    const q = f.q;
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { trackingNumber: { contains: q, mode: "insensitive" } },
      { legalFirstName: { contains: q, mode: "insensitive" } },
      { legalLastName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { county: { contains: q, mode: "insensitive" } },
      ...(digits.length >= 4 ? [{ phoneNorm: { contains: digits } }] : []),
    ];
  }
  return where;
}
