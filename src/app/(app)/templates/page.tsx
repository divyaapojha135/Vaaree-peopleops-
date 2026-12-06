import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { PageHeader, Flash, Table, Badge, Tabs, Field } from '@/components/ui';
import { fmtDT } from '@/lib/util';
import { retryEmailAction } from './actions';

export default async function Templates({ searchParams: sp }: { searchParams: Record<string, string> }) {
  await requireUser(['hr_admin']);
  const tab = sp.tab === 'log' ? 'log' : 'templates';
  return (
    <>
      <PageHeader title="Email Templates" sub="Edit subject, body, recipients, CC, attachments and placeholders. Duplicate sends are blocked automatically." />
      <Flash sp={sp} />
      <Tabs base="/templates" tabs={[['templates', 'Templates'], ['log', 'Email activity log']]} active={tab} />
      {tab === 'templates' ? <List /> : <Log sp={sp} />}
    </>
  );
}
async function List() {
  const rows = await q('SELECT key,name,trigger_desc,enabled,approved,updated_at,approved_by FROM email_templates ORDER BY name');
  return (
    <Table head={['Template', 'Trigger', 'Active', 'Approval', 'Updated']}>
      {rows.map((t: any) => <tr key={t.key} className="hover:bg-ivory-50"><td><Link className="font-medium" href={`/templates/${t.key}`}>{t.name}</Link></td><td className="text-xs">{t.trigger_desc}</td><td><Badge s={t.enabled ? 'Active' : 'Disabled'} tone={t.enabled ? 'green' : 'gray'} /></td><td><Badge s={t.approved ? 'Approved' : 'Needs approval'} tone={t.approved ? 'green' : 'amber'} /></td><td className="text-xs">{fmtDT(t.updated_at)}</td></tr>)}
    </Table>
  );
}
async function Log({ sp }: { sp: Record<string, string> }) {
  const w: string[] = [], p: any[] = [];
  if (sp.status) { p.push(sp.status); w.push(`status=$${p.length}`); }
  if (sp.q) { p.push('%' + sp.q.toLowerCase() + '%'); w.push(`(lower(to_addr) LIKE $${p.length} OR lower(subject) LIKE $${p.length})`); }
  const rows = await q(`SELECT * FROM email_log ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 200`, p);
  return (
    <>
      <form className="card mb-4 grid gap-3 sm:grid-cols-4" method="get"><input type="hidden" name="tab" value="log" /><Field label="Search recipient / subject" name="q" defaultValue={sp.q} /><Field label="Status" name="status" type="select" options={['Queued', 'Sent', 'Sandbox', 'Retrying', 'Failed', 'Held']} defaultValue={sp.status} /><div className="flex items-end"><button className="btn">Filter</button></div></form>
      <Table head={['Time (IST)', 'Template', 'To', 'Subject', 'Status', 'Attempts', 'Body']} empty="No emails yet">
        {rows.map((r: any) => (
          <tr key={r.id}><td className="whitespace-nowrap text-xs">{fmtDT(r.created_at)}</td><td className="text-xs">{r.template_key}</td><td className="max-w-[200px] break-words text-xs">{r.to_addr}</td><td className="max-w-xs">{r.subject}</td>
            <td><Badge s={r.status} />{r.error && <div className="label-muted max-w-xs">{r.error}</div>}{r.next_retry_at && r.status === 'Retrying' && <div className="label-muted">next retry {fmtDT(r.next_retry_at)}</div>}</td><td>{r.attempts}</td>
            <td className="whitespace-nowrap"><a className="underline" target="_blank" href={`/api/outbox/${r.id}`}>View</a>{['Failed', 'Retrying'].includes(r.status) && <form action={retryEmailAction} className="mt-1"><input type="hidden" name="id" value={r.id} /><button className="btn-ghost btn-sm">Retry now</button></form>}</td></tr>
        ))}
      </Table>
      <p className="label-muted mt-2">The log stores a redacted preview (secure links masked). Viewing the full body is restricted to HR Admins and audited. Failed deliveries retry automatically with backoff (up to 4 attempts).</p>
    </>
  );
}
