"use client";

import clsx from "clsx";
import { fmtDate, fmtUsd } from "./api";
import { PriorityBadge } from "./Badges";
import { SERIES } from "./Charts";

interface QueueItem { id: string; trackingNumber: string; name: string; priority: string; status: string; detail: string }
interface Deadline { id: string; trackingNumber: string; name: string; priority: string; kind: string; date: string; daysLeft: number }
type Bucket<T> = { count: number; items: T[] };
interface Count { label: string; count: number }

export interface InsightsData {
  range: { from: string; to: string };
  queue: {
    deadlines: Bucket<Deadline>;
    safetyUrgent: Bucket<QueueItem>;
    unassigned: Bucket<QueueItem>;
    waitingOnApplicant: Bucket<QueueItem>;
    missingDocs: Bucket<QueueItem>;
    pendingDecision: Bucket<QueueItem>;
    approvedUnpaid: Bucket<QueueItem>;
    aging: Count[];
    workload: { who: string; open: number; urgent: number }[];
    openUndecided: number;
  };
  insights: {
    count: number;
    money: { requested: number; approved: number; paid: number; averageRequest: number; byType: { label: string; amount: number }[] };
    outcomes: { decided: number; medianDaysToDecision: number | null; approved: number; waitlisted: number; denied: number; closedOrWithdrawn: number };
    applicants: {
      assistance: Count[]; situation: Count[]; characteristics: Count[]; counties: Count[];
      averageHousehold: number; medianMonthlyIncome: number | null; medianRent: number | null;
    };
  };
}

const card = "rounded-2xl border border-grey-soft bg-white p-5";
const SHOW = 5;

function when(d: number) {
  if (d < 0) return `${-d} day${d === -1 ? "" : "s"} ago`;
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  return `In ${d} days`;
}

function QueueCard({ title, hint, bucket, onOpen, render, tone }: {
  title: string; hint: string; bucket: Bucket<QueueItem> | Bucket<Deadline>; onOpen: (id: string) => void;
  render?: (i: Deadline) => React.ReactNode; tone?: "alert";
}) {
  const items = bucket.items.slice(0, SHOW) as (QueueItem | Deadline)[];
  return (
    <div className={clsx(card, "flex flex-col", tone === "alert" && bucket.count > 0 && "border-[#E9B48A]")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-[16px]">{title}</h3>
          <p className="text-[12.5px] text-grey-text">{hint}</p>
        </div>
        <span className={clsx("font-display font-bold text-[28px] leading-none tabular-nums", bucket.count === 0 && "text-grey-text")}>{bucket.count}</span>
      </div>
      {items.length > 0 ? (
        <ul className="mt-3 divide-y divide-grey-soft text-[13.5px]">
          {items.map((i, n) => (
            <li key={`${i.id}-${n}`}>
              <button onClick={() => onOpen(i.id)} className="flex w-full items-center gap-2 rounded-lg px-1 py-2 text-left hover:bg-brand-tint/50 focus:bg-brand-tint/60">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{i.name}</span>
                  <span className="block text-[12px] text-grey-text tabular-nums">
                    {i.trackingNumber} · {"daysLeft" in i ? render?.(i) : i.detail}
                  </span>
                </span>
                {i.priority !== "standard" && <PriorityBadge priority={i.priority} />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[13px] text-grey-text">Nothing here right now.</p>
      )}
      {bucket.count > SHOW && <p className="mt-2 text-[12.5px] text-grey-text">+ {bucket.count - SHOW} more</p>}
    </div>
  );
}

/** Horizontal bars, one hue (magnitude); values in text ink beside each bar. */
function Bars({ rows, format = (n: number) => String(n), empty = "No data in this range." }: {
  rows: { label: string; value: number }[]; format?: (n: number) => string; empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-[13px] text-grey-text">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 text-[13.5px]" title={`${r.label}: ${format(r.value)}`}>
          <span className="truncate">{r.label}</span>
          <span className="h-3 rounded-r-[4px] bg-grey-soft/60">
            <span className="block h-3 rounded-r-[4px]" style={{ width: r.value > 0 ? `${Math.max(2, (r.value / max) * 100)}%` : 0, background: SERIES.submissions }} />
          </span>
          <span className="w-16 text-right tabular-nums">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

function Panel({ title, hint, children, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={clsx(card, className)}>
      <h3 className="font-display font-bold text-[16px]">{title}</h3>
      {hint && <p className="mb-3 text-[12.5px] text-grey-text">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </div>
  );
}

export function NeedsAttention({ data, onOpen }: { data: InsightsData | null; onOpen: (id: string) => void }) {
  if (!data) return <div className="h-[220px] animate-pulse rounded-2xl bg-grey-soft/50" />;
  const q = data.queue;
  return (
    <section aria-labelledby="needs-attention" className="space-y-4">
      <div>
        <h2 id="needs-attention" className="font-display font-bold text-[20px]">Needs attention</h2>
        <p className="text-[13px] text-grey-text">Every open application, whatever dates are selected above. Click a name to open it.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <QueueCard
          title="Deadlines in the next 14 days"
          hint="Eviction, utility shutoff, landlord payment"
          bucket={q.deadlines}
          onOpen={onOpen}
          tone="alert"
          render={(d) => (
            <span className={clsx(d.daysLeft <= 3 && "text-[#9A2A1E]")}>
              {d.kind} · {when(d.daysLeft)} ({fmtDate(`${d.date}T12:00:00Z`)})
            </span>
          )}
        />
        <QueueCard title="Safety and urgent" hint="Not yet decided" bucket={q.safetyUrgent} onOpen={onOpen} tone="alert" />
        <QueueCard title="No staff member assigned" hint="Not yet decided" bucket={q.unassigned} onOpen={onOpen} />
        <QueueCard title="Missing required documents" hint="Not yet decided" bucket={q.missingDocs} onOpen={onOpen} />
        <QueueCard title="Waiting on the applicant" hint="Info requested 7 or more days ago" bucket={q.waitingOnApplicant} onOpen={onOpen} />
        <QueueCard title="Ready for a decision" hint="Status is Pending decision" bucket={q.pendingDecision} onOpen={onOpen} />
        <QueueCard title="Approved, not yet paid" hint="Payment to landlord or utility outstanding" bucket={q.approvedUnpaid} onOpen={onOpen} />
        <Panel title="Staff workload" hint={`${q.openUndecided} open, not yet decided`}>
          {q.workload.length ? (
            <table className="w-full text-[13.5px]">
              <thead className="text-[12px] text-grey-text">
                <tr><th className="pb-1 text-left font-normal">Staff member</th><th className="pb-1 text-right font-normal">Open</th><th className="pb-1 text-right font-normal">Urgent</th></tr>
              </thead>
              <tbody>
                {q.workload.map((w) => (
                  <tr key={w.who} className="border-t border-grey-soft">
                    <td className={clsx("truncate py-1.5", w.who === "Unassigned" && "text-[#8A4B00]")}>{w.who}</td>
                    <td className="py-1.5 text-right tabular-nums">{w.open}</td>
                    <td className="py-1.5 text-right tabular-nums">{w.urgent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-[13px] text-grey-text">No open applications.</p>
          )}
        </Panel>
      </div>
      <Panel title="How long open applications have waited" hint="Days since submitted, for applications not yet decided">
        <Bars rows={q.aging.map((a) => ({ label: a.label, value: a.count }))} empty="No open applications." />
      </Panel>
    </section>
  );
}

export function ProgramInsights({ data }: { data: InsightsData | null }) {
  if (!data) return <div className="h-[260px] animate-pulse rounded-2xl bg-grey-soft/50" />;
  const { money, outcomes, applicants, count } = data.insights;
  const pct = (n: number) => (count ? `${n} · ${Math.round((n / count) * 100)}%` : String(n));
  const usd0 = (n: number) => fmtUsd(Math.round(n)).replace(/\.00$/, "");
  const tiles: [string, string, string][] = [
    ["Requested", usd0(money.requested), `${count} application${count === 1 ? "" : "s"}`],
    ["Approved", usd0(money.approved), `${outcomes.approved} approved or paid`],
    ["Paid out", usd0(money.paid), "Status is Paid"],
    ["Average request", usd0(money.averageRequest), "Per application"],
    ["Time to decision", outcomes.medianDaysToDecision == null ? "–" : `${outcomes.medianDaysToDecision.toFixed(1)} days`, `Median of ${outcomes.decided} decided`],
  ];
  return (
    <section aria-labelledby="program-insights" className="space-y-4">
      <div>
        <h2 id="program-insights" className="font-display font-bold text-[20px]">Program insights</h2>
        <p className="text-[13px] text-grey-text">
          Applications submitted {fmtDate(data.range.from)} – {fmtDate(data.range.to)}, with the status and priority filters above.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="rounded-2xl border border-grey-soft bg-white p-4">
            <p className="text-[13px] text-grey-text">{label}</p>
            <p className="mt-1 font-display font-bold text-[26px] leading-none tabular-nums">{value}</p>
            <p className="mt-2 truncate text-[12.5px] text-grey-text">{sub}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Dollars requested by type" hint="From the amounts applicants entered">
          <Bars rows={money.byType.map((t) => ({ label: t.label, value: t.amount }))} format={(n) => fmtUsd(n).replace(/\.00$/, "")} />
        </Panel>
        <Panel title="Help requested" hint="Applicants can choose more than one">
          <Bars rows={applicants.assistance.map((a) => ({ label: a.label.replace(/ assistance$/i, ""), value: a.count }))} format={pct} />
        </Panel>
        <Panel title="Current housing situation" hint="Applicants can choose more than one">
          <Bars rows={applicants.situation.map((a) => ({ label: a.label, value: a.count }))} format={pct} />
        </Panel>
        <Panel title="Outcomes" hint="Current status of applications in this range">
          <Bars
            rows={[
              { label: "Approved or paid", value: outcomes.approved },
              { label: "Waitlisted", value: outcomes.waitlisted },
              { label: "Denied", value: outcomes.denied },
              { label: "Closed or withdrawn", value: outcomes.closedOrWithdrawn },
              { label: "Still open", value: Math.max(0, count - outcomes.approved - outcomes.waitlisted - outcomes.denied - outcomes.closedOrWithdrawn) },
            ].filter((r) => count > 0)}
            format={pct}
          />
        </Panel>
        <Panel title="Households" hint="For grant reports and outreach">
          <Bars rows={applicants.characteristics.map((a) => ({ label: a.label, value: a.count }))} format={pct} />
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-grey-soft pt-3 text-[12.5px] text-grey-text">
            <div><dt>Avg. household</dt><dd className="text-[15px] text-ink tabular-nums">{applicants.averageHousehold ? applicants.averageHousehold.toFixed(1) : "–"}</dd></div>
            <div><dt>Median income / mo</dt><dd className="text-[15px] text-ink tabular-nums">{applicants.medianMonthlyIncome == null ? "–" : fmtUsd(applicants.medianMonthlyIncome).replace(/\.00$/, "")}</dd></div>
            <div><dt>Median rent / mo</dt><dd className="text-[15px] text-ink tabular-nums">{applicants.medianRent == null ? "–" : fmtUsd(applicants.medianRent).replace(/\.00$/, "")}</dd></div>
          </dl>
        </Panel>
        <Panel title="Top counties" hint="Where applicants live now">
          <Bars rows={applicants.counties.map((c) => ({ label: c.label, value: c.count }))} format={pct} />
        </Panel>
      </div>
    </section>
  );
}

