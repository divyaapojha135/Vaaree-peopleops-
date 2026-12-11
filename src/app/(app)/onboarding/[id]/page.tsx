import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser, OPEN_ACCESS } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { PageHeader, Flash, Card, Table, Badge, Field, Grid, Progress, Tabs, Kv } from '@/components/ui';
import { DOC_TYPES, PF_FIELDS, DAY1_TASKS } from '@/lib/schema';
import { fmtDate, fmtDT, cls } from '@/lib/util';
import * as A from '../actions';
import { progress, getPf, candLink } from '@/lib/onboarding';
import { canUpdateTask } from '@/lib/tasks';
import { TaskForm } from '@/components/TaskForm';
import { dec, maskAadhaar, maskPan, maskAcct, maskGeneric } from '@/lib/crypto';
import { audit } from '@/lib/core';
import { Journey } from './Journey';

export default async function Detail({ params, searchParams: sp }: { params: { id: string }; searchParams: Record<string, string> }) {
  const u = await requireUser(['hr_admin', 'payroll', 'it', 'manager']);
  const id = Number(params.id);
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c) notFound();
  if (u.role === 'manager' && c.reporting_manager !== u.name) notFound();
  if (u.role === 'it' && !c.accepted_at) notFound();
  const sensitive = ['hr_admin', 'payroll'].includes(u.role);
  const isHR = u.role === 'hr_admin';
  const tab = sp.tab || 'overview';
  const tabs: [string, string][] = sensitive ? [['overview', 'Onboarding checklist'], ['documents', 'Documents']] : [['overview', 'Overview'], ['checklist', 'Checklists']];
  const prog = c.accepted_at && sensitive ? await progress(id) : null;
  const links = isHR && c.accepted_at ? [await candLink('onboard', c), await candLink('joining', c)] : null;
  const open = ['Offer Released', 'Acceptance Pending', 'Acceptance Overdue'].includes(c.status);
  return (
    <>
      <PageHeader title={c.name} sub={`${c.designation} · ${c.department}${c.sub_department ? ' / ' + c.sub_department : ''}`}>
        <Badge s={c.status} /><Badge s={c.stage} tone={c.stage === 'Completed' ? 'green' : c.stage === 'Closed' ? 'gray' : 'blue'} />
        <Link href="/onboarding" className="btn-ghost">← All candidates</Link>
      </PageHeader>
      <Flash sp={sp} />
      {isHR && c.accepted_at && (
        <form action={A.setJoiningDateAction} className="mb-3 flex flex-wrap items-end gap-2 text-sm"><input type="hidden" name="id" value={id} />
          <label className="text-xs text-stone-500">Joining date<input type="date" name="date_of_joining" defaultValue={String(c.date_of_joining).slice(0, 10)} className="!w-auto !py-1" /></label>
          <button className="btn-ghost btn-sm">Save date</button>
          <button className="btn-ghost btn-sm" name="today" value="1" formNoValidate>Make joining today</button>
        </form>
      )}
      {links && (
        (() => { const [pre, day1] = links; return (
          <details className="mb-3 rounded-xl border border-stone-200 bg-white p-3 text-sm">
            <summary className="cursor-pointer font-medium">👁 What {c.name.split(' ')[0]} sees (candidate view)</summary>
            <div className="mt-3 space-y-3">
              <p className="text-xs text-stone-500">{c.name.split(' ')[0]} gets these private links by email at {c.personal_email}. No login is needed: the link itself is the key. Emails are in test mode right now, so nothing has actually been sent.</p>
              {([['Pre-joining portal: privacy consent, onboarding form, PF details, document uploads', pre], ['Day 1 form: HR details on the joining day', day1]] as [string, string][]).map(([l, u2]) => (
                <div key={u2}><div className="text-xs font-semibold text-stone-600">{l}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2"><a className="btn btn-sm" href={u2.replace(/^https?:\/\/[^/]+/, '')} target="_blank" rel="noreferrer">Open candidate's view ↗</a><input readOnly value={u2} className="!w-72 !py-1 text-xs" aria-label="Link" /></div></div>
              ))}
            </div>
          </details>
        ); })()
      )}
      {isHR && !c.accepted_at && (
        <form action={A.markAcceptedAction} className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm"><input type="hidden" name="id" value={id} />
          <span>Offer status is <b>{c.status}</b>. Was it accepted outside the portal?</span>
          <button className="btn btn-sm">Mark offer as accepted</button>
        </form>
      )}
      <Tabs base={`/onboarding/${id}`} tabs={tabs} active={tab} />

      {tab === 'overview' && c.accepted_at && <Journey c={c} id={id} user={u} sensitive={sensitive} />}
      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Offer & joining" className="lg:col-span-2">
            <dl className="grid gap-4 sm:grid-cols-3">
              <Kv k="Reporting manager" v={c.reporting_manager} /><Kv k="Employment type" v={c.employment_type} /><Kv k="Date of joining" v={fmtDate(c.date_of_joining)} />
              <Kv k="Offer sent" v={fmtDT(c.offer_released_at)} /><Kv k="Acceptance deadline" v={fmtDT(c.offer_deadline)} /><Kv k="Accepted at" v={fmtDT(c.accepted_at)} />
              <Kv k="Reporting time" v={c.reporting_time} /><Kv k="Office" v={c.office_location} /><Kv k="Laptop requirements" v={c.laptop_req} />
              <Kv k="Additional assets" v={c.additional_assets} />
              {sensitive && <><Kv k="Personal email" v={c.personal_email} /><Kv k="Contact" v={c.phone} /></>}
              <Kv k="Drive folder" v={sensitive ? (c.drive_folder_id ? 'Restricted folder created' : 'Not created (Drive not configured)') : '—'} />
            </dl>
            {prog && <div className="mt-5"><div className="mb-1 text-xs font-medium text-sage-600">Pre-joining completion</div><Progress pct={prog.pct} />
              {prog.pending.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-sage-600">{prog.pending.map((i) => <li key={i.key}>{i.label} <span className="text-sage-400">({i.state})</span></li>)}</ul>}</div>}
          </Card>
          {isHR && (
            <Card title="HR actions">
              <div className="space-y-4">
                {open && (
                  <form action={A.extendAction} className="flex items-end gap-2"><input type="hidden" name="id" value={id} />
                    <Field label="Extend acceptance by (hours)" name="hours" type="number" defaultValue={24} /><button className="btn-ghost">Extend</button></form>
                )}
                {open && <form action={A.resendOfferAction}><input type="hidden" name="id" value={id} /><button className="btn-ghost w-full">Re-send offer email</button></form>}
                {c.accepted_at && c.stage !== 'Closed' && (
                  <form action={A.resendPortalAction} className="space-y-2"><input type="hidden" name="id" value={id} />
                    <button className="btn-ghost w-full">Re-send portal link</button>
                    <label className="flex items-center gap-2 !mb-0 text-xs"><input type="checkbox" name="regen" value="1" /> Revoke old link & issue a new one</label></form>
                )}
                {c.accepted_at && c.stage !== 'Closed' && <a className="btn-ghost w-full" target="_blank" href={await candLink('onboard', c)}>Preview candidate portal ↗</a>}
                {!['Offer Withdrawn', 'Offer Declined'].includes(c.status) && c.stage !== 'Completed' && (
                  <form action={A.withdrawAction}><input type="hidden" name="id" value={id} /><button className="btn-danger w-full">Withdraw offer</button></form>
                )}
              </div>
            </Card>
          )}
          {isHR && c.stage !== 'Closed' && (
            <Card title="Buddy (shown to the candidate)" className="lg:col-span-3">
              <form action={A.setBuddyAction} className="space-y-3"><input type="hidden" name="id" value={id} />
                <Grid cols={3}>
                  <Field label="Buddy name" name="buddy_name" defaultValue={c.buddy_name} />
                  <Field label="Buddy contact number" name="buddy_phone" defaultValue={c.buddy_phone} />
                  <Field label="Buddy official email (e.g. abc@vaaree.com)" name="buddy_email" type="email" defaultValue={c.buddy_email} />
                </Grid>
                <button className="btn">Save buddy details</button>
              </form>
            </Card>
          )}
          {isHR && c.stage !== 'Closed' && (
            <Card title="Change joining date / details" className="lg:col-span-3">
              <form action={A.updateJoiningAction} className="space-y-3"><input type="hidden" name="id" value={id} />
                <Grid cols={4}>
                  <Field label="Date of joining" name="date_of_joining" type="date" defaultValue={String(c.date_of_joining).slice(0, 10)} required />
                  <Field label="Reporting time" name="reporting_time" defaultValue={c.reporting_time} />
                  <Field label="Office location" name="office_location" defaultValue={c.office_location} />
                  <Field label="Laptop requirements" name="laptop_req" defaultValue={c.laptop_req} />
                  <Field label="Additional assets" name="additional_assets" defaultValue={c.additional_assets} />
                  <div className="sm:col-span-3"><Field label="Joining instructions (used in the welcome email)" name="joining_instructions" defaultValue={c.joining_instructions} /></div>
                </Grid>
                <p className="label-muted">Changing the date automatically reschedules the documentation email, IT intimation, welcome email, Day 1 form and task due dates. If the new date is very close, overdue actions trigger immediately.</p>
                <button className="btn">Save & reschedule</button>
              </form>
            </Card>
          )}
        </div>
      )}

      {tab === 'documents' && sensitive && <Documents id={id} c={c} u={u} />}
      {tab === 'forms' && sensitive && <Forms id={id} c={c} u={u} reveal={sp.reveal === '1' && !OPEN_ACCESS} />}
      {tab === 'checklist' && <Checklist id={id} u={u} />}
      {tab === 'emails' && isHR && <Emails id={id} />}
    </>
  );
}

async function Documents({ id, c, u }: any) {
  const docs = await q('SELECT d.*, f.file_name, f.drive_file_id FROM candidate_documents d LEFT JOIN files f ON f.id=d.file_id WHERE d.candidate_id=$1 ORDER BY d.id', [id]);
  const by = new Map(docs.map((d: any) => [d.doc_type, d]));
  return (
    <div className="space-y-4">
      {c.first_time_employment && (
        <Card title="First-time employment exception">
          <p className="mb-2 text-sm">Candidate declared no previous PF records. PF Passbook and Service History are waived pending Payroll review. Status: <Badge s={c.first_time_status || 'Pending Review'} /></p>
          {c.first_time_status === 'Pending Review' && ['payroll', 'hr_admin'].includes(u.role) && (
            <form action={A.firstTimeReviewAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={id} />
              <div className="w-72"><Field label="Note" name="note" /></div>
              <button className="btn btn-sm" name="decision" value="Approved">Approve exception</button><button className="btn-danger" name="decision" value="Rejected">Reject – require PF documents</button></form>
          )}
        </Card>
      )}
      <Table head={['Document', 'Status', 'File', 'Review']}>
        {DOC_TYPES.map((t) => {
          const d: any = by.get(t.key);
          return (
            <tr key={t.key}>
              <td className="font-medium">{t.label}</td>
              <td><Badge s={d?.status || 'Pending'} />{d?.review_note && <div className="label-muted mt-1 max-w-xs">{d.review_note}</div>}</td>
              <td>{d?.file_id ? <><a href={`/api/files/${d.file_id}`} target="_blank" className="underline">{d.file_name}</a>{d.drive_file_id && <div className="label-muted">Synced to Drive</div>}</> : <span className="label-muted">Not uploaded</span>}</td>
              <td>{d?.file_id && ['Uploaded', 'Approved', 'Rejected'].includes(d.status) && (
                <form action={A.reviewDocAction} className="flex flex-wrap items-center gap-1.5"><input type="hidden" name="id" value={id} /><input type="hidden" name="doc" value={t.key} />
                  <input name="note" placeholder="Note (required to reject)" className="!w-52 !py-1 text-xs" defaultValue="" />
                  <button name="decision" value="Approved" className="btn btn-sm">Approve</button><button name="decision" value="Rejected" className="btn-danger btn-sm">Reject</button></form>)}</td>
            </tr>
          );
        })}
      </Table>
      <form action={A.toggleFirstTimeAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="on" value={c.first_time_employment ? '0' : '1'} />
        <button className="btn-ghost btn-sm">{c.first_time_employment ? 'Remove first-time employment flag' : 'Mark as first-time employment (no previous PF)'}</button></form>
    </div>
  );
}

async function Forms({ id, c, u, reveal }: any) {
  const qs = await q('SELECT * FROM form_questions WHERE active ORDER BY position');
  const fr = await one<any>('SELECT * FROM form_responses WHERE candidate_id=$1', [id]);
  if (reveal) await audit(u.email, 'view_sensitive_pf', 'candidate', id);
  const pf = await getPf(id, reveal);
  const maskFor = (k: string, v: string) => (!v ? '' : reveal ? v : k === 'aadhaar' ? maskAadhaar(dec(v)) : k === 'pan' ? maskPan(dec(v)) : k === 'bank_acct' ? maskAcct(dec(v)) : maskGeneric(dec(v)));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Onboarding form" action={fr?.submitted_at ? <Badge s="Submitted" /> : <Badge s="Pending" />}>
        <dl className="space-y-2">{qs.map((qq: any) => { const v = fr?.answers?.[qq.id]; const shown = v ? (Array.isArray(v) ? v.join(', ') : ['aadhaar', 'pan'].includes(qq.maps_to) ? (reveal ? dec(v) : '••••') : v) : ''; return <div key={qq.id} className="border-b border-sage-50 pb-1"><dt className="label-muted">{qq.label}</dt><dd>{shown || '—'}</dd></div>; })}</dl>
      </Card>
      <Card title="PF details" action={<div className="flex gap-2">{pf.row?.submitted_at ? <Badge s={pf.row.payroll_status} /> : <Badge s="Pending" />}</div>}>
        <div className="mb-3 flex flex-wrap gap-2">
          <a className="btn btn-sm" href={`/api/export/pf?c=${id}`}>⬇ Download PF Excel (original template)</a>
          <Link className="btn-ghost btn-sm" href={`/onboarding/${id}?tab=forms${reveal ? '' : '&reveal=1'}`}>{reveal ? 'Mask sensitive values' : 'Reveal sensitive values (audited)'}</Link>
        </div>
        <dl className="space-y-1.5">{PF_FIELDS.map((f) => <div key={f.key} className="border-b border-sage-50 pb-1"><dt className="label-muted">{f.label}</dt><dd className="break-words">{f.type === 'declaration' ? (pf.data[f.key] ? '✓ Confirmed' : '—') : f.sensitive ? maskFor(f.key, pf.data[f.key] || '') || '—' : pf.data[f.key] || '—'}</dd></div>)}</dl>
        {pf.row?.submitted_at && pf.row.payroll_status === 'Pending' && (
          <form action={A.reviewPfAction} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={id} /><div className="w-60"><Field label="Payroll note" name="note" /></div>
            <button className="btn btn-sm" name="decision" value="Approved">Approve</button><button className="btn-danger" name="decision" value="Rejected">Request correction</button></form>)}
      </Card>
    </div>
  );
}

async function Checklist({ id, u }: any) {
  const tasks = await q("SELECT * FROM tasks WHERE ref_type='candidate' AND ref_id=$1 ORDER BY stage, id", [id]);
  const rows = [];
  for (const t of tasks) rows.push({ t, can: await canUpdateTask(u, t) });
  const label: any = { it_prep: 'IT preparation (7 days before joining)', day1: 'Day 1 checklist', payroll_review: 'Payroll review' };
  const stages = [...new Set(tasks.map((t: any) => t.stage))];
  if (!tasks.length) return <Card><p className="text-sage-500">Checklists appear automatically: IT preparation 7 days before joining, Day 1 on the joining date.</p></Card>;
  const done = tasks.filter((t: any) => ['Completed', 'Not Applicable'].includes(t.status)).length;
  return (
    <div className="space-y-4">
      <Card><div className="flex items-center gap-4"><div className="w-64"><Progress pct={Math.round((done / tasks.length) * 100)} /></div><span className="text-sm text-sage-600">Onboarding is marked complete only when all mandatory tasks are complete.</span></div></Card>
      {stages.map((s: any) => (
        <Card key={s} title={label[s] || s}>
          <Table head={['Task', 'Team', 'Due', 'Status', 'Update']}>
            {rows.filter((r) => r.t.stage === s).map(({ t, can }) => {
              const overdue = t.due_at && new Date(t.due_at) < new Date() && ['Pending', 'In Progress'].includes(t.status);
              return <tr key={t.id}><td className="font-medium">{t.title}{!t.mandatory && <span className="label-muted"> (optional)</span>}</td><td>{t.team}</td><td className={cls('whitespace-nowrap text-xs', overdue && 'font-semibold text-red-700')}>{fmtDT(t.due_at)}</td><td><Badge s={overdue ? 'Overdue' : t.status} /></td><td><TaskForm t={t} back={`/onboarding/${id}?tab=checklist`} canEdit={can} /></td></tr>;
            })}
          </Table>
        </Card>
      ))}
    </div>
  );
}

async function Emails({ id }: { id: number }) {
  const rows = await q("SELECT id,template_key,to_addr,subject,status,attempts,created_at,sent_at,error FROM email_log WHERE ref_type='candidate' AND ref_id=$1 ORDER BY id DESC", [id]);
  return <Table head={['When', 'Template', 'To', 'Subject', 'Status']} empty="No emails yet">{rows.map((r: any) => <tr key={r.id}><td className="whitespace-nowrap text-xs">{fmtDT(r.created_at)}</td><td>{r.template_key}</td><td className="text-xs">{r.to_addr}</td><td>{r.subject}</td><td><Badge s={r.status} />{r.error && <div className="label-muted">{r.error}</div>}</td></tr>)}</Table>;
}
