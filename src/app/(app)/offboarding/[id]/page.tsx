import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { PageHeader, Flash, Card, Table, Badge, Field, Grid, Kv } from '@/components/ui';
import { fmtDate, fmtDT, daysBetween, todayIST, ymdOf, cls } from '@/lib/util';
import * as A from '../actions';
import { canUpdateTask } from '@/lib/tasks';
import { TaskForm } from '@/components/TaskForm';
import { ctxFor, fnfTotal } from '@/lib/offboarding';
import { render, resolveRecipients, baseContext } from '@/lib/email';

const STEPS = ['Manager Approval', 'HR Acceptance', 'Pre-Exit', 'Clearance', 'Deactivation', 'FNF', 'Completed'];
const STAGE_LABEL: any = { pre_exit: 'Pre-exit preparation', clearance: 'Exit clearance (mandatory on last working day)', deactivation: 'IT deactivation checklist', fnf: 'Full & final settlement tracker', hr_approval: 'HR approval' };

export default async function OffDetail({ params, searchParams: sp }: { params: { id: string }; searchParams: Record<string, string> }) {
  const u = await requireUser(['hr_admin', 'payroll', 'it', 'manager']);
  const id = Number(params.id);
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  if (!o) notFound();
  if (u.role === 'manager' && (o.manager_email || '').toLowerCase() !== u.email.toLowerCase()) notFound();
  const isHR = u.role === 'hr_admin', pay = u.role === 'payroll';
  const money = isHR || pay;
  const tasks = await q("SELECT * FROM tasks WHERE ref_type='offboarding' AND ref_id=$1 ORDER BY id", [id]);
  const fnf = await one<any>('SELECT * FROM fnf WHERE offboarding_id=$1', [id]);
  const stepIdx = STEPS.indexOf(o.stage);
  const left = o.fnf_due_date ? daysBetween(todayIST(), o.fnf_due_date) : null;
  const rows = [];
  for (const t of tasks) rows.push({ t, can: await canUpdateTask(u, t) });
  const visibleStages = ['pre_exit', 'clearance', 'deactivation', ...(money ? ['fnf'] : [])].filter((s) => tasks.some((t: any) => t.stage === s));
  const canManagerAct = o.stage === 'Manager Approval' && (isHR || (u.role === 'manager' && (o.manager_email || '').toLowerCase() === u.email.toLowerCase()));
  const hrTask = tasks.find((t: any) => t.task_key === 'hr_acceptance');
  const ctx = await ctxFor({ ...o, confirmed_lwd: o.confirmed_lwd });
  const tpl = await one<any>("SELECT * FROM email_templates WHERE key='resignation_acceptance'");
  return (
    <>
      <PageHeader title={o.employee_name} sub={`${o.emp_code || 'No employee ID'} · ${o.designation || ''} · ${o.department || ''}`}>
        <Badge s={o.stage} tone={o.stage === 'Completed' ? 'green' : o.stage === 'Withdrawn' ? 'gray' : 'blue'} /><Link href="/offboarding" className="btn-ghost">← All</Link>
      </PageHeader>
      <Flash sp={sp} />
      {o.stage !== 'Withdrawn' && (
        <ol className="mb-5 flex flex-wrap gap-1.5 text-xs">{STEPS.map((s, i) => <li key={s} className={cls('rounded-full px-3 py-1', i < stepIdx || o.stage === 'Completed' ? 'tone-green' : i === stepIdx ? 'tone-amber font-semibold' : 'tone-gray')}>{i + 1}. {s}</li>)}</ol>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Resignation" className="lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-3">
            <Kv k="Reporting manager" v={o.reporting_manager} /><Kv k="Resignation date" v={fmtDate(o.resignation_date)} /><Kv k="Source" v={o.source} />
            <Kv k="Notice period" v={o.notice_period_days + ' days'} /><Kv k="Proposed LWD" v={fmtDate(o.proposed_lwd)} /><Kv k="Confirmed LWD" v={o.confirmed_lwd ? <b>{fmtDate(o.confirmed_lwd)}</b> : 'Awaiting manager'} />
            {money && <><Kv k="Reason" v={o.reason} /><Kv k="Official email" v={o.official_email} /><Kv k="Personal email" v={o.personal_email} /></>}
            {o.manager_confirmed_at && <><Kv k="Manager remarks" v={o.manager_remarks} /><Kv k="Knowledge transfer" v={o.kt_requirements} /><Kv k="Handover to" v={o.handover_to} /></>}
            {o.stage === 'Manager Approval' && <Kv k="Manager response due" v={<span className={new Date(o.manager_deadline) < new Date() ? 'font-semibold text-red-700' : ''}>{fmtDT(o.manager_deadline)}</span>} />}
            {o.deactivation_sent_at && <Kv k="Deactivation notice sent" v={fmtDT(o.deactivation_sent_at) + (o.deactivation_forced ? ' (escalated)' : '')} />}
          </dl>
        </Card>
        <Card title="Actions">
          <div className="space-y-3">
            {isHR && o.confirmed_lwd && !['Completed', 'Withdrawn'].includes(o.stage) && (
              <form action={A.changeLwdAction} className="flex items-end gap-2"><input type="hidden" name="id" value={id} /><Field label="Change last working day" name="lwd" type="date" defaultValue={ymdOf(o.confirmed_lwd)} /><button className="btn-ghost">Update</button></form>
            )}
            {['hr_admin', 'it'].includes(u.role) && ['Clearance', 'Pre-Exit'].includes(o.stage) && o.confirmed_lwd && new Date(o.confirmed_lwd + 'T00:00:00+05:30') <= new Date() && (
              <form action={A.escalateAction}><input type="hidden" name="id" value={id} /><button className="btn-danger w-full">Escalate incomplete clearances & trigger IT deactivation</button><p className="label-muted mt-1">Access must not stay active – this sends the deactivation notice now, listing what is still pending.</p></form>
            )}
            {isHR && !['Completed', 'Withdrawn'].includes(o.stage) && <form action={A.withdrawAction}><input type="hidden" name="id" value={id} /><button className="btn-danger w-full">Resignation withdrawn</button></form>}
            {!isHR && !canManagerAct && <p className="label-muted">Use the checklists below to update your tasks.</p>}
          </div>
        </Card>
      </div>

      {canManagerAct && (
        <Card title="Reporting manager response" className="mt-4">
          <form action={A.managerAction} className="space-y-3"><input type="hidden" name="id" value={id} />
            <Grid cols={2}>
              <Field label="Revised last working day (only if proposing a change)" name="lwd" type="date" defaultValue={ymdOf(o.proposed_lwd)} />
              <Field label="Handover responsibilities assigned to" name="handover_to" />
              <Field label="Knowledge transfer requirements" name="kt" type="textarea" />
              <Field label="Remarks" name="remarks" type="textarea" hint="Required when proposing a revised date" />
            </Grid>
            <div className="flex flex-wrap gap-2"><button name="action" value="confirm" className="btn">Confirm proposed LWD ({fmtDate(o.proposed_lwd)})</button><button name="action" value="revise" className="btn-ghost">Propose revised LWD</button></div>
          </form>
        </Card>
      )}

      {o.stage === 'HR Acceptance' && (
        <Card title="HR acceptance review" className="mt-4" action={hrTask?.due_at && <span className={cls('chip', new Date(hrTask.due_at) < new Date() ? 'tone-red' : 'tone-amber')}>Due {fmtDT(hrTask.due_at)}</span>}>
          <dl className="mb-4 grid gap-4 sm:grid-cols-4"><Kv k="Confirmed LWD" v={fmtDate(o.confirmed_lwd)} /><Kv k="Notice period" v={o.notice_period_days + ' days'} /><Kv k="Notice shortfall" v={<span className={o.shortfall_days ? 'font-semibold text-red-700' : ''}>{o.shortfall_days} days</span>} /><Kv k="Manager remarks" v={o.manager_remarks} /></dl>
          {isHR ? (
            <form action={A.hrApproveAction} className="space-y-3"><input type="hidden" name="id" value={id} />
              <Grid cols={3}><Field label="Applicable recovery (₹)" name="recovery" type="number" defaultValue={0} hint="For notice shortfall, as per policy" /><Field label="Adjust LWD (optional)" name="lwd" type="date" defaultValue={ymdOf(o.confirmed_lwd)} /><Field label="HR remarks" name="remarks" /></Grid>
              <details className="rounded-lg bg-ivory-100 p-3"><summary className="text-sm font-medium">Preview resignation acceptance email (sent only after you approve)</summary>
                <div className="mt-2 text-xs text-sage-600">To: {resolveRecipients(tpl.to_addr, { ...(await baseContext()), ...ctx })}</div><div className="mt-1 font-medium">{render(tpl.subject, ctx)}</div><pre className="mt-2 whitespace-pre-wrap font-sans text-sm">{render(tpl.body, { ...(await baseContext()), ...ctx })}</pre>
                <Link href="/templates/resignation_acceptance" className="text-xs underline">Edit template</Link></details>
              <button className="btn">Approve & send acceptance email</button>
            </form>
          ) : <p className="text-sm text-sage-500">Awaiting HR approval.</p>}
        </Card>
      )}
      {o.hr_approved_at && money && <Card title="HR decision" className="mt-4"><dl className="grid gap-4 sm:grid-cols-4"><Kv k="Approved by" v={o.hr_approved_by} /><Kv k="Approved at" v={fmtDT(o.hr_approved_at)} /><Kv k="Recovery applicable" v={`₹ ${Number(o.recovery_amount).toLocaleString('en-IN')}`} /><Kv k="Remarks" v={o.hr_remarks} /></dl></Card>}

      {visibleStages.map((s) => (
        <Card key={s} title={STAGE_LABEL[s]} className="mt-4" action={s === 'fnf' && left !== null ? <span className={cls('chip', o.stage === 'Completed' ? 'tone-green' : left < 0 ? 'tone-red' : left <= 7 ? 'tone-amber' : 'tone-blue')}>{o.stage === 'Completed' ? 'Settled' : left < 0 ? `${-left} days overdue` : `${left} days remaining`} · due {fmtDate(o.fnf_due_date)}</span> : null}>
          {s === 'fnf' && fnf && money && <FnfPanel id={id} fnf={fnf} u={u} o={o} />}
          <Table head={['Task', 'Team', 'Due', 'Status', 'Update / remarks']}>
            {rows.filter((r) => r.t.stage === s).map(({ t, can }) => {
              const od = t.due_at && new Date(t.due_at) < new Date() && ['Pending', 'In Progress'].includes(t.status);
              return <tr key={t.id}><td className="font-medium">{t.title}</td><td>{t.team}</td><td className={cls('whitespace-nowrap text-xs', od && 'font-semibold text-red-700')}>{fmtDT(t.due_at)}</td><td><Badge s={od ? 'Overdue' : t.status} /></td><td><TaskForm t={t} back={`/offboarding/${id}`} canEdit={can} /></td></tr>;
            })}
          </Table>
        </Card>
      ))}
    </>
  );
}

function FnfPanel({ id, fnf, u, o }: any) {
  const locked = !!fnf.approved_at;
  const total = fnfTotal(fnf);
  const n = (k: string) => Number(fnf[k]);
  return (
    <div className="mb-4 space-y-3 rounded-lg bg-ivory-50 p-3">
      <form action={A.saveFnfAction} className="space-y-3"><input type="hidden" name="id" value={id} />
        <Grid cols={4}>
          <Field label="Pending salary (₹)" name="pending_salary" type="number" defaultValue={n('pending_salary')} readOnly={locked} /><Field label="Leave encashment (₹)" name="leave_encashment" type="number" defaultValue={n('leave_encashment')} readOnly={locked} />
          <Field label="Pending reimbursements (₹)" name="pending_reimbursements" type="number" defaultValue={n('pending_reimbursements')} readOnly={locked} /><Field label="Salary release date" name="salary_release_date" type="date" defaultValue={ymdOf(fnf.salary_release_date)} readOnly={locked} />
          <Field label="Notice period recovery (₹)" name="notice_recovery" type="number" defaultValue={n('notice_recovery')} readOnly={locked} hint={Number(o.recovery_amount) ? `HR flagged ₹${Number(o.recovery_amount).toLocaleString('en-IN')}` : undefined} />
          <Field label="Asset recovery (₹)" name="asset_recovery" type="number" defaultValue={n('asset_recovery')} readOnly={locked} /><Field label="Other deductions (₹)" name="other_deductions" type="number" defaultValue={n('other_deductions')} readOnly={locked} />
          <div className="flex items-end"><label className="!mb-2 flex items-center gap-2 text-sm"><input type="checkbox" name="salary_on_hold" defaultChecked={fnf.salary_on_hold} disabled={locked} /> Salary on hold</label></div>
        </Grid>
        <div className="flex flex-wrap items-center gap-3"><div className="rounded-lg bg-white px-3 py-2 text-sm">Net FNF payable <b className="ml-1 text-base">₹ {total.toLocaleString('en-IN')}</b></div>
          {!locked && <button className="btn">Save figures & calculation</button>}
          <a href={`/api/fnf/${id}`} className="btn-ghost">⬇ Generate FNF statement (Excel)</a></div>
      </form>
      <div className="flex flex-wrap items-end gap-3 border-t border-sage-100 pt-3">
        {u.role === 'payroll' && !locked && <form action={A.approveFnfAction}><input type="hidden" name="id" value={id} /><button className="btn">✔ Approve FNF (Payroll)</button></form>}
        {u.role !== 'payroll' && !locked && <span className="label-muted">Approval requires an authorised Payroll approver.</span>}
        {locked && <span className="chip tone-green">Approved by {fnf.approved_by} · {fmtDT(fnf.approved_at)}</span>}
        {locked && !fnf.paid_at && u.role === 'payroll' && <form action={A.payFnfAction} className="flex items-end gap-2"><input type="hidden" name="id" value={id} /><Field label="Payment reference (UTR)" name="ref" /><button className="btn">Record payment</button></form>}
        {fnf.paid_at && <span className="chip tone-green">Paid · ref {fnf.payment_ref}</span>}
      </div>
    </div>
  );
}
