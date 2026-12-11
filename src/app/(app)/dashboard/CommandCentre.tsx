'use client';
import { CountUp } from '@/components/CountUp';
import { OfficeScene } from '@/components/OfficeScene';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { CC, Emp, Joiner, Leaver, Action } from '@/lib/commandcentre';

type KpiKey = 'active' | 'joiners' | 'notice' | 'exits';
type Period = 'week' | 'month' | 'quarter' | 'year' | 'all' | 'custom';
const cx = (...a: any[]) => a.filter(Boolean).join(' ');

// ---------- date helpers (all ymd strings, IST day already resolved on the server) ----------
const utc = (ymd: string) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10));
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addD = (s: string, n: number) => ymd(utc(s) + n * 86400000);
const fmt = (s: string) => (s ? new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(utc(s))) : '—');
const fmtShort = (s: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(utc(s)));
function rangeOf(p: Period, today: string, from: string, to: string): [string, string] {
  const y = +today.slice(0, 4), m = +today.slice(5, 7) - 1;
  if (p === 'week') { const wd = (new Date(utc(today)).getUTCDay() + 6) % 7; return [addD(today, -wd), addD(today, 6 - wd)]; }
  if (p === 'month') return [ymd(Date.UTC(y, m, 1)), ymd(Date.UTC(y, m + 1, 0))];
  if (p === 'quarter') { const q0 = Math.floor(m / 3) * 3; return [ymd(Date.UTC(y, q0, 1)), ymd(Date.UTC(y, q0 + 3, 0))]; }
  if (p === 'year') return [`${y}-01-01`, `${y}-12-31`];
  if (p === 'custom') return [from || '0000-01-01', to || '9999-12-31'];
  return ['0000-01-01', '9999-12-31'];
}
const PERIOD_LABEL: Record<Period, string> = { week: 'This week', month: 'This month', quarter: 'This quarter', year: 'This year', all: 'All time', custom: 'Custom range' };

// ---------- small UI pieces ----------
const Icon = ({ k }: { k: KpiKey | 'search' | 'bell' }) => {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as any;
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden {...p}>
      {k === 'active' && <><circle cx="9" cy="8" r="3.2" /><path d="M2.8 20c.4-3.6 3-5.6 6.2-5.6s5.8 2 6.2 5.6" /><path d="M16.5 5.2a3 3 0 0 1 0 5.6M18.5 14.6c1.7.7 2.8 2.4 3 4.4" /></>}
      {k === 'joiners' && <><path d="M4 20V9l8-5 8 5v11" /><path d="M9 20v-6h6v6" /><path d="M12 9v2M11 10h2" /></>}
      {k === 'notice' && <><circle cx="12" cy="13" r="8" /><path d="M12 8.5V13l3 2M9 2.8h6" /></>}
      {k === 'exits' && <><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" /><path d="M16 8l4 4-4 4M20 12H9" /></>}
      {k === 'search' && <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>}
      {k === 'bell' && <><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></>}
    </svg>
  );
};
function Bar({ pct, tone = 'sage' }: { pct: number; tone?: 'sage' | 'amber' | 'rose' }) {
  const c = tone === 'amber' ? 'bg-amber-500' : tone === 'rose' ? 'bg-rose-500' : 'bg-emerald-600';
  const t = pct >= 100 ? 'bg-emerald-600' : pct >= 60 ? 'bg-emerald-500' : pct >= 30 ? 'bg-amber-500' : 'bg-rose-400';
  return (
    <div className="flex min-w-[130px] items-center gap-2" title={pct + '% complete'}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200/80"><div className={cx('grow h-full rounded-full transition-all duration-500', tone === 'sage' ? t : c)} style={{ width: Math.max(2, pct) + '%' }} /></div>
      <span className="w-9 text-right text-xs font-semibold tabular-nums">{pct}%</span>
    </div>
  );
}
const Pill = ({ s }: { s: string }) => {
  const good = /^(done|paid|both issued|submitted|verified|active|accepted|offer accepted|ready)/i.test(s);
  const bad = /overdue|rejected|failed|re-upload/i.test(s);
  const mute = /not started|not tracked|exited|n\/a/i.test(s);
  return <span className={cx('inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium', good ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : bad ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200' : mute ? 'bg-stone-100 text-stone-500 ring-1 ring-stone-200' : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200')}>{s}</span>;
};
const Avatar = ({ n, tone }: { n: string; tone: string }) => <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold', tone)}>{n.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</span>;
const Section = ({ title, hint, children, right }: { title: string; hint?: string; children: React.ReactNode; right?: React.ReactNode }) => (
  <section className="rounded-2xl border border-stone-200/80 bg-white/90 p-5 shadow-[0_1px_2px_rgba(60,50,30,.04)]">
    <div className="mb-4 flex items-start justify-between gap-3"><div><h3 className="text-[15px] font-semibold text-stone-800">{title}</h3>{hint && <p className="mt-0.5 text-xs text-stone-500">{hint}</p>}</div>{right}</div>
    {children}
  </section>
);

// ---------- main ----------
export default function CommandCentre({ data, viewer }: { data: CC; viewer: { name: string } }) {
  const { today } = data;
  const [kpi, setKpi] = useState<KpiKey | null>('joiners');
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState('');
  const [period, setPeriod] = useState<Period>('quarter');
  const [cf, setCf] = useState(''), [ct, setCt] = useState('');
  const [calMonth, setCalMonth] = useState(today.slice(0, 7));
  const [calDay, setCalDay] = useState(today);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [hover, setHover] = useState<number | null>(null);
  const [from, to] = rangeOf(period, today, cf, ct);
  const nq = search.trim().toLowerCase();

  const empStatus = (e: Emp) => (e.status === 'Notice Period' ? 'Serving notice' : e.status);
  const okText = (name: string, extra = '') => !nq || (name + ' ' + extra).toLowerCase().includes(nq);
  const okDept = (d: string) => !dept || d === dept;
  const okStatus = (s: string) => !status || s === status;

  const F = useMemo(() => {
    const emps = data.emps.filter((e) => e.status !== 'Exited' && okText(e.name, e.code) && okDept(e.department) && okStatus(empStatus(e)));
    const joiners = data.joiners.filter((j) => okText(j.name) && okDept(j.department) && okStatus(j.status));
    const notice = data.notice.filter((l) => okText(l.name) && okDept(l.department) && okStatus(l.status));
    const exits = data.exits.filter((l) => okText(l.name) && okDept(l.department) && okStatus(l.status) && l.lwd >= from && l.lwd <= to);
    return { emps, joiners, notice, exits };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, nq, dept, status, from, to]);

  const wkEnd = rangeOf('week', today, '', '')[1], moEnd = rangeOf('month', today, '', '')[1];
  const joinWeek = F.joiners.filter((j) => j.doj <= wkEnd).length, joinMonth = F.joiners.filter((j) => j.doj <= moEnd).length;
  const joinedThisMonth = F.emps.filter((e) => e.doj >= rangeOf('month', today, '', '')[0] && e.doj <= today).length;
  const leaving14 = F.notice.filter((l) => l.lwd && l.days <= 14).length;
  const depts = new Set(F.emps.map((e) => e.department)).size;

  // global search across everyone
  const hits = useMemo(() => {
    if (nq.length < 2) return [];
    const r: { name: string; sub: string; href: string }[] = [];
    data.emps.forEach((e) => okText(e.name, e.code) && r.push({ name: e.name, sub: `${e.status === 'Exited' ? 'Exited' : 'Employee'} · ${e.designation}`, href: `/employees/${e.id}` }));
    data.joiners.forEach((j) => okText(j.name) && r.push({ name: j.name, sub: `Upcoming joiner · ${j.designation}`, href: `/onboarding/${j.id}` }));
    data.offers.forEach((o) => okText(o.name) && !data.joiners.some((j) => j.id === o.id) && r.push({ name: o.name, sub: `Candidate · ${o.status}`, href: `/onboarding/${o.id}` }));
    data.notice.forEach((l) => okText(l.name) && r.push({ name: l.name, sub: 'Serving notice', href: `/offboarding/${l.id}` }));
    return r.slice(0, 7);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nq, data]);

  const cards: { k: KpiKey; title: string; value: number; sum: React.ReactNode; tone: string; ring: string; icon: string }[] = [
    { k: 'active', title: 'Active employees', value: F.emps.length, sum: <>{joinedThisMonth} joined this month · {depts} department{depts === 1 ? '' : 's'}</>, tone: 'from-emerald-50 to-white text-emerald-900', ring: 'ring-emerald-500', icon: 'bg-emerald-100 text-emerald-700' },
    { k: 'joiners', title: 'Upcoming joiners', value: F.joiners.length, sum: <>{joinWeek} this week · {joinMonth} this month</>, tone: 'from-sky-50 to-white text-sky-900', ring: 'ring-sky-500', icon: 'bg-sky-100 text-sky-700' },
    { k: 'notice', title: 'Serving notice period', value: F.notice.length, sum: <>{leaving14} leaving in the next 14 days</>, tone: 'from-amber-50 to-white text-amber-900', ring: 'ring-amber-500', icon: 'bg-amber-100 text-amber-700' },
    { k: 'exits', title: 'Exits', value: F.exits.length, sum: <>{PERIOD_LABEL[period].toLowerCase()} · by last working day</>, tone: 'from-rose-50 to-white text-rose-900', ring: 'ring-rose-500', icon: 'bg-rose-100 text-rose-700' },
  ];

  // ----- insights -----
  const deptData = useMemo(() => {
    const m = new Map<string, number>(); data.emps.filter((e) => e.status !== 'Exited' && okText(e.name, e.code)).forEach((e) => m.set(e.department || '—', (m.get(e.department || '—') || 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, nq]);
  const months = useMemo(() => {
    const out: { key: string; label: string; j: number; x: number }[] = [];
    const y = +today.slice(0, 4), m = +today.slice(5, 7) - 1;
    for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(y, m - i, 1)); out.push({ key: d.toISOString().slice(0, 7), label: new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(d), j: 0, x: 0 }); }
    const jd = data.emps.filter((e) => okDept(e.department) && okText(e.name, e.code)).map((e) => e.doj).concat(data.joiners.filter((j) => okDept(j.department) && okText(j.name)).map((j) => j.doj));
    jd.forEach((d) => { const r = out.find((o) => o.key === d.slice(0, 7)); if (r) r.j++; });
    [...data.notice, ...data.exits].filter((l) => okDept(l.department) && okText(l.name)).forEach((l) => { const r = out.find((o) => o.key === l.lwd.slice(0, 7)); if (r) r.x++; });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dept, nq]);
  const maxM = Math.max(1, ...months.map((m) => Math.max(m.j, m.x)));
  const events = useMemo(() => {
    const ev: { d: string; kind: 'join' | 'exit'; name: string; href: string; sub: string }[] = [];
    data.joiners.filter((j) => okDept(j.department) && okText(j.name)).forEach((j) => ev.push({ d: j.doj, kind: 'join', name: j.name, href: `/onboarding/${j.id}`, sub: j.designation }));
    data.notice.filter((l) => okDept(l.department) && okText(l.name) && l.lwd).forEach((l) => ev.push({ d: l.lwd, kind: 'exit', name: l.name, href: `/offboarding/${l.id}`, sub: l.designation }));
    return ev;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dept, nq]);
  const calCells = useMemo(() => {
    const y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7) - 1;
    const first = new Date(Date.UTC(y, m, 1)), lead = (first.getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => ymd(Date.UTC(y, m, i + 1)))] as (string | null)[];
  }, [calMonth]);
  const shiftMonth = (n: number) => { const d = new Date(Date.UTC(+calMonth.slice(0, 4), +calMonth.slice(5, 7) - 1 + n, 1)); setCalMonth(d.toISOString().slice(0, 7)); };

  const ob = { ready: F.joiners.filter((j) => j.readiness >= 100).length, mid: F.joiners.filter((j) => j.readiness >= 50 && j.readiness < 100).length, low: F.joiners.filter((j) => j.readiness < 50).length, avg: F.joiners.length ? Math.round(F.joiners.reduce((s, j) => s + j.readiness, 0) / F.joiners.length) : 0 };
  const off = { done: F.notice.filter((l) => l.pct >= 100).length, mid: F.notice.filter((l) => l.pct >= 50 && l.pct < 100).length, low: F.notice.filter((l) => l.pct < 50).length, avg: F.notice.length ? Math.round(F.notice.reduce((s, l) => s + l.pct, 0) / F.notice.length) : 0 };

  const actions = useMemo(() => data.actions.filter((a) => (!nq || (a.label + a.sub).toLowerCase().includes(nq)) ), [data, nq]);
  const groups = useMemo(() => { const m = new Map<string, Action[]>(); actions.forEach((a) => m.set(a.group, [...(m.get(a.group) || []), a])); return [...m.entries()].sort((a, b) => b[1].filter((x) => x.level === 'overdue').length - a[1].filter((x) => x.level === 'overdue').length || b[1].length - a[1].length); }, [actions]);
  const urgent = actions.filter((a) => a.level === 'overdue').length;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  const statusOptions = ['Active', 'Pre-joining', 'Day 1', 'Serving notice', 'Exited'];
  const anyFilter = !!(search || dept || status || period !== 'quarter');

  return (
    <div className="cc -mx-1 space-y-6 text-stone-800">
      {/* ===== hero + filters ===== */}
      <div className="aurora hero-bg relative !overflow-visible rounded-3xl bg-gradient-to-br from-[#4d0c18] via-[#6b1020] to-[#8c1a2e] p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl opacity-25" aria-hidden><div className="absolute -right-10 -top-16 h-64 w-64 rounded-full bg-[#fdc83f] blur-3xl" /><div className="absolute -bottom-20 left-10 h-56 w-56 rounded-full bg-[#d98f6a] blur-3xl" /></div>
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#e9dcb8]">People Command Centre</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, <span className="marker">{viewer.name.split(' ')[0]}</span></h1>
            <p className="mt-1 text-sm text-[#fbe9df]">{fmt(today)} · {data.emps.filter((e) => e.status !== 'Exited').length} people at Vaaree{urgent > 0 ? <> · <span aria-hidden className="live-dot mr-1.5 inline-block h-2 w-2 rounded-full bg-[#ffd9b8]" /><a href="#attention" className="font-medium text-[#ffd9b8] underline decoration-dotted underline-offset-4">{urgent} item{urgent > 1 ? 's' : ''} need attention today</a></> : ' · all caught up'}</p>
          </div>
          <div className="relative w-full sm:w-80">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"><Icon k="search" /></span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search any employee or candidate…" aria-label="Search employees and candidates" className="!w-full !rounded-xl !border-0 !bg-white/95 !py-3 !pl-11 !pr-3 !text-sm !text-stone-800 shadow-md" />
            {hits.length > 0 && (
              <ul className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-stone-200 bg-white text-stone-800 shadow-xl">
                {hits.map((h, i) => <li key={i}><Link href={h.href} className="hl block px-4 py-2.5"><span className="block text-sm font-medium !text-stone-800">{h.name}</span><span className="block text-xs text-stone-500">{h.sub}</span></Link></li>)}
              </ul>
            )}
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-black/15 p-1 backdrop-blur" role="group" aria-label="Period">
            {(['week', 'month', 'quarter', 'year', 'all'] as Period[]).map((p) => <button key={p} onClick={() => setPeriod(p)} className={cx('rounded-lg px-3 py-1.5 text-xs font-medium transition', period === p ? 'bg-white text-[#4d0c18] shadow' : 'text-[#fbe9df] hover:bg-white/10')}>{p === 'all' ? 'All time' : PERIOD_LABEL[p]}</button>)}
          </div>
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department" className="!w-auto !rounded-xl !border-0 !bg-white/95 !py-2 !text-xs !text-stone-700"><option value="">All departments</option>{data.departments.map((d) => <option key={d} value={d}>{d}</option>)}</select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="!w-auto !rounded-xl !border-0 !bg-white/95 !py-2 !text-xs !text-stone-700"><option value="">Any status</option>{statusOptions.map((s) => <option key={s} value={s}>{s}</option>)}</select>
          <label className="!mb-0 flex items-center gap-1 text-xs text-[#fbe9df]">From<input type="date" value={cf} onChange={(e) => { setCf(e.target.value); setPeriod('custom'); }} className="!w-auto !rounded-lg !border-0 !bg-white/95 !px-2 !py-1.5 !text-xs !text-stone-700" /></label>
          <label className="!mb-0 flex items-center gap-1 text-xs text-[#fbe9df]">To<input type="date" value={ct} onChange={(e) => { setCt(e.target.value); setPeriod('custom'); }} className="!w-auto !rounded-lg !border-0 !bg-white/95 !px-2 !py-1.5 !text-xs !text-stone-700" /></label>
          {anyFilter && <button onClick={() => { setSearch(''); setDept(''); setStatus(''); setPeriod('quarter'); setCf(''); setCt(''); }} className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#ffd9b8] underline decoration-dotted underline-offset-4">Reset</button>}
        </div>
        <p className="relative mt-2 text-[11px] text-[#f3d9cc]">The period applies to exits and to the joining-vs-exit trend. Department, status and search apply everywhere.</p>
        <div className="relative mt-5 hidden md:block"><OfficeScene /></div>
      </div>

      {/* ===== KPI cards ===== */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="tablist" aria-label="Key numbers">
        {cards.map((c, ci) => (
          <button key={c.k} style={{ animationDelay: `${ci * 90}ms` }} role="tab" aria-selected={kpi === c.k} onClick={() => setKpi(kpi === c.k ? null : c.k)}
            className={cx('pop group relative overflow-hidden rounded-2xl border border-stone-200/80 bg-gradient-to-br p-5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus-visible:ring-2', c.tone, kpi === c.k ? `ring-2 ${c.ring} shadow-md` : '')}>
            <div className="flex items-start justify-between">
              <span className={cx('bob arch flex h-11 w-11 items-center justify-center', c.icon)} style={{ animationDelay: `${ci * 300}ms` }}><Icon k={c.k} /></span>
              <span className="text-[11px] font-medium uppercase tracking-wider opacity-60">{kpi === c.k ? 'Hide details ▲' : 'View details ▼'}</span>
            </div>
            <div className="mt-4 text-4xl font-semibold tabular-nums tracking-tight"><CountUp to={c.value} /></div>
            <div className="mt-0.5 text-sm font-medium">{c.title}</div>
            <div className="mt-1 text-xs opacity-70">{c.sum}</div>
          </button>
        ))}
      </div>

      {/* ===== drill-down ===== */}
      {kpi && (
        <section className="animate-[fadeIn_.25s_ease-out] rounded-2xl border border-stone-200/80 bg-white p-4 shadow-sm sm:p-5" aria-live="polite">
          <style>{`@keyframes fadeIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}`}</style>
          {kpi === 'active' && <ActiveTable rows={F.emps} />}
          {kpi === 'joiners' && <JoinerTable rows={F.joiners} />}
          {kpi === 'notice' && <NoticeTable rows={F.notice} />}
          {kpi === 'exits' && <ExitTable rows={F.exits} label={PERIOD_LABEL[period].toLowerCase()} />}
        </section>
      )}

      {/* ===== action centre ===== */}
      <section id="attention" className="scroll-mt-20 rounded-2xl border border-amber-200/70 bg-gradient-to-br from-[#fff8ec] to-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-lg font-semibold text-stone-800">Needs your attention</h2><p className="text-xs text-stone-500">{actions.length === 0 ? 'Nothing waiting on you right now.' : `${actions.length} open action${actions.length > 1 ? 's' : ''}${urgent ? ` · ${urgent} urgent or overdue` : ''}. Click any item to open it.`}</p></div>
          {urgent > 0 && <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">{urgent} urgent</span>}
        </div>
        {groups.length === 0 ? <p className="rounded-xl bg-emerald-50 px-4 py-6 text-center text-sm text-emerald-800">🎉 You’re all caught up.</p> : (
          <div className="grid gap-3 lg:grid-cols-2">
            {groups.map(([g, items]) => {
              const open = openGroups[g] ?? items.length <= 4;
              const hot = items.filter((i) => i.level === 'overdue').length;
              return (
                <div key={g} className="self-start rounded-xl border border-stone-200 bg-white">
                  <button onClick={() => setOpenGroups({ ...openGroups, [g]: !open })} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={open}>
                    <span className="text-lg" aria-hidden>{items[0].icon}</span><span className="flex-1 text-sm font-medium">{g}</span>
                    {hot > 0 && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">{hot} urgent</span>}
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">{items.length}</span><span className="text-xs text-stone-400">{open ? '▲' : '▼'}</span>
                  </button>
                  {open && <ul className="divide-y divide-stone-100 border-t border-stone-100">{items.slice(0, 8).map((a, i) => (
                    <li key={i}><Link href={a.href} className="hl flex items-center gap-3 px-4 py-2.5"><span className={cx('h-2 w-2 shrink-0 rounded-full', a.level === 'overdue' ? 'bg-rose-500' : a.level === 'soon' ? 'bg-amber-400' : 'bg-sky-400')} aria-hidden />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium !text-stone-800">{a.label}</span><span className="block truncate text-xs text-stone-500">{a.sub}</span></span><span className="text-xs text-stone-400">Open →</span></Link></li>
                  ))}{items.length > 8 && <li className="px-4 py-2 text-xs text-stone-400">+ {items.length - 8} more in this group</li>}</ul>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ===== insights ===== */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Headcount by department" hint="Click a bar to filter the whole dashboard" right={dept && <button onClick={() => setDept('')} className="text-xs text-stone-500 underline">Clear</button>}>
          {deptData.length === 0 ? <p className="py-6 text-center text-sm text-stone-400">No employees match.</p> : (
            <ul className="space-y-2.5">{deptData.map(([d, n]) => (
              <li key={d}><button onClick={() => setDept(dept === d ? '' : d)} className={cx('group grid w-full grid-cols-[120px_1fr_28px] items-center gap-3 rounded-lg px-1 py-0.5 text-left text-xs transition hover:bg-stone-50', dept && dept !== d && 'opacity-40')}>
                <span className="truncate font-medium text-stone-700" title={d}>{d}</span>
                <span className="h-3 overflow-hidden rounded-full bg-stone-100"><span className="grow block h-full rounded-full bg-gradient-to-r from-[#fdc83f] to-[#ffd84d] transition-all duration-500" style={{ width: (n / deptData[0][1]) * 100 + '%' }} /></span>
                <span className="text-right font-semibold tabular-nums">{n}</span></button></li>
            ))}</ul>
          )}
        </Section>

        <Section title="Joining vs exits" hint="Last 12 months, by joining date and last working day" right={<div className="flex gap-3 text-xs text-stone-500"><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#fdc83f]" />Joined</span><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#d98f6a]" />Exited</span></div>}>
          <div className="relative" onMouseLeave={() => setHover(null)}>
            <svg viewBox="0 0 480 190" className="w-full" role="img" aria-label={`Joining versus exits for the last 12 months. ${months.reduce((s, m) => s + m.j, 0)} joined and ${months.reduce((s, m) => s + m.x, 0)} exited.`}>
              {[0, 0.5, 1].map((t) => <g key={t}><line x1="26" x2="476" y1={150 - t * 120} y2={150 - t * 120} stroke="#ece7da" /><text x="20" y={154 - t * 120} fontSize="9" textAnchor="end" fill="#9a9382">{Math.round(maxM * t)}</text></g>)}
              {months.map((m, i) => {
                const x = 32 + i * 37.5;
                return (
                  <g key={m.key} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}>
                    <rect x={x - 3} y="10" width="35" height="160" fill={hover === i ? '#f6f2e6' : 'transparent'} rx="6" />
                    <rect className="growY" style={{ animationDelay: `${i * 60}ms` }} x={x} y={150 - (m.j / maxM) * 120} width="13" height={(m.j / maxM) * 120} rx="3" fill="#fdc83f" />
                    <rect className="growY" style={{ animationDelay: `${i * 60 + 120}ms` }} x={x + 15} y={150 - (m.x / maxM) * 120} width="13" height={(m.x / maxM) * 120} rx="3" fill="#d98f6a" />
                    <text x={x + 14} y="168" fontSize="9" textAnchor="middle" fill={m.key === today.slice(0, 7) ? '#4d0c18' : '#9a9382'} fontWeight={m.key === today.slice(0, 7) ? 700 : 400}>{m.label}</text>
                  </g>
                );
              })}
            </svg>
            {hover !== null && <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-lg bg-stone-900 px-3 py-1.5 text-xs text-white shadow-lg">{months[hover].label}: <b>{months[hover].j}</b> joined · <b>{months[hover].x}</b> exited</div>}
          </div>
        </Section>

        <Section title="Joining & exit calendar" hint="Click a day to see who is joining or leaving"
          right={<div className="flex items-center gap-1"><button onClick={() => shiftMonth(-1)} className="rounded-lg border border-stone-200 px-2 py-1 text-xs hover:bg-stone-50" aria-label="Previous month">‹</button><span className="w-28 text-center text-xs font-medium">{new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(utc(calMonth + '-01')))}</span><button onClick={() => shiftMonth(1)} className="rounded-lg border border-stone-200 px-2 py-1 text-xs hover:bg-stone-50" aria-label="Next month">›</button></div>}>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase tracking-wide text-stone-400">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {calCells.map((d, i) => {
              if (!d) return <div key={i} />;
              const ev = events.filter((e) => e.d === d), j = ev.filter((e) => e.kind === 'join').length, x = ev.length - j;
              return (
                <button key={d} onClick={() => setCalDay(d)} className={cx('relative flex aspect-square flex-col items-center justify-center rounded-lg text-xs transition', calDay === d ? 'bg-[#4d0c18] text-white' : d === today ? 'bg-amber-50 font-semibold text-amber-900 ring-1 ring-amber-300' : 'hover:bg-stone-100')} aria-label={`${fmt(d)}: ${j} joining, ${x} leaving`}>
                  {+d.slice(8)}<span className="mt-0.5 flex h-1.5 gap-0.5">{j > 0 && <i className="h-1.5 w-1.5 rounded-full bg-[#6fbf73]" />}{x > 0 && <i className="h-1.5 w-1.5 rounded-full bg-[#e0805a]" />}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 rounded-xl bg-stone-50 p-3">
            <div className="mb-1 text-xs font-semibold text-stone-600">{fmt(calDay)}</div>
            {events.filter((e) => e.d === calDay).length === 0 ? <p className="text-xs text-stone-400">No joinings or exits on this day.</p> : events.filter((e) => e.d === calDay).map((e, i) => (
              <Link key={i} href={e.href} className="flex items-center gap-2 py-1 text-sm"><i className={cx('h-2 w-2 rounded-full', e.kind === 'join' ? 'bg-[#6fbf73]' : 'bg-[#e0805a]')} /><span className="font-medium !text-stone-800">{e.name}</span><span className="text-xs text-stone-500">{e.kind === 'join' ? 'joins' : 'last day'} · {e.sub}</span></Link>
            ))}
          </div>
        </Section>

        <div className="grid gap-4">
          <Section title="Onboarding completion" hint={`${F.joiners.length} upcoming joiner${F.joiners.length === 1 ? '' : 's'} · average readiness`} right={<span className="text-2xl font-semibold tabular-nums text-emerald-700">{ob.avg}%</span>}>
            <Stack parts={[['Ready', ob.ready, 'bg-emerald-500'], ['In progress', ob.mid, 'bg-amber-400'], ['Just started', ob.low, 'bg-rose-400']]} />
          </Section>
          <Section title="Offboarding completion" hint={`${F.notice.length} serving notice · average checklist progress`} right={<span className="text-2xl font-semibold tabular-nums text-amber-700">{off.avg}%</span>}>
            <Stack parts={[['Cleared', off.done, 'bg-emerald-500'], ['In progress', off.mid, 'bg-amber-400'], ['Just started', off.low, 'bg-rose-400']]} />
          </Section>
        </div>
      </div>
      <p className="pb-2 text-center text-[11px] text-stone-400">Background verification is not tracked in this portal yet, so it shows as “Not tracked”.</p>
    </div>
  );
}

function Stack({ parts }: { parts: [string, number, string][] }) {
  const total = parts.reduce((s, p) => s + p[1], 0);
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={parts.map((p) => `${p[0]} ${p[1]}`).join(', ')}>{total > 0 && parts.map(([l, n, c]) => n > 0 && <div key={l} className={cx(c, 'grow transition-all duration-500')} style={{ width: (n / total) * 100 + '%' }} title={`${l}: ${n}`} />)}</div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">{parts.map(([l, n, c]) => <span key={l} className="flex items-center gap-1.5"><i className={cx('h-2.5 w-2.5 rounded-full', c)} />{l} <b className="tabular-nums">{n}</b></span>)}</div>
    </div>
  );
}

// ---------- drill-down tables ----------
const Wrap = ({ title, count, sub, children, empty }: { title: string; count: number; sub: string; children: React.ReactNode; empty: string }) => (
  <div>
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-semibold">{title} <span className="ml-1 rounded-full bg-stone-100 px-2 py-0.5 text-sm font-medium text-stone-600">{count}</span></h2><p className="text-xs text-stone-500">{sub}</p></div>
    {count === 0 ? <p className="rounded-xl bg-stone-50 px-4 py-8 text-center text-sm text-stone-400">{empty}</p> : <div className="overflow-x-auto rounded-xl border border-stone-100"><table className="min-w-[780px]">{children}</table></div>}
  </div>
);
const Name = ({ n, sub, tone }: { n: string; sub?: string; tone: string }) => <div className="flex items-center gap-3"><Avatar n={n} tone={tone} /><div className="min-w-[150px]"><div className="font-medium text-stone-800">{n}</div>{sub && <div className="text-xs text-stone-500">{sub}</div>}</div></div>;
const View = ({ href, label }: { href: string; label: string }) => <Link href={href} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium !text-stone-700 transition hover:bg-stone-50">{label} →</Link>;
const Pend = ({ items }: { items: string[] }) => items.length === 0 ? <span className="text-xs text-emerald-700">Nothing pending</span> : <ul className="space-y-0.5 text-xs text-stone-600">{items.slice(0, 3).map((p, i) => <li key={i} className="flex gap-1.5"><span className="text-amber-500">•</span>{p}</li>)}{items.length > 3 && <li className="text-stone-400">+{items.length - 3} more</li>}</ul>;
const dayChip = (d: number) => d < 0 ? 'text-rose-600' : d <= 3 ? 'text-amber-700' : 'text-stone-500';

function ActiveTable({ rows }: { rows: Emp[] }) {
  return (
    <Wrap title="Active employees" count={rows.length} sub="Everyone currently on the rolls, including those serving notice" empty="No employees match these filters.">
      <thead><tr><th>Employee</th><th>Designation</th><th>Reporting manager</th><th>Joined</th><th>Type</th><th>Status</th><th /></tr></thead>
      <tbody>{rows.map((e) => (
        <tr key={e.id} className="hover:bg-stone-50/70">
          <td><Name n={e.name} sub={e.code || 'ID pending'} tone="bg-emerald-100 text-emerald-700" /></td>
          <td>{e.designation || '—'}<div className="text-xs text-stone-500">{e.department}</div></td>
          <td>{e.manager || '—'}</td><td className="whitespace-nowrap">{fmt(e.doj)}</td><td>{e.type}</td>
          <td><Pill s={e.status === 'Notice Period' ? 'Serving notice' : e.status} /></td>
          <td><View href={`/employees/${e.id}`} label="View profile" /></td>
        </tr>))}</tbody>
    </Wrap>
  );
}
function JoinerTable({ rows }: { rows: Joiner[] }) {
  return (
    <Wrap title="Upcoming joiners" count={rows.length} sub="Accepted offers, nearest joining date first" empty="No upcoming joiners match these filters.">
      <thead><tr><th>Candidate</th><th>Joining</th><th>Offer</th><th>Forms</th><th>Documents</th><th>BGV</th><th>Onboarding progress</th><th>Pending actions</th><th /></tr></thead>
      <tbody>{rows.map((j) => (
        <tr key={j.id} className="hover:bg-stone-50/70">
          <td><Name n={j.name} sub={`${j.designation} · ${j.department}`} tone="bg-sky-100 text-sky-700" /></td>
          <td className="whitespace-nowrap">{fmt(j.doj)}<div className={cx('text-xs font-medium', dayChip(j.days))}>{j.days < 0 ? `${-j.days}d ago` : j.days === 0 ? 'Today' : `in ${j.days} day${j.days > 1 ? 's' : ''}`}</div></td>
          <td><Pill s={j.offer} /></td>
          <td><div className="space-y-1"><div className="flex items-center gap-1.5 text-xs">Onboarding <Pill s={j.formDone ? 'Submitted' : 'Pending'} /></div><div className="flex items-center gap-1.5 text-xs">PF details <Pill s={j.pfDone ? 'Submitted' : 'Pending'} /></div></div></td>
          <td className="text-xs"><div><b>{j.docsDone}</b>/{j.docsTotal} submitted</div>{j.docsToVerify > 0 && <div className="text-amber-700">{j.docsToVerify} to verify</div>}{j.docsRejected > 0 && <div className="text-rose-600">{j.docsRejected} re-upload</div>}</td>
          <td><Pill s={j.bgv} /></td>
          <td><Bar pct={j.readiness} /><div className="mt-1 text-[11px] text-stone-500">Checklist {j.checklistDone}/{j.checklistTotal} · {j.readiness >= 100 ? 'Ready for Day 1' : j.readiness >= 60 ? 'Almost ready' : 'Needs work'}</div></td>
          <td><Pend items={j.pending} /></td>
          <td><View href={`/onboarding/${j.id}`} label="View profile" /></td>
        </tr>))}</tbody>
    </Wrap>
  );
}
function NoticeTable({ rows }: { rows: Leaver[] }) {
  return (
    <Wrap title="Serving notice period" count={rows.length} sub="Closest last working day first" empty="Nobody is serving notice for these filters.">
      <thead><tr><th>Employee</th><th>Resigned</th><th>Last working day</th><th>Handover</th><th>Assets</th><th>Clearance</th><th>Offboarding progress</th><th>Pending actions</th><th /></tr></thead>
      <tbody>{rows.map((l) => (
        <tr key={l.id} className="hover:bg-stone-50/70">
          <td><Name n={l.name} sub={`${l.designation} · ${l.department}`} tone="bg-amber-100 text-amber-700" /></td>
          <td className="whitespace-nowrap">{fmt(l.resignation)}</td>
          <td className="whitespace-nowrap">{l.lwd ? fmt(l.lwd) : <span className="text-stone-400">Awaiting approval</span>}{l.lwd && <div className={cx('text-xs font-medium', dayChip(l.days))}>{l.days < 0 ? `${-l.days} days overdue` : l.days === 0 ? 'Today' : `${l.days} day${l.days > 1 ? 's' : ''} left`}</div>}</td>
          <td><Pill s={l.kt} /></td><td><Pill s={l.assets} /></td><td><Pill s={l.clearance} /></td>
          <td><Bar pct={l.pct} tone="amber" /><div className="mt-1 text-[11px] text-stone-500">{l.done}/{l.total} steps · {l.stage}</div></td>
          <td><Pend items={l.pending} /></td>
          <td><View href={`/offboarding/${l.id}`} label="View record" /></td>
        </tr>))}</tbody>
    </Wrap>
  );
}
function ExitTable({ rows, label }: { rows: Leaver[]; label: string }) {
  return (
    <Wrap title="Exits" count={rows.length} sub={`Last working day ${label}`} empty="No exits in this period. Try a wider period above.">
      <thead><tr><th>Employee</th><th>Last working day</th><th>Exit interview</th><th>Assets</th><th>FNF settlement</th><th>Letters</th><th>Offboarding</th><th /></tr></thead>
      <tbody>{rows.map((l) => (
        <tr key={l.id} className="hover:bg-stone-50/70">
          <td><Name n={l.name} sub={`${l.designation} · ${l.department}`} tone="bg-rose-100 text-rose-700" /></td>
          <td className="whitespace-nowrap">{fmt(l.lwd)}</td>
          <td><Pill s={l.interview} /></td><td><Pill s={l.assets} /></td><td><Pill s={l.fnf} /></td><td><Pill s={l.letters} /></td>
          <td><Bar pct={l.pct} /></td>
          <td><View href={`/offboarding/${l.id}`} label="View record" /></td>
        </tr>))}</tbody>
    </Wrap>
  );
}
