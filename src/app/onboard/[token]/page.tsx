import { PublicShell, InvalidLink, WelcomeHero, NextSteps } from '@/components/PublicShell';
import { candidateFromToken, progress, getProfile, getPf } from '@/lib/onboarding';
import { consentAction, startAction, submitAllAction, uploadDocAction, firstTimeAction } from '../../public-actions';
import { aiEnabled, readExtracted } from '@/lib/docextract';
import { Flash, Progress, Badge, Card } from '@/components/ui';
import { q, one } from '@/lib/db';
import { PF_FIELDS, DOC_TYPES, PRIVACY_NOTICE } from '@/lib/schema';
import { dec } from '@/lib/crypto';
import { fmtDate, fmtDT } from '@/lib/util';
import { automation } from '@/lib/core';
import { signToken } from '@/lib/crypto';

export const dynamic = 'force-dynamic';
const SRC: Record<string, string> = { aadhaar_front: 'Aadhaar', aadhaar_back: 'Aadhaar', pan_front: 'PAN card', cancelled_cheque: 'cancelled cheque', pf_passbook: 'PF passbook', pf_service_history: 'PF service history' };
const WHY: Record<string, string> = {
  pan_front: 'Tax and payroll (name, PAN, date of birth)', pan_back: 'Tax and payroll', aadhaar_front: 'Identity (name, date of birth, Aadhaar number)', aadhaar_back: 'Your permanent address',
  cancelled_cheque: 'Salary account (bank, IFSC, account number)', pf_service_history: 'Previous PF history. Skipped if this is your first job', pf_passbook: 'Your UAN and PF number. Skipped if this is your first job',
};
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
  const mapUrl = (await automation()).office_map_url || 'https://maps.app.goo.gl/4xQkJQb7RehmayHt9?g_st=iwb';
  if (!c.consent_at) {
    return (
      <PublicShell>
        <WelcomeHero mapUrl={mapUrl} c={c} dueIn={Math.ceil((new Date(c.date_of_joining).getTime() - Date.now()) / 86400000)} />
        <NextSteps />
        <Flash sp={sp} />
        <form action={consentAction} className="card space-y-4"><input type="hidden" name="token" value={T} />
          <h2>Privacy notice & consent</h2><p className="text-sm leading-relaxed text-sage-700">{PRIVACY_NOTICE}</p>
          <label className="!mb-0 flex items-start gap-2 text-sm font-normal"><input type="checkbox" name="agree" className="mt-0.5" /> I have read the privacy notice and consent to Vaaree processing my personal data for onboarding.</label>
          <button className="btn">Continue</button></form>
      </PublicShell>
    );
  }
  const ai = aiEnabled();
  const exemptFor = (d: any) => c.first_time_employment && d.pf && c.first_time_status !== 'Rejected';
  const asked = DOC_TYPES.filter((d) => !exemptFor(d));
  if (!c.portal_started_at) {
    const startQs = await q('SELECT * FROM form_questions WHERE form_key=$1 AND active ORDER BY position', ['onboarding']);
    const startSections = [...new Set(startQs.map((x: any) => x.section))];
    const startKeys = new Set(startQs.map((x: any) => x.maps_to).filter(Boolean));
    const READ = new Set(['aadhaar', 'pan', 'bank_acct', 'bank_name', 'ifsc', 'pan_name', 'aadhaar_name', 'uan', 'prev_pf_no', 'first_pf_doj', 'dob', 'gender', 'father_name', 'permanent_address']);
    const ASKED_PF = PF_FIELDS.filter((f) => f.type !== 'declaration' && !startKeys.has(f.key) && !['email', 'name', 'doj', 'personal_email'].includes(f.key));
    const fromDocs = (k: string) => ai && READ.has(k);
    const Tag = ({ k }: { k: string }) => fromDocs(k) ? <span className="chip tone-green ml-1.5">we read it from your documents</span> : null;
    return (
      <PublicShell>
        <WelcomeHero mapUrl={mapUrl} c={c} dueIn={Math.ceil((new Date(c.date_of_joining).getTime() - Date.now()) / 86400000)} />
        <Flash sp={sp} />
        <div className="card space-y-4">
          <h2>Before you start: here is everything we will ask for</h2>
          <p className="text-sm text-sage-700">Please keep the documents and details below ready. It takes about 10 minutes.{ai ? ' You only upload the documents; we fill in the rest for you to check.' : ''}</p>
          <ol className="space-y-2">{DOC_TYPES.map((d, i) => (
            <li key={d.key} className="hl flex items-start gap-3 rounded-xl border border-sage-100 bg-white p-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-400 text-sm font-bold text-[#181310]">{i + 1}</span>
              <span><b>{d.label}</b>{d.pf && <span className="chip tone-blue ml-2">only if you have worked before</span>}<br /><span className="text-xs text-sage-500">{WHY[d.key]} · PDF, JPG or PNG, up to 5 MB</span></span>
            </li>))}</ol>
          <div>
            <h2 className="mb-1">Details we will ask you for</h2>
            <p className="mb-3 text-sm text-sage-700">Please keep these handy too. {ai ? 'Many are picked up from your documents; you only check them.' : 'You will type these in after uploading.'} A <span className="text-red-600">*</span> means it is required.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {startSections.map((sec: any) => (
                <div key={sec} className="hl rounded-xl border border-sage-100 bg-white p-3"><div className="mb-1.5 text-sm font-semibold text-sage-700">{sec}</div>
                  <ul className="space-y-1 text-sm">{startQs.filter((x: any) => x.section === sec).map((x: any) => <li key={x.id} className="flex gap-2"><span className="text-brand-500">&#9679;</span><span>{x.label}{x.required && <span className="text-red-600"> *</span>}{x.maps_to && <Tag k={x.maps_to} />}</span></li>)}</ul></div>
              ))}
              <div className="hl rounded-xl border border-sage-100 bg-white p-3 sm:col-span-2"><div className="mb-1.5 text-sm font-semibold text-sage-700">PF and bank details</div>
                <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{ASKED_PF.map((f) => <li key={f.key} className="flex gap-2"><span className="text-brand-500">&#9679;</span><span>{f.label}{f.req && <span className="text-red-600"> *</span>}<Tag k={f.key} /></span></li>)}</ul>
                <p className="mt-2 text-xs text-sage-500">At the end you also confirm a short declaration that the details are true and correct.</p></div>
            </div>
          </div>
          <div className="rounded-xl bg-ivory-100 p-3 text-sm">
            <b>How it works</b>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sage-700">
              <li>Upload the documents above.</li>
              <li>{ai ? 'We read them and fill in your details automatically.' : 'We fill in the details we already have.'} You check them and add anything missing.</li>
              <li>Tick that everything looks right and press Submit.</li>
            </ol>
            {ai && <p className="mt-2 text-xs text-sage-500">An automated reader is used to pick details off your documents. It can make mistakes, so you will check everything before you submit.</p>}
          </div>
          <form action={startAction}><input type="hidden" name="token" value={T} /><button className="btn">I have these ready, start</button></form>
        </div>
      </PublicShell>
    );
  }
  const prog = await progress(c.id);
  const profile = await getProfile(c.id);
  const ex = readExtracted(c.extracted);
  const qs = await q('SELECT * FROM form_questions WHERE form_key=$1 AND active ORDER BY position', ['onboarding']);
  const fr = await one<any>('SELECT * FROM form_responses WHERE candidate_id=$1', [c.id]);
  const pf = await getPf(c.id, true);
  const docs = await q('SELECT d.*, f.file_name FROM candidate_documents d LEFT JOIN files f ON f.id=d.file_id WHERE d.candidate_id=$1', [c.id]);
  const byDoc = new Map(docs.map((d: any) => [d.doc_type, d]));
  const canEdit = c.stage !== 'Closed';
  const missing = asked.filter((d) => !byDoc.get(d.key)?.file_id);
  const submittedAll = !!fr?.submitted_at && !!pf.row?.submitted_at;
  const reviewOpen = !submittedAll || pf.row?.payroll_status === 'Rejected';
  // Questions that are also PF fields are asked once (the answer is copied across on submit).
  const qKeys = new Set(qs.map((x: any) => x.maps_to).filter(Boolean));
  const sections = [...new Set(qs.map((x: any) => x.section))];
  const known = (k: string) => {
    if (k === 'email' || k === 'personal_email') return c.personal_email;
    if (k === 'name') return c.name;
    if (k === 'doj') return String(c.date_of_joining).slice(0, 10);
    return '';
  };
  const pfVal = (f: any) => pf.data[f.key] !== undefined ? pf.data[f.key] : ex.values[f.key] ?? (known(f.key) || (f.profile ? profile[f.profile] || '' : ''));
  const chip = (k: string, saved: boolean) => !saved && ex.values[k] ? <span className="chip tone-green mt-1">from your {SRC[ex.src[k]] || 'document'}</span> : null;
  const dueIn = Math.ceil((new Date(c.date_of_joining).getTime() - Date.now()) / 86400000);
  const nDone = asked.length - missing.length;
  return (
    <PublicShell>
      <WelcomeHero mapUrl={mapUrl} c={c} dueIn={dueIn} pct={prog.pct} />
      <Flash sp={sp} />
      <Card title="Your checklist">
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">{prog.items.map((i) => <li key={i.key} className="flex items-center justify-between gap-2 rounded-lg bg-ivory-50 px-3 py-1.5 text-sm"><span>{i.done ? '✅' : i.state === 'Rejected' ? '❌' : '⏳'} {i.label}</span><Badge s={i.state} /></li>)}</ul>
        {prog.complete && <p className="mt-3 rounded-lg tone-green px-3 py-2 text-sm">All set! Everything has been submitted. We’ll contact you if anything needs correction.</p>}
      </Card>

      <section className="card">
        <div className="flex items-center justify-between"><h2>Step 1 · Upload your documents</h2><Badge s={missing.length ? `${nDone} of ${asked.length} uploaded` : 'All uploaded'} /></div>
        <p className="mt-2 text-xs text-sage-500">PDF, JPG or PNG · max 5 MB each · stored encrypted. {ai ? 'We read each document and fill in your details for the next step.' : ''}</p>
        <div className="mt-4 space-y-3">
          {DOC_TYPES.map((d) => {
            const row: any = byDoc.get(d.key);
            const exempt = exemptFor(d);
            return (
              <div key={d.key} className="hl rounded-xl border border-sage-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-medium">{d.label}</div><Badge s={exempt ? 'Exempt (first-time employment)' : row?.status || 'Pending'} /></div>
                {row?.status === 'Rejected' && <p className="mt-1 text-sm text-red-700">Please re-upload: {row.review_note}</p>}
                {row?.file_name && <p className="mt-1 text-xs text-sage-500">Current file: {row.file_name} · <a className="underline" target="_blank" href={`/api/files/${row.file_id}?t=${signToken({ k: 'onboard', id: c.id, v: c.token_version }, 600)}`}>view</a></p>}
                {d.key === 'pf_passbook' && <p className="mt-2 rounded bg-ivory-100 p-2 text-xs">How to get it: log in to the <a href={EPFO} target="_blank" className="underline">EPFO Member Portal</a>, open the <b>Passbook</b> service and download the PDF.</p>}
                {d.key === 'pf_service_history' && <p className="mt-2 rounded bg-ivory-100 p-2 text-xs">How to get it: log in to the <a href={EPFO} target="_blank" className="underline">EPFO Member Portal</a>, go to <b>View, then Service History</b> and download the PDF.</p>}
                {!exempt && row?.status !== 'Approved' && canEdit && (
                  <form action={uploadDocAction} className="mt-2 flex flex-wrap items-center gap-2"><input type="hidden" name="token" value={T} /><input type="hidden" name="doc" value={d.key} />
                    <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" required className="!w-auto flex-1" /><button className="btn btn-sm">{row?.file_id ? 'Replace' : 'Upload'}</button></form>)}
              </div>
            );
          })}
        </div>
        {canEdit && <form action={firstTimeAction} className="mt-4 rounded-lg bg-ivory-100 p-3 text-sm"><input type="hidden" name="token" value={T} /><input type="hidden" name="on" value={c.first_time_employment ? '0' : '1'} />
          <p>{c.first_time_employment ? <>First-time employment declared. Payroll status: <b>{c.first_time_status}</b>.</> : <>This is my <b>first job</b> and I have no previous PF account/UAN. PF Passbook and Service History won’t apply to me.</>}</p>
          <button className="btn-ghost btn-sm mt-2">{c.first_time_employment ? 'Undo. I do have PF records' : 'I have no previous PF records (first-time employment)'}</button></form>}
      </section>

      <section className="card">
        <div className="flex items-center justify-between"><h2>Step 2 · Check your details and submit</h2>{submittedAll ? <Badge s={pf.row?.payroll_status === 'Rejected' ? 'Rejected' : 'Submitted'} /> : <Badge s="Pending" />}</div>
        {pf.row?.payroll_status === 'Rejected' && <p className="mt-3 rounded-lg tone-red px-3 py-2 text-sm">Payroll asked for a correction: {pf.row.payroll_note}</p>}
        {submittedAll && !reviewOpen && <p className="mt-3 rounded-lg tone-green px-3 py-2 text-sm">Your details are submitted. Nothing more to do for now.</p>}
        {reviewOpen && missing.length > 0 && <p className="mt-3 rounded-lg bg-ivory-100 px-3 py-2 text-sm">Still to upload ({missing.length}): {missing.map((d) => d.label).join(', ')}. You can carry on here, but details are filled in from documents as you upload them, so it is easiest to upload first. If you upload more later, press <b>Save draft</b> first so nothing you typed is lost.</p>}
        {reviewOpen && (
          <form action={submitAllAction} className="mt-4 space-y-5"><input type="hidden" name="token" value={T} />
            <p className="text-sm text-sage-700">{ai ? 'We filled these in from your documents.' : 'We filled in what we already know.'} Please fill in anything that is empty.</p>
            {sections.map((sec: any) => (
              <fieldset key={sec} className="space-y-3"><legend className="mb-2 text-sm font-semibold text-sage-700">{sec}</legend>
                <div className="grid gap-3 sm:grid-cols-2">{qs.filter((x: any) => x.section === sec).map((x: any) => {
                  const saved = fr?.answers?.[x.id]; const hasSaved = !!saved;
                  const sv = hasSaved ? (Array.isArray(saved) ? saved.join(', ') : dec(String(saved))) : (x.maps_to && ex.values[x.maps_to]) || profile[x.maps_to || ''] || '';
                  return <div key={x.id} className={['textarea', 'checkbox'].includes(x.qtype) ? 'sm:col-span-2' : ''}><Input name={'q_' + x.id} type={x.qtype} label={x.label} value={sv} opts={x.options} required={x.required} />{x.maps_to && chip(x.maps_to, hasSaved)}{x.help && <p className="label-muted mt-1 text-xs text-sage-500">{x.help}</p>}</div>;
                })}</div></fieldset>
            ))}
            <fieldset className="space-y-3"><legend className="mb-2 text-sm font-semibold text-sage-700">PF and bank details</legend>
              <div className="grid gap-3 sm:grid-cols-2">{PF_FIELDS.filter((f) => f.type !== 'declaration' && !qKeys.has(f.key)).map((f) => (
                <div key={f.key}><Input name={'pf_' + f.key} type={f.type === 'select' ? 'select' : f.type} label={f.label} value={pfVal(f)} opts={f.opts} required={f.req} />{chip(f.key, pf.data[f.key] !== undefined)}</div>
              ))}</div>
              {PF_FIELDS.filter((f) => f.type === 'declaration').map((f) => (
                <label key={f.key} className="!mb-0 flex items-start gap-2 rounded-lg bg-ivory-50 p-3 text-sm font-normal"><input type="checkbox" name={'pf_' + f.key} className="mt-0.5" defaultChecked={!!pf.data.declaration} /> {f.label}</label>
              ))}
            </fieldset>
            <p className="rounded-xl border-2 border-brand-400 bg-brand-50 p-3 text-sm font-medium">Please verify that the details filled in are correct, as there can be AI errors. Once you submit, they go to HR and Payroll.</p>
            {canEdit && <div className="flex gap-2"><button name="intent" value="draft" className="btn-ghost">Save draft</button><button name="intent" value="submit" className="btn">Submit</button></div>}
          </form>
        )}
      </section>
    </PublicShell>
  );
}
