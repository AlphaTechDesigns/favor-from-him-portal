# Favor From Him — Housing Application, Owner Portal & Email Automation

A Next.js 14 (App Router) + TypeScript + Tailwind app with three parts:

| Part | URL | Who |
|---|---|---|
| Housing Assistance Application (2026–27), a 15-step wizard driven by the Stage 1 schema | `/apply` (`/apply?embed=1` inside Wix) | Public |
| Owner Portal: dashboard, charts, table, CSV export, application drawer, status workflow | `/portal` | Allow-listed Google accounts only |
| Email automation: rules, template editor with live preview, delivery log | `/portal/emails` | Owners |

Stack: Prisma + PostgreSQL · Auth.js v5 (Google) · Recharts · Resend · any S3-compatible bucket for documents.

---

## 1. Project map

```
prisma/
  schema.prisma             Data model: applications, files, status history, office review,
                            email templates/rules/outbox, upload tokens, audit log, owners
  seed.ts                   Owners from OWNER_EMAILS + default templates and rules E1–E10
  sql/views.sql             Optional reporting views (daily / monthly counts)
scripts/
  worker.ts                 Background worker: sends due emails, queues the digests
  dev-session.mjs           DEV ONLY: mint a portal session for local testing
public/
  logo.png                  Grey cross logo (from favorfromhim.org)
  embed.js                  Drop-in Wix embed with auto-height iframe
src/
  auth.config.ts            Google provider, PKCE/state/nonce, 30-min idle session, middleware check
  auth.ts                   signIn callback: verified email + allow-list + pinned Google `sub` (+ optional hd)
  middleware.ts             Guards /portal/*, sets the CSRF cookie
  lib/
    form/schema.json        Stage 1 form schema (the single source of truth for fields)
    form/logic.ts           Conditions, required rules, validation, priority, pruning (browser AND server)
    applications.ts         Submit: validate → de-duplicate → encrypt → store → queue E1–E3 (one transaction)
    email/engine.ts         Rule matching, outbox worker, retries, sequence guards, digests
    email/render.ts         Template markup → branded, escaped HTML + plain text
    email/variables.ts      Personalization variables ({{applicant.firstName}}, {{uploadLink}}, …)
    email/defaults.ts       Default templates & rules (E1–E10, reminders, digests, neutral safety template)
    crypto.ts               AES-256-GCM field encryption + HMAC for duplicate matching
    session.ts              requireOwner()/apiOwner(): re-checks the allow-list on every request; CSRF check
    storage.ts              Presigned upload/download (S3, R2, Railway Buckets)
  app/
    apply/…                 Public form, info-request upload page
    portal/…                Login, denied, dashboard, emails
    api/applications        POST submit (rate-limited, honeypot)
    api/uploads/*           Presign, info-request completion
    api/portal/*            Stats, list, detail, reveal, review, status, export, files, email studio
    api/cron/tick           HTTP cron alternative to the worker (Bearer CRON_SECRET)
  components/
    form/                   Wizard, field renderer, confirmation, upload page
    portal/                 Dashboard, charts, drawer, badges
    email/EmailStudio.tsx   Rule editor, template editor, delivery log
```

## 2. Local setup

```bash
cp .env.example .env              # fill in the values (see §3)
npm install
npx prisma migrate deploy         # create tables (migrations in prisma/migrations)
npm run db:seed                   # owners + default email templates/rules
npm run dev                       # http://localhost:3000/apply
npm run worker                    # second terminal: sends emails, runs the 7 AM digest
```

Set `EMAIL_TRANSPORT=log` locally to print emails to the console instead of sending them. In production `RESEND_API_KEY` is required: without it every email fails and is logged as `email.failed`, so a misconfigured server never pretends it sent mail. With no `S3_*` values, uploads go to a temporary local folder. That only works in development, or in production with `ALLOW_DEV_STORAGE=true`, which is for testing only.

## 3. Google OAuth (owner sign-in)

1. In Google Cloud Console, go to **APIs & Services → OAuth consent screen**. Choose **Internal** if favorfromhim.org is on Google Workspace, otherwise External. The only scopes needed are `openid`, `email` and `profile`.
2. Go to **Credentials → Create OAuth client ID → Web application** and set:
   - Authorized JavaScript origin: `https://apply.favorfromhim.org`
   - Authorized redirect URI: `https://apply.favorfromhim.org/api/auth/callback/google`
   - (for local work, also add `http://localhost:3000` and `http://localhost:3000/api/auth/callback/google`)
3. Put the client ID and secret in `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`, and set `AUTH_SECRET` (`openssl rand -base64 32`).
4. Set `OWNER_EMAILS` to the owner's Google address(es), comma-separated. If favorfromhim.org is a Workspace domain, also set `GOOGLE_WORKSPACE_DOMAIN=favorfromhim.org`.

**How access is enforced:**
- A sign-in is refused unless the Google email is verified and matches an *active* `owner_users` row (seeded from `OWNER_EMAILS`), plus the `hd` check when it's set. Refusals are written to `audit_log`.
- The first sign-in pins the Google account ID (`sub`). If an address is later reassigned to a different Google account, it is refused.
- `OWNER_EMAILS` is authoritative for owner accounts. Removing an address from it (and redeploying) revokes that owner, even if they're signed in.
- Every portal page and API call re-reads `owner_users`. Setting `active = false` locks someone out on their next click. Staff accounts are managed only in the database.
- Sessions time out after 30 minutes idle and 8 hours absolute. The cookie is `__Secure-`, HttpOnly and SameSite=Lax, and every portal change requires a matching CSRF token.
- Roles: `owner` can do everything. `staff` can review and change status, but can't record CEO approval, edit templates or rules, or export.

## 4. Deploy (Railway, recommended)

1. Create a project with a **PostgreSQL** service and a **Bucket** (or use Cloudflare R2 or AWS S3).
2. **Web service**: connect the repo. Build command `npm run build`, start command `npx prisma migrate deploy && npm start`. Add every variable from `.env.example`.
3. **Worker service**: same repo and variables, start command `npm run worker`. Alternatively, skip the worker and point a cron at `POST /api/cron/tick` every 1–5 minutes with `Authorization: Bearer $CRON_SECRET`.
4. Run `npm run db:seed` once (from the Railway shell).
5. **Domain**: add `apply.favorfromhim.org` to the web service, then create the CNAME record Railway shows at your DNS provider.
6. **Email (Resend)**: verify favorfromhim.org in Resend (SPF, DKIM and DMARC records), then set `RESEND_API_KEY`, `EMAIL_FROM` and `EMAIL_REPLY_TO`.

## 5. Putting the form on the Wix site

**Option A: link (simplest).** Point the site's "Get Started" button to `https://apply.favorfromhim.org/apply`.

**Option B: embed on a Wix page (recommended for an on-site form).** Use a **Custom Element**, not "Embed HTML". Wix's Embed HTML box is a fixed-height iframe that can't grow with the form, so longer steps would be cut off. A Custom Element can change the page height.

1. In the Wix Editor: **Add Elements → Embed Code → Custom Element**.
2. **Choose Source → Server URL**: `https://apply.favorfromhim.org/ffh-element.js`
3. **Tag Name**: `ffh-apply-form`
4. Stretch it to full width and leave about 900 px of height. It resizes itself on the live site.
5. Publish, then test on the live site (the Editor preview renders custom elements in a sandbox).

Custom Elements need a Wix Premium plan with a connected domain and no Wix ads; favorfromhim.org is already on its own domain. The form tells the element its exact height on every step, so there's no inner scrollbar and no empty gap, and the page scrolls back to the form's top when the step changes. The form may only be framed by favorfromhim.org and Wix hosts (`frame-ancestors` in `next.config.mjs`; extend with `EXTRA_FRAME_ANCESTORS`). The portal can never be framed.

`public/embed.js` does the same for non-Wix pages, using a `<div>` plus a `<script>` tag.

## 6. How the form works

- **Schema-driven.** Every label, option, required rule and condition comes from `src/lib/form/schema.json`. To edit the form, change the JSON. The browser and the server use the same `logic.ts`, so validation can't drift between them.
- **Real-time validation.** Fields the applicant has typed in are checked when they leave the field. Empty required fields are flagged when they press Continue, and the first problem field gets focus. Submitting re-checks every step and jumps to the first step that still has a problem.
- **Conditional logic** from the spec: referral fields and step 14, the landlord, eviction and court fields, every "Other" box, the no-income and "None" options, step 7 (proposed housing) and step 8 (utilities). Step 6 is pre-ticked from step 0, each assistance type gets its own line item automatically, and the co-applicant signature appears when needed. Hidden answers are removed on the server before saving.
- **Drafts** autosave to the applicant's device. Date of birth, SSN digits and uploaded files are never saved in the draft.
- **One application per household** per period: the server matches on email, phone, or last name + date of birth (keyed hash). A match is refused with a kind message and both emails in E4.
- **Priority:** *Safety* if domestic violence or unsafe housing is checked; *Urgent* if unhoused, in a place not meant for habitation, facing eviction, or a payment or shutoff deadline is within 7 days; otherwise *Standard*. Safety cases switch applicant emails to a neutral sender and template.
- **Documents:** 10 MB each, PDF/JPG/PNG/HEIC, presigned straight to the private bucket. A missing document doesn't block submission. The portal flags it, and **Info requested** emails the applicant a 14-day upload link.

## 7. Owner Portal

- **Dashboard:** total, in-range, today, this month and open counts; an interactive **daily bar chart** (click a bar to filter the table to that day) and a **monthly line chart** (submissions vs. approved or paid). Date presets plus custom from/to, and status and priority filters. All days and months are Eastern time.
- **Table:** search (name, email, phone, tracking #, county), sort, pagination, missing-document flags and **CSV export**. The export leaves out DOB, SSN and account numbers and guards against spreadsheet formula injection.
- **Drawer:** *Responses* (every answer, grouped by step; "Reveal" decrypts sensitive fields and is logged) · *Documents* · *Review & status* (the Section 15 office fields, staff signature, Founder/CEO approval stamp, and status changes with a live email preview) · *Activity* (status history and every email sent).
- **Guards:** *Approved* requires the CEO stamp plus an amount and payee. *Paid* requires a payment date and reference. *Denied*, *Waitlisted* and *Closed* require a reason.

## 8. Email Automation Engine

- **Rules** = trigger (new submission, status change, upload, duplicate, daily 7 AM digest, monthly summary) + filters (status, priority) + recipient (applicant, owners, referral worker, custom address) + delay + template.
- **Sequences:** a delayed rule with "cancel if status changes" builds follow-ups. The defaults include a reminder after 7 days and an owner notice after 14 days for *Info requested*, both cancelled automatically once documents arrive.
- **Templates:** a split-screen editor with a formatting toolbar, click-to-insert variables, a live branded preview (normal or neutral layout), a warning for unknown variables, and "Send test to me". Any non-sensitive form answer is available as `{{answers.<field_id>}}`.
- **Reliability:** emails are queued in the same database transaction as the event that causes them (an outbox), then sent by the worker. Each email has a unique key so it never sends twice, and a failure is retried 3 times with backoff. The delivery log shows each email's status, with retry and cancel buttons.
- **Safety:** template text and variables are HTML-escaped, the portal link is removed from applicant emails, and DOB, SSN and account numbers are never available to templates.

## 9. Before go-live checklist

- [ ] Confirm the open decisions in the Stage 1 spec (required fields, the all-six authorizations rule, period dates, retention period).
- [ ] Set `OWNER_EMAILS` to the real owner address(es) and sign in once to pin the account.
- [ ] Verify the sending domain in Resend and send a test from **Email automation → Templates**.
- [ ] Remove `ALLOW_DEV_STORAGE` and `EMAIL_TRANSPORT`, and configure the bucket.
- [ ] After publishing the Wix Custom Element, walk through the live form on a phone and a desktop.
- [ ] Decide how long to keep applications and documents, and schedule deletion accordingly.
