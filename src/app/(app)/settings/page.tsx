import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { automation } from '@/lib/core';
import { PageHeader, Flash, Card, Field, Grid, Tabs, Table, Badge } from '@/components/ui';
import * as A from './actions';
import { fmtDT } from '@/lib/util';
import { PRIVACY_NOTICE, ROLE_LABEL, ROLES, NAV } from '@/lib/schema';

const TABS: [string, string][] = [['automation', 'Automation timelines'], ['form', 'Onboarding form'], ['empid', 'Employee ID'], ['users', 'Users & roles'], ['security', 'Security & data'], ['audit', 'Audit log']];
const PROFILE_KEYS = ['dob', 'gender', 'marital_status', 'blood_group', 'father_name', 'mother_name', 'spouse_name', 'qualification', 'linkedin', 'current_address', 'current_city', 'current_state', 'current_pincode', 'permanent_address', 'emergency_name', 'emergency_relationship', 'emergency_phone', 'mobile', 'personal_email', 'aadhaar', 'pan'];

export default async function Settings({ searchParams: sp }: { searchParams: Record<string, string> }) {
  await requireUser(['hr_admin']);
  const tab = sp.tab || 'automation';
  return (
    <>
      <PageHeader title="Settings" sub="Timezone: Asia/Kolkata (IST) for all schedules and displays" />
      <Flash sp={sp} />
      <Tabs base="/settings" tabs={TABS} active={tab} />
      {tab === 'automation' && <Automation />}{tab === 'form' && <FormBuilder />}{tab === 'empid' && <EmpId />}{tab === 'users' && <Users />}{tab === 'security' && <Security />}{tab === 'audit' && <Audit sp={sp} />}
    </>
  );
}

async function Automation() {
  const a: any = await automation();
  const N = (k: string, label: string, hint?: string) => <Field key={k} label={label} name={k} type="number" defaultValue={a[k]} hint={hint} />;
  return (
    <>
    <form action={A.saveAutomationAction} className="space-y-4">
      <Card title="Onboarding timelines"><Grid>{[N('offer_accept_hours', 'Offer acceptance window (hours)', 'Default 24'), N('offer_reminder_before_hours', 'Offer reminder before deadline (hours)'), N('docs_email_after_accept_hours', 'Documentation email after acceptance (hours)', 'Default 48'), N('docs_reminder_every_hours', 'Documentation reminder every (hours)', 'Default 24'), N('it_intimation_days_before', 'IT intimation before joining (days)', 'Default 7'), N('welcome_hours_before', 'Welcome email before joining (hours)', 'Default 24'), N('day1_form_offset_hours', 'Day 1 form: hours after 08:00 on joining day', 'Default 0 = joining day'), N('it_task_overdue_hours', 'IT deactivation task SLA (hours)')]}</Grid></Card>
      <Card title="Offboarding timelines"><Grid>{[N('manager_lwd_days', 'Manager LWD confirmation (days from resignation)', 'Default 7'), N('manager_reminder_hours', 'Manager reminder every (hours)', 'Default 24'), N('hr_accept_days', 'HR acceptance (days after manager)', 'Default 2'), N('clearance_reminder_days_before_lwd', 'Exit clearance reminders start (days before LWD)'), N('force_deactivation_after_days', 'Auto-escalate deactivation if clearances open (days after LWD)'), N('fnf_days', 'FNF settlement (days from LWD)', 'Default 30 – shorten for statutory deadlines'), N('fnf_reminder_every_hours', 'FNF reminder every (hours)'), N('default_notice_days', 'Default notice period (days)')]}</Grid></Card>
      <Card title="Defaults, contacts & email mode">
        <Grid>
          <Field label="Reporting time" name="reporting_time" defaultValue={a.reporting_time} /><Field label="Office location" name="office_location" defaultValue={a.office_location} /><Field label="Office map link (Google Maps, shown to candidates)" name="office_map_url" defaultValue={a.office_map_url} /><Field label="HR contact (for emails)" name="hr_contact" defaultValue={a.hr_contact} />
          <Field label="HR mailbox" name="hr_email" type="email" defaultValue={a.hr_email} /><Field label="HR Admin (escalations)" name="hr_admin_email" type="email" defaultValue={a.hr_admin_email} /><Field label="Payroll mailbox" name="payroll_email" type="email" defaultValue={a.payroll_email} />
          <Field label="IT team mailbox" name="it_email" type="email" defaultValue={a.it_email} />
          <div className="sm:col-span-2"><Field label="Joining instructions (default)" name="joining_instructions" type="textarea" defaultValue={a.joining_instructions} /></div>
          <div><label htmlFor="email_mode">Email mode</label><select id="email_mode" name="email_mode" defaultValue={a.email_mode}><option value="sandbox">Sandbox – log only, never send</option><option value="gmail">Live – send via Gmail API</option></select><p className="mt-1 text-xs text-sage-500">Keep Sandbox until Gmail is tested in Integrations.</p></div>
        </Grid>
      </Card>
      <div className="flex gap-2"><button className="btn">Save & reschedule pending automations</button></div>
    </form>
    <form action={A.resetAutomationAction} className="mt-3"><button className="btn-ghost btn-sm">Restore default timelines</button></form>
    </>
  );
}

async function FormBuilder() {
  const qs = await q('SELECT * FROM form_questions ORDER BY position, id');
  const QForm = ({ x }: { x?: any }) => (
    <form action={A.saveQuestionAction} className="space-y-3">{x && <input type="hidden" name="id" value={x.id} />}
      <Grid cols={4}>
        <div className="sm:col-span-2"><Field label="Question" name="label" defaultValue={x?.label} required /></div>
        <Field label="Section" name="section" defaultValue={x?.section || 'General'} />
        <Field label="Type" name="qtype" type="select" options={['text', 'textarea', 'date', 'select', 'radio', 'checkbox', 'number', 'email', 'tel']} defaultValue={x?.qtype || 'text'} required />
        <div className="sm:col-span-2"><Field label="Options (comma separated, for select/radio/checkbox)" name="options" defaultValue={(x?.options || []).join(', ')} /></div>
        <Field label="Auto-populate key" name="maps_to" type="select" options={PROFILE_KEYS} defaultValue={x?.maps_to} />
        <Field label="Order" name="position" type="number" defaultValue={x?.position ?? 100} />
        <div className="sm:col-span-2"><Field label="Help text" name="help" defaultValue={x?.help} /></div>
        <div className="flex items-end gap-4 text-sm"><label className="!mb-2 flex items-center gap-1.5"><input type="checkbox" name="required" defaultChecked={x?.required} />Required</label><label className="!mb-2 flex items-center gap-1.5"><input type="checkbox" name="active" defaultChecked={x ? x.active : true} />Active</label></div>
      </Grid>
      <button className="btn btn-sm">{x ? 'Save' : 'Add question'}</button>
    </form>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-sage-600">Add, edit, reorder or remove questions in the candidate onboarding form. “Auto-populate key” lets answers pre-fill the PF form and the Day 1 HR master form so nobody enters data twice.</p>
      <Card title="Add a question"><QForm /></Card>
      {[...new Set(qs.map((x: any) => x.section))].map((s: any) => (
        <Card key={s} title={s}>{qs.filter((x: any) => x.section === s).map((x: any) => (
          <details key={x.id} className="border-b border-sage-50 py-2 last:border-0"><summary className="flex flex-wrap items-center justify-between gap-2"><span>{x.position}. {x.label} {x.required && <span className="text-red-600">*</span>}</span><span className="flex gap-1"><span className="chip tone-blue">{x.qtype}</span>{x.maps_to && <span className="chip tone-gray">→ {x.maps_to}</span>}{!x.active && <span className="chip tone-gray">inactive</span>}</span></summary>
            <div className="mt-3 rounded-lg bg-ivory-50 p-3"><QForm x={x} /><form action={A.deleteQuestionAction} className="mt-2"><input type="hidden" name="id" value={x.id} /><button className="btn-danger btn-sm">Delete question</button></form></div></details>
        ))}</Card>
      ))}
    </div>
  );
}

async function EmpId() {
  const a: any = await automation();
  const yr = a.employee_id_include_year ? String(new Date().getFullYear()).slice(2) : '';
  return (
    <Card title="Employee ID generation"><form action={A.saveEmpIdAction} className="space-y-3"><Grid cols={4}><Field label="Prefix" name="employee_id_prefix" defaultValue={a.employee_id_prefix} /><Field label="Digits (zero padded)" name="employee_id_pad" type="number" defaultValue={a.employee_id_pad} /><Field label="Next sequence number" name="employee_id_next" type="number" defaultValue={a.employee_id_next} />
      <div className="flex items-end"><label className="!mb-2 flex items-center gap-2"><input type="checkbox" name="employee_id_include_year" defaultChecked={a.employee_id_include_year} /> Include 2-digit year</label></div></Grid>
      <p className="text-sm">Next ID: <code className="rounded bg-sage-50 px-2 py-1 font-semibold">{a.employee_id_prefix}{yr}{String(a.employee_id_next).padStart(a.employee_id_pad, '0')}</code></p><button className="btn">Save</button></form></Card>
  );
}

async function Users() {
  const users = await q('SELECT id,email,name,role,active FROM users ORDER BY role,name');
  return (
    <div className="space-y-4">
      <Card title="Role-based access">
        <div className="overflow-x-auto"><table><thead><tr><th>Section</th>{[...ROLES, 'candidate' as any].map((r) => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead><tbody>
          {NAV.map((n) => <tr key={n.href}><td>{n.label}</td>{[...ROLES].map((r) => <td key={r}>{n.roles.includes(r) ? '✓' : '—'}</td>)}<td>—</td></tr>)}
          <tr><td>Own onboarding portal (secure expiring link)</td>{ROLES.map((r) => <td key={r}>—</td>)}<td>✓ own data only</td></tr></tbody></table></div>
        <p className="label-muted mt-2">Managers see only their reports; managers and IT never see identity, bank or payroll data. Payroll sees masked values unless revealing (audited). Candidates have no login: they use expiring, revocable links.</p>
      </Card>
      <Table head={['Name', 'Email', 'Role', 'Status', 'Actions']}>{users.map((u: any) => (
        <tr key={u.id}><td className="font-medium">{u.name}</td><td>{u.email}</td><td>{ROLE_LABEL[u.role]}</td><td><Badge s={u.active ? 'Active' : 'Disabled'} tone={u.active ? 'green' : 'gray'} /></td>
          <td className="flex flex-wrap gap-2"><form action={A.toggleUserAction}><input type="hidden" name="id" value={u.id} /><button className="btn-ghost btn-sm">{u.active ? 'Deactivate' : 'Activate'}</button></form>
            <form action={A.resetPasswordAction} className="flex gap-1"><input type="hidden" name="id" value={u.id} /><input name="password" type="password" placeholder="New password" className="!w-32 !py-1 text-xs" /><button className="btn-ghost btn-sm">Reset</button></form></td></tr>))}</Table>
      <Card title="Add user"><form action={A.saveUserAction} className="space-y-3"><Grid cols={4}><Field label="Name" name="name" required /><Field label="Work email" name="email" type="email" required /><Field label="Role" name="role" type="select" options={ROLES.map((r) => ({ v: r, l: ROLE_LABEL[r] }))} required /><Field label="Initial password" name="password" type="password" required hint="10+ chars, letters & numbers" /><Field label="Employee ID (for Employee role)" name="employee_id" /></Grid><button className="btn">Create user</button></form></Card>
    </div>
  );
}

async function Security() {
  const a: any = await automation();
  const backups = await q('SELECT * FROM backups ORDER BY id DESC LIMIT 10');
  const consents = (await q('SELECT count(*)::int n FROM consents'))[0].n;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Data retention & links"><form action={A.saveRetentionAction} className="space-y-3"><Grid cols={2}><Field label="Employee record retention (years)" name="retention_years" type="number" defaultValue={a.retention_years} /><Field label="Purge closed-candidate data after (days)" name="candidate_data_retention_days" type="number" defaultValue={a.candidate_data_retention_days} hint="Declined / withdrawn offers" /><Field label="Secure link validity after joining (days)" name="link_validity_days" type="number" defaultValue={a.link_validity_days} /><Field label="Privacy notice version" name="notice_version" defaultValue={a.notice_version} /></Grid><div className="flex gap-2"><button className="btn">Save</button></div></form>
        <form action={A.purgeAction} className="mt-3 border-t border-sage-100 pt-3"><button className="btn-danger">Run retention purge now</button><p className="label-muted mt-1">Deletes uploaded files, forms and PF data of declined/withdrawn candidates older than the window.</p></form></Card>
      <Card title="Secure backups" action={<form action={A.backupAction}><button className="btn btn-sm">Create encrypted backup</button></form>}>
        <ul className="space-y-1 text-sm">{backups.map((b: any) => <li key={b.id} className="flex justify-between rounded bg-ivory-50 px-2 py-1"><span>{b.file_name}</span><span className="flex items-center gap-2 text-xs text-sage-500">{Math.round(b.size / 1024)} KB · {fmtDT(b.at)} <a className="underline" href={`/api/backups/${b.id}`}>download</a></span></li>)}{!backups.length && <li className="text-sage-400">No backups yet</li>}</ul>
        <p className="label-muted mt-2">Logical backups are AES-256-GCM encrypted. In production also enable Supabase PITR/daily backups – see docs/DEPLOYMENT.md.</p></Card>
      <Card title="Consent & privacy notice" className="lg:col-span-2"><p className="whitespace-pre-line text-sm text-sage-700">{PRIVACY_NOTICE}</p><p className="label-muted mt-2">{consents} consent record(s) captured (timestamped with notice version {a.notice_version}). Candidates must accept before accessing forms.</p></Card>
    </div>
  );
}

async function Audit({ sp }: { sp: Record<string, string> }) {
  const w: string[] = [], p: any[] = [];
  if (sp.actor) { p.push('%' + sp.actor.toLowerCase() + '%'); w.push(`lower(actor) LIKE $${p.length}`); }
  if (sp.action) { p.push('%' + sp.action.toLowerCase() + '%'); w.push(`lower(action) LIKE $${p.length}`); }
  const rows = await q(`SELECT * FROM audit_logs ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 200`, p);
  return (
    <>
      <form className="card mb-4 grid gap-3 sm:grid-cols-4" method="get"><input type="hidden" name="tab" value="audit" /><Field label="Actor" name="actor" defaultValue={sp.actor} /><Field label="Action" name="action" defaultValue={sp.action} /><div className="flex items-end"><button className="btn">Filter</button></div></form>
      <Table head={['When (IST)', 'Actor', 'Action', 'Entity', 'Detail']}>{rows.map((r: any) => <tr key={r.id}><td className="whitespace-nowrap text-xs">{fmtDT(r.at)}</td><td className="text-xs">{r.actor}</td><td><code className="text-xs">{r.action}</code></td><td className="text-xs">{r.entity} {r.entity_id}</td><td className="max-w-xs break-words text-xs text-sage-500">{Object.keys(r.detail || {}).length ? JSON.stringify(r.detail) : ''}</td></tr>)}</Table>
      <p className="label-muted mt-2">Logs record data changes and access to sensitive data (reveals, downloads, exports). Secrets and identity numbers are never written to logs.</p>
    </>
  );
}
