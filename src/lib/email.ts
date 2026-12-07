import { q, one } from './db';
import { enc, dec } from './crypto';
import { automation, notify, audit } from './core';
import { esc, appUrl, fmtDT } from './util';
import { readFileById } from './storage';
import { gmailSend } from './google';

export const PLACEHOLDERS = [
  'candidate_name', 'employee_name', 'designation', 'department', 'sub_department', 'reporting_manager', 'date_of_joining', 'reporting_time', 'office_location', 'hr_contact',
  'joining_instructions', 'offer_link', 'portal_link', 'day1_link', 'accept_deadline', 'pending_items', 'correction_items', 'laptop_requirements', 'additional_assets',
  'employee_id', 'official_email', 'resignation_date', 'last_working_day', 'notice_period', 'pending_tasks', 'fnf_due_date', 'days_remaining', 'approval_deadline', 'app_link',
  'candidate_email', 'manager_email', 'hr_email', 'payroll_email', 'it_email', 'hr_admin_email', 'personal_email', 'checklist', 'extra_note',
];

export function render(tpl: string, ctx: Record<string, any>, html = false): string {
  return tpl.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, k) => {
    const v = ctx[k];
    if (v === undefined || v === null || v === '') return html ? '' : '';
    return html && !/_link$/.test(k) ? esc(v) : String(v);
  });
}
const linkify = (s: string) => s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#445c3d;font-weight:600">$1</a>');
export function toHtml(text: string): string {
  const body = linkify(esc(text).replace(/\n/g, '<br>')).replace(/&amp;/g, '&');
  return `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.6;color:#2f3d2b;background:#fffef9;padding:24px"><div style="border-top:4px solid #6b8e5f;padding-top:16px;max-width:600px">${body}<hr style="border:none;border-top:1px solid #e6ede2;margin:24px 0"><div style="font-size:12px;color:#6b8e5f">Vaaree · People Team</div></div></div>`;
}
/** Mask secure links/tokens so logs never contain live access URLs. */
export const redact = (s: string) => s.replace(/(https?:\/\/[^\s]*?\/(?:offer|onboard|joining)\/)[A-Za-z0-9_.\-]+/g, '$1••••••••');

export const resolveRecipients = (s: string, ctx: Record<string, any>) =>
  render(s || '', ctx).split(/[,;]/).map((x) => x.trim()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)).filter((x, i, a) => a.indexOf(x) === i).join(', ');

export async function baseContext(): Promise<Record<string, any>> {
  const a = await automation();
  return { hr_contact: a.hr_contact, office_location: a.office_location, reporting_time: a.reporting_time, joining_instructions: a.joining_instructions, hr_email: a.hr_email, payroll_email: a.payroll_email, it_email: a.it_email, hr_admin_email: a.hr_admin_email, app_link: appUrl() };
}

type SendOpts = { dedupe: string; ref?: { type: string; id: number }; to?: string; cc?: string; attachFileIds?: number[] };
export type SendResult = 'sent' | 'sandbox' | 'duplicate' | 'disabled' | 'held' | 'failed' | 'queued';

export async function sendTemplate(key: string, ctx: Record<string, any>, opts: SendOpts): Promise<SendResult> {
  const t = await one<any>('SELECT * FROM email_templates WHERE key=$1', [key]);
  if (!t || !t.enabled) return 'disabled';
  const full = { ...(await baseContext()), ...ctx };
  const to = resolveRecipients(opts.to ?? t.to_addr, full);
  const cc = resolveRecipients(opts.cc ?? t.cc, full);
  const subject = render(t.subject, full);
  const body = render(t.body, full);
  const atts = [...(t.attachments || []).map((a: any) => a.file_id), ...(opts.attachFileIds || [])].filter(Boolean);
  const gated = key === 'welcome_email' && !t.approved;
  const r = await one<{ id: number }>(
    `INSERT INTO email_log(template_key,to_addr,cc,subject,body_preview,body_enc,attachments,status,dedupe_key,ref_type,ref_id)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [key, to || '(none)', cc, subject, redact(body), enc(body), JSON.stringify(atts), gated ? 'Held' : 'Queued', opts.dedupe, opts.ref?.type ?? null, opts.ref?.id ?? null],
  );
  if (!r) return 'duplicate';
  if (gated) { await notify({ role: 'hr_admin', title: 'Welcome email held – template not approved', body: 'Approve the Welcome email template to release held messages.', link: '/templates/welcome_email', severity: 'warn' }); return 'held'; }
  return attempt(r.id);
}

/** Delivery attempt with retry bookkeeping. */
export async function attempt(id: number): Promise<SendResult> {
  const m = await one<any>('SELECT * FROM email_log WHERE id=$1', [id]);
  if (!m || ['Sent', 'Sandbox'].includes(m.status)) return 'duplicate';
  const a = await automation();
  const mode = a.email_mode || process.env.EMAIL_MODE || 'sandbox';
  try {
    if (m.to_addr === '(none)') throw new Error('No valid recipient resolved for this template');
    if (mode === 'sandbox') {
      await q("UPDATE email_log SET status='Sandbox', attempts=attempts+1, sent_at=now(), error=NULL, next_retry_at=NULL WHERE id=$1", [id]);
      return 'sandbox';
    }
    const body = dec(m.body_enc) || '';
    const attachments: any[] = [];
    for (const fid of m.attachments || []) { const f = await readFileById(fid); if (f) attachments.push({ name: f.meta.file_name, mime: f.meta.mime, data: f.data }); }
    await gmailSend({ to: m.to_addr, cc: m.cc || undefined, subject: m.subject, text: body, html: toHtml(body), attachments });
    await q("UPDATE email_log SET status='Sent', attempts=attempts+1, sent_at=now(), error=NULL, next_retry_at=NULL WHERE id=$1", [id]);
    return 'sent';
  } catch (e: any) {
    const n = m.attempts + 1;
    const final = n >= 4;
    await q('UPDATE email_log SET status=$2, attempts=$3, error=$4, next_retry_at=$5 WHERE id=$1', [id, final ? 'Failed' : 'Retrying', n, String(e.message).slice(0, 300), final ? null : new Date(Date.now() + 5 * 60_000 * 2 ** (n - 1))]);
    if (final) await notify({ role: 'hr_admin', title: 'Email delivery failed', body: `“${m.subject}” to ${m.to_addr}: ${e.message}`, link: '/templates?tab=log', severity: 'critical' });
    return 'failed';
  }
}
export async function retryDue() {
  const rows = await q("SELECT id FROM email_log WHERE status='Retrying' AND next_retry_at <= now() ORDER BY id LIMIT 25");
  for (const r of rows) await attempt(r.id);
}
export async function releaseHeld(key: string) {
  for (const r of await q("SELECT id FROM email_log WHERE status='Held' AND template_key=$1", [key])) { await q("UPDATE email_log SET status='Queued' WHERE id=$1", [r.id]); await attempt(r.id); }
}

export const SAMPLE_CTX: Record<string, string> = {
  candidate_name: 'Anaya Rao', employee_name: 'Anaya Rao', designation: 'Senior Visual Designer', department: 'Design', sub_department: 'Brand', reporting_manager: 'Meera Iyer',
  date_of_joining: '05 Jan 2027', reporting_time: '09:30 AM', office_location: 'Vaaree HQ, Bengaluru', hr_contact: 'People Team · people@vaaree.example',
  joining_instructions: 'Carry your original ID proof.', offer_link: 'https://portal.example/offer/••••', portal_link: 'https://portal.example/onboard/••••', day1_link: 'https://portal.example/joining/••••',
  accept_deadline: fmtDT(new Date(Date.now() + 86400000)), pending_items: '• Cancelled Cheque\n• PF Passbook', correction_items: '• Cancelled Cheque – image is blurry', laptop_requirements: 'MacBook Pro 14", 32 GB RAM', additional_assets: 'Monitor, Wacom tablet',
  employee_id: 'VAR0042', official_email: 'anaya.rao@vaaree.example', resignation_date: '01 Feb 2027', last_working_day: '02 Apr 2027', notice_period: '60 days', pending_tasks: '• Payroll clearance', fnf_due_date: '02 May 2027', days_remaining: '12', approval_deadline: '08 Feb 2027', checklist: '• Official email deactivation\n• Google Workspace access revocation', extra_note: '',
};

// ---------- Seed templates ----------
const SIGN = '\n\nWarm regards,\nPeople Team, Vaaree\n{{hr_contact}}';
export const DEFAULT_TEMPLATES: { key: string; name: string; trigger: string; subject: string; body: string; to: string; cc?: string }[] = [
  { key: 'offer_release', name: 'Offer release', trigger: 'On offer release', to: '{{candidate_email}}', cc: '{{hr_email}}',
    subject: 'Your offer from Vaaree – {{designation}}',
    body: 'Dear {{candidate_name}},\n\nWe are delighted to offer you the position of {{designation}} ({{department}}) at Vaaree, reporting to {{reporting_manager}}, with a proposed joining date of {{date_of_joining}}.\n\nYour offer letter is attached. Please accept or decline the offer using your secure link before {{accept_deadline}}:\n{{offer_link}}\n\nThe link is personal to you – please do not forward it.' + SIGN },
  { key: 'offer_reminder', name: 'Offer acceptance reminder', trigger: 'Shortly before the acceptance deadline', to: '{{candidate_email}}',
    subject: 'Reminder: please respond to your Vaaree offer',
    body: 'Dear {{candidate_name}},\n\nThis is a gentle reminder that your offer for {{designation}} needs your response by {{accept_deadline}}.\n\nRespond here: {{offer_link}}' + SIGN },
  { key: 'offer_overdue_hr', name: 'Offer overdue alert (HR)', trigger: 'Offer not accepted within deadline', to: '{{hr_email}}',
    subject: 'Offer acceptance overdue – {{candidate_name}}',
    body: 'Hi team,\n\n{{candidate_name}} ({{designation}}, {{department}}) has not accepted the offer within the deadline ({{accept_deadline}}).\n\nYou can follow up or extend the deadline from the portal:\n{{app_link}}/onboarding' },
  { key: 'prejoining_docs', name: 'Pre-joining documentation', trigger: '48h after offer acceptance', to: '{{candidate_email}}', cc: '{{hr_email}}',
    subject: 'Welcome to Vaaree – complete your pre-joining formalities',
    body: 'Dear {{candidate_name}},\n\nThank you for accepting our offer! To prepare for your joining on {{date_of_joining}}, please complete your onboarding form, PF details and upload your documents in your personal portal:\n{{portal_link}}\n\nPending items:\n{{pending_items}}' + SIGN },
  { key: 'docs_reminder', name: 'Documentation reminder', trigger: 'Every 24h until submissions are complete', to: '{{candidate_email}}',
    subject: 'Reminder: pending pre-joining items for Vaaree',
    body: 'Dear {{candidate_name}},\n\nWe are still waiting for the following:\n{{pending_items}}\n\nComplete them here: {{portal_link}}' + SIGN },
  { key: 'doc_correction', name: 'Document correction request', trigger: 'When HR/Payroll rejects a document', to: '{{candidate_email}}',
    subject: 'Action needed: correction required on your documents',
    body: 'Dear {{candidate_name}},\n\nThe following document(s) need to be re-submitted:\n{{correction_items}}\n\nPlease upload corrected files here: {{portal_link}}' + SIGN },
  { key: 'it_intimation', name: 'IT laptop intimation', trigger: '7 days before joining', to: '{{it_email}}', cc: '{{hr_email}}',
    subject: 'IT preparation required – {{employee_name}} joins {{date_of_joining}}',
    body: 'Hi IT team,\n\nPlease prepare for the following new joiner:\n\nEmployee: {{employee_name}}\nDesignation: {{designation}}\nDepartment: {{department}}\nReporting manager: {{reporting_manager}}\nDate of joining: {{date_of_joining}}\n\nLaptop requirements: {{laptop_requirements}}\nAdditional assets: {{additional_assets}}\n\nChecklist (update status in the portal):\n{{checklist}}\n\n{{app_link}}/tasks' },
  { key: 'welcome_email', name: 'Welcome email', trigger: '24h before joining', to: '{{candidate_email}}', cc: '{{hr_email}}',
    subject: 'Welcome to Vaaree, {{candidate_name}}! See you tomorrow',
    body: 'Dear {{candidate_name}},\n\nWe are thrilled to welcome you to Vaaree as {{designation}}!\n\nDate of joining: {{date_of_joining}}\nReporting time: {{reporting_time}}\nLocation: {{office_location}}\nReporting manager: {{reporting_manager}}\n\nJoining instructions:\n{{joining_instructions}}\n\nFor any help, contact: {{hr_contact}}\n\nWe can’t wait to meet you!\nTeam Vaaree' },
  { key: 'day1_form', name: 'Day 1 HR details form', trigger: 'On the date of joining', to: '{{candidate_email}}',
    subject: 'Day 1 at Vaaree – complete your HR details form',
    body: 'Hi {{employee_name}},\n\nWelcome aboard! Please complete your HR Master Details form today. We have pre-filled what you already shared:\n{{day1_link}}' + SIGN },
  { key: 'resignation_notification', name: 'Resignation notification', trigger: 'Resignation recorded', to: '{{manager_email}}', cc: '{{hr_email}}',
    subject: 'Resignation received – {{employee_name}}',
    body: 'Hi {{reporting_manager}},\n\n{{employee_name}} ({{designation}}, {{department}}) has submitted their resignation on {{resignation_date}}. Proposed last working day: {{last_working_day}} (notice: {{notice_period}}).\n\nPlease confirm or revise the last working day, record knowledge-transfer requirements and handover owners by {{approval_deadline}}:\n{{app_link}}/offboarding' },
  { key: 'manager_reminder', name: 'Manager approval reminder', trigger: 'Every 24h until manager confirms', to: '{{manager_email}}', cc: '',
    subject: 'Reminder: confirm last working day for {{employee_name}}',
    body: 'Hi {{reporting_manager}},\n\nYour confirmation of the last working day for {{employee_name}} is pending (due {{approval_deadline}}).\n\n{{app_link}}/offboarding' },
  { key: 'resignation_acceptance', name: 'Formal resignation acceptance', trigger: 'After HR approval', to: '{{personal_email}}, {{official_email}}', cc: '{{hr_email}}, {{manager_email}}',
    subject: 'Acceptance of resignation – {{employee_name}}',
    body: 'Dear {{employee_name}},\n\nThis is to formally acknowledge and accept your resignation dated {{resignation_date}}. Your last working day with Vaaree will be {{last_working_day}}.\n\nPlease ensure complete knowledge transfer and return of all company assets before your last working day. Your exit formalities and full & final settlement will be processed per company policy.\n\nWe thank you for your contributions and wish you the very best.' + SIGN },
  { key: 'exit_clearance_reminder', name: 'Exit clearance reminder', trigger: 'Before / on last working day', to: '{{manager_email}}, {{hr_email}}, {{it_email}}',
    subject: 'Exit clearance pending – {{employee_name}} (LWD {{last_working_day}})',
    body: 'Hi team,\n\nClearances are pending for {{employee_name}} whose last working day is {{last_working_day}}:\n{{pending_tasks}}\n\nPlease update your tasks: {{app_link}}/tasks' },
  { key: 'it_deactivation', name: 'IT deactivation', trigger: 'Mandatory clearances complete (or escalated)', to: '{{it_email}}', cc: '{{hr_email}}',
    subject: 'Access deactivation required – {{employee_name}}',
    body: 'Hi IT team,\n\nPlease deactivate all access for {{employee_name}} ({{official_email}}), last working day {{last_working_day}}.\n\n{{checklist}}\n\n{{extra_note}}\nConfirm completion in the portal: {{app_link}}/tasks' },
  { key: 'fnf_reminder', name: 'FNF reminder', trigger: 'Every 24h while FNF is pending', to: '{{payroll_email}}, {{hr_email}}',
    subject: 'FNF pending – {{employee_name}} ({{days_remaining}} days left)',
    body: 'Hi Payroll & HR,\n\nFull & final settlement for {{employee_name}} is pending. Deadline: {{fnf_due_date}} ({{days_remaining}} days remaining).\n\nPending:\n{{pending_tasks}}\n\n{{app_link}}/offboarding' },
  { key: 'fnf_escalation', name: 'FNF overdue escalation (HR Admin)', trigger: 'FNF past deadline', to: '{{hr_admin_email}}',
    subject: 'ESCALATION: FNF overdue – {{employee_name}}',
    body: 'FNF for {{employee_name}} was due on {{fnf_due_date}} and is overdue. Pending:\n{{pending_tasks}}\n\n{{app_link}}/offboarding' },
  { key: 'fnf_completion', name: 'FNF completion', trigger: 'FNF paid & statement shared', to: '{{personal_email}}', cc: '{{hr_email}}, {{payroll_email}}',
    subject: 'Your full & final settlement with Vaaree is complete',
    body: 'Dear {{employee_name}},\n\nYour full & final settlement has been processed and your FNF statement has been shared. Your relieving and experience letters will be issued by the People Team.\n\nThank you for being part of Vaaree.' + SIGN },
  { key: 'hr_alert', name: 'HR alert (generic)', trigger: 'Overdue tasks / escalations', to: '{{hr_email}}',
    subject: '{{extra_note}}', body: '{{pending_tasks}}\n\n{{app_link}}/tasks' },
];
export async function seedTemplates() {
  for (const t of DEFAULT_TEMPLATES)
    await q(`INSERT INTO email_templates(key,name,trigger_desc,subject,body,to_addr,cc,approved,approved_by) VALUES($1,$2,$3,$4,$5,$6,$7,TRUE,'system') ON CONFLICT (key) DO NOTHING`, [t.key, t.name, t.trigger, t.subject, t.body, t.to, t.cc ?? '']);
}
