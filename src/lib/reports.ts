import { q } from './db';
import { fmtDate, fmtDT, daysBetween, todayIST } from './util';
import { progress } from './onboarding';
import { docLabel } from './schema';

export type RF = { q?: string; dept?: string; mgr?: string; status?: string; from?: string; to?: string };
export const REPORTS: Record<string, string> = {
  onboarding: 'Onboarding pipeline', documents: 'Document status', tasks: 'Task tracker', offboarding: 'Offboarding pipeline', fnf: 'FNF settlement tracker', emails: 'Email activity log', headcount: 'Headcount by department',
};
function cond(f: RF, cols: { name: string; dept: string; mgr: string; status: string; date: string }, extra: string[] = []) {
  const w = [...extra], p: any[] = [];
  const add = (c: string, v: any) => { p.push(v); w.push(c.replaceAll('?', '$' + p.length)); };
  if (f.q) add(`lower(${cols.name}) LIKE ?`, '%' + f.q.toLowerCase() + '%');
  if (f.dept) add(`${cols.dept}=?`, f.dept);
  if (f.mgr) add(`${cols.mgr}=?`, f.mgr);
  if (f.status) add(`${cols.status}=?`, f.status);
  if (f.from) add(`${cols.date}>=?`, f.from);
  if (f.to) add(`${cols.date}<=?`, f.to);
  return { where: w.length ? 'WHERE ' + w.join(' AND ') : '', p };
}
export async function buildReport(type: string, f: RF): Promise<{ title: string; headers: string[]; rows: any[][] }> {
  const title = REPORTS[type] || type;
  if (type === 'onboarding') {
    const { where, p } = cond(f, { name: 'name', dept: 'department', mgr: 'reporting_manager', status: 'status', date: 'date_of_joining' });
    const rows = await q(`SELECT * FROM candidates ${where} ORDER BY date_of_joining`, p);
    const out: any[][] = [];
    for (const c of rows) { const pr = c.accepted_at ? await progress(c.id) : null; out.push([c.name, c.designation, c.department, c.reporting_manager, c.employment_type, fmtDate(c.date_of_joining), c.status, c.stage, fmtDT(c.offer_released_at), fmtDT(c.offer_deadline), fmtDT(c.accepted_at), pr ? pr.pct + '%' : '', pr ? pr.pending.map((i) => i.label).join('; ') : '']); }
    return { title, headers: ['Candidate', 'Designation', 'Department', 'Reporting manager', 'Employment type', 'Date of joining', 'Offer status', 'Stage', 'Offer released', 'Acceptance deadline', 'Accepted at', 'Pre-joining completion', 'Pending items'], rows: out };
  }
  if (type === 'documents') {
    const { where, p } = cond(f, { name: 'c.name', dept: 'c.department', mgr: 'c.reporting_manager', status: 'd.status', date: 'c.date_of_joining' }, ["d.doc_type<>'offer_letter'"]);
    const rows = await q(`SELECT c.name,c.department,c.date_of_joining,d.doc_type,d.status,d.reviewed_by,d.reviewed_at,d.review_note FROM candidate_documents d JOIN candidates c ON c.id=d.candidate_id ${where} ORDER BY c.name,d.id`, p);
    return { title, headers: ['Candidate', 'Department', 'Joining', 'Document', 'Status', 'Reviewed by', 'Reviewed at', 'Note'], rows: rows.map((r: any) => [r.name, r.department, fmtDate(r.date_of_joining), docLabel(r.doc_type), r.status, r.reviewed_by, fmtDT(r.reviewed_at), r.review_note]) };
  }
  if (type === 'tasks') {
    const w: string[] = [], p: any[] = [];
    if (f.status) { p.push(f.status); w.push(`t.status=$${p.length}`); }
    if (f.from) { p.push(f.from); w.push(`t.due_at>=$${p.length}`); }
    if (f.to) { p.push(f.to + 'T23:59:59+05:30'); w.push(`t.due_at<=$${p.length}`); }
    if (f.q) { p.push('%' + f.q.toLowerCase() + '%'); w.push(`lower(COALESCE(c.name,o.employee_name)) LIKE $${p.length}`); }
    const rows = await q(`SELECT t.*, COALESCE(c.name,o.employee_name) subject FROM tasks t LEFT JOIN candidates c ON t.ref_type='candidate' AND c.id=t.ref_id LEFT JOIN offboarding o ON t.ref_type='offboarding' AND o.id=t.ref_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY t.due_at NULLS LAST`, p);
    return { title, headers: ['Process', 'Employee / candidate', 'Stage', 'Task', 'Team', 'Status', 'Due', 'Overdue', 'Completed by', 'Remarks'], rows: rows.map((r: any) => [r.ref_type === 'candidate' ? 'Onboarding' : 'Offboarding', r.subject, r.stage, r.title, r.team, r.status, fmtDT(r.due_at), r.due_at && new Date(r.due_at) < new Date() && ['Pending', 'In Progress'].includes(r.status) ? 'Yes' : '', r.completed_by, r.remarks]) };
  }
  if (type === 'offboarding' || type === 'fnf') {
    const { where, p } = cond(f, { name: 'o.employee_name', dept: 'o.department', mgr: 'o.reporting_manager', status: 'o.stage', date: 'o.resignation_date' });
    const rows = await q(`SELECT o.*, f.fnf_amount, f.approved_at, f.paid_at FROM offboarding o LEFT JOIN fnf f ON f.offboarding_id=o.id ${where} ORDER BY o.resignation_date DESC`, p);
    if (type === 'offboarding') return { title, headers: ['Employee ID', 'Employee', 'Designation', 'Department', 'Reporting manager', 'Resignation date', 'Proposed LWD', 'Confirmed LWD', 'Notice (days)', 'Shortfall (days)', 'Stage', 'Source', 'Reason'], rows: rows.map((r: any) => [r.emp_code, r.employee_name, r.designation, r.department, r.reporting_manager, fmtDate(r.resignation_date), fmtDate(r.proposed_lwd), fmtDate(r.confirmed_lwd), r.notice_period_days, r.shortfall_days, r.stage, r.source, r.reason]) };
    return { title, headers: ['Employee ID', 'Employee', 'Department', 'Last working day', 'FNF due', 'Days remaining', 'FNF amount', 'Approved', 'Paid', 'Stage', 'Overdue'], rows: rows.filter((r: any) => r.fnf_due_date).map((r: any) => { const left = daysBetween(todayIST(), r.fnf_due_date); const done = r.stage === 'Completed'; return [r.emp_code, r.employee_name, r.department, fmtDate(r.confirmed_lwd), fmtDate(r.fnf_due_date), done ? '' : left, r.fnf_amount, r.approved_at ? 'Yes' : 'No', r.paid_at ? 'Yes' : 'No', r.stage, !done && left < 0 ? 'Yes' : '']; }) };
  }
  if (type === 'emails') {
    const w: string[] = [], p: any[] = [];
    if (f.status) { p.push(f.status); w.push(`status=$${p.length}`); }
    if (f.from) { p.push(f.from); w.push(`created_at>=$${p.length}`); }
    if (f.to) { p.push(f.to + 'T23:59:59+05:30'); w.push(`created_at<=$${p.length}`); }
    if (f.q) { p.push('%' + f.q.toLowerCase() + '%'); w.push(`(lower(to_addr) LIKE $${p.length} OR lower(subject) LIKE $${p.length})`); }
    const rows = await q(`SELECT * FROM email_log ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 2000`, p);
    return { title, headers: ['Created', 'Template', 'To', 'Subject', 'Status', 'Attempts', 'Sent at', 'Error'], rows: rows.map((r: any) => [fmtDT(r.created_at), r.template_key, r.to_addr, r.subject, r.status, r.attempts, fmtDT(r.sent_at), r.error]) };
  }
  const rows = await q("SELECT department, count(*)::int n, count(*) FILTER (WHERE status='Active')::int a, count(*) FILTER (WHERE status='Notice Period')::int np, count(*) FILTER (WHERE status='Exited')::int ex FROM employees GROUP BY 1 ORDER BY 1");
  return { title, headers: ['Department', 'Total', 'Active', 'On notice', 'Exited'], rows: rows.map((r: any) => [r.department, r.n, r.a, r.np, r.ex]) };
}
