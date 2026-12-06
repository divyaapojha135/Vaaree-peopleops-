import { q, one } from './db';

/** Persistent job queue helpers. Jobs live in Postgres so they survive restarts; dedupe_key makes scheduling idempotent. */
export async function scheduleJob(kind: string, dedupe: string, runAt: Date, ref: { type: string; id: number }, payload: any = {}, opts: { revive?: boolean } = {}) {
  await q(
    `INSERT INTO jobs(kind,dedupe_key,run_at,payload,ref_type,ref_id) VALUES($1,$2,$3,$4,$5,$6)
     ON CONFLICT (dedupe_key) DO UPDATE SET run_at=$3, payload=$4,
       status = CASE WHEN jobs.status IN ('pending','failed') OR $7 THEN 'pending' ELSE jobs.status END,
       attempts = CASE WHEN $7 THEN 0 ELSE jobs.attempts END
     WHERE jobs.status IN ('pending','failed') OR $7`,
    [kind, dedupe, runAt, JSON.stringify(payload), ref.type, ref.id, !!opts.revive],
  );
}
export async function cancelJobs(refType: string, refId: number, kinds?: string[]) {
  await q(`UPDATE jobs SET status='cancelled', done_at=now() WHERE ref_type=$1 AND ref_id=$2 AND status IN ('pending','failed') ${kinds ? 'AND kind = ANY($3)' : ''}`, kinds ? [refType, refId, kinds] : [refType, refId]);
}
export async function hasPending(refType: string, refId: number, kind: string) {
  return !!(await one("SELECT 1 FROM jobs WHERE ref_type=$1 AND ref_id=$2 AND kind=$3 AND status='pending'", [refType, refId, kind]));
}
/** Run due jobs right now (used after user actions so demo/sandbox feels immediate; the worker/cron also calls it). */
export async function kick() {
  const m = await import('./automation');
  return m.tick();
}
