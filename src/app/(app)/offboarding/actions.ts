'use server';
import { run, str } from '@/lib/action-helpers';
import { guard } from '@/lib/auth';
import * as off from '@/lib/offboarding';
import { kick } from '@/lib/jobs';
import { parseTable, normHead, normDate } from '@/lib/excel';
import { fetchPeopleHumResignations } from '@/lib/peoplehum';
import { audit } from '@/lib/core';
import { q } from '@/lib/db';

const back = (id: number | string) => `/offboarding/${id}`;
export async function createManualAction(fd: FormData) {
  await run('/offboarding', async () => {
    const u = await guard('hr_admin');
    const r = await off.createOffboarding({
      emp_code: str(fd, 'emp_code'), employee_name: str(fd, 'employee_name'), designation: str(fd, 'designation'), department: str(fd, 'department'), reporting_manager: str(fd, 'reporting_manager'), manager_email: str(fd, 'manager_email'),
      resignation_date: str(fd, 'resignation_date'), proposed_lwd: str(fd, 'proposed_lwd'), notice_period_days: Number(fd.get('notice_period_days')) || undefined, reason: str(fd, 'reason'), official_email: str(fd, 'official_email'), personal_email: str(fd, 'personal_email'),
    }, 'Manual entry', u.email);
    await kick();
    return r.created ? 'Resignation recorded; manager notified' : 'A record for this resignation already exists';
  });
}
const MAP: Record<string, string> = {
  employeeid: 'emp_code', empid: 'emp_code', empcode: 'emp_code', employeecode: 'emp_code', employeename: 'employee_name', name: 'employee_name', designation: 'designation', department: 'department', reportingmanager: 'reporting_manager', manager: 'reporting_manager',
  manageremail: 'manager_email', reportingmanageremail: 'manager_email', resignationdate: 'resignation_date', dateofresignation: 'resignation_date', proposedlastworkingday: 'proposed_lwd', proposedlwd: 'proposed_lwd', lastworkingday: 'proposed_lwd', lwd: 'proposed_lwd',
  noticeperiod: 'notice_period_days', noticeperioddays: 'notice_period_days', reason: 'reason', resignationreason: 'reason', officialemail: 'official_email', officialemailaddress: 'official_email', personalemail: 'personal_email', personalemailaddress: 'personal_email',
};
export async function importAction(fd: FormData) {
  await run('/offboarding', async () => {
    const u = await guard('hr_admin');
    const f = fd.get('file') as File;
    if (!f || !f.size) throw new Error('Choose a CSV or Excel file');
    if (f.size > 2_000_000) throw new Error('File too large (max 2 MB)');
    const rows = await parseTable(Buffer.from(await f.arrayBuffer()), f.name);
    let created = 0, skipped = 0; const errs: string[] = [];
    for (const [i, raw] of rows.entries()) {
      const r: any = {};
      for (const [h, v] of Object.entries(raw)) { const k = MAP[normHead(h)]; if (k) r[k] = v; }
      r.resignation_date = normDate(r.resignation_date); r.proposed_lwd = normDate(r.proposed_lwd || '');
      r.notice_period_days = parseInt(r.notice_period_days) || undefined;
      try { const x = await off.createOffboarding(r, 'CSV/Excel import', u.email); x.created ? created++ : skipped++; } catch (e: any) { errs.push(`Row ${i + 2}: ${e.message}`); }
    }
    await kick();
    await audit(u.email, 'offboarding_import', 'offboarding', 'bulk', { created, skipped, errors: errs.length });
    if (errs.length) throw new Error(`Imported ${created}, skipped ${skipped} duplicates. Problems – ${errs.slice(0, 4).join(' | ')}`);
    return `Imported ${created} resignation(s); ${skipped} duplicate(s) skipped`;
  });
}
export async function peopleHumAction() {
  await run('/offboarding', async () => {
    const u = await guard('hr_admin');
    const list = await fetchPeopleHumResignations();
    let c = 0, s = 0;
    for (const r of list) {
      if (!r.employee_name || !r.resignation_date) { s++; continue; }
      const x = await off.createOffboarding({ ...r, resignation_date: normDate(String(r.resignation_date)), proposed_lwd: normDate(String(r.proposed_lwd || '')), notice_period_days: parseInt(r.notice_period_days) || undefined } as any, 'PeopleHum', u.email);
      x.created ? c++ : s++;
    }
    await kick();
    return `PeopleHum sync: ${c} new, ${s} skipped/duplicate`;
  });
}
export async function managerAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => {
    const u = await guard('manager', 'hr_admin');
    await off.managerAction(u, id, { action: fd.get('action') === 'revise' ? 'revise' : 'confirm', lwd: str(fd, 'lwd'), remarks: str(fd, 'remarks'), kt: str(fd, 'kt'), handover_to: str(fd, 'handover_to') });
    await kick();
    return 'Response recorded – HR approval task created';
  });
}
export async function hrApproveAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('hr_admin'); await off.hrApprove(u, id, { recovery_amount: Number(fd.get('recovery')) || 0, remarks: str(fd, 'remarks'), lwd: str(fd, 'lwd') }); return 'Approved – acceptance email sent and exit checklist created'; });
}
export async function changeLwdAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('hr_admin'); await off.updateLwd(u, id, str(fd, 'lwd')); await kick(); return 'Last working day changed; reminders, tasks and FNF deadline rescheduled'; });
}
export async function withdrawAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('hr_admin'); await off.withdrawResignation(u, id); return 'Resignation withdrawn; automations stopped'; });
}
export async function escalateAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('hr_admin', 'it'); await off.escalateClearance(u, id); await kick(); return 'Escalated – deactivation notice sent to IT with incomplete clearances listed'; });
}
export async function saveFnfAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => {
    const u = await guard('payroll', 'hr_admin');
    await off.saveFnf(u, id, { salary_on_hold: !!fd.get('salary_on_hold'), pending_salary: Number(fd.get('pending_salary')), salary_release_date: str(fd, 'salary_release_date'), leave_encashment: Number(fd.get('leave_encashment')), notice_recovery: Number(fd.get('notice_recovery')), pending_reimbursements: Number(fd.get('pending_reimbursements')), asset_recovery: Number(fd.get('asset_recovery')), other_deductions: Number(fd.get('other_deductions')), notes: str(fd, 'notes') });
  });
}
export async function approveFnfAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('payroll'); await off.approveFnf(u, id); await kick(); return 'FNF approved by Payroll'; });
}
export async function payFnfAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(back(id), async () => { const u = await guard('payroll'); await off.recordPayment(u, id, str(fd, 'ref')); await kick(); return 'Payment recorded'; });
}
