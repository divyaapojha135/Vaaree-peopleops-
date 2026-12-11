import { DIMS, overall, verdict, type Review } from '@/lib/scorecard';
import { fmtDate } from '@/lib/util';
import { addReviewAction } from '../actions';
import { ScorecardScene, SceneBanner } from '@/components/Scenes';

const TONE: Record<string, string> = { green: '#2f7d5b', blue: '#3b6ea5', amber: '#c27b1a', red: '#b8433a', gray: '#8a8178' };
const barColor = (v: number) => (v >= 4 ? '#2f7d5b' : v >= 3 ? '#3b6ea5' : v >= 2 ? '#c27b1a' : '#b8433a');

export type Milestone = { date: string | null; title: string; sub?: string; tone?: string };

export default function Scorecard({ emp, reviews, milestones, id }: { emp: any; reviews: Review[]; milestones: Milestone[]; id: number }) {
  const scores = reviews.map(overall);
  const cur = scores.length ? scores[scores.length - 1] : null;
  const prev = scores.length > 1 ? scores[scores.length - 2] : null;
  const v = verdict(cur); const c = TONE[v.tone];
  const last = reviews[reviews.length - 1];
  const delta = cur != null && prev != null ? Math.round((cur - prev) * 100) / 100 : null;
  const trend = delta == null ? 'First review' : delta > 0.15 ? `▲ Improving (+${delta})` : delta < -0.15 ? `▼ Declining (${delta})` : '● Stable';
  const R = 52, C = 2 * Math.PI * R, pct = cur ? cur / 5 : 0;
  const tl = [...milestones, ...reviews.map((r, i) => ({ date: r.reviewed_on, title: `${r.period} review · ${overall(r)}/5`, sub: r.recognition || (i ? (scores[i] >= scores[i - 1] ? 'Held or improved on last review' : 'Dipped from last review') : 'First review'), tone: verdict(overall(r)).tone }))]
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const spark = scores.length > 1 ? scores.map((s, i) => `${(i / (scores.length - 1)) * 160 + 8},${60 - ((s - 1) / 4) * 52}`).join(' ') : '';
  return (
    <section className="mb-6">
      <h2 className="mb-3 font-serif text-xl">Employee scorecard</h2>
      <SceneBanner><ScorecardScene /></SceneBanner>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card flex flex-col items-center p-6 text-center">
          <svg width="136" height="136" viewBox="0 0 136 136"><circle cx="68" cy="68" r={R} fill="none" stroke="#efe8dd" strokeWidth="12" />
            {pct > 0 && <circle cx="68" cy="68" r={R} fill="none" stroke={c} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 68 68)" />}
            <text x="68" y="66" textAnchor="middle" fontSize="28" fontWeight="700" fill="#2b2622">{cur ?? '–'}</text><text x="68" y="86" textAnchor="middle" fontSize="11" fill="#8a8178">out of 5</text></svg>
          <div className="mt-3 rounded-full px-3 py-1 text-sm font-semibold text-white" style={{ background: c }}>{v.label}</div>
          <p className="mt-2 text-sm text-stone-600">{v.note}</p>
          <p className="mt-3 text-xs text-stone-500">{reviews.length ? `Based on ${reviews.length} review${reviews.length > 1 ? 's' : ''} · latest ${last.period}` : 'No reviews yet'}</p>
          {reviews.length > 0 && <div className="mt-2 text-sm font-medium" style={{ color: delta != null && delta < -0.15 ? TONE.red : TONE.green }}>{trend}</div>}
          {spark && <svg width="176" height="68" className="mt-1"><polyline points={spark} fill="none" stroke={c} strokeWidth="2.5" />{scores.map((s, i) => <circle key={i} cx={(i / (scores.length - 1)) * 160 + 8} cy={60 - ((s - 1) / 4) * 52} r="3.5" fill={c} />)}</svg>}
        </div>
        <div className="card p-6 lg:col-span-2">
          <div className="mb-3 text-sm font-semibold">How they score (latest review)</div>
          {last ? <div className="space-y-3">{DIMS.map((d) => { const val = last[d.k]; return (
            <div key={d.k}><div className="flex justify-between text-sm"><span><b>{d.label}</b> <span className="text-xs text-stone-500">· {d.hint} · {Math.round(d.w * 100)}%</span></span><span className="font-semibold">{val}/5</span></div>
              <div className="mt-1 h-2.5 rounded-full bg-stone-100"><div className="grow h-2.5 rounded-full" style={{ width: `${val * 20}%`, background: barColor(val) }} /></div></div>); })}</div>
            : <p className="text-sm text-stone-500">Scores appear here once a review is added below.</p>}
          {last && (last.strengths || last.improvements) && <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-emerald-50 p-3 text-sm"><div className="font-semibold text-emerald-800">Strengths</div>{last.strengths || '—'}</div>
            <div className="rounded-xl bg-amber-50 p-3 text-sm"><div className="font-semibold text-amber-800">To work on</div>{last.improvements || '—'}</div></div>}
        </div>
      </div>
      <div className="card mt-4 p-6">
        <div className="mb-4 text-sm font-semibold">Journey so far · {emp.date_of_joining ? `with Vaaree since ${fmtDate(emp.date_of_joining)}` : 'joining date pending'}</div>
        <ol className="relative ml-3 border-l-2 border-stone-200">{tl.map((m, i) => (
          <li key={i} className="mb-4 ml-5"><span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full" style={{ background: TONE[m.tone || 'gray'] }} />
            <div className="text-sm font-medium">{m.title}</div><div className="text-xs text-stone-500">{m.date ? fmtDate(m.date) : ''}{m.sub ? ` · ${m.sub}` : ''}</div></li>))}</ol>
      </div>
      <details className="mt-3"><summary className="btn-ghost inline-flex cursor-pointer">+ Add a review</summary>
        <form action={addReviewAction} className="card mt-3 space-y-3 p-5"><input type="hidden" name="id" value={id} />
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Review period<input name="period" placeholder="e.g. H1 2026" required className="input mt-1 w-full" /></label>
            <label className="text-sm">Reviewer<input name="reviewer" defaultValue={emp.reporting_manager || ''} className="input mt-1 w-full" /></label></div>
          <div className="grid gap-3 sm:grid-cols-3">{DIMS.map((d) => <label key={d.k} className="text-sm">{d.label} (1–5)<select name={d.k} defaultValue="3" className="input mt-1 w-full">{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>)}</div>
          <label className="block text-sm">Strengths<textarea name="strengths" rows={2} className="input mt-1 w-full" /></label>
          <label className="block text-sm">To work on<textarea name="improvements" rows={2} className="input mt-1 w-full" /></label>
          <label className="block text-sm">Recognition (optional)<input name="recognition" className="input mt-1 w-full" /></label>
          <button className="btn">Save review</button></form></details>
    </section>
  );
}
