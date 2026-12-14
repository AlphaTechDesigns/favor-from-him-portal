import type { Application, OfficeReview } from "@prisma/client";
import { config, STATUS_LABELS, PRIORITY_LABELS } from "@/lib/config";
import { fieldById, missingRequiredDocs, asArray } from "@/lib/form/logic";
import type { Answers, Option } from "@/lib/form/types";
import type { Context } from "./variables";

export const usd = (n: unknown) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(n ?? 0));

export const longDate = (d: Date | string | null | undefined) =>
  d
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: config.timezone }).format(
        typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d,
      )
    : "";

function optionLabels(fieldId: string, values: string[]): string {
  const opts = (fieldById.get(fieldId)?.options as Option[] | undefined) ?? [];
  return values.map((v) => opts.find((o) => o.value === v)?.label ?? v).join(", ");
}

/** Context for one application. Never includes DOB, SSN or account numbers. */
export function applicationContext(
  app: Application & { review?: OfficeReview | null },
  extra: Record<string, unknown> = {},
): Context {
  const a = (app.answers ?? {}) as Answers;
  const ctx: Context = {
    "applicant.firstName": String(a.preferred_name || app.legalFirstName),
    "applicant.fullName": [a.legal_first_name, a.legal_middle_name, a.legal_last_name].filter(Boolean).join(" "),
    "applicant.email": app.email,
    "applicant.phone": String(a.phone ?? ""),
    trackingNumber: app.trackingNumber,
    submittedDate: longDate(app.submittedAt),
    priority: PRIORITY_LABELS[app.priority],
    county: app.county,
    householdSize: String(app.householdSize),
    assistanceRequested: optionLabels("assistance_requested", asArray(a.assistance_requested)),
    totalRequested: usd(app.totalRequested),
    "referral.agency": String(a.ref_agency ?? a.referring_agency_worker ?? ""),
    "referral.worker": String(a.ref_worker_name_title ?? ""),
    missingDocuments: missingRequiredDocs(a).map((f) => `- ${f.label}`).join("\n"),
    portalLink: `${config.appUrl}/portal?app=${app.id}`,
    status: STATUS_LABELS[app.status],
    approvedAmount: app.review?.approvedAmount ? usd(app.review.approvedAmount) : "",
    approvedPayee: app.review?.approvedPayee ?? "",
    paymentDate: app.review?.paymentDate ? longDate(app.review.paymentDate) : "",
    paymentRef: app.review?.paymentRef ?? "",
    decisionReason: app.review?.denialReason ?? "",
    resourcesProvided: app.review?.resourcesProvided ?? "",
    "org.name": config.org.name,
    "org.phone": config.org.phone,
    "org.email": config.org.email,
  };
  // Every non-sensitive answer as answers.<id>
  for (const [k, v] of Object.entries(a)) {
    const f = fieldById.get(k);
    if (!f || f.sensitive || typeof v === "object") continue;
    ctx[`answers.${k}`] =
      f.options && Array.isArray(f.options) ? optionLabels(k, [String(v)]) : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v);
  }
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null) ctx[k] = String(v);
  return ctx;
}
