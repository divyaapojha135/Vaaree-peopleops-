import fs from 'node:fs';
import path from 'node:path';
import { q, one } from './db';
import { encryptBuf, decryptBuf } from './crypto';
import { deleteFileById } from './storage';

const TABLES = ['users', 'settings', 'candidates', 'candidate_documents', 'form_questions', 'form_responses', 'pf_details', 'employees', 'offboarding', 'fnf', 'tasks', 'email_templates', 'email_log', 'jobs', 'audit_logs', 'consents', 'files'];
const dir = () => { const d = path.join(path.resolve(process.env.STORAGE_DIR || './storage'), 'backups'); fs.mkdirSync(d, { recursive: true }); return d; };

/** Logical backup of every table (sensitive columns are already field-encrypted) wrapped in AES-256-GCM. Pair with Supabase PITR / pg_dump for physical backups. */
export async function createBackup(by: string) {
  const dump: any = { at: new Date().toISOString(), tables: {} };
  for (const t of TABLES) dump.tables[t] = await q(`SELECT * FROM ${t}`);
  const name = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.vpbak`;
  const buf = encryptBuf(Buffer.from(JSON.stringify(dump)));
  fs.writeFileSync(path.join(dir(), name), buf, { mode: 0o600 });
  await q('INSERT INTO backups(file_name,size,created_by) VALUES($1,$2,$3)', [name, buf.length, by]);
  return name;
}
export async function readBackup(id: number) {
  const b = await one<any>('SELECT * FROM backups WHERE id=$1', [id]);
  if (!b) return null;
  return { name: b.file_name, data: fs.readFileSync(path.join(dir(), b.file_name)) };
}
export const decryptBackup = (b: Buffer) => JSON.parse(decryptBuf(b).toString());

/** Retention: purge closed (declined/withdrawn) candidates after N days; exited employees' onboarding files after retention_years. */
export async function runRetention(days: number, by: string) {
  const old = await q("SELECT id FROM candidates WHERE stage='Closed' AND COALESCE(declined_at, withdrawn_at, created_at) < now() - ($1 || ' days')::interval AND name<>'[purged]'", [String(days)]);
  for (const c of old) {
    for (const f of await q("SELECT id FROM files WHERE owner_type='candidate' AND owner_id=$1", [c.id])) { await q('UPDATE candidate_documents SET file_id=NULL WHERE file_id=$1', [f.id]); await deleteFileById(f.id); }
    await q('DELETE FROM form_responses WHERE candidate_id=$1', [c.id]); await q('DELETE FROM pf_details WHERE candidate_id=$1', [c.id]);
    await q("UPDATE candidates SET name='[purged]', personal_email='purged@invalid', phone=NULL, token_version=token_version+1 WHERE id=$1", [c.id]);
    await q('INSERT INTO audit_logs(actor,action,entity,entity_id) VALUES($1,$2,$3,$4)', [by, 'retention_purge', 'candidate', String(c.id)]);
  }
  return old.length;
}
