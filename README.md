# Vaaree PeopleOps – Employee Lifecycle Portal

Offer release → pre-joining documents & PF → IT prep → welcome → Day 1 → resignation → clearance → deactivation → full & final settlement, in one portal.

**Stack:** Next.js 14 (App Router, server actions + route handlers) · React · Tailwind · PostgreSQL (Supabase or any Postgres; embedded PGlite for zero-config local use) · ExcelJS · Google REST APIs (Gmail/Drive/Sheets) · persistent DB-backed job scheduler. All times use **Asia/Kolkata**.

## Quick start (local, no external services)
```bash
cp .env.example .env        # fill SESSION_SECRET and DATA_ENCRYPTION_KEY (openssl rand -hex 32)
npm install
npm run setup               # applies migrations + loads fictional demo data
npm run dev                 # http://localhost:3000
```
Demo logins (password `Vaaree@2026`, change via `SEED_DEMO_PASSWORD`):
| Role | Email |
|---|---|
| HR Admin | priya.nair@vaaree.example |
| Payroll | rohan.mehta@vaaree.example |
| IT | karthik.s@vaaree.example |
| Reporting Manager | meera.iyer@vaaree.example / arjun.kapoor@vaaree.example |
| Employee | sana.khan@vaaree.example |

Candidates and new joiners have **no login** – they use expiring, revocable secure links. In **Sandbox mode** (default) no email is ever sent: every message is logged and HR Admins can open the full body (with live links) from *Email Templates → Email activity log → View* to click through the candidate journey.

### Try the candidate journey
1. HR → Onboarding → *Release offer*. 2. Email Templates → log → View the offer email, open the `/offer/…` link, accept. 3. Onboarding → candidate → *Re-send portal link* (the documentation email otherwise fires 48 h after acceptance) → open `/onboard/…` from the log. 4. Fill forms, upload documents; review as HR/Payroll; download the PF Excel.

## What is implemented
| Area | Notes |
|---|---|
| Offer stage | Add candidate + offer letter, email with secure accept/decline link, 24 h window, 6 statuses, overdue detection + HR alert, deadline extension, withdraw (revokes links, cancels jobs/tasks) |
| Pre-joining | Docs email +48 h (immediately for short-notice joiners), 24 h reminders listing pending items, stop when complete, restart on rejection, completion %, configurable onboarding form (Settings), 7 individual uploads with EPFO instructions, first-time-employment exception reviewed by Payroll, PF details form (all 27 original fields/order), auto-population across forms, PF Excel written **into your original `templates/PF_DETAILS.xlsx`** |
| IT prep / Welcome / Day 1 | IT intimation 7 days before + checklist + overdue alerts; welcome email 24 h before (template must be approved); Day 1 HR master form (pre-filled, age auto-calculated), configurable employee-ID generator, Day-1 checklist assigned to HR/IT/Payroll, onboarding completes only when all mandatory tasks do |
| Offboarding | PeopleHum (configurable, no assumed endpoints) / CSV·Excel import / manual; manager approval (7 d, 24 h reminders, escalation), HR acceptance (2 d, shortfall, recovery, email sent only after approval), pre-exit checklist, LWD clearance, IT deactivation email (+ forced escalation), FNF tracker (30 d, countdown, daily reminders, HR-Admin escalation, Payroll-only approval & payment) |
| HR master | 38 columns in exact order incl. `Sl.o`, `Martial Status`, duplicate `Kid name/Kid DOB` (unique internal fields `kid1_*`, `kid2_*`); Excel + Google Sheets export |
| Dashboard / Reports | All requested KPIs with green/amber/red, filters (employee, dept, manager, date, status), 7 Excel reports |
| Email | 15 requested templates + 3 internal alerts; edit subject/body/To/CC/attachments/placeholders, preview, approve, test-send; activity log, retries with backoff, duplicate prevention (unique dedupe keys) |
| Security | scrypt passwords + lockout, signed httpOnly sessions, RBAC (UI + server-side checks), AES-256-GCM for Aadhaar/PAN/bank/passport fields, uploads and stored credentials, upload content sniffing, masked values with audited reveal, audit log, retention purge, encrypted backups, privacy notice + consent records, security headers |

## Roles
HR Admin (everything) · Payroll (documents, PF, FNF; approves FNF) · IT (IT/asset/deactivation tasks only) · Reporting Manager (own reports’ resignations/tasks; no payroll/ID data) · Employee (own record) · Candidate (own forms/docs via link).

## Layout
`migrations/` SQL · `src/lib/` domain logic (onboarding, offboarding, automation/jobs, email, google, peopleHum, excel) · `src/app/` pages & server actions · `scripts/` migrate/seed/worker · `templates/` PF template · `docs/` setup & deployment · `tests/` Playwright end-to-end scripts.

See `docs/SETUP.md` (integrations) and `docs/DEPLOYMENT.md` (production, Supabase, scheduler, backups).

## Known limitations (be aware)
* Google (Gmail/Drive/Sheets) and PeopleHum code paths are implemented against their public REST APIs but **could not be tested against live accounts** here – use the *Test* buttons on the Integrations page and keep Sandbox on until they pass.
* Auth is built in (Postgres-backed) rather than Supabase Auth; Supabase is used as the Postgres host.
* The Google Form you referenced requires sign-in, so its questions were not imported; the seeded onboarding form is a sensible equivalent – edit it in *Settings → Onboarding form*.
* Data is encrypted at the field/file level in the app; restrict database access too (see deployment).

## Sign-in
Sign-in is switched OFF by default (open access). Set the environment variable `OPEN_ACCESS=false` to require sign-in again. Aadhaar and PAN are no longer collected; their columns remain in the HR master export but stay blank.
