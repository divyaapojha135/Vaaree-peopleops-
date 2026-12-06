import { q, one } from './db';
import { automation, audit, notify } from './core';
import { sendTemplate, baseContext } from './email';
import { scheduleJob, cancelJobs, kick } from './jobs';
import { ensureTasks, setTaskDue, cancelTasks, bullet, openTasks } from './tasks';
import { addDays, addHours, istDate, ymdOf, fmtDate, daysBetween, todayIST, emailOk } from './util';
import { PRE_EXIT_TASKS, CLEARANCE_TASKS, DEACT_TASKS, FNF_TASKS } from './schema';
import type { User } from './auth';

export type OffInput = { emp_code?: string; employee_name: string; designation?: string; department?: string; reporting_manager?: string; manager_email?: string; resignation_date: string; proposed_lwd?: string; notice_period_days?: number; reason?: string; official_email?: string; personal_email?: string };

export async function ctxFor(o: any, extra: Record<string, any> = {}) {
  const base = await baseContext();
  return {
    ...base, employee_name: o.employee_name, designation: o.designation || '', department: o.department || '', reporting_manager: o.reporting_manager || 'Manager', manager_email: o.manager_email || base.hr_email,
    employee_id: o.emp_code || '', official_email: o.official_email || '', personal_email: o.personal_email || '', resignation_date: fmtDate(o.resignation_date),
    last_working_day: fmtDate(o.confirmed_lwd || o.proposed_lwd), notice_period: `${o.notice_period_days} days`, approval_deadline: o.manager_deadline ? fmtDate(o.manager_deadline) : '',
    fnf_due_date: fmtDate(o.fnf_due_date), days_remaining: o.fnf_due_date ? String(daysBetween(todayIST(), o.fnf_due_date)) : '', ...extra,
  };
}

export async function createOffboarding(i: OffInput, source: string, actor: string): Promise<{ id: number; created: boolean }> {
  if (!i.employee_name?.trim()) throw new Error('Employee name is required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.resignation_date || '')) throw new Error('Resignation date is required (YYYY-MM-DD)');
  const dup = await one<any>("SELECT id FROM offboarding WHERE stage<>'Withdrawn' AND resignation_date=$2 AND (($1<>'' AND emp_code=$1) OR lower(employee_name)=lower($3))", [i.emp_code || '', i.resignation_date, i.employee_name.trim()]);
  if (dup) return { id: dup.id, created: false };
  const a = await automation();
  const emp = i.emp_code ? await one<any>('SELECT * FROM employees WHERE employee_id=$1', [i.emp_code]) : await one<any>('SELECT * FROM employees WHERE lower(employee_name)=lower($1) LIMIT 1', [i.employee_name.trim()]);
  const mgrName = i.reporting_manager || emp?.reporting_manager || '';
  const mgr = i.manager_email ? { email: i.manager_email } : emp?.manager_email ? { email: emp.manager_email } : await one<any>("SELECT email FROM users WHERE role='manager' AND lower(name)=lower($1)", [mgrName]);
  const notice = Number(i.notice_period_days) > 0 ? Number(i.notice_period_days) : a.default_notice_days;
  const proposed = i.proposed_lwd && /^\d{4}-\d{2}-\d{2}$/.test(i.proposed_lwd) ? i.proposed_lwd : ymdOf(addDays(istDate(i.resignation_date), notice));
  const deadline = addDays(istDate(i.resignation_date, '23:59'), a.manager_lwd_days);
  const o = (await one<any>(
    `INSERT INTO offboarding(employee_ref,emp_code,employee_name,designation,department,reporting_manager,manager_email,official_email,personal_email,resignation_date,proposed_lwd,notice_period_days,reason,source,manager_deadline)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [emp?.id ?? null, i.emp_code || emp?.employee_id || null, i.employee_name.trim(), i.designation || emp?.designation || null, i.department || emp?.department || null, mgrName || null, mgr?.email?.toLowerCase() ?? null,
      i.official_email || emp?.official_email || null, i.personal_email || emp?.personal_email || null, i.resignation_date, proposed, notice, i.reason || null, source, deadline]))!;
  if (emp) await q("UPDATE employees SET status='Notice Period' WHERE id=$1", [emp.id]);
  await audit(actor, 'offboarding_create', 'offboarding', o.id, { source });
  await sendTemplate('resignation_notification', await ctxFor(o), { dedupe: `res:${o.id}`, ref: { type: 'offboarding', id: o.id } });
  await notify({ email: o.manager_email, role: 'hr_admin', title: `Resignation: ${o.employee_name}`, body: `Confirm last working day by ${fmtDate(deadline)}`, link: `/offboarding/${o.id}` });
  await scheduleOff(o.id);
  return { id: o.id, created: true };
}

export async function scheduleOff(id: number) {
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || ['Withdrawn', 'Completed'].includes(o.stage)) return;
  const a = await automation();
  const ref = { type: 'offboarding', id };
  if (o.stage === 'Manager Approval') {
    await scheduleJob('mgr_reminder', `off:${id}:mgr_rem`, addHours(o.created_at, a.manager_reminder_hours), ref, { n: 1 });
  }
  if (o.confirmed_lwd) {
    await scheduleJob('exit_reminder', `off:${id}:exit_rem`, istDate(addDays(istDate(o.confirmed_lwd), -a.clearance_reminder_days_before_lwd), '09:00'), ref);
    await scheduleJob('lwd', `off:${id}:lwd`, istDate(o.confirmed_lwd, '09:00'), ref);
    await scheduleJob('force_deact', `off:${id}:force_deact`, istDate(addDays(istDate(o.confirmed_lwd), a.force_deactivation_after_days), '09:00'), ref);
    await scheduleJob('fnf_reminder', `off:${id}:fnf_rem`, istDate(o.confirmed_lwd, '10:00'), ref);
  }
}

function lwdShortfall(o: any, lwd: string) {
  const actual = daysBetween(o.resignation_date, lwd);
  return Math.max(0, o.notice_period_days - actual);
}
export async function managerAction(user: User, id: number, f: { action: 'confirm' | 'revise'; lwd?: string; remarks?: string; kt?: string; handover_to?: string }) {
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o) throw new Error('Not found');
  const isOwner = user.role === 'manager' && (o.manager_email || '').toLowerCase() === user.email.toLowerCase();
  if (!isOwner && user.role !== 'hr_admin') throw new Error('Only the reporting manager can respond');
  if (o.stage !== 'Manager Approval') throw new Error('Manager approval is already complete');
  const lwd = f.action === 'revise' ? f.lwd : o.proposed_lwd && ymdOf(o.proposed_lwd);
  if (!lwd || !/^\d{4}-\d{2}-\d{2}$/.test(lwd)) throw new Error('Choose a valid last working day');
  if (istDate(lwd) < istDate(o.resignation_date)) throw new Error('Last working day cannot be before the resignation date');
  if (f.action === 'revise' && !f.remarks?.trim()) throw new Error('Add remarks explaining the revised date');
  const a = await automation();
  await q(`UPDATE offboarding SET stage='HR Acceptance', manager_confirmed_at=now(), confirmed_lwd=$2, revised_lwd=$3, manager_remarks=$4, kt_requirements=$5, handover_to=$6,
    shortfall_days=$7, fnf_due_date=$8, hr_deadline=$9 WHERE id=$1`,
    [id, lwd, f.action === 'revise' && lwd !== ymdOf(o.proposed_lwd) ? lwd : null, f.remarks || null, f.kt || null, f.handover_to || null, lwdShortfall(o, lwd), ymdOf(addDays(istDate(lwd), a.fnf_days)), addDays(new Date(), a.hr_accept_days)]);
  await ensureTasks('offboarding', id, 'hr_approval', [['hr_acceptance', 'Review & approve resignation acceptance', 'HR']], addDays(new Date(), a.hr_accept_days));
  await q("UPDATE jobs SET status='cancelled', done_at=now() WHERE ref_type='offboarding' AND ref_id=$1 AND kind IN ('mgr_reminder','mgr_overdue') AND status='pending'", [id]);
  await scheduleJob('hr_overdue', `off:${id}:hr_overdue`, addDays(new Date(), a.hr_accept_days), { type: 'offboarding', id });
  await audit(user.email, 'manager_' + f.action, 'offboarding', id, { lwd });
  await notify({ role: 'hr_admin', title: `HR approval needed: ${o.employee_name}`, body: `LWD ${fmtDate(lwd)} · due in ${a.hr_accept_days} days`, link: `/offboarding/${id}` });
  await scheduleOff(id);
}

export async function hrApprove(user: User, id: number, f: { recovery_amount?: number; remarks?: string; lwd?: string }) {
  if (user.role !== 'hr_admin') throw new Error('Only HR can approve');
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || o.stage !== 'HR Acceptance') throw new Error('Not awaiting HR acceptance');
  if (f.lwd && f.lwd !== ymdOf(o.confirmed_lwd)) await updateLwd(user, id, f.lwd);
  const o2 = (await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]))!;
  await q("UPDATE offboarding SET stage='Pre-Exit', hr_approved_at=now(), hr_approved_by=$2, hr_remarks=$3, recovery_amount=$4 WHERE id=$1", [id, user.email, f.remarks || null, Math.max(0, Number(f.recovery_amount) || 0)]);
  await q("UPDATE tasks SET status='Completed', completed_at=now(), completed_by=$2 WHERE ref_type='offboarding' AND ref_id=$1 AND task_key='hr_acceptance'", [id, user.email]);
  await ensureTasks('offboarding', id, 'pre_exit', PRE_EXIT_TASKS, istDate(o2.confirmed_lwd, '18:00'), o2.manager_email);
  await q('INSERT INTO fnf(offboarding_id) VALUES($1) ON CONFLICT DO NOTHING', [id]);
  // Email is sent ONLY after HR approval
  await sendTemplate('resignation_acceptance', await ctxFor(o2), { dedupe: `resacc:${id}:${ymdOf(o2.confirmed_lwd)}`, ref: { type: 'offboarding', id } });
  await audit(user.email, 'hr_approved_resignation', 'offboarding', id);
  await scheduleOff(id);
  await kick();
}

export async function updateLwd(user: User, id: number, lwd: string) {
  if (!['hr_admin'].includes(user.role)) throw new Error('Only HR can change the last working day');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lwd)) throw new Error('Invalid date');
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || ['Withdrawn', 'Completed'].includes(o.stage)) throw new Error('Offboarding is closed');
  const a = await automation();
  const fnfDue = ymdOf(addDays(istDate(lwd), a.fnf_days));
  await q('UPDATE offboarding SET confirmed_lwd=$2, shortfall_days=$3, fnf_due_date=$4, lwd_notified_at=NULL WHERE id=$1', [id, lwd, lwdShortfall(o, lwd), fnfDue]);
  await scheduleOff(id);
  await setTaskDue('offboarding', id, 'pre_exit', istDate(lwd, '18:00'));
  await setTaskDue('offboarding', id, 'clearance', istDate(lwd, '18:00'));
  await setTaskDue('offboarding', id, 'fnf', istDate(fnfDue, '18:00'));
  await audit(user.email, 'lwd_changed', 'offboarding', id, { lwd });
}

export async function withdrawResignation(user: User, id: number) {
  if (user.role !== 'hr_admin') throw new Error('Only HR can withdraw a resignation');
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || ['Withdrawn', 'Completed'].includes(o.stage)) return;
  await q("UPDATE offboarding SET stage='Withdrawn', withdrawn_at=now() WHERE id=$1", [id]);
  await cancelJobs('offboarding', id); await cancelTasks('offboarding', id);
  if (o.employee_ref) await q("UPDATE employees SET status='Active' WHERE id=$1 AND status='Notice Period'", [o.employee_ref]);
  await audit(user.email, 'resignation_withdrawn', 'offboarding', id);
}

// ---- LWD / clearance / deactivation ----
export async function runLwd(id: number) {
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || !['Pre-Exit', 'Clearance'].includes(o.stage)) return;
  await ensureTasks('offboarding', id, 'clearance', CLEARANCE_TASKS, istDate(o.confirmed_lwd, '18:00'), o.manager_email);
  await ensureTasks('offboarding', id, 'fnf', FNF_TASKS, istDate(o.fnf_due_date, '18:00'), o.manager_email);
  if (o.stage === 'Pre-Exit') await q("UPDATE offboarding SET stage='Clearance', lwd_notified_at=now() WHERE id=$1", [id]);
  const pending = await openTasks('offboarding', id, 'clearance');
  await sendTemplate('exit_clearance_reminder', await ctxFor(o, { pending_tasks: bullet(pending.map((t: any) => ({ title: `${t.title} (${t.team})` }))) }), { dedupe: `lwd:${id}:${ymdOf(o.confirmed_lwd)}`, ref: { type: 'offboarding', id } });
  await notify({ role: 'hr_admin', title: `Last working day today: ${o.employee_name}`, link: `/offboarding/${id}` });
  await checkClearance(id);
}
export async function checkClearance(id: number) {
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || o.deactivation_sent_at || !['Clearance', 'Pre-Exit'].includes(o.stage)) return;
  if (istDate(o.confirmed_lwd) > new Date()) return; // never deactivate before the last working day
  const all = await q("SELECT status,mandatory FROM tasks WHERE ref_type='offboarding' AND ref_id=$1 AND stage='clearance'", [id]);
  if (!all.length) return;
  if (all.every((t: any) => !t.mandatory || ['Completed', 'Not Applicable'].includes(t.status))) await sendDeactivation(id, false);
}
export async function sendDeactivation(id: number, forced: boolean, by = 'system') {
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || o.deactivation_sent_at || ['Withdrawn', 'Completed'].includes(o.stage)) return;
  const a = await automation();
  await ensureTasks('offboarding', id, 'deactivation', DEACT_TASKS.map(([k, t]) => [k, t, 'IT'] as [string, string, string]), addHours(new Date(), a.it_task_overdue_hours), null);
  const pend = forced ? await openTasks('offboarding', id, 'clearance') : [];
  await q("UPDATE offboarding SET deactivation_sent_at=now(), deactivation_forced=$2, stage='Deactivation', clearance_completed_at=CASE WHEN $2 THEN NULL ELSE now() END WHERE id=$1", [id, forced]);
  const note = forced ? `⚠ ESCALATED by ${by}: the following clearances are still incomplete, but access must not remain active:\n${bullet(pend.map((t: any) => ({ title: `${t.title} (${t.team})` })))}\n` : 'All mandatory clearances are complete.\n';
  await sendTemplate('it_deactivation', await ctxFor(o, { checklist: bullet(DEACT_TASKS.map(([, t]) => ({ title: t }))), extra_note: note }), { dedupe: `deact:${id}`, ref: { type: 'offboarding', id } });
  await audit(by, forced ? 'deactivation_escalated' : 'deactivation_sent', 'offboarding', id);
  await notify({ role: 'it', title: `Deactivation required: ${o.employee_name}`, link: '/tasks', severity: forced ? 'critical' : 'warn' });
}
export async function escalateClearance(user: User, id: number) {
  if (!['hr_admin', 'it'].includes(user.role)) throw new Error('Only HR or IT can escalate');
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || !['Clearance', 'Pre-Exit'].includes(o.stage)) throw new Error('Nothing to escalate at this stage');
  if (istDate(o.confirmed_lwd) > new Date()) throw new Error('Escalation is available from the last working day');
  await sendDeactivation(id, true, user.email);
}
export async function afterOffboardingTask(id: number) {
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o) return;
  await checkClearance(id);
  const o2 = (await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]))!;
  if (o2.stage === 'Deactivation' && !o2.deactivation_confirmed_at) {
    const open = await one<any>("SELECT count(*)::int n FROM tasks WHERE ref_type='offboarding' AND ref_id=$1 AND stage='deactivation' AND status IN ('Pending','In Progress')", [id]);
    if (open!.n === 0) {
      await q("UPDATE offboarding SET deactivation_confirmed_at=now(), stage='FNF' WHERE id=$1", [id]);
      if (o2.employee_ref) await q("UPDATE employees SET status='Exited' WHERE id=$1", [o2.employee_ref]);
      await notify({ role: 'hr_admin', title: `Access deactivation confirmed: ${o2.employee_name}`, link: `/offboarding/${id}` });
    }
  }
  await checkOffboardingComplete(id);
}
export async function checkOffboardingComplete(id: number) {
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o || o.stage === 'Completed' || o.stage === 'Withdrawn') return;
  if (!o.deactivation_confirmed_at) return;
  const open = await one<any>("SELECT count(*)::int n FROM tasks WHERE ref_type='offboarding' AND ref_id=$1 AND mandatory AND status IN ('Pending','In Progress')", [id]);
  const fnfTasks = await one<any>("SELECT count(*)::int n FROM tasks WHERE ref_type='offboarding' AND ref_id=$1 AND stage='fnf'", [id]);
  if (open!.n === 0 && fnfTasks!.n > 0) {
    await q("UPDATE offboarding SET stage='Completed', completed_at=now() WHERE id=$1", [id]);
    await sendTemplate('fnf_completion', await ctxFor(o), { dedupe: `fnfdone:${id}`, ref: { type: 'offboarding', id } });
    await cancelJobs('offboarding', id);
    await audit('system', 'offboarding_completed', 'offboarding', id);
  }
}

// ---- FNF ----
export type FnfInput = { salary_on_hold?: boolean; pending_salary?: number; salary_release_date?: string; leave_encashment?: number; notice_recovery?: number; pending_reimbursements?: number; asset_recovery?: number; other_deductions?: number; notes?: string };
const num = (n: any) => Math.max(0, Math.round((Number(n) || 0) * 100) / 100);
export const fnfTotal = (f: any) => Math.round((Number(f.pending_salary) + Number(f.leave_encashment) + Number(f.pending_reimbursements) - Number(f.notice_recovery) - Number(f.asset_recovery) - Number(f.other_deductions)) * 100) / 100;
export async function saveFnf(user: User, id: number, f: FnfInput) {
  if (!['payroll', 'hr_admin'].includes(user.role)) throw new Error('Only Payroll or HR can record settlement figures');
  const cur = await one<any>('SELECT * FROM fnf WHERE offboarding_id=$1', [id]);
  if (!cur) throw new Error('Settlement not started yet');
  if (cur.approved_at) throw new Error('Figures are locked after Payroll approval');
  const n = { pending_salary: num(f.pending_salary), leave_encashment: num(f.leave_encashment), notice_recovery: num(f.notice_recovery), pending_reimbursements: num(f.pending_reimbursements), asset_recovery: num(f.asset_recovery), other_deductions: num(f.other_deductions) };
  const total = fnfTotal(n);
  await q(`UPDATE fnf SET salary_on_hold=$2, pending_salary=$3, salary_release_date=$4, leave_encashment=$5, notice_recovery=$6, pending_reimbursements=$7, asset_recovery=$8, other_deductions=$9, fnf_amount=$10, notes=$11, updated_at=now() WHERE offboarding_id=$1`,
    [id, !!f.salary_on_hold, n.pending_salary, f.salary_release_date || null, n.leave_encashment, n.notice_recovery, n.pending_reimbursements, n.asset_recovery, n.other_deductions, total, f.notes || null]);
  const mark = async (key: string, on: boolean) => q(`UPDATE tasks SET status=$3, completed_at=$4, completed_by=$5 WHERE ref_type='offboarding' AND ref_id=$1 AND task_key=$2 AND status<>'Not Applicable'`, [id, key, on ? 'Completed' : 'Pending', on ? new Date() : null, on ? user.email : null]);
  await mark('fnf_hold', true); await mark('fnf_pending_salary', true); if (f.salary_release_date) await mark('fnf_release', true);
  await mark('fnf_leave', true); await mark('fnf_notice_rec', true); await mark('fnf_reimb', true); await mark('fnf_asset_rec', true); await mark('fnf_other_ded', true); await mark('fnf_calc', true);
  await audit(user.email, 'fnf_saved', 'offboarding', id, { total });
}
export async function markStatementGenerated(user: User, id: number) {
  await q("UPDATE tasks SET status='Completed', completed_at=now(), completed_by=$2 WHERE ref_type='offboarding' AND ref_id=$1 AND task_key='fnf_statement'", [id, user.email]);
}
export async function approveFnf(user: User, id: number) {
  if (user.role !== 'payroll') throw new Error('FNF approval requires an authorised Payroll approver');
  const t = await q("SELECT task_key,status FROM tasks WHERE ref_type='offboarding' AND ref_id=$1 AND task_key IN ('fnf_calc','fnf_statement')", [id]);
  if (t.length < 2 || t.some((x: any) => x.status !== 'Completed')) throw new Error('Complete the FNF calculation and generate the statement before approval');
  await q('UPDATE fnf SET approved_by=$2, approved_at=now() WHERE offboarding_id=$1 AND approved_at IS NULL', [id, user.email]);
  await q("UPDATE tasks SET status='Completed', completed_at=now(), completed_by=$2 WHERE ref_type='offboarding' AND ref_id=$1 AND task_key='fnf_approval'", [id, user.email]);
  await audit(user.email, 'fnf_approved', 'offboarding', id);
  await afterOffboardingTask(id);
}
export async function recordPayment(user: User, id: number, ref: string) {
  if (user.role !== 'payroll') throw new Error('Only Payroll can record the payment');
  const f = await one<any>('SELECT * FROM fnf WHERE offboarding_id=$1', [id]);
  if (!f?.approved_at) throw new Error('Payroll approval is required before recording payment');
  if (!ref.trim()) throw new Error('Enter the payment reference');
  await q('UPDATE fnf SET payment_ref=$2, paid_at=now() WHERE offboarding_id=$1', [id, ref.trim()]);
  await q("UPDATE tasks SET status='Completed', completed_at=now(), completed_by=$2 WHERE ref_type='offboarding' AND ref_id=$1 AND task_key='fnf_payment'", [id, user.email]);
  await audit(user.email, 'fnf_payment_recorded', 'offboarding', id);
  await afterOffboardingTask(id);
}
export { emailOk };
