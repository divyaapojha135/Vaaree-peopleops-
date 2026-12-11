'use server';
import { run, str } from '@/lib/action-helpers';
import { guard } from '@/lib/auth';
import * as ob from '@/lib/onboarding';
import { q, one } from '@/lib/db';
import { kick } from '@/lib/jobs';
import { updateTask } from '@/lib/tasks';
import { sendTemplate } from '@/lib/email';
import { audit } from '@/lib/core';
import { bullet } from '@/lib/tasks';

export async function createCandidateAction(fd: FormData) {
  await run('/onboarding', async () => {
    const u = await guard('hr_admin');
    const file = fd.get('offer_letter') as File;
    const id = await ob.createCandidate({
      name: str(fd, 'name'), personal_email: str(fd, 'personal_email'), phone: str(fd, 'phone'), designation: str(fd, 'designation'), department: str(fd, 'department'), sub_department: str(fd, 'sub_department'),
      reporting_manager: str(fd, 'reporting_manager'), employment_type: str(fd, 'employment_type'), date_of_joining: str(fd, 'date_of_joining'), offer_released_at: str(fd, 'offer_released_at'),
      laptop_req: str(fd, 'laptop_req'), additional_assets: str(fd, 'additional_assets'), office_location: str(fd, 'office_location'), reporting_time: str(fd, 'reporting_time'),
    }, file && file.size ? file : null, u.email);
    await kick();
    return `Offer recorded (#${id}) and offer email processed`;
  });
}
const back = (id: number | string, tab = 'overview') => `/onboarding/${id}?tab=${tab}`;
export async function extendAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('hr_admin'); await ob.extendDeadline(id, Number(fd.get('hours')), u.email); return 'Acceptance deadline extended'; });
}
export async function withdrawAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('hr_admin'); await ob.withdrawOffer(id, u.email); return 'Offer withdrawn; automations stopped and links revoked'; });
}
export async function resendOfferAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('hr_admin'); await ob.resendOffer(id, u.email); return 'Offer email re-sent'; });
}
export async function resendPortalAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => {
    const u = await guard('hr_admin');
    const c = (await one<any>('SELECT * FROM candidates WHERE id=$1', [id]))!;
    if (!c.accepted_at) throw new Error('Candidate has not accepted yet');
    if (fd.get('regen')) await q('UPDATE candidates SET token_version=token_version+1 WHERE id=$1', [id]);
    const c2 = (await one<any>('SELECT * FROM candidates WHERE id=$1', [id]))!;
    const p = await ob.progress(id);
    await sendTemplate('prejoining_docs', await ob.candCtx(c2, { pending_items: bullet(p.pending.map((i) => ({ title: i.label }))) }), { dedupe: `docs:${id}:manual:${Date.now()}`, ref: { type: 'candidate', id } });
    await audit(u.email, 'portal_link_resent', 'candidate', id, { regenerated: !!fd.get('regen') });
    return fd.get('regen') ? 'New secure link issued (old link revoked) and emailed' : 'Portal link re-sent';
  });
}
export async function updateJoiningAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => {
    const u = await guard('hr_admin');
    await ob.updateJoining(id, str(fd, 'date_of_joining'), u.email, { laptop_req: str(fd, 'laptop_req') || undefined, additional_assets: str(fd, 'additional_assets') || undefined, reporting_time: str(fd, 'reporting_time') || undefined, office_location: str(fd, 'office_location') || undefined, joining_instructions: str(fd, 'joining_instructions') || undefined });
    return 'Joining details updated – pending emails and tasks were rescheduled';
  });
}
export async function reviewDocAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id, 'documents'), async () => {
    const u = await guard('hr_admin', 'payroll');
    await ob.reviewDocument(id, str(fd, 'doc'), fd.get('decision') === 'Approved' ? 'Approved' : 'Rejected', str(fd, 'note'), u.email);
    return fd.get('decision') === 'Approved' ? 'Document approved' : 'Correction requested – candidate emailed and reminders restarted';
  });
}
export async function firstTimeReviewAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id, 'documents'), async () => { const u = await guard('payroll', 'hr_admin'); await ob.reviewFirstTime(id, fd.get('decision') === 'Approved', str(fd, 'note'), u.email); });
}
export async function reviewPfAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id, 'forms'), async () => {
    const u = await guard('payroll', 'hr_admin');
    const ok = fd.get('decision') === 'Approved';
    if (!ok && !str(fd, 'note')) throw new Error('Add a note explaining the correction needed');
    await q('UPDATE pf_details SET payroll_status=$2, payroll_note=$3 WHERE candidate_id=$1', [id, ok ? 'Approved' : 'Rejected', str(fd, 'note') || null]);
    if (!ok) { await q('UPDATE pf_details SET submitted_at=NULL WHERE candidate_id=$1', [id]); await ob.requestCorrection(id, [{ label: 'PF Details form', note: str(fd, 'note') }]); }
    await audit(u.email, 'pf_review', 'candidate', id, { ok });
  });
}
export async function taskAction(fd: FormData) {
  const back_ = str(fd, 'back') || '/tasks';
  await run(back_, async () => { const u = await guard('hr_admin', 'payroll', 'it', 'manager'); await updateTask(u, Number(fd.get('id')), str(fd, 'status'), str(fd, 'remarks')); return 'Task updated'; });
}
export async function toggleFirstTimeAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id, 'documents'), async () => { const u = await guard('hr_admin', 'payroll'); await ob.setFirstTime(id, fd.get('on') === '1', u.email); });
}

export async function setJoiningDateAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(`/onboarding/${id}`, async () => {
    const u = await guard('hr_admin');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const d = fd.get('today') ? today : str(fd, 'date_of_joining') || today;
    await ob.updateJoining(id, d, u.email);
    return d === today ? 'Joining date set to today' : 'Joining date updated';
  });
}

/** Offer was accepted outside the portal: add the person, mark the offer accepted and start onboarding. */
export async function addJoinerAction(fd: FormData) {
  await run('/onboarding', async () => {
    const u = await guard('hr_admin');
    const id = await ob.createCandidate({
      name: str(fd, 'name'), personal_email: str(fd, 'personal_email'), phone: str(fd, 'phone'), designation: str(fd, 'designation'), department: str(fd, 'department'),
      reporting_manager: str(fd, 'reporting_manager'), employment_type: 'Full-time', date_of_joining: str(fd, 'date_of_joining'),
    }, null, u.email);
    await q("UPDATE candidates SET offer_deadline = now() + interval '1 hour' WHERE id=$1", [id]);
    await ob.acceptOffer(id, u.email);
    await kick();
    return `${str(fd, 'name')} added. Onboarding links are on their page (open the name below).`;
  });
}

/** Offer was accepted outside the portal (or was marked declined/overdue by mistake): mark it accepted and start onboarding. */
export async function markAcceptedAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(`/onboarding/${id}`, async () => {
    const u = await guard('hr_admin');
    await q("UPDATE candidates SET status='Acceptance Pending', stage=CASE WHEN stage='Closed' THEN 'Offer' ELSE stage END, offer_deadline = now() + interval '1 hour' WHERE id=$1 AND accepted_at IS NULL", [id]);
    await ob.acceptOffer(id, u.email);
    await kick();
    return 'Marked as offer accepted. Onboarding has started.';
  });
}

export async function setBuddyAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(`/onboarding/${id}`, async () => {
    await guard('hr_admin');
    const name = str(fd, 'buddy_name'), phone = str(fd, 'buddy_phone'), email = str(fd, 'buddy_email');
    if (name && email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid official email for the buddy');
    await q('UPDATE candidates SET buddy_name=$2, buddy_phone=$3, buddy_email=$4 WHERE id=$1', [id, name || null, phone || null, email || null]);
    return name ? 'Buddy details saved. The candidate can see them on their welcome page.' : 'Buddy removed';
  });
}
