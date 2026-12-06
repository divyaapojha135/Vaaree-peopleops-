import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { dashboard, Kpi } from '@/lib/dashboard';
import { PageHeader, Card, Field, Flash } from '@/components/ui';
import { DEPARTMENTS, ROLE_LABEL } from '@/lib/schema';
import { q } from '@/lib/db';
import { cls, fmtDate } from '@/lib/util';

const TONE: any = { green: 'border-emerald-200 bg-emerald-50/60', amber: 'border-amber-200 bg-amber-50/60', red: 'border-red-200 bg-red-50', blue: 'border-sage-100 bg-white' };
const NUM: any = { green: 'text-emerald-700', amber: 'text-amber-700', red: 'text-red-700', blue: 'text-sage-800' };

function KpiCard({ k }: { k: Kpi }) {
  const body = (
    <div className={cls('h-full rounded-xl border p-3.5 shadow-sm transition hover:shadow', TONE[k.tone])}>
      <div className="flex items-start justify-between gap-2"><div className={cls('text-3xl font-semibold tabular-nums', NUM[k.tone])}>{k.value}</div>
        {!!k.overdue && <span className="chip tone-red">{k.overdue} overdue</span>}</div>
      <div className="mt-1 text-xs font-medium text-sage-700">{k.label}</div>
    </div>
  );
  return k.href ? <Link href={k.href}>{body}</Link> : body;
}
function Bars({ title, data }: { title: string; data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return (
    <Card title={title}>
      {data.length === 0 && <p className="text-sm text-sage-400">No data</p>}
      <div className="space-y-2">{data.map(([l, n]) => <div key={l} className="grid grid-cols-[130px_1fr_28px] items-center gap-2 text-xs"><span className="truncate" title={l}>{l}</span><div className="h-2.5 rounded-full bg-sage-100"><div className="h-full rounded-full bg-sage-500" style={{ width: (n / max) * 100 + '%' }} /></div><span className="text-right font-medium">{n}</span></div>)}</div>
    </Card>
  );
}

export default async function Dashboard({ searchParams: sp }: { searchParams: Record<string, string> }) {
  const u = await requireUser();
  if (u.role === 'employee') {
    const me = (await q("SELECT e.* FROM users us JOIN employees e ON e.id=us.employee_ref WHERE us.id=$1", [u.id]))[0];
    return (<><PageHeader title={`Hello, ${u.name.split(' ')[0]}`} sub="Your employee space" /><Flash sp={sp} /><Card title="My record">{me ? <p>Employee ID <b>{me.employee_id}</b> · {me.designation}, {me.department}. <Link className="underline" href="/employees">View my master record</Link></p> : <p className="text-sage-500">No record linked yet.</p>}</Card></>);
  }
  const d = await dashboard(sp, u.role === 'manager' ? { manager: u.name } : undefined);
  const mgrs = await q("SELECT name FROM users WHERE role='manager' ORDER BY name");
  const showOn = true, showOff = true;
  return (
    <>
      <PageHeader title="HR Dashboard" sub={`${ROLE_LABEL[u.role]} view · ${fmtDate(new Date())}`}>
        {['hr_admin', 'payroll'].includes(u.role) && <a className="btn" href={`/api/export/report?type=onboarding`}>⬇ Excel report</a>}
      </PageHeader>
      {sp.denied && <div className="mb-4 rounded-lg tone-red px-3 py-2">You don’t have access to that section.</div>}
      <form method="get" className="card mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Field label="Employee / candidate" name="q" defaultValue={sp.q} placeholder="Search name" />
        <Field label="Department" name="dept" type="select" options={DEPARTMENTS} defaultValue={sp.dept} />
        <Field label="Reporting manager" name="mgr" type="select" options={mgrs.map((m: any) => m.name)} defaultValue={sp.mgr} />
        <Field label="Status" name="status" type="select" options={['Offer Released', 'Acceptance Pending', 'Acceptance Overdue', 'Offer Accepted', 'Offer Declined', 'Offer Withdrawn', 'Pre-Joining', 'Day 1', 'Completed', 'Manager Approval', 'HR Acceptance', 'Pre-Exit', 'Clearance', 'Deactivation', 'FNF']} defaultValue={sp.status} />
        <Field label="From" name="from" type="date" defaultValue={sp.from} />
        <div className="flex items-end gap-2 [&>div:first-child]:min-w-0 [&>div:first-child]:flex-1"><Field label="To" name="to" type="date" defaultValue={sp.to} /><button className="btn">Apply</button><Link href="/dashboard" className="btn-ghost">Reset</Link></div>
      </form>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-xs"><span className="chip tone-green">Completed</span><span className="chip tone-amber">Pending</span><span className="chip tone-red">Overdue</span>{d.overdueTasks > 0 && <Link href="/tasks?overdue=1" className="font-medium text-red-700 underline">{d.overdueTasks} overdue task(s) need attention</Link>}</div>
      {showOn && <><h2 className="mb-2 text-sage-600">Onboarding</h2><div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{d.onboarding.map((k) => <KpiCard key={k.label} k={k} />)}</div></>}
      {showOff && <><h2 className="mb-2 text-sage-600">Offboarding</h2><div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{d.offboarding.map((k) => <KpiCard key={k.label} k={k} />)}</div></>}
      <div className="grid gap-4 lg:grid-cols-3"><Bars title="Offers by status" data={d.charts.candStages} /><Bars title="Upcoming joiners by department" data={d.charts.candDept} /><Bars title="Offboarding by stage" data={d.charts.offStages} /></div>
    </>
  );
}
