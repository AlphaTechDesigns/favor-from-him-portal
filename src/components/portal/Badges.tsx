import clsx from "clsx";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/lib/config";

const STATUS_STYLE: Record<string, string> = {
  submitted: "bg-[#EEF4FF] text-[#1D3B8B]",
  under_review: "bg-brand-tint text-brand-deep",
  info_requested: "bg-[#FFF4E5] text-[#8A4B00]",
  pending_decision: "bg-[#F3EEFF] text-[#4B2A99]",
  approved: "bg-[#E8F6EC] text-[#1E6B37]",
  paid: "bg-[#E8F6EC] text-[#1E6B37]",
  waitlisted: "bg-[#FFF4E5] text-[#8A4B00]",
  denied: "bg-[#FBECE8] text-[#9A2A1E]",
  closed: "bg-grey-soft text-grey-text",
  withdrawn: "bg-grey-soft text-grey-text",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={clsx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-normal", STATUS_STYLE[status])}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

/** Priority is a status, so it always carries an icon + label, never colour alone. */
export function PriorityBadge({ priority }: { priority: string }) {
  if (priority === "standard") return <span className="text-[13px] text-grey-text">Standard</span>;
  const safety = priority === "safety";
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-normal",
        safety ? "bg-[#FBECE8] text-[#9A2A1E]" : "bg-[#FFF4E5] text-[#8A4B00]",
      )}
    >
      <span aria-hidden>{safety ? "◆" : "▲"}</span>
      {PRIORITY_LABELS[priority]}
    </span>
  );
}
