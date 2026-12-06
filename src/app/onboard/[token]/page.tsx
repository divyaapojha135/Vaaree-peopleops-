import { PublicShell, InvalidLink } from '@/components/PublicShell';
import { candidateFromToken, progress, getProfile, getPf } from '@/lib/onboarding';
import { consentAction, saveFormAction, savePfAction, uploadDocAction, firstTimeAction } from '../../public-actions';
import { Flash, Progress, Badge, Card } from '@/components/ui';
import { q, one } from '@/lib/db';
import { PF_FIELDS, DOC_TYPES, PRIVACY_NOTICE } from '@/lib/schema';
import { dec } from '@/lib/crypto';
import { fmtDate, fmtDT } from '@/lib/util';
import { signToken } from '@/lib/crypto';

export const dynamic = 'force-dynamic';
const EPFO = 'https://unifiedportal-mem.epfindia.gov.in/memberinterface/';

function Input({ name, type, label, value, opts, required, rows }: any) {
  return (
    <div>
      <label htmlFor={name}>{label}{required && <span className="text-red-600"> *</span>}</label>
      {type === 'select' ? <select id={name} name={name}><option value="" selected={!value}>Select…</option>{opts.map((o: string) => <option key={o} value={o} selected={o === value}>{o}</option>)}</select>
        : type === 'textarea' ? <textarea id={name} name={name} rows={rows || 3} defaultValue={value || ''} />
        : type === 'radio' ? <div className="flex flex-wrap gap-4 pt-1">{opts.map((o: string) => <label key={o} className="!mb-0 flex items-center gap-1.5 text-sm font-normal"><input type="radio" name={name} value={o} defaultChecked={value === o} />{o}</label>)}</div>
        : type === 'checkbox' ? <div className="flex flex-wrap gap-4 pt-1">{opts.map((o: string) => <label key={o} className="!mb-0 flex items-center gap-1.5 text-sm font-normal"><input type="checkbox" name={name} value={o} defaultChecked={(value || '').split(', ').includes(o)} />{o}</label>)}</div>
        : <input id={name} name={name} type={type === 'tel' ? 'tel' : type} defaultValue={value || ''} />}
    </div>
  );
}

export default async function Portal({ params, searchParams: sp }: { params: { token: string }; searchParams: Record<string, string> }) {
  const { c, error } = await candidateFromToken('onboard', params.token);
  if (!c) return <InvalidLink msg={error!} />;
  if (!c.accepted_at || ['Offer Withdrawn', 'Offer Declined'].includes(c.status)) return <InvalidLink msg="This onboarding portal is not active." />;
  const T = params.token;
  if (!c.consent_at) {
    return (
      <PublicShell title={`Welcome, ${c.name.split(' ')[0]}!`}>
        <Flash sp={sp} />
        <form action={consentAction} className="card space-y-4"><input type="hidden" name="token" value={T} />
          <h2>Privacy notice & consent</h2><p className="text-sm leading-relaxed text-sage-700">{PRIVACY_NOTICE}</p>
          <label className="!mb-0 flex items-start gap-2 text-sm font-normal"><input type="checkbox" name="agree" className="mt-0.5" /> I have read the privacy notice and consent to Vaaree processing my personal data for onboarding.</label>
          <button className="btn">Continue</button></form>
      </PublicShell>
    );
  }
  const prog = await progress(c.id);
  const profile = await getProfile(c.id);
  const qs = await q('SELECT * FROM form_questions WHERE form_key=$1 AND active ORDER BY position', ['onboarding']);
  const fr = await one<any>('SELECT * FROM form_responses WHERE candidate_id=$1', [c.id]);
  const pf = await getPf(c.id, true);
  const docs = await q('SELECT d.*, f.file_name FROM candidate_documents d LEFT JOIN files f ON f.id=d.file_id WHERE d.candidate_id=$1', [c.id]);
  const byDoc = new Map(docs.map((d: any) => [d.doc_type, d]));
  const sections = [...new Set(qs.map((x: any) => x.section))];
  const canEdit = c.stage !== 'Closed';
  const pfVal = (f: any) => {
    if (pf.data[f.key] !== undefined) return pf.data[f.key];
    if (f.key === 'email' || f.key === 'personal_email') return c.personal_email;
    if (f.key === 'name' || f.key === 'pan_name' || f.key === 'aadhaar_name' || f.key === 'bank_name') return f.key === 'name' ? c.name : '';
    if (f.key === 'doj') return String(c.date_of_joining).slice(0, 10);
    return f.profile ? profile[f.profile] || '' : '';
  };
  const autoFilled = (f: any) => pf.data[f.key] === undefined && !!pfVal(f);
  const dueIn = Math.ceil((new Date(c.date_of_joining).getTime() - Date.now()) / 86400000);
  return (
    <PublicShell title={`Hi ${c.name.split(' ')[0]}, let’s get you ready for day one`}>
      <Flash sp={sp} />
      <Card title="Your progress">
        <Progress pct={prog.pct} />
        <p className="mt-2 text-sm text-sage-600">Joining {fmtDate(c.date_of_joining)} {dueIn >= 0 ? `· in ${dueIn} day${dueIn === 1 ? '' : 's'}` : ''}</p>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">{prog.items.map((i) => <li key={i.key} className="flex items-center justify-between gap-2 rounded-lg bg-ivory-50 px-3 py-1.5 text-sm"><span>{i.done ? '✅' : i.state === 'Rejected' ? '❌' : '⏳'} {i.label}</span><Badge s={i.state} /></li>)}</ul>
        {prog.complete && <p className="mt-3 rounded-lg tone-green px-3 py-2 text-sm">All set! Everything has been submitted. We’ll contact you if anything needs correction.</p>}
      </Card>

      <details open={!fr?.submitted_at} className="card">
        <summary className="flex items-center justify-between"><h2>1 · Onboarding form</h2>{fr?.submitted_at ? <Badge s="Submitted" /> : <Badge s="Pending" />}</summary>
        <form action={saveFormAction} className="mt-4 space-y-5"><input type="hidden" name="token" value={T} />
          {sections.map((s: any) => (
            <fieldset key={s} className="space-y-3"><legend className="mb-2 text-sm font-semibold text-sage-700">{s}</legend>
              <div className="grid gap-3 sm:grid-cols-2">{qs.filter((x: any) => x.section === s).map((x: any) => {
                const saved = fr?.answers?.[x.id]; const sv = saved ? (Array.isArray(saved) ? saved.join(', ') : dec(String(saved))) : profile[x.maps_to || ''] || '';
                return <div key={x.id} className={['textarea', 'checkbox'].includes(x.qtype) ? 'sm:col-span-2' : ''}><Input name={'q_' + x.id} type={x.qtype} label={x.label} value={sv} opts={x.options} required={x.required} />{x.help && <p className="label-muted mt-1">{x.help}</p>}</div>;
              })}</div></fieldset>
          ))}
          {canEdit && <div className="flex gap-2"><button name="intent" value="draft" className="btn-ghost">Save draft</button><button name="intent" value="submit" className="btn">Submit form</button></div>}
        </form>
      </details>

      <details open={!pf.row?.submitted_at} className="card">
        <summary className="flex items-center justify-between"><h2>2 · PF details</h2>{pf.row?.submitted_at ? <Badge s={pf.row.payroll_status === 'Rejected' ? 'Rejected' : 'Submitted'} /> : <Badge s="Pending" />}</summary>
        {pf.row?.payroll_status === 'Rejected' && <p className="mt-3 rounded-lg tone-red px-3 py-2 text-sm">Payroll asked for a correction: {pf.row.payroll_note}</p>}
        <p className="mt-2 text-xs text-sage-500">Fields marked “pre-filled” were taken from details you already shared – please verify.</p>
        <form action={savePfAction} className="mt-4 space-y-3"><input type="hidden" name="token" value={T} />
          {PF_FIELDS.map((f) => f.type === 'declaration' ? (
            <label key={f.key} className="!mb-0 flex items-start gap-2 rounded-lg bg-ivory-50 p-3 text-sm font-normal"><input type="checkbox" name={'pf_' + f.key} className="mt-0.5" defaultChecked={!!pf.data.declaration} /> {f.label}</label>
          ) : (
            <div key={f.key}><Input name={'pf_' + f.key} type={f.type === 'select' ? 'select' : f.type} label={f.label} value={pfVal(f)} opts={f.opts} required={f.req} />{autoFilled(f) && <span className="chip tone-blue mt-1">pre-filled</span>}</div>
          ))}
          {canEdit && <div className="flex gap-2 pt-2"><button name="intent" value="draft" className="btn-ghost">Save draft</button><button name="intent" value="submit" className="btn">Submit PF details</button></div>}
        </form>
      </details>

      <details open className="card">
        <summary className="flex items-center justify-between"><h2>3 · Upload documents</h2></summary>
        <p className="mt-2 text-xs text-sage-500">PDF, JPG or PNG · max 5 MB each · stored encrypted. Upload each document individually.</p>
        <div className="mt-4 space-y-3">
          {DOC_TYPES.map((d) => {
            const row: any = byDoc.get(d.key);
            const exempt = c.first_time_employment && d.pf && c.first_time_status !== 'Rejected';
            return (
              <div key={d.key} className="rounded-lg border border-sage-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-medium">{d.label}</div><Badge s={exempt ? 'Exempt (first-time employment)' : row?.status || 'Pending'} /></div>
                {row?.status === 'Rejected' && <p className="mt-1 text-sm text-red-700">Please re-upload: {row.review_note}</p>}
                {row?.file_name && <p className="mt-1 text-xs text-sage-500">Current file: {row.file_name} · <a className="underline" target="_blank" href={`/api/files/${row.file_id}?t=${signToken({ k: 'onboard', id: c.id, v: c.token_version }, 600)}`}>view</a></p>}
                {d.key === 'pf_passbook' && <p className="mt-2 rounded bg-ivory-100 p-2 text-xs">How to get it: log in to the <a href={EPFO} target="_blank" className="underline">EPFO Member Portal</a>, open the <b>Passbook</b> service and download the PDF.</p>}
                {d.key === 'pf_service_history' && <p className="mt-2 rounded bg-ivory-100 p-2 text-xs">How to get it: log in to the <a href={EPFO} target="_blank" className="underline">EPFO Member Portal</a>, go to <b>View → Service History</b> and download the document.</p>}
                {!exempt && row?.status !== 'Approved' && canEdit && (
                  <form action={uploadDocAction} className="mt-2 flex flex-wrap items-center gap-2"><input type="hidden" name="token" value={T} /><input type="hidden" name="doc" value={d.key} />
                    <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" required className="!w-auto flex-1" /><button className="btn btn-sm">{row?.file_id ? 'Replace' : 'Upload'}</button></form>)}
              </div>
            );
          })}
        </div>
        {canEdit && <form action={firstTimeAction} className="mt-4 rounded-lg bg-ivory-100 p-3 text-sm"><input type="hidden" name="token" value={T} /><input type="hidden" name="on" value={c.first_time_employment ? '0' : '1'} />
          <p>{c.first_time_employment ? <>First-time employment declared – Payroll status: <b>{c.first_time_status}</b>.</> : <>This is my <b>first job</b> and I have no previous PF account/UAN. PF Passbook and Service History won’t apply to me.</>}</p>
          <button className="btn-ghost btn-sm mt-2">{c.first_time_employment ? 'Undo – I do have PF records' : 'I have no previous PF records (first-time employment)'}</button></form>}
      </details>
    </PublicShell>
  );
}
