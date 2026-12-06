import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { PageHeader, Flash, Table, Badge, Field } from '@/components/ui';
import { docLabel, DOC_TYPES } from '@/lib/schema';
import { fmtDT } from '@/lib/util';

export default async function Documents({ searchParams: sp }: { searchParams: Record<string, string> }) {
  await requireUser(['hr_admin', 'payroll']);
  const w: string[] = ["d.doc_type<>'offer_letter'"], p: any[] = [];
  const add = (c: string, v: any) => { p.push(v); w.push(c.replaceAll('?', '$' + p.length)); };
  if (sp.status) add('d.status=?', sp.status);
  if (sp.doc) add('d.doc_type=?', sp.doc);
  if (sp.q) add('lower(c.name) LIKE ?', '%' + sp.q.toLowerCase() + '%');
  const rows = await q(`SELECT d.*, c.name, c.department, c.stage, f.file_name, f.size FROM candidate_documents d JOIN candidates c ON c.id=d.candidate_id LEFT JOIN files f ON f.id=d.file_id WHERE ${w.join(' AND ')} AND c.stage<>'Closed' ORDER BY (d.status='Uploaded') DESC, c.name, d.id LIMIT 500`, p);
  const counts = await q("SELECT status, count(*)::int n FROM candidate_documents WHERE doc_type<>'offer_letter' GROUP BY 1");
  const pfs = await q("SELECT c.id,c.name,p.payroll_status FROM pf_details p JOIN candidates c ON c.id=p.candidate_id WHERE p.submitted_at IS NOT NULL ORDER BY p.updated_at DESC LIMIT 100");
  return (
    <>
      <PageHeader title="Document Repository" sub="Encrypted private storage, mirrored to restricted Google Drive folders when Drive is connected">
        <a href="/api/export/pf" className="btn">⬇ PF details – all (Excel template)</a>
      </PageHeader>
      <Flash sp={sp} />
      <div className="mb-4 flex flex-wrap gap-2">{['Pending', 'Uploaded', 'Approved', 'Rejected'].map((s) => <Link key={s} href={`/documents?status=${s}`} className="card !p-3"><Badge s={s} /> <span className="ml-1 text-lg font-semibold">{counts.find((c: any) => c.status === s)?.n || 0}</span></Link>)}</div>
      <form className="card mb-4 grid gap-3 sm:grid-cols-4" method="get">
        <Field label="Candidate" name="q" defaultValue={sp.q} />
        <Field label="Document" name="doc" type="select" options={DOC_TYPES.map((d) => ({ v: d.key, l: d.label }))} defaultValue={sp.doc} />
        <Field label="Status" name="status" type="select" options={['Pending', 'Uploaded', 'Approved', 'Rejected']} defaultValue={sp.status} />
        <div className="flex items-end"><button className="btn">Filter</button></div>
      </form>
      <Table head={['Candidate', 'Document', 'Status', 'File', 'Updated']} empty="No documents match">
        {rows.map((r: any) => <tr key={r.id}><td><Link className="font-medium" href={`/onboarding/${r.candidate_id}?tab=documents`}>{r.name}</Link><div className="label-muted">{r.department}</div></td><td>{docLabel(r.doc_type)}</td><td><Badge s={r.status} /></td><td>{r.file_id ? <a className="underline" target="_blank" href={`/api/files/${r.file_id}`}>{r.file_name}</a> : <span className="label-muted">—</span>}</td><td className="text-xs">{fmtDT(r.updated_at)}</td></tr>)}
      </Table>
      <h2 className="mb-2 mt-8">PF details submissions</h2>
      <Table head={['Candidate', 'Payroll review', 'Download']} empty="No PF forms submitted yet">
        {pfs.map((r: any) => <tr key={r.id}><td><Link href={`/onboarding/${r.id}?tab=forms`} className="font-medium">{r.name}</Link></td><td><Badge s={r.payroll_status} /></td><td><a className="btn-ghost btn-sm" href={`/api/export/pf?c=${r.id}`}>Excel</a></td></tr>)}
      </Table>
    </>
  );
}
