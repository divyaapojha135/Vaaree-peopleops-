import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { PageHeader, Flash, Card, Field, Badge, Grid } from '@/components/ui';
import { PLACEHOLDERS, render, SAMPLE_CTX, toHtml, resolveRecipients } from '@/lib/email';
import { saveTemplateAction, approveTemplateAction, attachAction, detachAction, testSendAction } from '../actions';
import { fmtDT } from '@/lib/util';

export default async function Editor({ params, searchParams: sp }: { params: { key: string }; searchParams: Record<string, string> }) {
  await requireUser(['hr_admin']);
  const t = await one<any>('SELECT * FROM email_templates WHERE key=$1', [params.key]);
  if (!t) notFound();
  const ctx = { ...SAMPLE_CTX, candidate_email: 'anaya.rao@example.com', manager_email: 'meera.iyer@vaaree.example', hr_email: 'hr@vaaree.example', it_email: 'it@vaaree.example', payroll_email: 'payroll@vaaree.example', hr_admin_email: 'hradmin@vaaree.example', personal_email: 'anaya.rao@example.com' };
  const html = toHtml(render(t.body, ctx));
  return (
    <>
      <PageHeader title={t.name} sub={t.trigger_desc}>
        <Badge s={t.approved ? 'Approved' : 'Needs approval'} tone={t.approved ? 'green' : 'amber'} /><Link href="/templates" className="btn-ghost">← Templates</Link>
      </PageHeader>
      <Flash sp={sp} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Edit">
          <form action={saveTemplateAction} className="space-y-3"><input type="hidden" name="key" value={t.key} />
            <Field label="Subject" name="subject" defaultValue={t.subject} required />
            <Grid cols={2}><Field label="To (comma separated; placeholders allowed)" name="to_addr" defaultValue={t.to_addr} /><Field label="CC" name="cc" defaultValue={t.cc} /></Grid>
            <Field label="Body" name="body" type="textarea" rows={14} defaultValue={t.body} required />
            <label className="!mb-0 flex items-center gap-2 text-sm font-normal"><input type="checkbox" name="enabled" defaultChecked={t.enabled} /> Template active (uncheck to stop this email being sent)</label>
            <div className="flex flex-wrap gap-2"><button className="btn">Save changes</button></div>
          </form>
          <div className="mt-4 border-t border-sage-100 pt-3"><div className="label-muted mb-1">Click to copy a placeholder:</div><div className="flex flex-wrap gap-1">{PLACEHOLDERS.map((p) => <code key={p} className="rounded bg-sage-50 px-1.5 py-0.5 text-[11px]">{`{{${p}}}`}</code>)}</div></div>
        </Card>
        <div className="space-y-4">
          <Card title="Preview (sample data)">
            <div className="mb-2 text-xs text-sage-500">To: {resolveRecipients(t.to_addr, ctx) || '—'}{t.cc ? ` · CC: ${resolveRecipients(t.cc, ctx)}` : ''}</div>
            <div className="mb-2 font-medium">{render(t.subject, ctx)}</div>
            <div className="max-h-[420px] overflow-auto rounded-lg border border-sage-100" dangerouslySetInnerHTML={{ __html: html }} />
          </Card>
          <Card title="Approval & testing">
            <div className="flex flex-wrap items-center gap-2">
              <form action={approveTemplateAction}><input type="hidden" name="key" value={t.key} /><button className="btn" disabled={t.approved}>{t.approved ? '✔ Approved' : 'Approve template'}</button></form>
              <form action={testSendAction}><input type="hidden" name="key" value={t.key} /><button className="btn-ghost">Send test to me</button></form>
            </div>
            {t.approved_at && <p className="label-muted mt-2">Approved by {t.approved_by} on {fmtDT(t.approved_at)}</p>}
            {t.key === 'welcome_email' && <p className="label-muted mt-2">The welcome email is held (not sent) until this template is approved; held messages release on approval.</p>}
          </Card>
          <Card title="Attachments">
            <ul className="mb-3 space-y-1 text-sm">{(t.attachments || []).map((a: any) => <li key={a.file_id} className="flex items-center justify-between rounded bg-ivory-50 px-2 py-1">📎 {a.name}<form action={detachAction}><input type="hidden" name="key" value={t.key} /><input type="hidden" name="fid" value={a.file_id} /><button className="btn-danger btn-sm">Remove</button></form></li>)}{!(t.attachments || []).length && <li className="text-sage-400">No attachments</li>}</ul>
            <form action={attachAction} className="flex gap-2"><input type="hidden" name="key" value={t.key} /><input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" required /><button className="btn-ghost">Upload</button></form>
          </Card>
        </div>
      </div>
    </>
  );
}
