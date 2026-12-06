'use server';
import { run, str } from '@/lib/action-helpers';
import { guard } from '@/lib/auth';
import { getIntegration, setIntegration, audit } from '@/lib/core';
import { testGoogle } from '@/lib/google';
import { testPeopleHum } from '@/lib/peoplehum';

export async function saveGoogleAction(fd: FormData) {
  await run('/integrations', async () => {
    const u = await guard('hr_admin');
    const cur = await getIntegration('google');
    const json = String(fd.get('service_account_json') || '').trim();
    if (json) { try { const j = JSON.parse(json); if (!j.client_email || !j.private_key) throw 0; } catch { throw new Error('Service account JSON must contain client_email and private_key'); } }
    await setIntegration('google', { ...cur, service_account_json: json || cur.service_account_json, impersonate_user: str(fd, 'impersonate_user'), drive_root_folder_id: str(fd, 'drive_root_folder_id'), sheet_id: str(fd, 'sheet_id'), sheet_tab: str(fd, 'sheet_tab') || 'HR Master', sender_name: str(fd, 'sender_name'), forms_url: str(fd, 'forms_url') });
    await audit(u.email, 'integration_saved', 'integration', 'google');
    return 'Google settings saved (credentials stored encrypted)';
  });
}
export async function testGoogleAction(fd: FormData) {
  await run('/integrations', async () => { await guard('hr_admin'); return '✔ ' + (await testGoogle(str(fd, 'which') as any)); });
}
export async function savePeopleHumAction(fd: FormData) {
  await run('/integrations', async () => {
    const u = await guard('hr_admin');
    const cur = await getIntegration('peoplehum');
    const map = str(fd, 'field_map');
    if (map) { try { const m = JSON.parse(map); if (typeof m !== 'object') throw 0; } catch { throw new Error('Field mapping must be valid JSON, e.g. {"employee_name":"fullName"}'); } }
    await setIntegration('peoplehum', { ...cur, base_url: str(fd, 'base_url'), api_key: str(fd, 'api_key') || cur.api_key, auth_header: str(fd, 'auth_header') || 'Authorization', auth_prefix: String(fd.get('auth_prefix') ?? 'Bearer '), resignations_path: str(fd, 'resignations_path'), test_path: str(fd, 'test_path'), list_key: str(fd, 'list_key'), field_map: map, method: 'GET' });
    await audit(u.email, 'integration_saved', 'integration', 'peoplehum');
    return 'PeopleHum settings saved';
  });
}
export async function testPeopleHumAction() {
  await run('/integrations', async () => { await guard('hr_admin'); return '✔ ' + (await testPeopleHum()); });
}
