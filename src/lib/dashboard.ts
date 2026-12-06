import { q } from './db';
import { progress } from './onboarding';
import { todayIST, ymdOf, addDays, istDate, daysBetween } from './util';

export type DF = { q?: string; dept?: string; mgr?: string; from?: string; to?: string; status?: string };
export type Kpi = { label: string; value: number; tone: 'green' | 'amber' | 'red' | 'blue'; overdue?: number; href?: string };

export async function dashboard(f: DF, scope?: { manager?: string }) {
  const today = todayIST();
  const dow = (istDate(today).getUTCDay() + 6) % 7; // Monday=0 (IST midnight in UTC may fall on previous day; compute via noon)
  const noon = istDate(today, '12:00');
  const wd = (noon.getUTCDay() + 6) % 7;
  const weekEnd = ymdOf(addDays(noon, 6 - wd));
  const monthEnd = ymdOf(new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)));
  void dow;
  const cw: string[] = [], cp: any[] = [];
  const add = (w: string[], p: any[], c: string, v: any) => { p.push(v); w.push(c.replaceAll('?', '$' + p.length)); };
  if (f.q) add(cw, cp, 'lower(name) LIKE ?', '%' + f.q.toLowerCase() + '%');
  if (f.dept) add(cw, cp, 'department=?', f.dept);
  if (f.mgr) add(cw, cp, 'reporting_manager=?', f.mgr);
  if (f.status) add(cw, cp, '(status=? OR stage=?)', f.status);
  if (f.from) add(cw, cp, 'offer_released_at>=?', f.from);
  if (f.to) add(cw, cp, 'offer_released_at<=?', f.to + 'T23:59:59+05:30');
  if (scope?.manager) add(cw, cp, 'reporting_manager=?', scope.manager);
  const cands = await q(`SELECT * FROM candidates ${cw.length ? 'WHERE ' + cw.join(' AND ') : ''}`, cp);
  const ow: string[] = [], op: any[] = [];
  if (f.q) add(ow, op, 'lower(employee_name) LIKE ?', '%' + f.q.toLowerCase() + '%');
  if (f.dept) add(ow, op, 'department=?', f.dept);
  if (f.mgr) add(ow, op, 'reporting_manager=?', f.mgr);
  if (f.status) add(ow, op, 'stage=?', f.status);
  if (f.from) add(ow, op, 'resignation_date>=?', f.from);
  if (f.to) add(ow, op, 'resignation_date<=?', f.to);
  if (scope?.manager) add(ow, op, 'lower(manager_email)=lower(?)', scope.manager);
  const offs = await q(`SELECT * FROM offboarding ${ow.length ? 'WHERE ' + ow.join(' AND ') : ''}`, op);
  const cIds = cands.map((c: any) => c.id), oIds = offs.map((o: any) => o.id);
  const ctasks = cIds.length ? await q("SELECT * FROM tasks WHERE ref_type='candidate' AND ref_id = ANY($1)", [cIds]) : [];
  const otasks = oIds.length ? await q("SELECT * FROM tasks WHERE ref_type='offboarding' AND ref_id = ANY($1)", [oIds]) : [];
  const isOpen = (t: any) => ['Pending', 'In Progress'].includes(t.status);
  const late = (t: any) => isOpen(t) && t.due_at && new Date(t.due_at) < new Date();
  const ds = (d: any) => String(d).slice(0, 10);

  const live = cands.filter((c: any) => c.accepted_at && !['Completed', 'Closed'].includes(c.stage));
  const pendingDocs: any[] = [];
  for (const c of live) { const p = await progress(c.id); if (!p.complete) pendingDocs.push(c); }
  const withOpen = (stage: string) => [...new Set(ctasks.filter((t: any) => t.stage === stage && isOpen(t)).map((t: any) => t.ref_id))];
  const lateIds = (stage: string) => new Set(ctasks.filter((t: any) => t.stage === stage && late(t)).map((t: any) => t.ref_id));
  const pendingAccept = cands.filter((c: any) => ['Offer Released', 'Acceptance Pending', 'Acceptance Overdue'].includes(c.status));
  const upcoming = live.filter((c: any) => ds(c.date_of_joining) >= today);

  const onboarding: Kpi[] = [
    { label: 'Total offers released', value: cands.length, tone: 'blue', href: '/onboarding' },
    { label: 'Pending offer acceptances', value: pendingAccept.length, tone: 'amber', overdue: pendingAccept.filter((c: any) => c.status === 'Acceptance Overdue').length, href: '/onboarding?status=Acceptance Pending' },
    { label: 'Accepted offers', value: cands.filter((c: any) => c.accepted_at).length, tone: 'green', href: '/onboarding?status=Offer Accepted' },
    { label: 'Upcoming joiners', value: upcoming.length, tone: 'blue', href: '/onboarding?status=Pre-Joining' },
    { label: 'Joiners this week', value: upcoming.filter((c: any) => ds(c.date_of_joining) <= weekEnd).length, tone: 'blue' },
    { label: 'Joiners this month', value: upcoming.filter((c: any) => ds(c.date_of_joining) <= monthEnd).length, tone: 'blue' },
    { label: 'Pending documentation', value: pendingDocs.length, tone: 'amber', overdue: pendingDocs.filter((c: any) => ds(c.date_of_joining) < today).length },
    { label: 'Pending IT preparation', value: withOpen('it_prep').length, tone: 'amber', overdue: lateIds('it_prep').size, href: '/tasks?team=IT' },
    { label: 'Day 1 tasks pending', value: withOpen('day1').length, tone: 'amber', overdue: lateIds('day1').size },
    { label: 'Completed onboarding', value: cands.filter((c: any) => c.stage === 'Completed').length, tone: 'green', href: '/onboarding?status=Completed' },
  ];
  const active = offs.filter((o: any) => !['Completed', 'Withdrawn'].includes(o.stage));
  const assetKeys = ['pe_assets', 'cl_laptop', 'cl_charger', 'cl_other_assets', 'cl_condition'];
  const assetIds = new Set(otasks.filter((t: any) => assetKeys.includes(t.task_key) && isOpen(t)).map((t: any) => t.ref_id));
  const fnfOpen = active.filter((o: any) => otasks.some((t: any) => t.ref_id === o.id && t.stage === 'fnf'));
  const fnfLate = fnfOpen.filter((o: any) => o.fnf_due_date && ds(o.fnf_due_date) < today);
  const relOpen = new Set(otasks.filter((t: any) => t.task_key === 'fnf_release' && isOpen(t)).map((t: any) => t.ref_id));
  const offboarding: Kpi[] = [
    { label: 'Active resignations', value: active.length, tone: 'blue', href: '/offboarding' },
    { label: 'Pending manager approvals', value: active.filter((o: any) => o.stage === 'Manager Approval').length, tone: 'amber', overdue: active.filter((o: any) => o.stage === 'Manager Approval' && new Date(o.manager_deadline) < new Date()).length, href: '/offboarding?stage=Manager Approval' },
    { label: 'Pending HR acceptances', value: active.filter((o: any) => o.stage === 'HR Acceptance').length, tone: 'amber', overdue: active.filter((o: any) => o.stage === 'HR Acceptance' && o.hr_deadline && new Date(o.hr_deadline) < new Date()).length, href: '/offboarding?stage=HR Acceptance' },
    { label: 'Upcoming last working days (14d)', value: active.filter((o: any) => o.confirmed_lwd && ds(o.confirmed_lwd) >= today && daysBetween(today, ds(o.confirmed_lwd)) <= 14).length, tone: 'blue' },
    { label: 'Pending asset returns', value: active.filter((o: any) => assetIds.has(o.id)).length, tone: 'amber', overdue: active.filter((o: any) => assetIds.has(o.id) && o.confirmed_lwd && ds(o.confirmed_lwd) < today).length },
    { label: 'Pending deactivations', value: active.filter((o: any) => o.stage === 'Deactivation').length, tone: 'amber', overdue: active.filter((o: any) => o.stage === 'Deactivation' && o.deactivation_sent_at && Date.now() - new Date(o.deactivation_sent_at).getTime() > 86400000).length },
    { label: 'Pending salary releases', value: active.filter((o: any) => relOpen.has(o.id)).length, tone: 'amber' },
    { label: 'Pending FNF settlements', value: fnfOpen.length, tone: 'amber', overdue: fnfLate.length },
    { label: 'Overdue FNF settlements', value: fnfLate.length, tone: fnfLate.length ? 'red' : 'green' },
    { label: 'Completed offboarding', value: offs.filter((o: any) => o.stage === 'Completed').length, tone: 'green', href: '/offboarding?stage=Completed' },
  ];
  const countBy = (rows: any[], k: string) => { const m = new Map<string, number>(); rows.forEach((r) => m.set(r[k] || '—', (m.get(r[k] || '—') || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  return {
    onboarding, offboarding,
    charts: { candStages: countBy(cands, 'status'), candDept: countBy(live, 'department'), offStages: countBy(offs, 'stage') },
    overdueTasks: [...ctasks, ...otasks].filter(late).length,
  };
}
