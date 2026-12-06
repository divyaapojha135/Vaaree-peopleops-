import { requireUser } from '@/lib/auth';
import { buildReport, REPORTS } from '@/lib/reports';
import { PageHeader, Card, Table, Field } from '@/components/ui';
import { DEPARTMENTS } from '@/lib/schema';
import { q } from '@/lib/db';

export default async function Reports({ searchParams: sp }: { searchParams: Record<string, string> }) {
  await requireUser(['hr_admin', 'payroll']);
  const type = sp.type && REPORTS[sp.type] ? sp.type : 'onboarding';
  const r = await buildReport(type, sp);
  const qs = new URLSearchParams({ ...sp, type } as any).toString();
  const mgrs = await q("SELECT DISTINCT reporting_manager m FROM candidates WHERE reporting_manager IS NOT NULL ORDER BY 1");
  return (
    <>
      <PageHeader title="Reports & Analytics" sub="Filter, preview and download as Excel"><a className="btn" href={`/api/export/report?${qs}`}>⬇ Download Excel</a></PageHeader>
      <form className="card mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-7" method="get">
        <Field label="Report" name="type" type="select" options={Object.entries(REPORTS).map(([v, l]) => ({ v, l }))} defaultValue={type} />
        <Field label="Employee / candidate" name="q" defaultValue={sp.q} /><Field label="Department" name="dept" type="select" options={DEPARTMENTS} defaultValue={sp.dept} />
        <Field label="Reporting manager" name="mgr" type="select" options={mgrs.map((m: any) => m.m)} defaultValue={sp.mgr} /><Field label="Status / stage" name="status" defaultValue={sp.status} />
        <Field label="From" name="from" type="date" defaultValue={sp.from} /><div className="flex items-end gap-2 [&>div:first-child]:min-w-0 [&>div:first-child]:flex-1"><Field label="To" name="to" type="date" defaultValue={sp.to} /><button className="btn">Run</button></div>
      </form>
      <Card title={`${r.title} · ${r.rows.length} row(s)`}>
        <Table head={r.headers} empty="No rows for these filters">{r.rows.slice(0, 200).map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} className="text-xs">{String(c ?? '')}</td>)}</tr>)}</Table>
        {r.rows.length > 200 && <p className="label-muted mt-2">Showing the first 200 rows – the Excel download contains all {r.rows.length}.</p>}
      </Card>
    </>
  );
}
