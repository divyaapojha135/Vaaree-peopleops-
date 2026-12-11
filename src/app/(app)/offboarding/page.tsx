import Link from 'next/link';
import { SceneBanner, OffboardingScene } from '@/components/Scenes';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { PageHeader, Flash, Card, Table, Badge, Field, Grid } from '@/components/ui';
import { DEPARTMENTS } from '@/lib/schema';
import { fmtDate, daysBetween, todayIST } from '@/lib/util';
import { createManualAction, importAction, peopleHumAction } from './actions';
import { getIntegration } from '@/lib/core';
import { automation } from '@/lib/core';

const STAGES = ['Manager Approval', 'HR Acceptance', 'Pre-Exit', 'Clearance', 'Deactivation', 'FNF', 'Completed', 'Withdrawn'];
export default async function Offboarding({ searchParams: sp }: { searchParams: Record<string, string> }) {
  const u = await requireUser(['hr_admin', 'payroll', 'it', 'manager']);
  const w: string[] = [], p: any[] = [];
  const add = (c: string, v: any) => { p.push(v); w.push(c.replaceAll('?', '$' + p.length)); };
  if (sp.q) add('lower(employee_name) LIKE ?', '%' + sp.q.toLowerCase() + '%');
  if (sp.dept) add('department=?', sp.dept);
  if (sp.stage) add('stage=?', sp.stage);
  if (sp.from) add('resignation_date>=?', sp.from);
  if (sp.to) add('resignation_date<=?', sp.to);
  if (u.role === 'manager') add('lower(manager_email)=lower(?)', u.email);
  if (u.role === 'it') w.push("stage IN ('Pre-Exit','Clearance','Deactivation','FNF')");
  if (u.role === 'payroll') w.push("stage NOT IN ('Manager Approval','HR Acceptance','Withdrawn')");
  const rows = await q(`SELECT * FROM offboarding ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY resignation_date DESC`, p);
  const ph = await getIntegration('peoplehum');
  const a = await automation();
  const isHR = u.role === 'hr_admin';
  return (
    <>
      <SceneBanner><OffboardingScene /></SceneBanner>
      <PageHeader title="Offboarding" sub="Resignation → manager approval → HR acceptance → clearance → deactivation → FNF">{isHR && <a href="#new" className="btn">+ Record resignation</a>}</PageHeader>
      <Flash sp={sp} />
      <form className="card mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6" method="get">
        <Field label="Employee" name="q" defaultValue={sp.q} /><Field label="Department" name="dept" type="select" options={DEPARTMENTS} defaultValue={sp.dept} />
        <Field label="Stage" name="stage" type="select" options={STAGES} defaultValue={sp.stage} />
        <Field label="Resigned from" name="from" type="date" defaultValue={sp.from} /><Field label="Resigned to" name="to" type="date" defaultValue={sp.to} />
        <div className="flex items-end"><button className="btn">Filter</button></div>
      </form>
      <Table head={['Employee', 'Department', 'Manager', 'Resigned', 'Last working day', 'Stage', 'Next deadline']} empty="No offboarding records">
        {rows.map((o: any) => {
          const left = o.fnf_due_date ? daysBetween(todayIST(), o.fnf_due_date) : null;
          let next = '—', over = false;
          if (o.stage === 'Manager Approval') { next = 'Manager by ' + fmtDate(o.manager_deadline); over = new Date(o.manager_deadline) < new Date(); }
          else if (o.stage === 'HR Acceptance') { next = 'HR by ' + fmtDate(o.hr_deadline); over = new Date(o.hr_deadline) < new Date(); }
          else if (['Pre-Exit', 'Clearance', 'Deactivation', 'FNF'].includes(o.stage) && left !== null && u.role !== 'manager') { next = left < 0 ? `FNF ${-left}d overdue` : `FNF in ${left}d`; over = left < 0; }
          return (
            <tr key={o.id} className="hover:bg-ivory-50"><td><Link href={`/offboarding/${o.id}`} className="font-medium">{o.employee_name}</Link><div className="label-muted">{o.emp_code} · {o.designation}</div></td><td>{o.department}</td><td>{o.reporting_manager}</td><td>{fmtDate(o.resignation_date)}</td><td>{fmtDate(o.confirmed_lwd || o.proposed_lwd)}{!o.confirmed_lwd && <span className="label-muted"> (proposed)</span>}</td><td><Badge s={o.stage} tone={o.stage === 'Completed' ? 'green' : o.stage === 'Withdrawn' ? 'gray' : 'blue'} /></td><td className={over ? 'font-medium text-red-700' : 'text-xs'}>{next}</td></tr>
          );
        })}
      </Table>
      {isHR && (
        <div id="new" className="mt-8 grid scroll-mt-20 gap-4 lg:grid-cols-3">
          <Card title="Record a resignation manually" className="lg:col-span-2">
            <form action={createManualAction} className="space-y-3">
              <Grid>
                <Field label="Employee ID" name="emp_code" hint="Links to the HR master if it exists" /><Field label="Employee name" name="employee_name" required /><Field label="Designation" name="designation" />
                <Field label="Department" name="department" type="select" options={DEPARTMENTS} /><Field label="Reporting manager" name="reporting_manager" /><Field label="Manager email" name="manager_email" type="email" hint="Defaults from HR master/user accounts" />
                <Field label="Resignation date" name="resignation_date" type="date" required /><Field label="Proposed last working day" name="proposed_lwd" type="date" hint="Blank = resignation + notice" /><Field label="Notice period (days)" name="notice_period_days" type="number" defaultValue={a.default_notice_days} />
                <Field label="Official email" name="official_email" type="email" /><Field label="Personal email" name="personal_email" type="email" /><Field label="Resignation reason" name="reason" />
              </Grid>
              <button className="btn">Create offboarding record</button>
            </form>
          </Card>
          <div className="space-y-4">
            <Card title="Import from CSV / Excel">
              <form action={importAction} className="space-y-2"><input type="file" name="file" accept=".csv,.xlsx" required />
                <p className="label-muted">Columns: Employee ID, Employee Name, Designation, Department, Reporting Manager, Manager Email, Resignation Date, Proposed Last Working Day, Notice Period, Reason, Official Email, Personal Email. Duplicates are skipped.</p>
                <button className="btn-ghost">Import</button></form>
            </Card>
            <Card title="PeopleHum sync">
              <p className="mb-2 text-xs text-sage-500">{ph.base_url && ph.resignations_path ? 'Uses the endpoint and field mapping saved in Integrations. If your API key lacks permission you’ll get a clear error – use import or manual entry instead.' : 'Not configured. Add your PeopleHum API details in Integrations, or use CSV/manual entry.'}</p>
              <form action={peopleHumAction}><button className="btn-ghost" disabled={!ph.resignations_path}>Fetch resignations</button></form>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
