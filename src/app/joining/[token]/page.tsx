import { PublicShell, InvalidLink } from '@/components/PublicShell';
import { candidateFromToken, getProfile } from '@/lib/onboarding';
import { day1Action } from '../../public-actions';
import { Flash, Card } from '@/components/ui';
import { one } from '@/lib/db';
import { DAY1_FIELDS, HR_MASTER_COLUMNS } from '@/lib/schema';
import { dec } from '@/lib/crypto';
import { ageFrom } from '@/lib/util';

export const dynamic = 'force-dynamic';
export default async function Joining({ params, searchParams: sp }: { params: { token: string }; searchParams: Record<string, string> }) {
  const { c, error } = await candidateFromToken('joining', params.token);
  if (!c) return <InvalidLink msg={error!} />;
  const e = await one<any>('SELECT * FROM employees WHERE candidate_id=$1', [c.id]);
  if (!e) return <InvalidLink msg="Your HR details form opens on your date of joining. Please check back then." />;
  const p = await getProfile(c.id);
  const val = (f: any) => {
    const raw = e[f.field];
    if (['aadhar_no', 'pan_number'].includes(f.field)) return dec(raw) || p[f.profile || ''] || '';
    if (raw) return String(raw).slice(0, f.type === 'date' ? 10 : 999);
    if (f.field === 'employee_name') return c.name;
    return (f.profile && p[f.profile]) || '';
  };
  const done = !!e.day1_submitted_at;
  return (
    <PublicShell title={`Welcome to Vaaree, ${c.name.split(' ')[0]}!`}>
      <Flash sp={sp} />
      <Card title="HR Master Details form" action={done ? <span className="chip tone-green">Submitted · Employee ID {e.employee_id}</span> : <span className="chip tone-amber">Pending</span>}>
        <p className="mb-4 text-sm text-sage-600">We’ve pre-filled everything you shared during pre-joining. Please verify and complete the rest. {done && 'You can update your details until HR locks your record.'}</p>
        <form action={day1Action} className="space-y-4"><input type="hidden" name="token" value={params.token} />
          <div className="grid gap-3 sm:grid-cols-2">
            {DAY1_FIELDS.map((f) => (
              <div key={f.field} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                <label htmlFor={'d_' + f.field}>{f.label}{f.req && f.field !== 'spouse_name' && <span className="text-red-600"> *</span>}</label>
                {f.type === 'select' ? <select id={'d_' + f.field} name={'d_' + f.field}><option value="" selected={!val(f)}>Select…</option>{f.opts!.map((o) => <option key={o} value={o} selected={o === val(f)}>{o}</option>)}</select>
                  : f.type === 'textarea' ? <textarea id={'d_' + f.field} name={'d_' + f.field} rows={2} defaultValue={val(f)} />
                  : <input id={'d_' + f.field} name={'d_' + f.field} type={f.type} defaultValue={val(f)} />}
                {f.field === 'date_of_birth' && e.date_of_birth && <p className="label-muted mt-1">Age is calculated automatically: {ageFrom(e.date_of_birth)}</p>}
              </div>
            ))}
          </div>
          <label className="!mb-0 flex items-start gap-2 rounded-lg bg-ivory-50 p-3 text-sm font-normal"><input type="checkbox" name="declare" className="mt-0.5" /> I confirm that the information provided is true and correct.</label>
          <button className="btn">{done ? 'Update details' : 'Submit details'}</button>
        </form>
      </Card>
    </PublicShell>
  );
}
