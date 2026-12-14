import { z } from "zod";

const statuses = ["submitted", "under_review", "info_requested", "pending_decision", "approved", "waitlisted", "denied", "paid", "closed", "withdrawn"] as const;

export const RuleBody = z
  .object({
    name: z.string().min(1).max(120),
    enabled: z.boolean(),
    trigger: z.enum(["submitted", "status_changed", "files_uploaded", "duplicate_blocked", "daily_digest", "monthly_summary"]),
    statusFilter: z.array(z.enum(statuses)).default([]),
    priorityFilter: z.array(z.enum(["safety", "urgent", "standard"])).default([]),
    recipient: z.enum(["applicant", "owners", "referral_worker", "custom"]),
    customEmail: z.string().email().nullable().optional(),
    delayMinutes: z.number().int().min(0).max(60 * 24 * 90),
    requireSameStatus: z.boolean(),
    respectNotifyToggle: z.boolean(),
    templateId: z.string().uuid(),
  })
  .refine((r) => r.recipient !== "custom" || !!r.customEmail, { message: "Custom recipient needs an email", path: ["customEmail"] })
  .refine((r) => !["daily_digest", "monthly_summary"].includes(r.trigger) || ["owners", "custom"].includes(r.recipient), {
    message: "Digests can only go to owners or a custom address",
    path: ["recipient"],
  });
