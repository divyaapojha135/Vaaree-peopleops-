'use server';
import { run, str } from '@/lib/action-helpers';
import { guard } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { audit, saveAutomation, automation } from '@/lib/core';
import { hashPassword } from '@/lib/crypto';
import { DEFAULT_AUTOMATION } from '@/lib/schema';
import { scheduleCandidate, scheduleOfferWatch } from '@/lib/onboarding';
import { scheduleOff } from '@/lib/offboarding';
import { createBackup, runRetention } from '@/lib/backup';
import { kick } from '@/lib/jobs';

const NUMS = ['offer_accept_hours', 'offer_reminder_before_hours', 'docs_email_after_accept_hours', 'docs_reminder_every_hours', 'it_intimation_days_before', 'welcome_hours_before', 'day1_form_offset_hours', 'manager_lwd_days', 'manager_reminder_hours', 'hr_accept_days', 'clearance_reminder_days_before_lwd', 'force_deactivation_after_days', 'fnf_days', 'fnf_reminder_every_hours', 'it_task_overdue_hours', 'default_notice_days'];
export async function saveAutomationAction(fd: FormData) {
  await run('/settings?tab=automation', async () => {
    const u = await guard('hr_admin');
    const patch: any = {};
    for (const k of NUMS) { const v = Number(fd.get(k)); if (!(v >= 0 && v <= 3650)) throw new Error(`Invalid value for ${k}`); patch[k] = v; }
    if (patch.offer_accept_hours < 1 || patch.docs_reminder_every_hours < 1 || patch.manager_reminder_hours < 1 || patch.fnf_reminder_every_hours < 1) throw new Error('Reminder/acceptance intervals must be at least 1 hour');
    for (const k of ['reporting_time', 'office_location', 'office_map_url', 'hr_contact', 'joining_instructions', 'hr_email', 'payroll_email', 'it_email', 'hr_admin_email']) patch[k] = str(fd, k);
    if (patch.office_map_url && !/^https?:\/\//i.test(patch.office_map_url)) throw new Error('Office map link must start with http:// or https://');
    if (!/^\d{2}:\d{2}$/.test(patch.reporting_time)) throw new Error('Reporting time must be HH:MM');
    patch.email_mode = fd.get('email_mode') === 'gmail' ? 'gmail' : 'sandbox';
    await saveAutomation(patch);
    // Reschedule pending automations onto the new timelines
    for (const c of await q("SELECT id FROM candidates WHERE accepted_at IS NOT NULL AND stage NOT IN ('Closed','Completed')")) await scheduleCandidate(c.id);
    for (const c of await q("SELECT id FROM candidates WHERE status IN ('Offer Released','Acceptance Pending')")) await scheduleOfferWatch(c.id);
    for (const o of await q("SELECT id FROM offboarding WHERE stage NOT IN ('Completed','Withdrawn')")) await scheduleOff(o.id);
    await audit(u.email, 'settings_automation', 'settings', 'automation', patch);
    await kick();
    return 'Timelines saved and pending automations rescheduled';
  });
}
export async function resetAutomationAction() {
  await run('/settings?tab=automation', async () => { const u = await guard('hr_admin'); const cur = await automation(); const keep: any = {}; for (const k of ['employee_id_next', 'employee_id_prefix', 'employee_id_pad', 'employee_id_include_year']) keep[k] = (cur as any)[k]; await saveAutomation({ ...DEFAULT_AUTOMATION, ...keep, email_mode: 'sandbox' }); await audit(u.email, 'settings_reset', 'settings', 'automation'); return 'Defaults restored'; });
}
export async function saveEmpIdAction(fd: FormData) {
  await run('/settings?tab=empid', async () => {
    const u = await guard('hr_admin');
    const prefix = str(fd, 'employee_id_prefix').toUpperCase();
    if (!/^[A-Z0-9-]{0,8}$/.test(prefix)) throw new Error('Prefix: up to 8 letters/digits');
    const next = Number(fd.get('employee_id_next')), pad = Number(fd.get('employee_id_pad'));
    if (!(next >= 1) || !(pad >= 1 && pad <= 8)) throw new Error('Invalid sequence or padding');
    await saveAutomation({ employee_id_prefix: prefix, employee_id_next: next, employee_id_pad: pad, employee_id_include_year: !!fd.get('employee_id_include_year') });
    await audit(u.email, 'settings_empid', 'settings', 'employee_id');
  });
}
// ---- form builder ----
export async function saveQuestionAction(fd: FormData) {
  await run('/settings?tab=form', async () => {
    const u = await guard('hr_admin');
    const id = Number(fd.get('id') || 0);
    const label = str(fd, 'label'); if (!label) throw new Error('Question text is required');
    const opts = str(fd, 'options').split(',').map((s) => s.trim()).filter(Boolean);
    const type = str(fd, 'qtype');
    if (['select', 'radio', 'checkbox'].includes(type) && !opts.length) throw new Error('Add comma-separated options for this question type');
    const vals = [str(fd, 'section') || 'General', label, type, JSON.stringify(opts), !!fd.get('required'), str(fd, 'help') || null, str(fd, 'maps_to') || null, Number(fd.get('position')) || 0, !!fd.get('active')];
    if (id) await q('UPDATE form_questions SET section=$2,label=$3,qtype=$4,options=$5,required=$6,help=$7,maps_to=$8,position=$9,active=$10 WHERE id=$1', [id, ...vals]);
    else await q('INSERT INTO form_questions(section,label,qtype,options,required,help,maps_to,position,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', vals);
    await audit(u.email, 'form_question_saved', 'form_question', id || 'new');
    return id ? 'Question updated' : 'Question added';
  });
}
export async function deleteQuestionAction(fd: FormData) {
  await run('/settings?tab=form', async () => { const u = await guard('hr_admin'); await q('DELETE FROM form_questions WHERE id=$1', [Number(fd.get('id'))]); await audit(u.email, 'form_question_deleted', 'form_question', String(fd.get('id'))); return 'Question removed'; });
}
// ---- users ----
export async function saveUserAction(fd: FormData) {
  await run('/settings?tab=users', async () => {
    const u = await guard('hr_admin');
    const email = str(fd, 'email').toLowerCase(), pw = String(fd.get('password') || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Valid email required');
    if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new Error('Password must be 10+ characters with letters and numbers');
    if (!['hr_admin', 'payroll', 'it', 'manager', 'employee'].includes(str(fd, 'role'))) throw new Error('Choose a role');
    const emp = str(fd, 'employee_id') ? await one<any>('SELECT id FROM employees WHERE employee_id=$1', [str(fd, 'employee_id')]) : null;
    await q('INSERT INTO users(email,name,role,password_hash,employee_ref) VALUES($1,$2,$3,$4,$5)', [email, str(fd, 'name'), str(fd, 'role'), hashPassword(pw), emp?.id ?? null]);
    await audit(u.email, 'user_created', 'user', email, { role: str(fd, 'role') });
    return 'User created';
  });
}
export async function toggleUserAction(fd: FormData) {
  await run('/settings?tab=users', async () => {
    const u = await guard('hr_admin'); const id = Number(fd.get('id'));
    if (id === u.id) throw new Error('You cannot deactivate yourself');
    await q('UPDATE users SET active = NOT active WHERE id=$1', [id]); await audit(u.email, 'user_toggled', 'user', id);
  });
}
export async function resetPasswordAction(fd: FormData) {
  await run('/settings?tab=users', async () => {
    const u = await guard('hr_admin'); const pw = String(fd.get('password') || '');
    if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new Error('Password must be 10+ characters with letters and numbers');
    await q('UPDATE users SET password_hash=$2, failed_logins=0, locked_until=NULL WHERE id=$1', [Number(fd.get('id')), hashPassword(pw)]); await audit(u.email, 'password_reset', 'user', String(fd.get('id'))); return 'Password reset';
  });
}
// ---- data ----
export async function saveRetentionAction(fd: FormData) {
  await run('/settings?tab=security', async () => { const u = await guard('hr_admin'); await saveAutomation({ retention_years: Number(fd.get('retention_years')) || 7, candidate_data_retention_days: Number(fd.get('candidate_data_retention_days')) || 180, link_validity_days: Number(fd.get('link_validity_days')) || 30, notice_version: str(fd, 'notice_version') || 'v1.0' }); await audit(u.email, 'settings_retention', 'settings', 'retention'); });
}
export async function purgeAction() {
  await run('/settings?tab=security', async () => { const u = await guard('hr_admin'); const a = await automation(); const n = await runRetention(a.candidate_data_retention_days, u.email); return `Purged personal data of ${n} closed candidate(s)`; });
}
export async function backupAction() {
  await run('/settings?tab=security', async () => { const u = await guard('hr_admin'); const n = await createBackup(u.email); await audit(u.email, 'backup_created', 'backup', n); return 'Encrypted backup created'; });
}
