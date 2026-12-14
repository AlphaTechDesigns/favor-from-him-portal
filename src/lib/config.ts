export const config = {
  appUrl: (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  period: process.env.ASSISTANCE_PERIOD ?? "2026-27",
  periodStart: process.env.PERIOD_START ?? "2026-07-01",
  periodEnd: process.env.PERIOD_END ?? "2027-06-30",
  timezone: process.env.TIMEZONE ?? "America/New_York",
  emailFrom: process.env.EMAIL_FROM ?? "Favor From Him Inc <applications@favorfromhim.org>",
  emailSafeFrom: process.env.EMAIL_SAFE_FROM ?? "Applications <applications@favorfromhim.org>",
  emailReplyTo: process.env.EMAIL_REPLY_TO ?? "djparnell@favorfromhim.org",
  org: {
    name: "Favor From Him Inc.",
    phone: "336-355-8169",
    email: "djparnell@favorfromhim.org",
    site: "https://www.favorfromhim.org",
  },
};

export const STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  info_requested: "Info requested",
  pending_decision: "Pending decision",
  approved: "Approved",
  waitlisted: "Waitlisted",
  denied: "Denied",
  paid: "Paid",
  closed: "Closed",
  withdrawn: "Withdrawn",
};

export const PRIORITY_LABELS: Record<string, string> = { safety: "Safety", urgent: "Urgent", standard: "Standard" };

export const STATUSES = Object.keys(STATUS_LABELS) as Array<keyof typeof STATUS_LABELS>;
