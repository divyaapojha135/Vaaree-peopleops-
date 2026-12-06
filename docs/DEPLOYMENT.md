# Deployment

## Topology
One Node.js service (Next.js) + PostgreSQL + a persistent volume for `STORAGE_DIR` (encrypted uploads/backups). Any container platform works (Fly.io, Railway, Render, ECS, a VM). Serverless-only hosts (Vercel) are **not** suitable for the file storage unless you swap `src/lib/storage.ts` for an object store (S3/GCS/Supabase Storage – bytes are already encrypted before write).

```bash
npm ci && npm run build
npm run migrate
npm run start            # PORT 3000
```
Behind HTTPS only (cookies are `secure` in production). Set `APP_URL` to the public https URL – it is embedded in candidate links.

## Scheduler (persistent background jobs)
Jobs live in the `jobs` table, so nothing is lost on restart. Pick one:
1. **Default**: the web process drains due jobs every 60 s (`src/instrumentation-node.ts`). Run exactly one instance, or…
2. **Dedicated worker**: set `DISABLE_INPROCESS_SCHEDULER=1` on web instances and run `npm run worker` as a separate process (30 s tick; safe with multiple web replicas – claims use `FOR UPDATE SKIP LOCKED`).
3. **External cron**: call `POST /api/cron/tick` with `Authorization: Bearer $CRON_SECRET` every minute.

## Security checklist
* Strong random `SESSION_SECRET`, `DATA_ENCRYPTION_KEY`, `CRON_SECRET`; store in a secret manager; rotate the session secret to log everyone out.
* Postgres reachable only from the app; TLS on; least-privilege DB role; Supabase RLS on with no public policies.
* Encrypt the volume at rest; restrict OS access to `STORAGE_DIR`.
* Create real users in *Settings → Users*, then **disable or delete all demo users** and never run `seed` in production.
* Keep Email mode = Sandbox until Gmail passes its test; Drive root folder must itself be restricted.
* Review *Settings → Audit log* periodically (reveals, downloads, exports are logged).

## Backups & recovery
* Database: enable Supabase PITR/daily backups (or `pg_dump` on a schedule) – this is the primary backup.
* Files: snapshot the `STORAGE_DIR` volume (blobs are AES-256-GCM encrypted).
* App-level: *Settings → Security & data → Create encrypted backup* writes a logical, encrypted export (restore tooling: `decryptBackup` in `src/lib/backup.ts`).
* Test a restore at least quarterly. Without `DATA_ENCRYPTION_KEY` no backup can be read.

## Data retention
*Settings → Security & data*: purge window for declined/withdrawn candidates (deletes files, forms, PF data), employee retention period (policy value; schedule your own review), link validity. Run the purge on a schedule via an external trigger if desired.

## Upgrades
Add new `migrations/00N_*.sql`; `npm run migrate` applies only unapplied files.
