'use server';
import { run, str } from '@/lib/action-helpers';
import { guard } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { audit } from '@/lib/core';
import { releaseHeld, sendTemplate, attempt, SAMPLE_CTX } from '@/lib/email';
import { saveUpload, deleteFileById } from '@/lib/storage';

export async function saveTemplateAction(fd: FormData) {
  const key = str(fd, 'key');
  await run(`/templates/${key}`, async () => {
    const u = await guard('hr_admin');
    if (!str(fd, 'subject') || !String(fd.get('body') || '').trim()) throw new Error('Subject and body are required');
    await q('UPDATE email_templates SET subject=$2, body=$3, to_addr=$4, cc=$5, enabled=$6, approved=FALSE, approved_by=NULL, approved_at=NULL, updated_at=now() WHERE key=$1', [key, str(fd, 'subject'), String(fd.get('body')), str(fd, 'to_addr'), str(fd, 'cc'), !!fd.get('enabled')]);
    await audit(u.email, 'template_edit', 'email_template', key);
    return 'Template saved – approve it to use it for sending';
  });
}
export async function approveTemplateAction(fd: FormData) {
  const key = str(fd, 'key');
  await run(`/templates/${key}`, async () => {
    const u = await guard('hr_admin');
    await q('UPDATE email_templates SET approved=TRUE, approved_by=$2, approved_at=now() WHERE key=$1', [key, u.email]);
    await releaseHeld(key);
    await audit(u.email, 'template_approved', 'email_template', key);
    return 'Template approved';
  });
}
export async function attachAction(fd: FormData) {
  const key = str(fd, 'key');
  await run(`/templates/${key}`, async () => {
    const u = await guard('hr_admin');
    const fid = await saveUpload(fd.get('file') as File, { owner_type: 'template', owner_id: null, kind: key, by: u.email });
    const f = await one<any>('SELECT file_name FROM files WHERE id=$1', [fid]);
    const t = await one<any>('SELECT attachments FROM email_templates WHERE key=$1', [key]);
    await q('UPDATE email_templates SET attachments=$2, approved=FALSE WHERE key=$1', [key, JSON.stringify([...(t.attachments || []), { file_id: fid, name: f.file_name }])]);
    return 'Attachment added';
  });
}
export async function detachAction(fd: FormData) {
  const key = str(fd, 'key'), fid = Number(fd.get('fid'));
  await run(`/templates/${key}`, async () => {
    await guard('hr_admin');
    const t = await one<any>('SELECT attachments FROM email_templates WHERE key=$1', [key]);
    await q('UPDATE email_templates SET attachments=$2 WHERE key=$1', [key, JSON.stringify((t.attachments || []).filter((a: any) => a.file_id !== fid))]);
    await deleteFileById(fid);
    return 'Attachment removed';
  });
}
export async function testSendAction(fd: FormData) {
  const key = str(fd, 'key');
  await run(`/templates/${key}`, async () => {
    const u = await guard('hr_admin');
    const r = await sendTemplate(key, { ...SAMPLE_CTX, candidate_email: u.email, manager_email: u.email, hr_email: u.email, it_email: u.email, payroll_email: u.email, hr_admin_email: u.email, personal_email: u.email, official_email: u.email }, { dedupe: `test:${key}:${Date.now()}`, to: u.email, cc: '-' });
    return r === 'sandbox' ? 'Test logged in Sandbox (not actually sent)' : `Test email: ${r}`;
  });
}
export async function retryEmailAction(fd: FormData) {
  await run('/templates?tab=log', async () => { await guard('hr_admin'); await q("UPDATE email_log SET status='Retrying', attempts=LEAST(attempts,3) WHERE id=$1 AND status IN ('Failed','Retrying')", [Number(fd.get('id'))]); const r = await attempt(Number(fd.get('id'))); return 'Retry: ' + r; });
}
