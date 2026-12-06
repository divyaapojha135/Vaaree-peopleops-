import crypto from 'node:crypto';
import { getIntegration } from './core';

type Cfg = { service_account_json?: string; impersonate_user?: string; drive_root_folder_id?: string; sheet_id?: string; sheet_tab?: string; sender_name?: string; forms_url?: string };
export async function googleCfg(): Promise<Cfg> {
  const c = (await getIntegration('google')) as Cfg;
  return {
    service_account_json: c.service_account_json || process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '',
    impersonate_user: c.impersonate_user || process.env.GOOGLE_IMPERSONATE_USER || '',
    drive_root_folder_id: c.drive_root_folder_id, sheet_id: c.sheet_id, sheet_tab: c.sheet_tab || 'HR Master', sender_name: c.sender_name || 'Vaaree People Team', forms_url: c.forms_url,
  };
}
export const googleConfigured = async () => !!(await googleCfg()).service_account_json;

const cache = new Map<string, { tok: string; exp: number }>();
async function token(scopes: string[], subject?: string): Promise<string> {
  const cfg = await googleCfg();
  if (!cfg.service_account_json) throw new Error('Google service account not configured');
  const sa = JSON.parse(cfg.service_account_json);
  const ck = scopes.join(' ') + '|' + (subject || '');
  const hit = cache.get(ck);
  if (hit && hit.exp > Date.now() + 60_000) return hit.tok;
  const b = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const claim: any = { iss: sa.client_email, scope: scopes.join(' '), aud: sa.token_uri || 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 };
  if (subject) claim.sub = subject;
  const unsigned = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b(claim);
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
  const res = await fetch(claim.aud, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + sig }) });
  const j: any = await res.json();
  if (!res.ok) throw new Error('Google auth failed: ' + (j.error_description || j.error || res.status));
  cache.set(ck, { tok: j.access_token, exp: Date.now() + j.expires_in * 1000 });
  return j.access_token;
}
async function gfetch(url: string, scopes: string[], subject: string | undefined, init: RequestInit = {}) {
  const t = await token(scopes, subject);
  const r = await fetch(url, { ...init, headers: { authorization: 'Bearer ' + t, ...(init.headers || {}) } });
  const txt = await r.text();
  let j: any = {}; try { j = txt ? JSON.parse(txt) : {}; } catch {}
  if (!r.ok) throw new Error(`Google API ${r.status}: ${j.error?.message || txt.slice(0, 200)}`);
  return j;
}

// ---- Gmail ----
export async function gmailSend(a: { to: string; cc?: string; subject: string; text: string; html: string; attachments?: { name: string; mime: string; data: Buffer }[] }) {
  const cfg = await googleCfg();
  if (!cfg.impersonate_user) throw new Error('Sender mailbox (impersonate user) not configured');
  const bnd = 'vp_' + crypto.randomBytes(8).toString('hex');
  const enc2047 = (s: string) => '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=';
  const lines = [
    `From: ${enc2047(cfg.sender_name || 'Vaaree People Team')} <${cfg.impersonate_user}>`, `To: ${a.to}`, ...(a.cc ? [`Cc: ${a.cc}`] : []),
    `Subject: ${enc2047(a.subject)}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${bnd}"`, '',
    `--${bnd}`, 'Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', Buffer.from(a.html).toString('base64').replace(/(.{76})/g, '$1\n'),
  ];
  for (const at of a.attachments || []) lines.push(`--${bnd}`, `Content-Type: ${at.mime}; name="${at.name}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${at.name}"`, '', at.data.toString('base64').replace(/(.{76})/g, '$1\n'));
  lines.push(`--${bnd}--`);
  const raw = Buffer.from(lines.join('\r\n')).toString('base64url');
  return gfetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', ['https://www.googleapis.com/auth/gmail.send'], cfg.impersonate_user, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ raw }) });
}

// ---- Drive (restricted folders; never link-shared) ----
const DRIVE = ['https://www.googleapis.com/auth/drive'];
export async function driveCreateFolder(name: string, shareWith: string[]) {
  const cfg = await googleCfg();
  const f = await gfetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,webViewLink', DRIVE, cfg.impersonate_user, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: cfg.drive_root_folder_id ? [cfg.drive_root_folder_id] : undefined, copyRequiresWriterPermission: true }),
  });
  for (const email of shareWith.filter(Boolean)) {
    await gfetch(`https://www.googleapis.com/drive/v3/files/${f.id}/permissions?supportsAllDrives=true&sendNotificationEmail=false`, DRIVE, cfg.impersonate_user, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'user', role: 'reader', emailAddress: email }),
    });
  }
  return f.id as string;
}
export async function driveUpload(folderId: string, name: string, mime: string, data: Buffer) {
  const cfg = await googleCfg();
  const bnd = 'vp' + crypto.randomBytes(8).toString('hex');
  const body = Buffer.concat([
    Buffer.from(`--${bnd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [folderId] })}\r\n--${bnd}\r\nContent-Type: ${mime}\r\n\r\n`), data, Buffer.from(`\r\n--${bnd}--`),
  ]);
  const r = await gfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id', DRIVE, cfg.impersonate_user, { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${bnd}` }, body });
  return r.id as string;
}

// ---- Sheets ----
export async function sheetsReplace(values: any[][]) {
  const cfg = await googleCfg();
  if (!cfg.sheet_id) throw new Error('Google Sheet ID not configured');
  const sc = ['https://www.googleapis.com/auth/spreadsheets'];
  const tab = encodeURIComponent(cfg.sheet_tab || 'HR Master');
  await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${cfg.sheet_id}/values/${tab}:clear`, sc, cfg.impersonate_user, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  return gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${cfg.sheet_id}/values/${tab}!A1?valueInputOption=RAW`, sc, cfg.impersonate_user, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values }) });
}

export async function testGoogle(which: 'auth' | 'gmail' | 'drive' | 'sheets'): Promise<string> {
  const cfg = await googleCfg();
  if (!cfg.service_account_json) throw new Error('No service account JSON saved');
  try { JSON.parse(cfg.service_account_json); } catch { throw new Error('Service account JSON is not valid JSON'); }
  if (which === 'auth') { await token(['https://www.googleapis.com/auth/drive.metadata.readonly'], cfg.impersonate_user); return 'Service account authenticated'; }
  if (which === 'gmail') { await token(['https://www.googleapis.com/auth/gmail.send'], cfg.impersonate_user); return 'Delegated send access granted for ' + cfg.impersonate_user; }
  if (which === 'drive') {
    if (!cfg.drive_root_folder_id) throw new Error('Set a root Drive folder ID first');
    const r = await gfetch(`https://www.googleapis.com/drive/v3/files/${cfg.drive_root_folder_id}?supportsAllDrives=true&fields=name`, DRIVE, cfg.impersonate_user); return 'Root folder found: ' + r.name;
  }
  if (!cfg.sheet_id) throw new Error('Set a Google Sheet ID first');
  const r = await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${cfg.sheet_id}?fields=properties.title`, ['https://www.googleapis.com/auth/spreadsheets'], cfg.impersonate_user); return 'Sheet found: ' + r.properties.title;
}
