import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { PageHeader, Flash, Table, Badge, Field, Card } from '@/components/ui';
import { DEPARTMENTS, HR_MASTER_COLUMNS } from '@/lib/schema';
import { fmtDate, ageFrom } from '@/lib/util';
import { pushSheetsAction, loadSampleReviewsAction } from './actions';
import { googleConfigured } from '@/lib/google';

export default async function Employees({ searchParams: sp }: { searchParams: Record<string, string> }) {
  const u = await requireUser(['hr_admin', 'payroll', 'employee']);
  if (u.role === 'employee') { const me = (await q('SELECT employee_ref FROM users WHERE id=$1', [u.id]))[0]; if (me?.employee_ref) redirect(`/employees/${me.employee_ref}`); return <Card>No employee record is linked to your account.</Card>; }
  const w: string[] = [], p: any[] = [];
  const add = (c: string, v: any) => { p.push(v); w.push(c.replaceAll('?', '$' + p.length)); };
  if (sp.q) add('(lower(employee_name) LIKE ? OR lower(employee_id) LIKE ?)', '%' + sp.q.toLowerCase() + '%');
  if (sp.dept) add('department=?', sp.dept);
  if (sp.status) add('status=?', sp.status);
  const rows = await q(`SELECT * FROM employees ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY employee_id NULLS LAST, id`, p);
  const g = await googleConfigured();
  return (
    <>
      <PageHeader title="Employee Master Records" sub={`${rows.length} record(s) · ${HR_MASTER_COLUMNS.length} master columns, exported with the original column names and order`}>
        <a className="btn" href="/api/export/master">⬇ Excel (masked)</a>
        {u.role === 'hr_admin' && <a className="btn-ghost" href="/api/export/master?full=1">⬇ Excel (full, audited)</a>}
      {u.role === 'hr_admin' && <form action={loadSampleReviewsAction}><button className="btn-ghost" title="Adds fictional reviews for demo employees only">Load sample scorecards</button></form>}
      </PageHeader>
      <Flash sp={sp} />
      <form className="card mb-4 grid gap-3 sm:grid-cols-4" method="get"><Field label="Search" name="q" defaultValue={sp.q} placeholder="Name or ID" /><Field label="Department" name="dept" type="select" options={DEPARTMENTS} defaultValue={sp.dept} /><Field label="Status" name="status" type="select" options={['Joining', 'Active', 'Notice Period', 'Exited']} defaultValue={sp.status} /><div className="flex items-end"><button className="btn">Filter</button></div></form>
      <Table head={['Employee ID', 'Name', 'Designation', 'Department', 'Reporting manager', 'Date of joining', 'Age', 'Official email', 'Status']} empty="No employees">
        {rows.map((e: any) => <tr key={e.id} className="hover:bg-ivory-50"><td className="font-mono text-xs">{e.employee_id || '—'}</td><td><Link href={`/employees/${e.id}`} className="font-medium">{e.employee_name}</Link></td><td>{e.designation}</td><td>{e.department}</td><td>{e.reporting_manager}</td><td>{fmtDate(e.date_of_joining)}</td><td>{ageFrom(e.date_of_birth)}</td><td className="text-xs">{e.official_email}</td><td><Badge s={e.status} tone={e.status === 'Active' ? 'green' : e.status === 'Exited' ? 'gray' : 'amber'} /></td></tr>)}
      </Table>
      {u.role === 'hr_admin' && (
        <Card title="Google Sheets – HR Master" className="mt-6">
          <form action={pushSheetsAction} className="flex flex-wrap items-center gap-3"><button className="btn" disabled={!g}>Push HR Master to Google Sheet</button>
            <label className="!mb-0 flex items-center gap-1.5 text-sm font-normal"><input type="checkbox" name="full" /> Include unmasked Aadhaar/PAN (use only on a restricted sheet)</label>
            {!g && <span className="label-muted">Configure Google in Integrations first.</span>}</form>
          <p className="label-muted mt-2">The sheet is replaced with the 38 columns in their exact original sequence, duplicate “Kid name / Kid DOB” columns included.</p>
        </Card>
      )}
    </>
  );
}
