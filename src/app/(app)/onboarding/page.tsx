import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { PageHeader, Flash, Card, Table, Badge, Field, Grid, Progress } from '@/components/ui';
import { DEPARTMENTS, EMP_TYPES, OFFER_STATUSES } from '@/lib/schema';
import { fmtDate, fmtDT, istDate } from '@/lib/util';
import { addJoinerAction } from './actions';
import { progress, updateJoining } from '@/lib/onboarding';
import { OPEN_ACCESS } from '@/lib/auth';
import { automation } from '@/lib/core';
import { OnboardingBoard } from './Board';

export default async function Onboarding({ searchParams: sp }: { searchParams: Record<string, string> }) {
  const u = await requireUser(['hr_admin', 'payroll', 'it', 'manager']);
  if (OPEN_ACCESS && u.role === 'hr_admin') {
    // Demo only: keep one (fictional) joiner on today's date so "Joining today" always has someone to show.
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const has = await q("SELECT 1 FROM candidates WHERE accepted_at IS NOT NULL AND date_of_joining=$1 AND stage<>'Closed' LIMIT 1", [today]);
    if (!has.length) {
      const pick = await q("SELECT id FROM candidates WHERE personal_email LIKE '%.demo@mail.example' AND accepted_at IS NOT NULL AND stage IN ('Pre-Joining','Awaiting Joining','Day 1') ORDER BY ABS(date_of_joining - $1::date), id LIMIT 1", [today]);
      if (pick[0]) await updateJoining(pick[0].id, today, 'demo');
    }
  }
  const where: string[] = [], p: any[] = [];
  const add = (cond: string, v: any) => { p.push(v); where.push(cond.replaceAll('?', '$' + p.length)); };
  if (sp.q) add("(lower(name) LIKE ? OR lower(personal_email) LIKE ?)", '%' + sp.q.toLowerCase() + '%');
  if (sp.dept) add('department=?', sp.dept);
  if (sp.mgr) add('reporting_manager=?', sp.mgr);
  if (sp.status) add('(status=? OR stage=?)', sp.status);
  if (sp.from) add('date_of_joining>=?', sp.from);
  if (sp.to) add('date_of_joining<=?', sp.to);
  if (u.role === 'manager') add('reporting_manager=?', u.name);
  if (u.role === 'it') where.push("accepted_at IS NOT NULL AND stage NOT IN ('Closed')");
  const rows = await q(`SELECT * FROM candidates ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY date_of_joining DESC, id DESC`, p.map((x, i) => x).slice(0, p.length));
  const mgrs = await q("SELECT DISTINCT reporting_manager m FROM candidates WHERE reporting_manager IS NOT NULL ORDER BY 1");
  const managers = await q("SELECT name FROM users WHERE role='manager' ORDER BY name");
  const a = await automation();
  const prog = new Map<number, any>();
  if (['hr_admin', 'payroll'].includes(u.role)) for (const r of rows) if (r.accepted_at) prog.set(r.id, await progress(r.id));
  const isHR = u.role === 'hr_admin';
  const boardRows = await q(`SELECT id,name,designation,department,reporting_manager,date_of_joining,status,stage FROM candidates ${u.role === 'manager' ? 'WHERE reporting_manager=$1' : u.role === 'it' ? "WHERE accepted_at IS NOT NULL" : ''}`, u.role === 'manager' ? [u.name] : []);
  return (
    <>
      <PageHeader title="Onboarding" sub="Offer sent → pre-joining → IT preparation → welcome → Day 1" />
      <Flash sp={sp} />
      <OnboardingBoard rows={boardRows} view={sp.view || 'all'} />
      {(sp.view || 'all') === 'all' && <>
      <form className="card mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6" method="get">
        <Field label="Search" name="q" defaultValue={sp.q} placeholder="Name or email" />
        <Field label="Department" name="dept" type="select" options={DEPARTMENTS} defaultValue={sp.dept} />
        <Field label="Reporting manager" name="mgr" type="select" options={mgrs.map((m: any) => m.m)} defaultValue={sp.mgr} />
        <Field label="Status / stage" name="status" type="select" options={[...OFFER_STATUSES, 'Pre-Joining', 'Awaiting Joining', 'Day 1', 'Completed', 'Closed']} defaultValue={sp.status} />
        <Field label="Joining from" name="from" type="date" defaultValue={sp.from} />
        <div className="flex items-end gap-2 [&>div:first-child]:min-w-0 [&>div:first-child]:flex-1"><Field label="Joining to" name="to" type="date" defaultValue={sp.to} /><button className="btn">Filter</button></div>
      </form>
      <Table head={['Candidate', 'Role', 'Manager', 'Joining', 'Offer status', 'Stage', ...(prog.size || isHR ? ['Pre-joining progress'] : []), 'Acceptance deadline']} empty="No candidates match these filters">
        {rows.map((r: any) => (
          <tr key={r.id} className="hover:bg-ivory-50">
            <td><Link href={`/onboarding/${r.id}`} className="font-medium">{r.name}</Link><div className="label-muted">{u.role === 'hr_admin' || u.role === 'payroll' ? r.personal_email : r.department}</div></td>
            <td>{r.designation}<div className="label-muted">{r.department}{r.sub_department ? ' · ' + r.sub_department : ''}</div></td>
            <td>{r.reporting_manager || '—'}</td>
            <td>{fmtDate(r.date_of_joining)}</td>
            <td><Badge s={r.status} /></td>
            <td><Badge s={r.stage} tone={r.stage === 'Completed' ? 'green' : r.stage === 'Closed' ? 'gray' : 'blue'} /></td>
            {(prog.size || isHR) && <td className="min-w-[140px]">{prog.get(r.id) ? <Progress pct={prog.get(r.id).pct} /> : <span className="label-muted">—</span>}</td>}
            <td className="whitespace-nowrap text-xs">{['Offer Released', 'Acceptance Pending', 'Acceptance Overdue'].includes(r.status) ? <span className={r.status === 'Acceptance Overdue' ? 'font-medium text-red-700' : ''}>{fmtDT(r.offer_deadline)}</span> : '—'}</td>
          </tr>
        ))}
      </Table>
      </>}

      {isHR && (
        <details id="new" className="card mt-6">
          <summary className="cursor-pointer text-sm font-semibold">+ Add a joiner (offer already accepted)</summary>
          <form action={addJoinerAction} className="mt-4 space-y-4">
            <Grid>
              <Field label="Candidate name" name="name" required />
              <Field label="Personal email address" name="personal_email" type="email" required hint="Onboarding links are sent here" />
              <Field label="Contact number" name="phone" type="tel" required />
              <Field label="Designation" name="designation" required />
              <Field label="Department" name="department" type="select" options={DEPARTMENTS} required />
              <Field label="Reporting manager" name="reporting_manager" type="select" options={managers.map((m: any) => m.name)} required />
              <Field label="Date of joining" name="date_of_joining" type="date" required />
            </Grid>
            <p className="label-muted">The offer is marked as accepted and the candidate starts getting their onboarding links. You can see exactly what they see from their page.</p>
            <button className="btn">Add joiner & start onboarding</button>
          </form>
        </details>
      )}
    </>
  );
}
