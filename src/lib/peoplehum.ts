import { getIntegration } from './core';

/**
 * PeopleHum connector. We deliberately do NOT assume any endpoint: the administrator supplies the base URL, the path of
 * whichever resignation/employee endpoint their PeopleHum plan exposes, the auth header and a field mapping.
 */
export type PHCfg = { base_url?: string; api_key?: string; auth_header?: string; auth_prefix?: string; resignations_path?: string; method?: string; list_key?: string; field_map?: string; test_path?: string };
export const PH_TARGETS = ['emp_code', 'employee_name', 'designation', 'department', 'reporting_manager', 'manager_email', 'resignation_date', 'proposed_lwd', 'notice_period_days', 'reason', 'official_email', 'personal_email'];

async function ph(path: string, cfg: PHCfg) {
  if (!cfg.base_url || !cfg.api_key) throw new Error('PeopleHum base URL / API key not configured');
  const url = new URL(path, cfg.base_url.replace(/\/?$/, '/'));
  if (url.protocol !== 'https:' && !/^(localhost|127\.)/.test(url.hostname)) throw new Error('PeopleHum URL must use https');
  const r = await fetch(url, { method: cfg.method || 'GET', headers: { [cfg.auth_header || 'Authorization']: `${cfg.auth_prefix ?? 'Bearer '}${cfg.api_key}`, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (r.status === 401 || r.status === 403) throw new Error(`PeopleHum denied access (${r.status}) – the API key lacks permission for this endpoint. Use CSV/Excel import or manual entry instead.`);
  if (!r.ok) throw new Error(`PeopleHum responded ${r.status}`);
  return r.json();
}
export async function testPeopleHum() {
  const cfg = (await getIntegration('peoplehum')) as PHCfg;
  if (!cfg.test_path && !cfg.resignations_path) throw new Error('Provide a test path or resignations path');
  await ph(cfg.test_path || cfg.resignations_path!, cfg);
  return 'PeopleHum reachable and credentials accepted';
}
export async function fetchPeopleHumResignations(): Promise<Record<string, any>[]> {
  const cfg = (await getIntegration('peoplehum')) as PHCfg;
  if (!cfg.resignations_path) throw new Error('No resignations endpoint configured. Enter the path from your PeopleHum API documentation in Integrations, or use CSV/Excel import.');
  const data = await ph(cfg.resignations_path, cfg);
  const list: any[] = cfg.list_key ? data?.[cfg.list_key] : Array.isArray(data) ? data : data?.data ?? data?.results ?? [];
  if (!Array.isArray(list)) throw new Error('Response did not contain a list. Set the “list key” in the PeopleHum integration.');
  let map: Record<string, string> = {};
  try { map = JSON.parse(cfg.field_map || '{}'); } catch { throw new Error('Field mapping is not valid JSON'); }
  return list.map((row) => Object.fromEntries(PH_TARGETS.map((t) => [t, map[t] ? row[map[t]] : undefined])));
}
