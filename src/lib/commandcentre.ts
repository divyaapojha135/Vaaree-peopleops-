import { q } from './db';
import { DOC_TYPES } from './schema';
import { todayIST, daysBetween, ymdOf, fmtDate } from './util';

// Plain, non-sensitive rows for the People Command Centre. No Aadhaar/PAN/bank data is ever selected here.
export type Emp = { id: number; code: string; name: string; designation: string; department: string; manager: string; doj: string; type: string; status: string };
export type Joiner = {
  id: number; name: string; designation: string; department: string; manager: string; doj: string; days: number;
  offer: string; formDone: boolean; pfDone: boolean; docsDone: number; docsTotal: number; docsPending: number; docsToVerify: number; docsRejected: number;
  bgv: string; checklistDone: number; checklistTotal: number; pending: string[]; readiness: number; status: string;
};
export type Leaver = {
  id: number; name: string; designation: string; department: string; manager: string; resignation: string; lwd: string; days: number;
  stage: string; kt: string; assets: string; clearance: string; interview: string; fnf: string; letters: string;
  done: number; total: number; pct: number; pending: string[]; status: string;
};
export type Action = { group: string; icon: string; label: string; sub: string; href: string; level: 'overdue' | 'soon' | 'info'; date?: string };
export type CC = {
  today: string; emps: Emp[]; offers: { id: number; name: string; department: string; status: string; doj: string; deadline: string }[];
  joiners: Joiner[]; notice: Leaver[]; exits: Leaver[]; actions: Action[];
  joinDates: string[]; exitDates: string[]; departments: string[];
};

const ds = (d: any) => (d ? ymdOf(d) : '');
const stateOf = (tasks: any[], keys: string[]) => {
  const t = tasks.filter((x) => keys.includes(x.task_key) && x.status !== 'Not Applicable');
  if (!t.length) return 'Not started';
  if (t.every((x) => x.status === 'Completed')) return 'Done';
  if (t.some((x) => x.status === 'Completed' || x.status === 'In Progress')) return 'In progress';
  return 'Pending';
};

export async function commandCentre(scope?: { manager?: string }): Promise<CC> {
  const today = todayIST();
  const mgr = scope?.manager;
  const emps = await q(`SELECT id,employee_id,employee_name,designation,department,reporting_manager,date_of_joining,emp_type,status FROM employees WHERE status IN ('Active','Notice Period','Exited') ${mgr ? 'AND reporting_manager=$1' : ''} ORDER BY employee_name`, mgr ? [mgr] : []);
  const cands = await q(`SELECT * FROM candidates ${mgr ? 'WHERE reporting_manager=$1' : ''}`, mgr ? [mgr] : []);
  const offs = await q(`SELECT * FROM offboarding WHERE stage<>'Withdrawn' ${mgr ? 'AND reporting_manager=$1' : ''}`, mgr ? [mgr] : []);
  const cIds = cands.map((c: any) => c.id), oIds = offs.map((o: any) => o.id);
  const tasks = (cIds.length || oIds.length) ? await q("SELECT * FROM tasks WHERE (ref_type='candidate' AND ref_id = ANY($1)) OR (ref_type='offboarding' AND ref_id = ANY($2))", [cIds, oIds]) : [];
  const docs = cIds.length ? await q('SELECT candidate_id,doc_type,status FROM candidate_documents WHERE candidate_id = ANY($1) AND doc_type<>$2', [cIds, 'offer_letter']) : [];
  const forms = cIds.length ? await q('SELECT candidate_id,submitted_at FROM form_responses WHERE candidate_id = ANY($1)', [cIds]) : [];
  const pfs = cIds.length ? await q('SELECT candidate_id,submitted_at FROM pf_details WHERE candidate_id = ANY($1)', [cIds]) : [];
  const isOpen = (t: any) => ['Pending', 'In Progress'].includes(t.status);
  const now = Date.now();
  const late = (t: any) => isOpen(t) && t.due_at && new Date(t.due_at).getTime() < now;

  const empOut: Emp[] = emps.map((e: any) => ({ id: e.id, code: e.employee_id || '', name: e.employee_name, designation: e.designation || '', department: e.department || '', manager: e.reporting_manager || '', doj: ds(e.date_of_joining), type: e.emp_type || 'Full-time', status: e.status }));

  const joiners: Joiner[] = [];
  for (const c of cands) {
    if (!c.accepted_at || ['Completed', 'Closed'].includes(c.stage)) continue;
    const ct = tasks.filter((t: any) => t.ref_type === 'candidate' && t.ref_id === c.id && t.status !== 'Not Applicable');
    const cd = docs.filter((d: any) => d.candidate_id === c.id);
    const formDone = !!forms.find((f: any) => f.candidate_id === c.id)?.submitted_at, pfDone = !!pfs.find((f: any) => f.candidate_id === c.id)?.submitted_at;
    let done = 0, total = 2 + 0; done += formDone ? 1 : 0; done += pfDone ? 1 : 0;
    const pending: string[] = [];
    if (!formDone) pending.push('Onboarding form');
    if (!pfDone) pending.push('PF details form');
    let docsDone = 0, docsTotal = 0, docsPending = 0, docsToVerify = 0, docsRejected = 0;
    for (const d of DOC_TYPES) {
      if (c.first_time_employment && (d as any).pf && c.first_time_status !== 'Rejected') continue;
      docsTotal++; total++;
      const st = cd.find((x: any) => x.doc_type === d.key)?.status || 'Pending';
      if (st === 'Uploaded' || st === 'Approved') { done++; docsDone++; }
      if (st === 'Uploaded') docsToVerify++;
      if (st === 'Rejected') { docsRejected++; docsPending++; pending.push(d.label + ' (re-upload)'); }
      else if (st === 'Pending') { docsPending++; pending.push(d.label); }
    }
    const open = ct.filter(isOpen);
    open.forEach((t: any) => pending.push(t.title));
    const checklistTotal = ct.length, checklistDone = ct.filter((t: any) => t.status === 'Completed').length;
    const overall = Math.round(((done + checklistDone) / Math.max(1, total + checklistTotal)) * 100);
    joiners.push({
      id: c.id, name: c.name, designation: c.designation, department: c.department, manager: c.reporting_manager || '', doj: ds(c.date_of_joining), days: daysBetween(today, ds(c.date_of_joining)),
      offer: c.status, formDone, pfDone, docsDone, docsTotal, docsPending, docsToVerify, docsRejected, bgv: 'Not tracked', checklistDone, checklistTotal, pending: pending.slice(0, 6), readiness: overall, status: c.stage === 'Day 1' ? 'Day 1' : 'Pre-joining',
    });
  }
  joiners.sort((a, b) => a.doj.localeCompare(b.doj));

  const offers = cands.filter((c: any) => ['Offer Released', 'Acceptance Pending', 'Acceptance Overdue'].includes(c.status)).map((c: any) => ({ id: c.id, name: c.name, department: c.department, status: c.status, doj: ds(c.date_of_joining), deadline: c.offer_deadline ? new Date(c.offer_deadline).toISOString() : '' }));

  const fnfRows = oIds.length ? await q('SELECT offboarding_id,approved_at,paid_at FROM fnf WHERE offboarding_id = ANY($1)', [oIds]) : [];
  const leavers = offs.map((o: any): Leaver => {
    const ot = tasks.filter((t: any) => t.ref_type === 'offboarding' && t.ref_id === o.id && t.status !== 'Not Applicable');
    const done = ot.filter((t: any) => t.status === 'Completed').length;
    const fnf = fnfRows.find((f: any) => f.offboarding_id === o.id);
    const lwd = ds(o.confirmed_lwd || o.revised_lwd || o.proposed_lwd);
    const fnfState = fnf?.paid_at || stateOf(ot, ['fnf_payment']) === 'Done' ? 'Paid' : fnf?.approved_at || stateOf(ot, ['fnf_approval']) === 'Done' ? 'Approved, payment pending' : o.stage === 'FNF' ? 'In progress' : 'Not started';
    const letters = [stateOf(ot, ['fnf_relieving']) === 'Done', stateOf(ot, ['fnf_experience']) === 'Done'];
    return {
      id: o.id, name: o.employee_name, designation: o.designation || '', department: o.department || '', manager: o.reporting_manager || '', resignation: ds(o.resignation_date), lwd, days: lwd ? daysBetween(today, lwd) : 0,
      stage: o.stage, kt: stateOf(ot, ['pe_kt', 'cl_kt', 'pe_handover', 'cl_handover']), assets: stateOf(ot, ['pe_assets', 'cl_laptop', 'cl_charger', 'cl_other_assets', 'cl_condition']),
      clearance: stateOf(ot, ['pe_dept_clear', 'pe_payroll_clear', 'cl_hr_clear']), interview: stateOf(ot, ['pe_exit_interview', 'cl_exit_int']), fnf: fnfState,
      letters: letters.every(Boolean) ? 'Both issued' : letters.some(Boolean) ? 'One issued' : 'Pending',
      done, total: ot.length, pct: o.stage === 'Completed' ? 100 : ot.length ? Math.round((done / ot.length) * 100) : 0,
      pending: ot.filter(isOpen).slice(0, 6).map((t: any) => t.title), status: o.stage === 'Completed' ? 'Exited' : 'Serving notice',
    };
  });
  const notice = leavers.filter((l) => l.status === 'Serving notice').sort((a, b) => (a.lwd || '9').localeCompare(b.lwd || '9'));
  const exits = leavers.filter((l) => l.status === 'Exited').sort((a, b) => b.lwd.localeCompare(a.lwd));

  // ---- HR action centre ----
  const A: Action[] = [];
  for (const o of offers) A.push({ group: 'Offers awaiting acceptance', icon: '✉️', label: o.name, sub: `${o.status} · joining ${fmtDate(o.doj)}`, href: `/onboarding/${o.id}`, level: o.status === 'Acceptance Overdue' ? 'overdue' : 'info', date: o.doj });
  for (const j of joiners) {
    if (j.docsPending > 0) A.push({ group: 'Candidates with pending documents', icon: '📄', label: j.name, sub: `${j.docsPending} document${j.docsPending > 1 ? 's' : ''} pending · joins in ${j.days}d`, href: `/onboarding/${j.id}?tab=documents`, level: j.days <= 3 ? 'overdue' : 'soon', date: j.doj });
    if (j.days <= 7 && j.readiness < 100) A.push({ group: 'Upcoming joiners with incomplete onboarding', icon: '🧰', label: j.name, sub: `${j.readiness}% ready · joins ${j.days <= 0 ? 'today' : 'in ' + j.days + 'd'}`, href: `/onboarding/${j.id}`, level: j.days <= 2 ? 'overdue' : 'soon', date: j.doj });
    if (j.docsToVerify > 0) A.push({ group: 'Documents awaiting HR verification', icon: '🔎', label: j.name, sub: `${j.docsToVerify} to verify`, href: `/onboarding/${j.id}?tab=documents`, level: 'soon', date: j.doj });
  }
  for (const l of notice) {
    if (l.lwd && l.days <= 7) A.push({ group: 'Employees approaching last working day', icon: '🗓️', label: l.name, sub: l.days < 0 ? `LWD passed ${-l.days}d ago` : l.days === 0 ? 'Last day is today' : `LWD in ${l.days}d`, href: `/offboarding/${l.id}`, level: l.days <= 2 ? 'overdue' : 'soon', date: l.lwd });
    if (['Pending', 'In progress'].includes(l.assets) || ['Pending', 'In progress'].includes(l.clearance)) A.push({ group: 'Pending asset returns and clearances', icon: '💻', label: l.name, sub: `Assets: ${l.assets} · Clearance: ${l.clearance}`, href: `/offboarding/${l.id}`, level: l.lwd && l.days < 0 ? 'overdue' : 'soon', date: l.lwd });
  }
  for (const l of leavers) if (l.stage === 'FNF') A.push({ group: 'Pending full and final settlements', icon: '💰', label: l.name, sub: `FNF: ${l.fnf}`, href: `/offboarding/${l.id}`, level: 'soon', date: l.lwd });
  for (const t of tasks.filter(late)) {
    const isC = t.ref_type === 'candidate';
    const nm = isC ? cands.find((c: any) => c.id === t.ref_id)?.name : offs.find((o: any) => o.id === t.ref_id)?.employee_name;
    A.push({ group: 'Overdue onboarding / offboarding tasks', icon: '⏰', label: `${t.title}`, sub: `${nm || ''} · ${t.team}`, href: `/${isC ? 'onboarding' : 'offboarding'}/${t.ref_id}`, level: 'overdue', date: ds(t.due_at) });
  }

  const joinDates = [...empOut.map((e) => e.doj), ...joiners.map((j) => j.doj)].filter(Boolean);
  const exitDates = leavers.map((l) => l.lwd).filter(Boolean);
  const departments = [...new Set([...empOut.map((e) => e.department), ...joiners.map((j) => j.department), ...leavers.map((l) => l.department)].filter(Boolean))].sort();
  return { today, emps: empOut, offers, joiners, notice, exits, actions: A, joinDates, exitDates, departments };
}
