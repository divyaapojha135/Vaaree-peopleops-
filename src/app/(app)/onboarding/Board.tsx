import Link from 'next/link';
import { cls, fmtDate } from '@/lib/util';
import { CountUp } from '@/components/CountUp';
import { Spotlight } from '@/components/Spotlight';
import { OnboardingScene } from '@/components/Scenes';

type Row = { id: number; name: string; designation: string; department: string; reporting_manager: string | null; date_of_joining: string; status: string; stage: string };
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const dayNum = (ymd: string) => Math.round(Date.parse(String(ymd).slice(0, 10) + 'T00:00:00Z') / 86400000);
const AWAIT = ['Offer Released', 'Acceptance Pending', 'Acceptance Overdue'];
const PRE = ['Pre-Joining', 'Awaiting Joining'];

const STAGE_TONE: Record<string, string> = {
  'Pre-Joining': 'bg-sky-100 text-sky-800', 'Awaiting Joining': 'bg-indigo-100 text-indigo-800', 'Day 1': 'bg-violet-100 text-violet-800',
  Completed: 'bg-emerald-100 text-emerald-800', Closed: 'bg-gray-100 text-gray-600', Offer: 'bg-amber-100 text-amber-800',
};

export function OnboardingBoard({ rows, view }: { rows: Row[]; view: string }) {
  const today = dayNum(todayIST());
  const live = rows.filter((r) => r.stage !== 'Closed' && r.status !== 'Offer Declined' && r.status !== 'Offer Withdrawn');
  const inDays = (r: Row) => dayNum(r.date_of_joining) - today;
  const VIEWS: { key: string; label: string; hint: string; icon: string; color: string; pick: (r: Row) => boolean }[] = [
    { key: 'all', label: 'All joiners', hint: 'everyone, irrespective of stage', icon: '👥', color: 'from-stone-700 to-stone-500', pick: () => true },
    { key: 'today', label: 'Joining today', hint: 'Day 1', icon: '🎉', color: 'from-rose-500 to-orange-400', pick: (r) => inDays(r) === 0 && r.stage !== 'Completed' },
    { key: 'week', label: 'Joining in 7 days', hint: 'this week', icon: '🚀', color: 'from-emerald-600 to-teal-400', pick: (r) => inDays(r) >= 0 && inDays(r) <= 7 && r.stage !== 'Completed' },
    { key: 'month', label: 'Joining in 30 days', hint: 'next month', icon: '📅', color: 'from-sky-600 to-cyan-400', pick: (r) => inDays(r) >= 0 && inDays(r) <= 30 && r.stage !== 'Completed' },
    { key: 'await', label: 'Offer not yet accepted', hint: 'waiting on candidate', icon: '⏳', color: 'from-amber-500 to-yellow-400', pick: (r) => AWAIT.includes(r.status) },
    { key: 'pre', label: 'Pre-joining in progress', hint: 'docs, IT, forms', icon: '🧰', color: 'from-indigo-600 to-violet-400', pick: (r) => PRE.includes(r.stage) },
    { key: 'done', label: 'Joined', hint: 'completed onboarding', icon: '✅', color: 'from-green-700 to-lime-500', pick: (r) => r.stage === 'Completed' },
  ];
  const cur = VIEWS.find((v) => v.key === view) || VIEWS[0];
  const list = (cur.key === 'done' ? rows : live).filter(cur.pick).sort((a, b) => String(a.date_of_joining).localeCompare(String(b.date_of_joining)));
  const next = live.filter((r) => inDays(r) >= 0 && r.stage !== 'Completed').sort((a, b) => inDays(a) - inDays(b))[0];
  const funnel: [string, number][] = [
    ['Offer sent', live.filter((r) => AWAIT.includes(r.status)).length],
    ['Pre-joining', live.filter((r) => r.stage === 'Pre-Joining').length],
    ['Awaiting Day 1', live.filter((r) => r.stage === 'Awaiting Joining').length],
    ['Day 1', live.filter((r) => r.stage === 'Day 1').length],
    ['Joined', rows.filter((r) => r.stage === 'Completed').length],
  ];
  const fmax = Math.max(1, ...funnel.map((f) => f[1]));
  const overdue = live.filter((r) => r.status === 'Acceptance Overdue').length;

  return (
    <section className="mb-6 space-y-4" aria-label="People Ops onboarding overview">
      <Spotlight className="rounded-2xl bg-gradient-to-r from-sage-800 to-sage-600 p-5 text-white shadow-sm">
        <div className="text-sm text-sage-100">People Ops · onboarding</div>
        <div className="mt-1 text-2xl font-semibold">
          {live.filter(VIEWS[2].pick).length} {live.filter(VIEWS[2].pick).length === 1 ? 'person is' : 'people are'} joining in the next 7 days
        </div>
        <div className="mt-1 text-sm text-sage-100">
          {next ? <>Next up: <b>{next.name}</b> on {fmtDate(next.date_of_joining)} ({inDays(next) === 0 ? 'today' : inDays(next) + ' day' + (inDays(next) === 1 ? '' : 's') + ' to go'})</> : 'No upcoming joiners yet.'}
          {overdue > 0 && <span className="ml-3 rounded-full bg-red-500/90 px-2 py-0.5 text-xs">{overdue} offer{overdue > 1 ? 's' : ''} overdue</span>}
        </div>
      <div className="mt-4 hidden md:block"><OnboardingScene /></div>
      </Spotlight>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {VIEWS.map((v) => {
          const n = (v.key === 'done' || v.key === 'all' ? rows : live).filter(v.pick).length;
          return (
            <Link key={v.key} href={`/onboarding?view=${v.key}#joiners`} scroll={false}
              className={cls('pop group rounded-2xl bg-gradient-to-br p-4 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg', v.color, cur.key === v.key && 'ring-4 ring-sage-300')}>
              <div className="flex items-start justify-between"><span className="text-3xl">{v.icon}</span><span className="text-4xl font-semibold tabular-nums"><CountUp to={n} /></span></div>
              <div className="mt-2 text-sm font-medium">{v.label}</div>
              <div className="text-xs opacity-80">{v.hint} · click to see names</div>
            </Link>
          );
        })}
      </div>

      <div className="card">
        <div className="mb-3 text-sm font-medium text-sage-700">Onboarding pipeline</div>
        <div className="space-y-2">
          {funnel.map(([l, n]) => (
            <div key={l} className="grid grid-cols-[110px_1fr_28px] items-center gap-2 text-xs"><span>{l}</span>
              <div className="h-3 rounded-full bg-sage-100"><div className="grow h-full rounded-full bg-brand-400" style={{ width: (n / fmax) * 100 + '%' }} /></div>
              <span className="text-right font-semibold">{n}</span></div>
          ))}
        </div>
      </div>

      {cur.key !== 'all' && <div id="joiners" className="card scroll-mt-20">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div><Link href="/onboarding" className="text-xs text-sage-600 underline">← All joiners</Link><div className="text-lg font-semibold">{cur.icon} {cur.label}</div><div className="text-xs text-sage-500">{list.length} {list.length === 1 ? 'person' : 'people'} · name, reporting manager and stage</div></div>
          <div className="flex gap-1 text-xs">{VIEWS.slice(1, 4).map((v) => <Link key={v.key} href={`/onboarding?view=${v.key}#joiners`} scroll={false} className={cls('rounded-full border px-3 py-1', cur.key === v.key ? 'bg-sage-700 text-white' : 'bg-white hover:bg-sage-50')}>{v.key === 'today' ? 'Today' : v.key === 'week' ? '7 days' : '30 days'}</Link>)}</div>
        </div>
        {list.length === 0 ? <p className="py-6 text-center text-sm text-sage-400">Nobody here right now 🎈</p> : (
          <ul className="divide-y divide-sage-100">
            {list.map((r) => {
              const d = inDays(r);
              return (
                <li key={r.id}>
                  <Link href={`/onboarding/${r.id}`} className="hl flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-2 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage-100 font-semibold text-sage-700">{r.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}</span>
                    <span className="min-w-[160px] flex-1"><span className="block font-medium">{r.name}</span><span className="block text-xs text-sage-500">{r.designation} · {r.department}</span></span>
                    <span className="min-w-[140px] text-sm"><span className="block text-[11px] uppercase tracking-wide text-sage-400">Reporting manager</span>{r.reporting_manager || '—'}</span>
                    <span className="text-sm"><span className="block text-[11px] uppercase tracking-wide text-sage-400">Stage</span><span className={cls('inline-block rounded-full px-2 py-0.5 text-xs', STAGE_TONE[r.stage] || 'bg-sage-100 text-sage-800')}>{AWAIT.includes(r.status) ? r.status : r.stage}</span></span>
                    <span className="text-right text-sm"><span className="block text-[11px] uppercase tracking-wide text-sage-400">Joining</span>{fmtDate(r.date_of_joining)}{r.stage !== 'Completed' && d >= 0 && <span className="ml-1 text-xs text-sage-500">({d === 0 ? 'today' : d + 'd'})</span>}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>}
    </section>
  );
}
