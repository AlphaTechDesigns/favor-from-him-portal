"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from "recharts";

// Validated with the dataviz palette checker (light surface): both pass lightness,
// chroma, CVD (ΔE 15+), normal-vision and 3:1 contrast. Text never uses these.
export const SERIES = { submissions: "#00999A", approved: "#B45309" };
const AXIS = "#5B5C5E";
const GRID = "#EEEEEE";

const dayLabel = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthLabel = (m: string) =>
  new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });

function TipBox({ title, rows }: { title: string; rows: { label: string; value: number; color: string }[] }) {
  return (
    <div className="rounded-xl border border-grey-soft bg-white px-3 py-2 text-[13px] shadow-sm">
      <p className="mb-1 font-normal">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 tabular-nums">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: r.color }} aria-hidden />
          {r.label}: <strong className="font-normal">{r.value}</strong>
        </p>
      ))}
    </div>
  );
}

export function DailyChart({ data, onPickDay, activeDay }: { data: { day: string; count: number }[]; onPickDay: (d: string) => void; activeDay?: string }) {
  const many = data.length > 45;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={many ? 1 : "20%"}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
        <YAxis allowDecimals={false} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
        <Tooltip
          cursor={{ fill: "rgba(0,153,154,0.08)" }}
          content={({ active, payload }) =>
            active && payload?.length ? (
              <TipBox
                title={new Date(`${payload[0].payload.day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", timeZone: "UTC" })}
                rows={[{ label: "Submissions", value: Number(payload[0].value), color: SERIES.submissions }]}
              />
            ) : null
          }
        />
        <Bar
          dataKey="count"
          name="Submissions"
          fill={SERIES.submissions}
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
          cursor="pointer"
          onClick={(d: { payload?: { day: string } }) => d.payload && onPickDay(d.payload.day)}
          shape={(props: unknown) => {
            const p = props as { x: number; y: number; width: number; height: number; payload: { day: string } };
            const dim = activeDay && p.payload.day !== activeDay;
            const r = Math.min(4, p.width / 2, p.height);
            if (p.height <= 0) return <g />;
            return (
              <path
                d={`M${p.x},${p.y + p.height}V${p.y + r}Q${p.x},${p.y} ${p.x + r},${p.y}H${p.x + p.width - r}Q${p.x + p.width},${p.y} ${p.x + p.width},${p.y + r}V${p.y + p.height}Z`}
                fill={SERIES.submissions}
                fillOpacity={dim ? 0.3 : 1}
              />
            );
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MonthlyChart({ data }: { data: { month: string; count: number; approved: number }[] }) {
  const last = data.length - 1;
  const endLabel = (name: string, color: string) =>
    function EndLabel(props: { x?: number | string; y?: number | string; index?: number; value?: number | string }) {
      if (props.index !== last || props.x === undefined || props.y === undefined) return null;
      const x = Number(props.x), y = Number(props.y);
      return (
        <g>
          <circle cx={x} cy={y} r={4} fill={color} stroke="#fff" strokeWidth={2} />
          <text x={x + 8} y={y + 4} fontSize={12} fill="#111">
            {name} {props.value}
          </text>
        </g>
      );
    };
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 12, right: 112, bottom: 0, left: -16 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis allowDecimals={false} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
        <Tooltip
          cursor={{ stroke: AXIS, strokeDasharray: "3 3" }}
          content={({ active, payload }) =>
            active && payload?.length ? (
              <TipBox
                title={new Date(`${payload[0].payload.month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
                rows={[
                  { label: "Submissions", value: payload[0].payload.count, color: SERIES.submissions },
                  { label: "Approved or paid", value: payload[0].payload.approved, color: SERIES.approved },
                ]}
              />
            ) : null
          }
        />
        <Line type="monotone" dataKey="count" name="Submissions" stroke={SERIES.submissions} strokeWidth={2} dot={data.length <= 12 ? { r: 4, fill: SERIES.submissions, stroke: "#fff", strokeWidth: 2 } : false} activeDot={{ r: 6 }}>
          <LabelList dataKey="count" content={endLabel("Submissions", SERIES.submissions)} />
        </Line>
        <Line type="monotone" dataKey="approved" name="Approved or paid" stroke={SERIES.approved} strokeWidth={2} dot={data.length <= 12 ? { r: 4, fill: SERIES.approved, stroke: "#fff", strokeWidth: 2 } : false} activeDot={{ r: 6 }}>
          <LabelList dataKey="approved" content={endLabel("Approved", SERIES.approved)} />
        </Line>
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-4 text-[13px] text-grey-text">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span className="inline-block h-[3px] w-4 rounded-full" style={{ background: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
