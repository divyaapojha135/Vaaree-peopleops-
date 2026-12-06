# Setup & integrations

## 1. Environment
Copy `.env.example` → `.env`. Required in production: `SESSION_SECRET`, `DATA_ENCRYPTION_KEY` (64 hex), `DATABASE_URL`, `APP_URL`, `CRON_SECRET`. **Losing `DATA_ENCRYPTION_KEY` makes encrypted data unrecoverable – back it up in a secret manager.**

## 2. Database
`npm run migrate` applies `migrations/*.sql` (idempotent, tracked in `schema_migrations`). With `DATABASE_URL` empty, an embedded Postgres is used in `./.data` (dev only). `npm run seed` loads fictional data (`npm run seed:reset` wipes and reloads).
Supabase: create a project → Settings → Database → copy the connection string into `DATABASE_URL` → `npm run migrate`. Keep Row-Level Security **enabled with no public policies** on all tables (the app connects server-side; never expose the anon key to these tables).

## 3. Google Workspace
1. Google Cloud → create a project, enable **Gmail API, Drive API, Sheets API**.
2. Create a **service account**, download the JSON key.
3. Workspace Admin → Security → API controls → **Domain-wide delegation**: add the service account client ID with scopes
   `https://www.googleapis.com/auth/gmail.send`, `https://www.googleapis.com/auth/drive`, `https://www.googleapis.com/auth/spreadsheets`.
4. In *Integrations → Google*: paste the JSON, set the sender mailbox (e.g. `people@vaaree.com`), Drive root folder ID (a restricted folder), HR-master Sheet ID. Use the four **Test** buttons.
5. *Settings → Automation → Email mode → Live* only after tests pass.

Drive: one private folder per candidate is created at offer acceptance, shared only with the HR and Payroll mailboxes configured in Settings (no link-sharing). Every upload is mirrored by a background job; the encrypted private copy remains the source of truth.

## 4. PeopleHum
*Integrations → PeopleHum*: base URL, API key, auth header/prefix, the resignation endpoint path your plan allows, optional list key, and a JSON field map, e.g. `{"employee_name":"fullName","resignation_date":"resignedOn"}`. If PeopleHum denies the key you get a clear message – use CSV/Excel import or manual entry (Offboarding page).

## 5. Customising
* Timelines, contacts, email mode: *Settings → Automation timelines* (saving reschedules pending jobs).
* Onboarding questions: *Settings → Onboarding form* (set an “auto-populate key” so answers pre-fill later forms).
* Employee ID format: *Settings → Employee ID*.
* Email wording & recipients: *Email Templates*. The welcome email is held until approved.
* PF Excel: replace `templates/PF_DETAILS.xlsx` with an updated template (keep the same column order).
