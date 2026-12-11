import { SceneBanner } from '@/components/Scenes';
import { OfficeScene } from '@/components/OfficeScene';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { PageHeader, Flash, Table, Badge, Field } from '@/components/ui';
import { TaskForm } from '@/components/TaskForm';
import { canUpdateTask } from '@/lib/tasks';
import { fmtDT, cls } from '@/lib/util';
import { TASK_STATUSES } from '@/lib/schema';

export default async function Tasks({ searchParams: sp }: { searchParams: Record<string, string> }) {
  const u = await requireUser(['hr_admin', 'payroll', 'it', 'manager']);
  const w: string[] = [], p: any[] = [];
  const add = (c: string, v: any) => { p.push(v); w.push(c.replaceAll('?', '$' + p.length)); };
  const team = u.role === 'hr_admin' ? sp.team : u.role === 'payroll' ? 'Payroll' : u.role === 'it' ? 'IT' : 'Manager';
  if (team) add('t.team=?', team);
  if (u.role === 'manager') add('lower(t.assignee_email)=lower(?)', u.email);
  if (sp.status) add('t.status=?', sp.status); else if (!sp.all) w.push("t.status IN ('Pending','In Progress')");
  if (sp.overdue) w.push("t.due_at < now() AND t.status IN ('Pending','In Progress')");
  if (sp.proc) add('t.ref_type=?', sp.proc);
  if (sp.q) add("lower(COALESCE(c.name,o.employee_name)) LIKE ?", '%' + sp.q.toLowerCase() + '%');
  if (u.role === 'it') w.push("(t.ref_type='candidate' OR t.stage IN ('deactivation','clearance','pre_exit'))");
  const rows = await q(`SELECT t.*, COALESCE(c.name,o.employee_name) subject FROM tasks t LEFT JOIN candidates c ON t.ref_type='candidate' AND c.id=t.ref_id LEFT JOIN offboarding o ON t.ref_type='offboarding' AND o.id=t.ref_id
    ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY (t.due_at IS NULL), t.due_at LIMIT 300`, p);
  const items = [];
  for (const t of rows) items.push({ t, can: await canUpdateTask(u, t) });
  return (
    <>
      <SceneBanner><OfficeScene /></SceneBanner>
      <PageHeader title="Task Management" sub={u.role === 'hr_admin' ? 'All HR, IT, Payroll and Manager tasks across onboarding and offboarding' : `Tasks assigned to ${u.role === 'manager' ? 'you' : 'your team'}`} />
      <Flash sp={sp} />
      <form className="card mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6" method="get">
        <Field label="Search person" name="q" defaultValue={sp.q} />
        {u.role === 'hr_admin' && <Field label="Team" name="team" type="select" options={['HR', 'IT', 'Payroll', 'Manager']} defaultValue={sp.team} />}
        <Field label="Process" name="proc" type="select" options={[{ v: 'candidate', l: 'Onboarding' }, { v: 'offboarding', l: 'Offboarding' }]} defaultValue={sp.proc} />
        <Field label="Status" name="status" type="select" options={TASK_STATUSES} defaultValue={sp.status} />
        <div className="flex items-end gap-3 text-xs"><label className="!mb-2 flex items-center gap-1.5"><input type="checkbox" name="all" value="1" defaultChecked={!!sp.all} />Include done</label><label className="!mb-2 flex items-center gap-1.5"><input type="checkbox" name="overdue" value="1" defaultChecked={!!sp.overdue} />Overdue only</label></div>
        <div className="flex items-end"><button className="btn">Filter</button></div>
      </form>
      <Table head={['Person', 'Process / stage', 'Task', 'Team', 'Due', 'Status', 'Update']} empty="No tasks – all clear 🎉">
        {items.map(({ t, can }) => {
          const overdue = t.due_at && new Date(t.due_at) < new Date() && ['Pending', 'In Progress'].includes(t.status);
          return (
            <tr key={t.id} className={overdue ? 'bg-red-50/40' : ''}>
              <td className="font-medium"><Link href={t.ref_type === 'candidate' ? (u.role === 'it' || u.role === 'manager' || u.role === 'hr_admin' || u.role === 'payroll' ? `/onboarding/${t.ref_id}?tab=checklist` : '#') : `/offboarding/${t.ref_id}`}>{t.subject}</Link></td>
              <td className="text-xs">{t.ref_type === 'candidate' ? 'Onboarding' : 'Offboarding'} · {t.stage.replace('_', ' ')}</td>
              <td>{t.title}</td><td>{t.team}</td>
              <td className={cls('whitespace-nowrap text-xs', overdue && 'font-semibold text-red-700')}>{fmtDT(t.due_at)}</td>
              <td><Badge s={overdue ? 'Overdue' : t.status} /></td>
              <td><TaskForm t={t} back={`/tasks${sp.team ? '?team=' + sp.team : ''}`} canEdit={can} /></td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
