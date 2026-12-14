-- CreateEnum
CREATE TYPE "Role" AS ENUM ('owner', 'staff');

-- CreateEnum
CREATE TYPE "AppStatus" AS ENUM ('submitted', 'under_review', 'info_requested', 'pending_decision', 'approved', 'waitlisted', 'denied', 'paid', 'closed', 'withdrawn');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('safety', 'urgent', 'standard');

-- CreateEnum
CREATE TYPE "EmailTrigger" AS ENUM ('submitted', 'status_changed', 'files_uploaded', 'duplicate_blocked', 'daily_digest', 'monthly_summary');

-- CreateEnum
CREATE TYPE "Recipient" AS ENUM ('applicant', 'owners', 'referral_worker', 'custom');

-- CreateEnum
CREATE TYPE "EmailStatus" AS ENUM ('queued', 'sent', 'failed', 'cancelled');

-- CreateTable
CREATE TABLE "owner_users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "google_sub" TEXT,
    "name" TEXT,
    "role" "Role" NOT NULL DEFAULT 'owner',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_login_at" TIMESTAMPTZ(3),

    CONSTRAINT "owner_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" TEXT NOT NULL,
    "tracking_number" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" "AppStatus" NOT NULL DEFAULT 'submitted',
    "priority" "Priority" NOT NULL DEFAULT 'standard',
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "legal_first_name" TEXT NOT NULL,
    "legal_last_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone_norm" TEXT NOT NULL,
    "dob_enc" TEXT NOT NULL,
    "dob_hash" TEXT NOT NULL,
    "ssn_last4_enc" TEXT,
    "county" TEXT NOT NULL,
    "household_size" INTEGER NOT NULL,
    "total_requested" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "was_referred" BOOLEAN NOT NULL DEFAULT false,
    "referral_email" TEXT,
    "safety_mode" BOOLEAN NOT NULL DEFAULT false,
    "answers" JSONB NOT NULL,
    "secrets_enc" TEXT,
    "schema_version" TEXT NOT NULL,
    "ip_hash" TEXT,
    "user_agent" TEXT,
    "assigned_to" TEXT,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_files" (
    "id" TEXT NOT NULL,
    "application_id" TEXT,
    "upload_session" TEXT NOT NULL,
    "doc_type" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_via" TEXT NOT NULL DEFAULT 'form',
    "uploaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "status_history" (
    "id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "from_status" "AppStatus",
    "to_status" "AppStatus" NOT NULL,
    "changed_by" TEXT,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "notify_applicant" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "office_review" (
    "application_id" TEXT NOT NULL,
    "checklist" JSONB NOT NULL DEFAULT '[]',
    "eligibility" TEXT,
    "location_outcome" TEXT,
    "financial_outcome" TEXT,
    "funding_source" TEXT,
    "approved_payee" TEXT,
    "approved_amount" DECIMAL(12,2),
    "payment_ref" TEXT,
    "payment_date" DATE,
    "resources_provided" TEXT,
    "denial_reason" TEXT,
    "staff_signed_by" TEXT,
    "staff_signed_at" TIMESTAMPTZ(3),
    "ceo_approved_by" TEXT,
    "ceo_approved_at" TIMESTAMPTZ(3),
    "decision_date" DATE,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "office_review_pkey" PRIMARY KEY ("application_id")
);

-- CreateTable
CREATE TABLE "email_templates" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "system" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "email_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_rules" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "trigger" "EmailTrigger" NOT NULL,
    "status_filter" "AppStatus"[] DEFAULT ARRAY[]::"AppStatus"[],
    "priority_filter" "Priority"[] DEFAULT ARRAY[]::"Priority"[],
    "recipient" "Recipient" NOT NULL,
    "custom_email" TEXT,
    "delay_minutes" INTEGER NOT NULL DEFAULT 0,
    "require_same_status" BOOLEAN NOT NULL DEFAULT false,
    "respect_notify_toggle" BOOLEAN NOT NULL DEFAULT true,
    "template_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "email_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_events" (
    "id" TEXT NOT NULL,
    "application_id" TEXT,
    "rule_id" TEXT,
    "workflow" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "template_key" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "status" "EmailStatus" NOT NULL DEFAULT 'queued',
    "scheduled_for" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "guard_status" "AppStatus",
    "context" JSONB NOT NULL DEFAULT '{}',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "provider_message_id" TEXT,
    "error" TEXT,
    "subject" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(3),

    CONSTRAINT "email_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "upload_tokens" (
    "id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "requested_docs" TEXT[],
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "upload_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT,
    "entity_id" TEXT,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "details" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limits" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "window_end" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "counters" (
    "name" TEXT NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "counters_pkey" PRIMARY KEY ("name")
);

-- CreateIndex
CREATE UNIQUE INDEX "owner_users_email_key" ON "owner_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "owner_users_google_sub_key" ON "owner_users"("google_sub");

-- CreateIndex
CREATE UNIQUE INDEX "applications_tracking_number_key" ON "applications"("tracking_number");

-- CreateIndex
CREATE INDEX "applications_submitted_at_idx" ON "applications"("submitted_at");

-- CreateIndex
CREATE INDEX "applications_status_priority_submitted_at_idx" ON "applications"("status", "priority", "submitted_at");

-- CreateIndex
CREATE INDEX "applications_period_email_idx" ON "applications"("period", "email");

-- CreateIndex
CREATE INDEX "applications_period_phone_norm_idx" ON "applications"("period", "phone_norm");

-- CreateIndex
CREATE INDEX "applications_period_legal_last_name_dob_hash_idx" ON "applications"("period", "legal_last_name", "dob_hash");

-- CreateIndex
CREATE UNIQUE INDEX "application_files_storage_key_key" ON "application_files"("storage_key");

-- CreateIndex
CREATE INDEX "application_files_application_id_idx" ON "application_files"("application_id");

-- CreateIndex
CREATE INDEX "application_files_upload_session_idx" ON "application_files"("upload_session");

-- CreateIndex
CREATE INDEX "status_history_application_id_changed_at_idx" ON "status_history"("application_id", "changed_at");

-- CreateIndex
CREATE UNIQUE INDEX "email_templates_key_key" ON "email_templates"("key");

-- CreateIndex
CREATE UNIQUE INDEX "email_events_idempotency_key_key" ON "email_events"("idempotency_key");

-- CreateIndex
CREATE INDEX "email_events_status_scheduled_for_idx" ON "email_events"("status", "scheduled_for");

-- CreateIndex
CREATE INDEX "email_events_application_id_idx" ON "email_events"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "upload_tokens_token_hash_key" ON "upload_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "audit_log_at_idx" ON "audit_log"("at");

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "owner_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_files" ADD CONSTRAINT "application_files_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "status_history" ADD CONSTRAINT "status_history_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "status_history" ADD CONSTRAINT "status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "owner_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "office_review" ADD CONSTRAINT "office_review_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_rules" ADD CONSTRAINT "email_rules_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "email_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_events" ADD CONSTRAINT "email_events_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_events" ADD CONSTRAINT "email_events_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "email_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upload_tokens" ADD CONSTRAINT "upload_tokens_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "owner_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

