import { q, one } from './db';
import { DEFAULT_AUTOMATION, Automation } from './schema';
import { enc, dec } from './crypto';

export async function getSetting<T = any>(key: string, fallback: T): Promise<T> {
  const r = await one<{ value: any }>('SELECT value FROM settings WHERE key=$1', [key]);
  return r ? (r.value as T) : fallback;
}
export async function setSetting(key: string, value: any) {
  await q('INSERT INTO settings(key,value,updated_at) VALUES($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()', [key, JSON.stringify(value)]);
}
export async function automation(): Promise<Automation> {
  return { ...DEFAULT_AUTOMATION, ...(await getSetting('automation', {})) };
}
export async function saveAutomation(patch: Partial<Automation>) {
  const cur = await getSetting('automation', {});
  await setSetting('automation', { ...cur, ...patch });
}
/** Encrypted integration credentials. */
export async function getIntegration(name: string): Promise<Record<string, any>> {
  const r = await getSetting<{ enc?: string }>('integration:' + name, {});
  if (!r.enc) return {};
  try { return JSON.parse(dec(r.enc) || '{}'); } catch { return {}; }
}
export async function setIntegration(name: string, cfg: Record<string, any>) {
  await setSetting('integration:' + name, { enc: enc(JSON.stringify(cfg)), updated: new Date().toISOString() });
}

export async function audit(actor: string, action: string, entity?: string, entityId?: string | number, detail: any = {}) {
  // Never log secrets: strip obvious sensitive keys
  const safe = JSON.parse(JSON.stringify(detail, (k, v) => (/pass|secret|token|aadhaar|aadhar|pan|bank|acct|key|credential/i.test(k) ? '[redacted]' : v)));
  await q('INSERT INTO audit_logs(actor,action,entity,entity_id,detail) VALUES($1,$2,$3,$4,$5)', [actor, action, entity ?? null, entityId != null ? String(entityId) : null, JSON.stringify(safe)]);
}
export async function notify(opts: { role?: string; email?: string; title: string; body?: string; link?: string; severity?: 'info' | 'warn' | 'critical' }) {
  await q('INSERT INTO notifications(to_role,to_email,title,body,link,severity) VALUES($1,$2,$3,$4,$5,$6)', [opts.role ?? null, opts.email ?? null, opts.title, opts.body ?? null, opts.link ?? null, opts.severity ?? 'info']);
}

export async function nextEmployeeId(): Promise<string> {
  const a = await automation();
  const n = a.employee_id_next;
  await saveAutomation({ employee_id_next: n + 1 });
  const yr = a.employee_id_include_year ? String(new Date().getFullYear()).slice(2) : '';
  return `${a.employee_id_prefix}${yr}${String(n).padStart(a.employee_id_pad, '0')}`;
}
