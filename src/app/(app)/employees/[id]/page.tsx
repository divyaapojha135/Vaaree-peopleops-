import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { PageHeader, Flash, Card, Kv, Field, Grid, Badge } from '@/components/ui';
import { HR_MASTER_COLUMNS } from '@/lib/schema';
import { fmtDate, ageFrom, ymdOf } from '@/lib/util';
import { dec, maskAadhaar, maskPan } from '@/lib/crypto';
import { OPEN_ACCESS } from '@/lib/auth';
import { audit } from '@/lib/core';
import { updateEmployeeAction } from '../actions';
import { reviewsFor } from '@/lib/scorecard';
import Scorecard, { type Milestone } from './Scorecard';

export default async function Emp({ params, searchParams: sp }: { params: { id: string }; searchParams: Record<string, string> }) {
  const u = await requireUser(['hr_admin', 'payroll', 'employee']);
  const id = Number(params.id);
  const e = await one<any>('SELECT * FROM employees WHERE id=$1', [id]);
  if (!e) notFound();
  if (u.role === 'employee') { const me = await one<any>('SELECT employee_ref FROM users WHERE id=$1', [u.id]); if (me?.employee_ref !== id) notFound(); }
  const reveal = !OPEN_ACCESS && sp.reveal === '1' && (u.role === 'hr_admin' || u.role === 'payroll' || u.role === 'employee');
  if (reveal) await audit(u.email, 'view_sensitive_master', 'employee', id);
  const show = (c: any) => {
    if (c.type === 'serial') return e.id;
    if (c.type === 'age') return ageFrom(e.date_of_birth);
    if (c.type === 'sens') { const v = dec(e[c.field]) || ''; return reveal ? v : c.field === 'aadhar_no' ? maskAadhaar(v) : maskPan(v); }
    if (c.type === 'date') return fmtDate(e[c.field]);
    return e[c.field];
  };
  const editable = u.role === 'hr_admin';
  let card: React.ReactNode = null;
  if (u.role === 'hr_admin') {
    const cand = e.candidate_id ? await one<any>('SELECT offer_released_at::text AS rel, accepted_at::text AS acc FROM candidates WHERE id=$1', [e.candidate_id]) : null;
    const off = await one<any>('SELECT resignation_date::text AS rd, COALESCE(confirmed_lwd,proposed_lwd)::text AS lwd FROM offboarding WHERE employee_ref=$1 ORDER BY id DESC LIMIT 1', [id]);
    const ms: Milestone[] = [];
    if (cand?.rel) ms.push({ date: cand.rel.slice(0, 10), title: 'Offer released', tone: 'blue' });
    if (cand?.acc) ms.push({ date: cand.acc.slice(0, 10), title: 'Offer accepted', tone: 'blue' });
    if (e.date_of_joining) ms.push({ date: ymdOf(e.date_of_joining), title: 'Joined Vaaree', sub: e.designation || '', tone: 'green' });
    if (off?.rd) ms.push({ date: off.rd, title: 'Resignation submitted', tone: 'amber' });
    if (off?.lwd) ms.push({ date: off.lwd, title: 'Last working day', tone: 'red' });
    card = <Scorecard emp={e} reviews={await reviewsFor(id)} milestones={ms} id={id} />;
  }
  const edit = HR_MASTER_COLUMNS.filter((c) => !['sl_no', 'age'].includes(c.field));
  return (
    <>
      <PageHeader title={e.employee_name} sub={`${e.employee_id || 'ID pending'} · ${e.designation || ''}`}>
        <Badge s={e.status} tone={e.status === 'Active' ? 'green' : 'amber'} />
        <Link className="btn-ghost" href={`/employees/${id}${reveal ? '' : '?reveal=1'}`}>{reveal ? 'Mask sensitive data' : 'Reveal Aadhaar / PAN (audited)'}</Link>
        {u.role !== 'employee' && <Link href="/employees" className="btn-ghost">← All</Link>}
      </PageHeader>
      <Flash sp={sp} />
      {card}
      <Card title="HR master record (column names as in the master sheet)">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{HR_MASTER_COLUMNS.map((c, i) => <Kv key={c.field} k={`${i + 1}. ${c.header}${c.field.startsWith('kid') ? ' (' + c.field.slice(3, 4) + ')' : ''}`} v={String(show(c) ?? '')} />)}</dl>
      </Card>
      {editable && (
        <details className="mt-4"><summary className="btn-ghost inline-flex">✎ Edit record</summary>
          <Card className="mt-3"><form action={updateEmployeeAction} className="space-y-3"><input type="hidden" name="id" value={id} />
            <Grid cols={4}>{edit.map((c) => <Field key={c.field} label={c.header + (c.field.startsWith('kid') ? ` (${c.field.slice(3, 4)})` : '')} name={c.field} type={c.type === 'date' ? 'date' : 'text'} defaultValue={c.type === 'sens' ? '' : c.type === 'date' ? ymdOf(e[c.field]) : e[c.field]} placeholder={c.type === 'sens' ? 'Leave blank to keep current (encrypted)' : ''} />)}</Grid>
            <p className="label-muted">Age is always calculated from Date Of Birth. Aadhaar/PAN are stored encrypted.</p><button className="btn">Save changes</button></form></Card></details>
      )}
    </>
  );
}
