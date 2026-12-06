import { q, one } from './db';
import { automation, audit } from './core';
import type { User } from './auth';

export async function ensureTasks(refType: string, refId: number, stage: string, defs: [string, string, string][], due: Date | null, managerEmail?: string | null, mandatory = true) {
  const a = await automation();
  const email = (team: string) => ({ HR: a.hr_email, IT: a.it_email, Payroll: a.payroll_email, Manager: managerEmail || a.hr_email } as any)[team];
  for (const [key, title, team] of defs)
    await q(`INSERT INTO tasks(ref_type,ref_id,task_key,stage,title,team,assignee_email,mandatory,due_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (ref_type,ref_id,task_key) DO NOTHING`,
      [refType, refId, key, stage, title, team, email(team), mandatory, due]);
}
export async function setTaskDue(refType: string, refId: number, stage: string, due: Date) {
  await q("UPDATE tasks SET due_at=$4, overdue_notified_at=NULL WHERE ref_type=$1 AND ref_id=$2 AND stage=$3 AND status IN ('Pending','In Progress')", [refType, refId, stage, due]);
}
export async function cancelTasks(refType: string, refId: number) {
  await q("UPDATE tasks SET status='Not Applicable', remarks=COALESCE(remarks||' · ','')||'Auto-closed: process cancelled' WHERE ref_type=$1 AND ref_id=$2 AND status IN ('Pending','In Progress')", [refType, refId]);
}
export async function openTasks(refType: string, refId: number, stage?: string) {
  return q(`SELECT * FROM tasks WHERE ref_type=$1 AND ref_id=$2 AND status IN ('Pending','In Progress') ${stage ? 'AND stage=$3' : ''} ORDER BY id`, stage ? [refType, refId, stage] : [refType, refId]);
}
export const bullet = (rows: { title: string }[]) => rows.map((r) => '• ' + r.title).join('\n') || '—';

const SYSTEM_DRIVEN = ['fnf_approval', 'fnf_payment', 'fnf_statement'];
/** Authorisation: HR Admin may update anything; other roles only their own team's tasks (managers: tasks assigned to them). */
export async function canUpdateTask(user: User, t: any): Promise<boolean> {
  if (user.role === 'hr_admin') return true;
  if (user.role === 'payroll') return t.team === 'Payroll';
  if (user.role === 'it') return t.team === 'IT';
  if (user.role === 'manager') return t.team === 'Manager' && (t.assignee_email || '').toLowerCase() === user.email.toLowerCase();
  return false;
}
export async function updateTask(user: User, id: number, status: string, remarks: string) {
  const t = await one<any>('SELECT * FROM tasks WHERE id=$1', [id]);
  if (!t) throw new Error('Task not found');
  if (!(await canUpdateTask(user, t))) throw new Error('You are not allowed to update this task');
  if (!['Pending', 'In Progress', 'Completed', 'Not Applicable'].includes(status)) throw new Error('Invalid status');
  if (SYSTEM_DRIVEN.includes(t.task_key) && status === 'Completed') throw new Error('This step is completed from the FNF panel (Payroll approval required)');
  const done = status === 'Completed' || status === 'Not Applicable';
  await q('UPDATE tasks SET status=$2, remarks=$3, completed_at=$4, completed_by=$5, overdue_notified_at = CASE WHEN $6 THEN overdue_notified_at ELSE NULL END WHERE id=$1', [id, status, remarks || null, done ? new Date() : null, done ? user.email : null, done]);
  await audit(user.email, 'task_update', t.ref_type, t.ref_id, { task: t.task_key, status });
  await afterTaskChange(t, status, remarks);
}
export async function afterTaskChange(t: any, status: string, remarks: string) {
  if (t.ref_type === 'candidate') {
    // Recording the official email ID provided by IT
    if (['d1_email', 'official_email_prep'].includes(t.task_key) && status === 'Completed' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((remarks || '').trim())) {
      await q('UPDATE employees SET official_email=$2, updated_at=now() WHERE candidate_id=$1', [t.ref_id, remarks.trim()]);
    }
    const o = await import('./onboarding');
    await o.checkOnboardingComplete(t.ref_id);
  } else {
    const f = await import('./offboarding');
    await f.afterOffboardingTask(t.ref_id);
  }
}
