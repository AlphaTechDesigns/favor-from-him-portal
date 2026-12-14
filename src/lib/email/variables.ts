// Personalization variables available in templates as {{name}}.
// `answers.<fieldId>` exposes any non-sensitive form answer (see the schema JSON for ids).

export interface VariableDef {
  key: string;
  label: string;
  sample: string;
  scope: "application" | "status" | "digest" | "org";
}

export const VARIABLES: VariableDef[] = [
  { key: "applicant.firstName", label: "Applicant first name (preferred name if given)", sample: "Tasha", scope: "application" },
  { key: "applicant.fullName", label: "Applicant legal name", sample: "Tasha M. Reynolds", scope: "application" },
  { key: "applicant.email", label: "Applicant email", sample: "tasha@example.com", scope: "application" },
  { key: "applicant.phone", label: "Applicant phone", sample: "(336) 555-0142", scope: "application" },
  { key: "trackingNumber", label: "Tracking number", sample: "FFH-2627-00042", scope: "application" },
  { key: "submittedDate", label: "Date submitted", sample: "December 14, 2026", scope: "application" },
  { key: "priority", label: "Priority (Safety / Urgent / Standard)", sample: "Urgent", scope: "application" },
  { key: "county", label: "County", sample: "Alamance", scope: "application" },
  { key: "householdSize", label: "Household size", sample: "4", scope: "application" },
  { key: "assistanceRequested", label: "Kinds of help requested", sample: "Security deposit, First month's rent", scope: "application" },
  { key: "totalRequested", label: "Total dollars requested", sample: "$1,850.00", scope: "application" },
  { key: "referral.agency", label: "Referring agency", sample: "Alamance County DSS", scope: "application" },
  { key: "referral.worker", label: "Referral worker name and title", sample: "J. Carter, Case Manager", scope: "application" },
  { key: "missingDocuments", label: "Documents still needed (bulleted)", sample: "- Government-issued photo identification", scope: "application" },
  { key: "portalLink", label: "Link to this application in the Owner Portal (owners only)", sample: "https://apply.favorfromhim.org/portal?app=…", scope: "application" },
  { key: "status", label: "Current status", sample: "Info requested", scope: "status" },
  { key: "previousStatus", label: "Previous status", sample: "Under review", scope: "status" },
  { key: "statusNote", label: "Note written with the status change", sample: "We need a copy of your lease.", scope: "status" },
  { key: "uploadLink", label: "Secure upload link (info requested)", sample: "https://apply.favorfromhim.org/apply/upload/…", scope: "status" },
  { key: "uploadLinkExpires", label: "Upload link expiry date", sample: "December 28, 2026", scope: "status" },
  { key: "requestedDocuments", label: "Documents requested (bulleted)", sample: "- Current lease", scope: "status" },
  { key: "approvedAmount", label: "Approved amount", sample: "$1,200.00", scope: "status" },
  { key: "approvedPayee", label: "Approved payee", sample: "Maple Ridge Apartments", scope: "status" },
  { key: "paymentDate", label: "Payment date", sample: "December 20, 2026", scope: "status" },
  { key: "paymentRef", label: "Payment confirmation", sample: "CHK-10422", scope: "status" },
  { key: "decisionReason", label: "Reason for denial, waitlist or closure", sample: "Funding for deposits is fully committed this month.", scope: "status" },
  { key: "resourcesProvided", label: "Resources / referrals provided", sample: "Alamance County DSS emergency assistance line", scope: "status" },
  { key: "digest.date", label: "Digest date", sample: "December 13, 2026", scope: "digest" },
  { key: "digest.yesterday", label: "Submissions yesterday", sample: "3", scope: "digest" },
  { key: "digest.monthToDate", label: "Submissions month to date", sample: "21", scope: "digest" },
  { key: "digest.openByStatus", label: "Open applications by status (bulleted)", sample: "- Under review: 6", scope: "digest" },
  { key: "digest.deadlines", label: "Deadlines in the next 7 days (bulleted)", sample: "- FFH-2627-00031 · shutoff Dec 18", scope: "digest" },
  { key: "digest.failedEmails", label: "Emails that failed in the last 24 hours", sample: "- All emails delivered", scope: "digest" },
  { key: "digest.authExpiring", label: "12-month authorizations expiring within 30 days", sample: "- None in the next 30 days", scope: "digest" },
  { key: "digest.month", label: "Summary month", sample: "November 2026", scope: "digest" },
  { key: "digest.monthSubmissions", label: "Submissions in month", sample: "64", scope: "digest" },
  { key: "digest.monthApproved", label: "Approved in month", sample: "17", scope: "digest" },
  { key: "digest.monthApprovedUsd", label: "Dollars approved in month", sample: "$18,450.00", scope: "digest" },
  { key: "org.name", label: "Organization name", sample: "Favor From Him Inc.", scope: "org" },
  { key: "org.phone", label: "Office phone", sample: "336-355-8169", scope: "org" },
  { key: "org.email", label: "Office email", sample: "djparnell@favorfromhim.org", scope: "org" },
];

export type Context = Record<string, string>;

export function sampleContext(): Context {
  const ctx: Context = {};
  for (const v of VARIABLES) ctx[v.key] = v.sample;
  ctx["answers.preferred_city_county"] = "Burlington / Alamance";
  return ctx;
}
