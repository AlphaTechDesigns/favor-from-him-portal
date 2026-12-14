-- Optional reporting views (Stage 1 spec). The dashboard computes the same
-- numbers directly; these are for ad-hoc SQL / BI tools.
-- Apply with:  psql "$DATABASE_URL" -f prisma/sql/views.sql
CREATE OR REPLACE VIEW submission_counts_daily AS
SELECT (submitted_at AT TIME ZONE 'America/New_York')::date AS day,
       count(*) AS submissions,
       count(*) FILTER (WHERE priority <> 'standard') AS priority_submissions
FROM applications
GROUP BY 1;

CREATE OR REPLACE VIEW submission_counts_monthly AS
SELECT date_trunc('month', a.submitted_at AT TIME ZONE 'America/New_York')::date AS month,
       count(*) AS submissions,
       count(*) FILTER (WHERE a.status IN ('approved','paid')) AS approved,
       coalesce(sum(r.approved_amount), 0) AS approved_usd
FROM applications a
LEFT JOIN office_review r ON r.application_id = a.id
GROUP BY 1;
