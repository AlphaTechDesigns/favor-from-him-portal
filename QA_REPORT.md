# QA report: pre-deployment audit (14 Dec 2026)

**Result: ready to deploy once the owner's Google, Resend and storage credentials are added.** All automated suites pass on a fresh database built from `prisma/migrations`. The audit found and fixed six defects, two of them significant (chart dates and Wix embedding).

## What was checked

| Area | Method | Result |
|---|---|---|
| Document coverage | Every paragraph, label and checkbox in the .docx is extracted and matched against what the form actually renders on screen (all branches opened), and Section 15 against the portal | 267/267 items in the schema · 231/231 applicant items on screen · 40/40 office items in the portal |
| Validation rules | Each of the 60 required fields removed one at a time; 8 document-optional fields; 17 format rules; 10 conditional rules; hidden steps | 98/98 |
| Brand styling | Computed styles on the form vs. favorfromhim.org (fonts, weights, colors, button height and radius) | Match; one deliberate difference (below) |
| Iframe layout | The form embedded as a Wix Custom Element and via `embed.js` on a page served as www.favorfromhim.org, walked through all 15 steps at 320, 390, 768, 980 (Wix desktop) and 1440 px | No horizontal overflow, no off-frame elements, frame height = content height at every step · negative control confirmed the check detects overflow |
| Owner sign-in rules | `decideSignIn()` unit tests | 16/16 |
| Route guards | Static scan of all 15 portal API files plus live requests to 20 endpoints and 2 pages with 7 bad session types, a staff session and an owner session | 228/228 |
| Chart time zones | Submissions inserted at 11:30 PM, 12:30 AM and at both 1:30 AMs around the 1 Nov 2026 DST change, plus Nov 30 → Dec 1 | 9/9 day, month and range buckets correct |
| Email reliability | Real outbox engine with the provider simulated: outage, 422 rejection, missing key in production, two workers racing, manual retry (race run 6×) | 13/13 |
| End-to-end | Form submit, duplicate, honeypot, uploads, portal flows, approval guards, CSV, follow-up cancellation | 17/17 + 17/17 |

## Defects found and fixed

1. **Charts put evening submissions on the next day (high).** Timestamps were stored as `timestamp without time zone`, on which Postgres's `AT TIME ZONE` converts the wrong way. Anything after 7–8 PM Eastern was counted on the following day (and the following month at month-end) in the charts, the "Today" tile and the digest. **Fix:** every instant is now `timestamptz` (migration `0001_init`).
2. **Wix "Embed HTML" would clip the form (high).** That Wix element is a fixed-height iframe that can't grow. **Fix:** added `ffh-element.js`, a Wix Custom Element that resizes the page. The README now recommends it.
3. **The iframe grew but never shrank (medium).** It reported `documentElement.scrollHeight`, which is never smaller than the frame, so moving to a shorter step left a large white gap. **Fix:** it now reports the body height.
4. **Date-range edges were off by an hour on DST changeover days (low).** **Fix:** `localDayStart` now reads the time-zone offset at local midnight.
5. **Email delivery gaps (medium).**
   - With no API key in production, emails were silently marked "sent". They now fail loudly.
   - A second worker could re-send an email that another worker was already sending. Claims are now a 5-minute lease, and Resend 6.44 idempotency keys back that up.
   - Permanent errors (bad address, invalid key) used to be retried pointlessly. They now fail immediately.
   - Every outcome is now a JSON log line (`email.sent` / `email.retry` / `email.failed`, recipient domain only).
   - Failures now appear on the dashboard and in the daily digest.
6. **Allow-list removal didn't revoke access (medium).** `OWNER_EMAILS` only seeded accounts. It is now authoritative for owner accounts, at sign-in and on every request.

Smaller fixes:
- The welcome screen now shows the document's "Our Vision".
- The portal now shows Assigned Staff Member, Date Received and Tracking / Case Number.
- The wordmark weight is pinned to regular.
- The 12-month authorization-expiry warning from the spec is now in the daily digest.
- Wix Studio is added to the allowed frame hosts.

## Deliberate difference from the website

The site's buttons are white text on #09D0D0, which has 1.92:1 contrast and fails WCAG AA. The form uses #087F7F (4.82:1). #09D0D0 is kept for the wordmark, accent words, the progress bar and focus rings.

## Not verifiable here (check after credentials are added)

- A real Google sign-in. The rules are unit-tested and routes were tested with signed sessions.
- Real delivery through Resend, including SPF/DKIM. The engine was tested with a simulated provider.
- The S3 bucket. Uploads were tested through the dev store.
- How the Custom Element renders inside the live Wix page. Wix renders custom elements in a sandbox in the Editor, so check this on the published site.
