import { q, one } from './db';
import { automation, audit, notify, nextEmployeeId } from './core';
import { signToken, verifyToken, enc, dec } from './crypto';
import { sendTemplate, baseContext } from './email';
import { scheduleJob, cancelJobs, hasPending, kick } from './jobs';
import { ensureTasks, setTaskDue, cancelTasks, bullet, openTasks } from './tasks';
import { addHours, addDays, istDate, ymdOf, fmtDT, fmtDate, appUrl, emailOk, phoneOk, todayIST } from './util';
import { DOC_TYPES, docLabel, PF_FIELDS, IT_TASKS, DAY1_TASKS, DAY1_FIELDS } from './schema';
import { saveUpload, readFileById } from './storage';

// ---------------- Secure links ----------------
export async function linkTtlDays() { return (await automation()).link_validity_days; }
export async function candLink(kind: 'offer' | 'onboard' | 'joining', c: { id: number; token_version: number; date_of_joining: any; offer_deadline?: any }) {
  const days = await linkTtlDays();
  let ttl = days * 86400;
  if (kind === 'offer') ttl = Math.max(3600, Math.floor((new Date(c.offer_deadline).getTime() - Date.now()) / 1000) + 7 * 86400);
  else ttl = Math.max(86400, Math.floor((istDate(c.date_of_joining).getTime() - Date.now()) / 1000) + days * 86400);
  return `${appUrl()}/${kind}/${signToken({ k: kind, id: c.id, v: c.token_version }, ttl)}`;
}
export async function candidateFromToken(kind: 'offer' | 'onboard' | 'joining', tok: string) {
  const t = verifyToken<{ k: string; id: number; v: number }>(tok);
  if (!t || t.k !== kind) return { error: 'This link is invalid or has expired. Please contact the People Team for a new link.' as string, c: null as any };
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [t.id]);
  if (!c || c.token_version !== t.v) return { error: 'This link is no longer active. Please contact the People Team.', c: null };
  return { error: null, c };
}

// ---------------- Candidate lifecycle ----------------
export type CandidateInput = { name: string; personal_email: string; phone: string; designation: string; department: string; sub_department?: string; reporting_manager: string; employment_type: string; date_of_joining: string; offer_released_at?: string; laptop_req?: string; additional_assets?: string; office_location?: string; reporting_time?: string };

export async function createCandidate(i: CandidateInput, offerLetter: File | null, actor: string) {
  const errs: string[] = [];
  if (!i.name?.trim()) errs.push('Candidate name is required');
  if (!emailOk(i.personal_email || '')) errs.push('A valid personal email is required');
  if (!phoneOk(i.phone || '')) errs.push('A valid contact number is required');
  if (!i.designation?.trim() || !i.department?.trim()) errs.push('Designation and department are required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date_of_joining || '')) errs.push('Date of joining is required');
  if (errs.length) throw new Error(errs.join('. '));
  const a = await automation();
  const released = i.offer_released_at ? istDate(i.offer_released_at.slice(0, 10), i.offer_released_at.slice(11, 16) || '00:00') : new Date();
  const deadline = addHours(released, a.offer_accept_hours);
  const mgr = await one<any>("SELECT email FROM users WHERE role='manager' AND lower(name)=lower($1)", [i.reporting_manager || '']);
  const c = (await one<any>(
    `INSERT INTO candidates(name,personal_email,phone,designation,department,sub_department,reporting_manager,manager_email,employment_type,date_of_joining,offer_released_at,offer_deadline,laptop_req,additional_assets,office_location,reporting_time,created_by)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
    [i.name.trim(), i.personal_email.trim().toLowerCase(), i.phone.trim(), i.designation.trim(), i.department, i.sub_department || null, i.reporting_manager || null, mgr?.email ?? null, i.employment_type, i.date_of_joining, released, deadline,
      i.laptop_req || null, i.additional_assets || null, i.office_location || a.office_location, i.reporting_time || a.reporting_time, actor]))!;
  if (offerLetter && offerLetter.size) {
    const fid = await saveUpload(offerLetter, { owner_type: 'candidate', owner_id: c.id, kind: 'offer_letter', by: actor });
    await q("INSERT INTO candidate_documents(candidate_id,doc_type,status,file_id) VALUES($1,'offer_letter','Approved',$2) ON CONFLICT DO NOTHING", [c.id, fid]);
  }
  await audit(actor, 'candidate_create', 'candidate', c.id, { name: c.name });
  if (released.getTime() > Date.now() + 60_000) await scheduleJob('offer_send', `cand:${c.id}:offer_send`, released, { type: 'candidate', id: c.id });
  else await releaseOffer(c.id);
  await scheduleOfferWatch(c.id);
  return c.id as number;
}

export async function releaseOffer(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || ['Offer Withdrawn', 'Offer Declined'].includes(c.status)) return;
  const att = await one<any>("SELECT file_id FROM candidate_documents WHERE candidate_id=$1 AND doc_type='offer_letter'", [id]);
  const r = await sendTemplate('offer_release', await candCtx(c), { dedupe: `offer:${id}`, ref: { type: 'candidate', id }, to: undefined, attachFileIds: att?.file_id ? [att.file_id] : [] });
  if (['sent', 'sandbox', 'duplicate'].includes(r) && c.status === 'Offer Released') await q("UPDATE candidates SET status='Acceptance Pending' WHERE id=$1 AND status='Offer Released'", [id]);
}
export async function scheduleOfferWatch(id: number, revive = false) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  const a = await automation();
  await scheduleJob('offer_reminder', `cand:${id}:offer_reminder`, addHours(c.offer_deadline, -a.offer_reminder_before_hours), { type: 'candidate', id }, {}, { revive });
  await scheduleJob('offer_overdue', `cand:${id}:offer_overdue`, new Date(c.offer_deadline), { type: 'candidate', id }, {}, { revive });
}

export async function candCtx(c: any, extra: Record<string, any> = {}) {
  const base = await baseContext();
  const links: any = {};
  if (['Offer Released', 'Acceptance Pending', 'Acceptance Overdue'].includes(c.status)) links.offer_link = await candLink('offer', c);
  if (c.accepted_at) links.portal_link = await candLink('onboard', c);
  return {
    ...base, candidate_name: c.name, employee_name: c.name, candidate_email: c.personal_email, personal_email: c.personal_email, designation: c.designation, department: c.department, sub_department: c.sub_department || '',
    reporting_manager: c.reporting_manager || '', manager_email: c.manager_email || base.hr_email, date_of_joining: fmtDate(c.date_of_joining), reporting_time: c.reporting_time || base.reporting_time,
    office_location: c.office_location || base.office_location, accept_deadline: fmtDT(c.offer_deadline), laptop_requirements: c.laptop_req || 'Standard laptop', additional_assets: c.additional_assets || 'None specified', ...links, ...extra,
  };
}

export async function acceptOffer(id: number, actor = 'candidate') {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c) throw new Error('Not found');
  if (c.status === 'Offer Accepted') return;
  if (['Offer Withdrawn', 'Offer Declined'].includes(c.status)) throw new Error('This offer is no longer open');
  if (new Date(c.offer_deadline) < new Date()) { await markOverdue(id); throw new Error('The acceptance window has closed. Please contact the People Team to extend the deadline.'); }
  await q("UPDATE candidates SET status='Offer Accepted', accepted_at=now(), stage='Pre-Joining' WHERE id=$1", [id]);
  for (const d of DOC_TYPES) await q('INSERT INTO candidate_documents(candidate_id,doc_type) VALUES($1,$2) ON CONFLICT DO NOTHING', [id, d.key]);
  await q('INSERT INTO form_responses(candidate_id) VALUES($1) ON CONFLICT DO NOTHING', [id]);
  await q('INSERT INTO pf_details(candidate_id) VALUES($1) ON CONFLICT DO NOTHING', [id]);
  await audit(actor, 'offer_accepted', 'candidate', id);
  await notify({ role: 'hr_admin', title: `${c.name} accepted the offer`, link: `/onboarding/${id}` });
  await scheduleJob('drive_folder', `cand:${id}:drive_folder`, new Date(), { type: 'candidate', id });
  await scheduleCandidate(id);
  await kick();
}
export async function declineOffer(id: number, reason: string) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || ['Offer Accepted', 'Offer Withdrawn'].includes(c.status)) throw new Error('This offer can no longer be declined');
  await q("UPDATE candidates SET status='Offer Declined', declined_at=now(), stage='Closed' WHERE id=$1", [id]);
  await stopCandidateAutomation(id);
  await audit('candidate', 'offer_declined', 'candidate', id, { reason });
  await notify({ role: 'hr_admin', title: `${c.name} declined the offer`, body: reason, link: `/onboarding/${id}`, severity: 'warn' });
}
export async function withdrawOffer(id: number, actor: string) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || c.status === 'Offer Withdrawn') return;
  await q("UPDATE candidates SET status='Offer Withdrawn', withdrawn_at=now(), stage='Closed' WHERE id=$1", [id]);
  await stopCandidateAutomation(id);
  await q('UPDATE candidates SET token_version=token_version+1 WHERE id=$1', [id]); // kills every issued link
  await audit(actor, 'offer_withdrawn', 'candidate', id);
}
async function stopCandidateAutomation(id: number) { await cancelJobs('candidate', id); await cancelTasks('candidate', id); }

export async function markOverdue(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || !['Offer Released', 'Acceptance Pending'].includes(c.status)) return;
  await q("UPDATE candidates SET status='Acceptance Overdue' WHERE id=$1", [id]);
}
export async function extendDeadline(id: number, hours: number, actor: string) {
  if (!(hours > 0 && hours <= 24 * 30)) throw new Error('Enter extension hours between 1 and 720');
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || ['Offer Accepted', 'Offer Declined', 'Offer Withdrawn'].includes(c.status)) throw new Error('Offer is closed');
  const base = new Date(c.offer_deadline) > new Date() ? new Date(c.offer_deadline) : new Date();
  await q("UPDATE candidates SET offer_deadline=$2, status='Acceptance Pending', overdue_notified_at=NULL WHERE id=$1", [id, addHours(base, hours)]);
  await scheduleOfferWatch(id, true);
  await audit(actor, 'offer_deadline_extended', 'candidate', id, { hours });
}
export async function resendOffer(id: number, actor: string) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  const att = await one<any>("SELECT file_id FROM candidate_documents WHERE candidate_id=$1 AND doc_type='offer_letter'", [id]);
  await sendTemplate('offer_release', await candCtx(c), { dedupe: `offer:${id}:resend:${Date.now()}`, ref: { type: 'candidate', id }, attachFileIds: att?.file_id ? [att.file_id] : [] });
  await audit(actor, 'offer_resent', 'candidate', id);
}

// ---------------- Scheduling (idempotent; call after any date change) ----------------
export async function scheduleCandidate(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || !c.accepted_at || ['Offer Withdrawn', 'Offer Declined'].includes(c.status)) return;
  const a = await automation();
  const ref = { type: 'candidate', id };
  const doj = (hm: string) => istDate(c.date_of_joining, hm);
  const joinStart = doj('00:00');
  let docs = addHours(c.accepted_at, a.docs_email_after_accept_hours);
  // Short-notice joiner: if the standard 48h slot lands within 24h of joining, send immediately.
  if (docs.getTime() >= addHours(joinStart, -24).getTime()) docs = new Date();
  await scheduleJob('docs_email', `cand:${id}:docs_email`, docs, ref);
  await scheduleJob('it_intimation', `cand:${id}:it`, addDays(doj(a.reporting_time ? '09:00' : '09:00'), -a.it_intimation_days_before), ref);
  await scheduleJob('welcome', `cand:${id}:welcome`, addHours(doj(c.reporting_time || a.reporting_time), -a.welcome_hours_before), ref);
  await scheduleJob('day1', `cand:${id}:day1`, addHours(doj('08:00'), a.day1_form_offset_hours), ref);
  // Keep IT task due-dates aligned with the joining date
  await setTaskDue('candidate', id, 'it_prep', addHours(joinStart, -12));
}
export async function updateJoining(id: number, newDate: string, actor: string, fields: Partial<{ laptop_req: string; additional_assets: string; reporting_time: string; office_location: string; joining_instructions: string }> = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) throw new Error('Invalid date');
  await q('UPDATE candidates SET date_of_joining=$2, laptop_req=COALESCE($3,laptop_req), additional_assets=COALESCE($4,additional_assets), reporting_time=COALESCE($5,reporting_time), office_location=COALESCE($6,office_location), joining_instructions=COALESCE($7,joining_instructions) WHERE id=$1',
    [id, newDate, fields.laptop_req ?? null, fields.additional_assets ?? null, fields.reporting_time ?? null, fields.office_location ?? null, fields.joining_instructions ?? null]);
  await q('UPDATE employees SET date_of_joining=$2 WHERE candidate_id=$1', [id, newDate]);
  await scheduleCandidate(id);
  await audit(actor, 'joining_date_changed', 'candidate', id, { newDate });
  await kick();
}
export function stopCandidateJobsExport(id: number) { return stopCandidateAutomation(id); }

// ---------------- Progress / pending items ----------------
export async function progress(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  const docs = await q('SELECT * FROM candidate_documents WHERE candidate_id=$1 AND doc_type<>$2', [id, 'offer_letter']);
  const fr = await one<any>('SELECT * FROM form_responses WHERE candidate_id=$1', [id]);
  const pf = await one<any>('SELECT * FROM pf_details WHERE candidate_id=$1', [id]);
  const items: { key: string; label: string; done: boolean; state: string; note?: string }[] = [];
  items.push({ key: 'form', label: 'Onboarding form', done: !!fr?.submitted_at, state: fr?.submitted_at ? 'Submitted' : 'Pending' });
  items.push({ key: 'pf', label: 'PF details form', done: !!pf?.submitted_at, state: pf?.submitted_at ? 'Submitted' : 'Pending' });
  for (const d of DOC_TYPES) {
    const row = docs.find((x: any) => x.doc_type === d.key);
    if (c.first_time_employment && d.pf && c.first_time_status !== 'Rejected') { items.push({ key: d.key, label: d.label, done: true, state: 'Exempt (first-time employment)' }); continue; }
    const st = row?.status || 'Pending';
    items.push({ key: d.key, label: d.label, done: st === 'Uploaded' || st === 'Approved', state: st, note: row?.review_note });
  }
  const done = items.filter((i) => i.done).length;
  return { items, pct: Math.round((done / items.length) * 100), complete: done === items.length, pending: items.filter((i) => !i.done) };
}

// ---------------- Documents ----------------
export async function uploadDocument(id: number, docType: string, file: File, actor: string) {
  if (!DOC_TYPES.some((d) => d.key === docType)) throw new Error('Unknown document type');
  const row = await one<any>('SELECT * FROM candidate_documents WHERE candidate_id=$1 AND doc_type=$2', [id, docType]);
  if (!row) throw new Error('Documents are not open yet');
  if (row.status === 'Approved') throw new Error('This document is already approved');
  const fid = await saveUpload(file, { owner_type: 'candidate', owner_id: id, kind: docType, by: actor });
  await q("UPDATE candidate_documents SET status='Uploaded', file_id=$3, review_note=NULL, updated_at=now() WHERE candidate_id=$1 AND doc_type=$2", [id, docType, fid]);
  await audit(actor, 'document_uploaded', 'candidate', id, { docType });
  await scheduleJob('drive_sync', `cand:${id}:drive:${fid}`, new Date(), { type: 'candidate', id }, { file_id: fid });
  await afterSubmission(id);
}
export async function reviewDocument(id: number, docType: string, decision: 'Approved' | 'Rejected', note: string, actor: string) {
  const row = await one<any>('SELECT * FROM candidate_documents WHERE candidate_id=$1 AND doc_type=$2', [id, docType]);
  if (!row || !row.file_id) throw new Error('No file to review');
  if (decision === 'Rejected' && !note.trim()) throw new Error('Please state what needs to be corrected');
  await q('UPDATE candidate_documents SET status=$3, review_note=$4, reviewed_by=$5, reviewed_at=now(), updated_at=now() WHERE candidate_id=$1 AND doc_type=$2', [id, docType, decision, note || null, actor]);
  await audit(actor, 'document_' + decision.toLowerCase(), 'candidate', id, { docType });
  if (decision === 'Rejected') await requestCorrection(id, [{ label: docLabel(docType), note }]);
}
export async function requestCorrection(id: number, items: { label: string; note: string }[]) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  await sendTemplate('doc_correction', await candCtx(c, { correction_items: items.map((i) => `• ${i.label} – ${i.note}`).join('\n') }), { dedupe: `corr:${id}:${Date.now()}`, ref: { type: 'candidate', id } });
  await restartReminders(id);
}
export async function restartReminders(id: number) {
  if (await hasPending('candidate', id, 'docs_reminder')) return;
  const a = await automation();
  await scheduleJob('docs_reminder', `cand:${id}:docrem:${Date.now()}`, addHours(new Date(), a.docs_reminder_every_hours), { type: 'candidate', id });
}
async function afterSubmission(id: number) {
  const p = await progress(id);
  if (p.complete) await q("UPDATE jobs SET status='cancelled', done_at=now() WHERE ref_type='candidate' AND ref_id=$1 AND kind='docs_reminder' AND status='pending'", [id]);
}
export async function setFirstTime(id: number, on: boolean, actor: string) {
  await q("UPDATE candidates SET first_time_employment=$2, first_time_status=$3 WHERE id=$1", [id, on, on ? 'Pending Review' : null]);
  if (on) {
    await ensureTasks('candidate', id, 'payroll_review', [['pf_exception', 'Review first-time employment (no previous PF) exception', 'Payroll']], addDays(new Date(), 2));
    await notify({ role: 'payroll', title: 'First-time employment exception needs review', link: `/onboarding/${id}` });
  } else await q("UPDATE tasks SET status='Not Applicable' WHERE ref_type='candidate' AND ref_id=$1 AND task_key='pf_exception'", [id]);
  await audit(actor, 'first_time_flag', 'candidate', id, { on });
  await afterSubmission(id);
}
export async function reviewFirstTime(id: number, approve: boolean, note: string, actor: string) {
  await q('UPDATE candidates SET first_time_status=$2 WHERE id=$1', [id, approve ? 'Approved' : 'Rejected']);
  await q("UPDATE tasks SET status=$2, completed_at=now(), completed_by=$3, remarks=$4 WHERE ref_type='candidate' AND ref_id=$1 AND task_key='pf_exception'", [id, approve ? 'Completed' : 'Not Applicable', actor, note || null]);
  if (!approve) { await q('UPDATE candidates SET first_time_employment=FALSE WHERE id=$1', [id]); await requestCorrection(id, [{ label: 'PF Passbook & PF Service History', note: note || 'First-time employment could not be verified. Please upload your PF documents.' }]); }
  await audit(actor, 'first_time_review', 'candidate', id, { approve });
  await checkOnboardingComplete(id);
}

// ---------------- Forms ----------------
const SENS_PROFILE = ['aadhaar', 'pan'];
export async function getProfile(id: number): Promise<Record<string, string>> {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  const p: Record<string, string> = { name: c.name, personal_email: c.personal_email, mobile: c.phone || '', doj: ymdOf(c.date_of_joining) };
  const fr = await one<any>('SELECT answers FROM form_responses WHERE candidate_id=$1', [id]);
  const qs = await q('SELECT id,maps_to FROM form_questions WHERE maps_to IS NOT NULL');
  for (const qq of qs) { const v = fr?.answers?.[qq.id]; if (v) p[qq.maps_to] = Array.isArray(v) ? v.join(', ') : dec(String(v)) || ''; }
  const pf = await one<any>('SELECT data FROM pf_details WHERE candidate_id=$1', [id]);
  for (const f of PF_FIELDS) { const v = pf?.data?.[f.key]; if (v && f.profile) p[f.profile] = f.sensitive ? dec(v) || '' : v; }
  const e = await one<any>('SELECT * FROM employees WHERE candidate_id=$1', [id]);
  if (e) for (const f of DAY1_FIELDS) if (f.profile && e[f.field]) p[f.profile] = ['aadhar_no', 'pan_number'].includes(f.field) ? dec(e[f.field]) || '' : String(e[f.field]).slice(0, f.type === 'date' ? 10 : 999);
  return p;
}
export async function saveOnboardingForm(id: number, answers: Record<string, any>, submit: boolean, actor: string) {
  const qs = await q('SELECT * FROM form_questions WHERE form_key=$1 AND active ORDER BY position', ['onboarding']);
  const clean: Record<string, any> = {};
  const errs: string[] = [];
  for (const qq of qs) {
    let v = answers[qq.id];
    if (Array.isArray(v)) v = v.filter(Boolean);
    const empty = v === undefined || v === '' || (Array.isArray(v) && !v.length);
    if (empty) { if (submit && qq.required) errs.push(`“${qq.label}” is required`); continue; }
    if (qq.qtype === 'email' && !emailOk(String(v))) errs.push(`“${qq.label}” must be a valid email`);
    if (qq.qtype === 'tel' && !phoneOk(String(v))) errs.push(`“${qq.label}” must be a valid phone number`);
    clean[qq.id] = SENS_PROFILE.includes(qq.maps_to) ? enc(String(v)) : typeof v === 'string' ? v.slice(0, 2000) : v;
  }
  if (submit && errs.length) throw new Error(errs.join('. '));
  await q(`INSERT INTO form_responses(candidate_id,answers,submitted_at,updated_at) VALUES($1,$2,$3,now()) ON CONFLICT (candidate_id) DO UPDATE SET answers=$2, submitted_at=COALESCE($3,form_responses.submitted_at), updated_at=now()`, [id, JSON.stringify(clean), submit ? new Date() : null]);
  await audit(actor, submit ? 'onboarding_form_submitted' : 'onboarding_form_saved', 'candidate', id);
  if (submit) await afterSubmission(id);
}
export async function savePfForm(id: number, input: Record<string, string>, submit: boolean, actor: string) {
  const errs: string[] = [];
  const data: Record<string, any> = {};
  for (const f of PF_FIELDS) {
    let v = (input[f.key] ?? '').toString().trim();
    if (f.type === 'declaration') v = input[f.key] === 'on' || input[f.key] === 'yes' ? 'yes' : '';
    if (!v) { if (submit && f.req && f.type !== 'declaration') errs.push(`${short(f.label)} is required`); continue; }
    data[f.key] = v;
  }
  if (submit) {
    if (!data.declaration) errs.push('Please accept the declaration');
    if (data.prev_employment === 'Yes' && !data.uan && !data.prev_pf_no) errs.push('UAN or Previous PF Number is required when you have previous employment');
    if (data.prev_employment === 'Yes' && !data.first_pf_doj) errs.push('1st time PF date of joining is required for previous employment');
  }
  if (data.email && !emailOk(data.email)) errs.push('Email address is invalid');
  if (data.personal_email && !emailOk(data.personal_email)) errs.push('Personal Email ID is invalid');
  if (data.uan && !/^\d{12}$/.test(data.uan)) errs.push('UAN must be 12 digits');
  if (data.aadhaar && !/^\d{12}$/.test(data.aadhaar.replace(/\s/g, ''))) errs.push('Aadhaar number must be 12 digits');
  if (data.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(data.pan.toUpperCase())) errs.push('PAN must look like ABCDE1234F');
  if (data.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(data.ifsc.toUpperCase())) errs.push('IFSC must look like HDFC0001234');
  if (data.mobile && !phoneOk(data.mobile)) errs.push('Mobile number is invalid');
  if (data.bank_acct && !/^\d{6,20}$/.test(data.bank_acct)) errs.push('Bank account number must be 6–20 digits');
  if (errs.length && submit) throw new Error(errs.join('. '));
  if (data.pan) data.pan = data.pan.toUpperCase();
  if (data.ifsc) data.ifsc = data.ifsc.toUpperCase();
  if (data.aadhaar) data.aadhaar = data.aadhaar.replace(/\s/g, '');
  for (const f of PF_FIELDS) if (f.sensitive && data[f.key]) data[f.key] = enc(data[f.key]);
  await q(`INSERT INTO pf_details(candidate_id,data,submitted_at,payroll_status,updated_at) VALUES($1,$2,$3,'Pending',now()) ON CONFLICT (candidate_id) DO UPDATE SET data=$2, submitted_at=COALESCE($3,pf_details.submitted_at), payroll_status=CASE WHEN $3 IS NULL THEN pf_details.payroll_status ELSE 'Pending' END, updated_at=now()`, [id, JSON.stringify(data), submit ? new Date() : null]);
  await audit(actor, submit ? 'pf_form_submitted' : 'pf_form_saved', 'candidate', id);
  if (submit) await afterSubmission(id);
}
const short = (s: string) => s.replace(/\s*\(.*$/, '').slice(0, 60);

export async function getPf(id: number, reveal = false) {
  const r = await one<any>('SELECT * FROM pf_details WHERE candidate_id=$1', [id]);
  const out: Record<string, string> = {};
  for (const f of PF_FIELDS) { const v = r?.data?.[f.key]; if (v) out[f.key] = f.sensitive ? (reveal ? dec(v) || '' : v) : v; }
  return { row: r, data: out };
}

// ---------------- IT, Welcome, Day 1 ----------------
export async function runItIntimation(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || !c.accepted_at || ['Offer Withdrawn', 'Offer Declined'].includes(c.status)) return;
  await ensureTasks('candidate', id, 'it_prep', IT_TASKS.map(([k, t]) => [k, t, k === 'access_card_prep' ? 'HR' : 'IT'] as [string, string, string]), addHours(istDate(c.date_of_joining), -12), c.manager_email);
  const list = await openTasks('candidate', id, 'it_prep');
  await sendTemplate('it_intimation', await candCtx(c, { checklist: bullet(IT_TASKS.filter(([k]) => k !== 'access_card_prep').map(([, t]) => ({ title: t }))) }), { dedupe: `it:${id}`, ref: { type: 'candidate', id } });
  await notify({ role: 'it', title: `IT preparation: ${c.name}`, body: `Joins ${fmtDate(c.date_of_joining)}`, link: '/tasks' });
  void list;
}
export async function runWelcome(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || !c.accepted_at || ['Offer Withdrawn', 'Offer Declined'].includes(c.status)) return;
  const jd = await one<any>('SELECT 1', []); void jd;
  const a = await automation();
  await sendTemplate('welcome_email', await candCtx(c, { joining_instructions: c.joining_instructions || a.joining_instructions }), { dedupe: `welcome:${id}`, ref: { type: 'candidate', id } });
  await q("UPDATE candidates SET stage='Awaiting Joining' WHERE id=$1 AND stage='Pre-Joining'", [id]);
}
export async function runDay1(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || !c.accepted_at || ['Offer Withdrawn', 'Offer Declined'].includes(c.status)) return;
  let e = await one<any>('SELECT * FROM employees WHERE candidate_id=$1', [id]);
  if (!e) {
    const p = await getProfile(id);
    e = await one<any>(`INSERT INTO employees(candidate_id,emp_type,employee_name,designation,date_of_joining,personal_email,phone,department,sub_department,reporting_manager,manager_email,date_of_birth,gender,marital_status,father_name,spouse_name,aadhar_no,pan_number,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'Joining') RETURNING *`,
      [id, c.employment_type, c.name, c.designation, c.date_of_joining, c.personal_email, c.phone, c.department, c.sub_department, c.reporting_manager, c.manager_email, p.dob || null, p.gender || null, p.marital_status || null, p.father_name || null, p.spouse_name || null, enc(p.aadhaar), enc(p.pan)]);
    await q('UPDATE candidates SET employee_ref=$2 WHERE id=$1', [id, e.id]);
  }
  await q("UPDATE candidates SET stage='Day 1' WHERE id=$1", [id]);
  await ensureTasks('candidate', id, 'day1', DAY1_TASKS, addDays(istDate(c.date_of_joining), 2), c.manager_email);
  if (e.day1_submitted_at) await completeDay1FormTasks(id);
  await sendTemplate('day1_form', await candCtx(c, { day1_link: await candLink('joining', c) }), { dedupe: `day1:${id}`, ref: { type: 'candidate', id } });
}
async function completeDay1FormTasks(id: number) {
  await q("UPDATE tasks SET status='Completed', completed_at=now(), completed_by='system' WHERE ref_type='candidate' AND ref_id=$1 AND task_key IN ('d1_form','d1_empid') AND status<>'Completed'", [id]);
}
export async function submitDay1(candidateId: number, input: Record<string, string>, actor: string) {
  const e = await one<any>('SELECT * FROM employees WHERE candidate_id=$1', [candidateId]);
  if (!e) throw new Error('Form is not open yet');
  const errs: string[] = [];
  const upd: Record<string, any> = {};
  for (const f of DAY1_FIELDS) {
    const v = (input[f.field] ?? '').toString().trim();
    if (!v) { if (f.req && !(f.field === 'spouse_name')) errs.push(`${f.label} is required`); upd[f.field] = null; continue; }
    if (f.type === 'email' && !emailOk(v)) errs.push(`${f.label} is invalid`);
    if (f.type === 'tel' && !phoneOk(v)) errs.push(`${f.label} is invalid`);
    if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) errs.push(`${f.label} must be a date`);
    if (f.field === 'aadhar_no' && !/^\d{12}$/.test(v.replace(/\s/g, ''))) errs.push('Aadhar No. must be 12 digits');
    if (f.field === 'pan_number' && !/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(v)) errs.push('Pan Number must look like ABCDE1234F');
    if (f.field === 'current_pincode' && !/^\d{6}$/.test(v)) errs.push('Current Pincode must be 6 digits');
    upd[f.field] = f.field === 'aadhar_no' ? enc(v.replace(/\s/g, '')) : f.field === 'pan_number' ? enc(v.toUpperCase()) : v;
  }
  if (upd.marital_status === 'Married' && !upd.spouse_name) errs.push('Spouse Name is required for married employees');
  if (errs.length) throw new Error(errs.join('. '));
  const cols = Object.keys(upd);
  const sets = cols.map((c, i) => `${c}=$${i + 2}`).join(', ');
  const empId = e.employee_id || (await nextEmployeeId());
  await q(`UPDATE employees SET ${sets}, employee_id=$${cols.length + 2}, day1_submitted_at=now(), status='Active', updated_at=now() WHERE id=$1`, [e.id, ...cols.map((c) => upd[c]), empId]);
  await completeDay1FormTasks(candidateId);
  await audit(actor, 'day1_form_submitted', 'employee', e.id, { employee_id: empId });
  await notify({ role: 'hr_admin', title: `${upd.employee_name || e.employee_name} completed the HR details form`, body: `Employee ID ${empId}`, link: `/employees/${e.id}` });
  await checkOnboardingComplete(candidateId);
  void kick;
}
export async function checkOnboardingComplete(id: number) {
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || c.stage === 'Completed' || c.stage === 'Closed') return;
  const day1 = await one<any>("SELECT count(*)::int n FROM tasks WHERE ref_type='candidate' AND ref_id=$1 AND stage='day1'", [id]);
  if (!day1?.n) return;
  const open = await one<any>("SELECT count(*)::int n FROM tasks WHERE ref_type='candidate' AND ref_id=$1 AND mandatory AND status IN ('Pending','In Progress')", [id]);
  if (open!.n === 0) {
    await q("UPDATE candidates SET stage='Completed', completed_at=now() WHERE id=$1", [id]);
    await audit('system', 'onboarding_completed', 'candidate', id);
    await notify({ role: 'hr_admin', title: `Onboarding completed: ${c.name}`, link: `/onboarding/${id}` });
  }
}
export { todayIST };
