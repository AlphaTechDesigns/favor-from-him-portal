// Default templates and rules (E1–E10 from the Stage 1 spec). Seeded once;
// afterwards the owner edits them in Portal → Emails.
import type { AppStatus, EmailTrigger, Priority, Recipient } from "@prisma/client";

export interface TemplateSeed {
  key: string;
  name: string;
  subject: string;
  body: string;
}

const SIGN = "With care,\nThe Favor From Him team";
const NO_GUARANTEE =
  "Please know that submitting an application does not guarantee housing placement, approval, or payment. Even when direct financial help isn't available, we'll do our best to share resources and referrals.";

export const DEFAULT_TEMPLATES: TemplateSeed[] = [
  {
    key: "applicant_confirmation",
    name: "Applicant — application received (E1)",
    subject: "We received your application, {{applicant.firstName}} ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

Thank you for trusting us with your story. We received your Housing Assistance Application on {{submittedDate}}. Your tracking number is **{{trackingNumber}}**. Please keep it for your records.

**What happens next**

- Applications are reviewed in the order received, alongside urgency, eligibility, documentation and available funding.
- If we need anything else, we'll email you a secure link to upload it.
- Approved payments go directly to verified landlords or utility providers, never to applicants.

${NO_GUARANTEE}

Only one application is needed per household. Repeated calls won't speed up review, so please watch your email for updates.

${SIGN}`,
  },
  {
    key: "owner_new_submission",
    name: "Owner — new application alert (E2)",
    subject: "New application {{trackingNumber}} · {{priority}} · {{county}} County",
    body: `A new Housing Assistance Application has arrived.

- Tracking: **{{trackingNumber}}**
- Priority: **{{priority}}**
- County: {{county}}
- Household size: {{householdSize}}
- Help requested: {{assistanceRequested}}
- Total requested: {{totalRequested}}

[[button:Open in Owner Portal|{{portalLink}}]]`,
  },
  {
    key: "referral_copy",
    name: "Referral worker — copy of receipt (E3)",
    subject: "Application received for your client ({{trackingNumber}})",
    body: `Hello,

The application you referred to Favor From Him has been received. The tracking number is **{{trackingNumber}}**, submitted on {{submittedDate}}.

If you need to share documents or updates, please reply to this email and include the tracking number.

${SIGN}`,
  },
  {
    key: "duplicate_applicant",
    name: "Applicant — duplicate application (E4)",
    subject: "You already have an application with us",
    body: `Dear {{applicant.firstName}},

It looks like your household already has an application with us for this assistance period, so you don't need to apply again. We'll be in touch about your existing application.

If something has changed, such as your address, income, or housing, just reply to this email and we'll add it to your file.

${SIGN}`,
  },
  {
    key: "duplicate_owner",
    name: "Owner — duplicate attempt (E4)",
    subject: "Duplicate application blocked · matches {{trackingNumber}}",
    body: `A second application was blocked by the one-application-per-household rule. It matched existing application **{{trackingNumber}}**.

[[button:Open existing application|{{portalLink}}]]`,
  },
  {
    key: "info_requested",
    name: "Applicant — more information needed (E5)",
    subject: "A few more documents for your application ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

We're reviewing your application and need a little more to keep it moving:

{{requestedDocuments}}

{{statusNote}}

[[button:Upload your documents|{{uploadLink}}]]

This secure link works until {{uploadLinkExpires}}. Please send copies, not originals.

${SIGN}`,
  },
  {
    key: "info_reminder",
    name: "Applicant — upload reminder (7 days)",
    subject: "Reminder: documents still needed ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

Just a gentle reminder that we're still waiting on a few documents before we can continue your review:

{{requestedDocuments}}

[[button:Upload your documents|{{uploadLink}}]]

The link works until {{uploadLinkExpires}}.

${SIGN}`,
  },
  {
    key: "info_stalled_owner",
    name: "Owner — info request unanswered (14 days)",
    subject: "No documents yet for {{trackingNumber}} after 14 days",
    body: `Application **{{trackingNumber}}** has been in *Info requested* for 14 days with no upload. The upload link has now expired.

[[button:Review application|{{portalLink}}]]`,
  },
  {
    key: "approved",
    name: "Applicant — approved (E6)",
    subject: "Good news about your application ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

We're glad to share that your application has been **approved** for {{approvedAmount}}.

As promised, the payment will go directly to **{{approvedPayee}}**. Funds are never paid to applicants. We'll let you know once it has been sent.

{{statusNote}}

We're praying for a fresh start for you and your family.

${SIGN}`,
  },
  {
    key: "denied",
    name: "Applicant — not approved (E7)",
    subject: "An update on your application ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

Thank you for your patience. After careful review, we aren't able to provide financial assistance for this application.

{{decisionReason}}

We don't want to leave you without next steps. Here are resources that may help:

{{resourcesProvided}}

${SIGN}`,
  },
  {
    key: "waitlisted",
    name: "Applicant — waitlisted (E7)",
    subject: "Your application is on our waitlist ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

Your application has been placed on our **waitlist**. Funding is limited and can depend on geography, expense type and grant conditions. When resources open up, we review waitlisted applications in order.

{{decisionReason}}

In the meantime, these resources may help:

{{resourcesProvided}}

Please let us know if your address, income or housing situation changes.

${SIGN}`,
  },
  {
    key: "paid",
    name: "Applicant — payment sent (E8)",
    subject: "Payment sent for your application ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

A payment of {{approvedAmount}} was sent to **{{approvedPayee}}** on {{paymentDate}}. Confirmation: {{paymentRef}}.

Welcome home. It has been a privilege to walk alongside you.

${SIGN}`,
  },
  {
    key: "status_update",
    name: "Applicant — general status update (E9)",
    subject: "Your application status: {{status}} ({{trackingNumber}})",
    body: `Dear {{applicant.firstName}},

Your application **{{trackingNumber}}** is now: **{{status}}**.

{{statusNote}}

${SIGN}`,
  },
  {
    key: "files_uploaded_owner",
    name: "Owner — new documents uploaded (E10)",
    subject: "New documents for {{trackingNumber}}",
    body: `The applicant uploaded new documents for **{{trackingNumber}}**. The application is back in *Under review*.

[[button:Review documents|{{portalLink}}]]`,
  },
  {
    key: "daily_digest",
    name: "Owner — daily digest (7:00 AM)",
    subject: "Daily applications digest · {{digest.date}}",
    body: `Good morning! Here's the summary for {{digest.date}}.

- New submissions yesterday: **{{digest.yesterday}}**
- Month to date: **{{digest.monthToDate}}**

**Open applications by status**

{{digest.openByStatus}}

**Payment and shutoff deadlines (next 7 days)**

{{digest.deadlines}}

**Verification authorizations expiring (12-month limit)**

{{digest.authExpiring}}

**Email delivery**

{{digest.failedEmails}}`,
  },
  {
    key: "monthly_summary",
    name: "Owner — monthly summary (1st of month)",
    subject: "Monthly summary · {{digest.month}}",
    body: `Here's how {{digest.month}} went.

- Applications received: **{{digest.monthSubmissions}}**
- Approved: **{{digest.monthApproved}}**
- Dollars approved: **{{digest.monthApprovedUsd}}**`,
  },
  {
    key: "safe_neutral",
    name: "Applicant — neutral message (safety cases)",
    subject: "Your request has been received",
    body: `Hello,

This is a confirmation that your request has been received. Your reference is {{trackingNumber}}.

If you need to reach us, please call during office hours.`,
  },
];

export interface RuleSeed {
  name: string;
  trigger: EmailTrigger;
  recipient: Recipient;
  templateKey: string;
  statusFilter?: AppStatus[];
  priorityFilter?: Priority[];
  delayMinutes?: number;
  requireSameStatus?: boolean;
  respectNotifyToggle?: boolean;
}

const DAY = 24 * 60;

export const DEFAULT_RULES: RuleSeed[] = [
  { name: "E1 · Confirmation to applicant", trigger: "submitted", recipient: "applicant", templateKey: "applicant_confirmation" },
  { name: "E2 · Instant alert to owners", trigger: "submitted", recipient: "owners", templateKey: "owner_new_submission" },
  { name: "E3 · Copy to referral worker", trigger: "submitted", recipient: "referral_worker", templateKey: "referral_copy" },
  { name: "E4 · Duplicate — applicant", trigger: "duplicate_blocked", recipient: "applicant", templateKey: "duplicate_applicant" },
  { name: "E4 · Duplicate — owners", trigger: "duplicate_blocked", recipient: "owners", templateKey: "duplicate_owner" },
  { name: "E5 · Info requested", trigger: "status_changed", statusFilter: ["info_requested"], recipient: "applicant", templateKey: "info_requested" },
  {
    name: "E5 · Reminder after 7 days", trigger: "status_changed", statusFilter: ["info_requested"], recipient: "applicant",
    templateKey: "info_reminder", delayMinutes: 7 * DAY, requireSameStatus: true,
  },
  {
    name: "E5 · Owner notice after 14 days", trigger: "status_changed", statusFilter: ["info_requested"], recipient: "owners",
    templateKey: "info_stalled_owner", delayMinutes: 14 * DAY, requireSameStatus: true, respectNotifyToggle: false,
  },
  { name: "E6 · Approved", trigger: "status_changed", statusFilter: ["approved"], recipient: "applicant", templateKey: "approved" },
  { name: "E7 · Denied", trigger: "status_changed", statusFilter: ["denied"], recipient: "applicant", templateKey: "denied" },
  { name: "E7 · Waitlisted", trigger: "status_changed", statusFilter: ["waitlisted"], recipient: "applicant", templateKey: "waitlisted" },
  { name: "E8 · Payment sent", trigger: "status_changed", statusFilter: ["paid"], recipient: "applicant", templateKey: "paid" },
  {
    name: "E9 · General status update", trigger: "status_changed", statusFilter: ["under_review", "pending_decision", "closed"],
    recipient: "applicant", templateKey: "status_update",
  },
  { name: "E10 · Documents uploaded", trigger: "files_uploaded", recipient: "owners", templateKey: "files_uploaded_owner" },
  { name: "Daily digest", trigger: "daily_digest", recipient: "owners", templateKey: "daily_digest" },
  { name: "Monthly summary", trigger: "monthly_summary", recipient: "owners", templateKey: "monthly_summary" },
];

/** Statuses whose "Notify applicant" toggle starts ON in the status panel (spec: E5–E8). */
export const NOTIFY_DEFAULT_ON: AppStatus[] = ["info_requested", "approved", "denied", "waitlisted", "paid"];
