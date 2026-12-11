import Link from 'next/link';
import { q } from '@/lib/db';
import { canUpdateTask } from '@/lib/tasks';
import { taskAction } from '../actions';
import { todayIST, ymdOf, daysBetween, fmtDate, cls } from '@/lib/util';

type Item = { key: string; label: string; team: string; done: boolean; na?: boolean; auto?: boolean; note?: string; task?: any; can?: boolean; late?: boolean; href?: string };
type Phase = { key: string; no: number; title: string; when: string; locked?: string; items: Item[] };

const TEAM: Record<string, { name: string; chip: string }> = {
  HR: { name: 'HR', chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  IT: { name: 'IT', chip: 'bg-sky-50 text-sky-800 ring-sky-200' },
  Payroll: { name: 'Payroll', chip: 'bg-violet-50 text-violet-800 ring-violet-200' },
  Manager: { name: 'Manager', chip: 'bg-amber-50 text-amber-800 ring-amber-200' },
  Candidate: { name: 'Candidate', chip: 'bg-stone-100 text-stone-700 ring-stone-200' },
};
const rel = (d: any) => {
  if (!d) return '';
  const n = daysBetween(todayIST(), ymdOf(d));
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`;
};
const clock = (d: any) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d));
const who = (e: string | null) => (e ? e.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '');

function Tick({ it, back }: { it: Item; back: string }) {
  const box = (c: string, ch: string) => <span className={cls('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold transition', c)} aria-hidden>{ch}</span>;
  if (it.na) return box('border-stone-200 bg-stone-100 text-stone-400', '–');
  if (!it.task || !it.can) return box(it.done ? 'border-emerald-500 bg-emerald-500 text-white' : it.late ? 'border-rose-400 bg-rose-50 text-rose-500' : 'border-stone-300 bg-white text-transparent', it.done ? '✓' : it.late ? '!' : '·');
  const emailTask = ['d1_email', 'official_email_prep', 'd1_buddy'].includes(it.task.task_key);
  return (
    <form action={taskAction} className="flex items-center gap-2">
      <input type="hidden" name="id" value={it.task.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="status" value={it.done ? 'Pending' : 'Completed'} />
      {emailTask && !it.done && <input name="remarks" placeholder={it.task.task_key === 'd1_buddy' ? "Buddy's name" : 'Official email ID'} aria-label="Details" className="!w-44 !py-1 text-xs" />}
      <button type="submit" title={it.done ? 'Click to mark as not done' : 'Click to tick as done'} aria-label={(it.done ? 'Untick ' : 'Tick ') + it.label}
        className={cls('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold transition hover:scale-110', it.done ? 'border-emerald-500 bg-emerald-500 text-white' : it.late ? 'border-rose-400 bg-rose-50 text-transparent hover:border-emerald-500 hover:text-emerald-500' : 'border-stone-300 bg-white text-transparent hover:border-emerald-500 hover:text-emerald-500')}>✓</button>
    </form>
  );
}

export async function Journey({ c, id, user }: { c: any; id: number; user: any; sensitive?: boolean }) {
  const tasks = await q("SELECT * FROM tasks WHERE ref_type='candidate' AND ref_id=$1 ORDER BY id", [id]);
  const mails = await q("SELECT template_key,status,created_at FROM email_log WHERE ref_type='candidate' AND ref_id=$1 ORDER BY id", [id]);
  const forms = await q('SELECT submitted_at FROM form_responses WHERE candidate_id=$1', [id]);
  const pfs = await q('SELECT submitted_at FROM pf_details WHERE candidate_id=$1', [id]);
  const docs = await q("SELECT status FROM candidate_documents WHERE candidate_id=$1 AND doc_type<>'offer_letter'", [id]);
  const can = new Map<number, boolean>();
  for (const t of tasks) can.set(t.id, await canUpdateTask(user, t));
  const doj = ymdOf(c.date_of_joining), today = todayIST(), toGo = daysBetween(today, doj);
  const sent = (k: string) => mails.find((m: any) => m.template_key === k && ['Sent', 'Sandbox'].includes(m.status));
  const welcome = sent('welcome_email'), day1mail = sent('day1_form');
  const fromTask = (t: any, labelOverride?: string): Item => {
    const done = t.status === 'Completed', na = t.status === 'Not Applicable';
    const late = !done && !na && t.due_at && new Date(t.due_at) < new Date();
    const bits: string[] = [];
    if (done) bits.push(`Done ${rel(t.completed_at)} at ${clock(t.completed_at)}${t.completed_by ? ' by ' + who(t.completed_by) : ''}`);
    else if (na) bits.push('Not needed');
    else if (t.due_at) bits.push(`${late ? 'Overdue, was due' : 'Due'} ${rel(t.due_at)}`);
    if (done && t.remarks) bits.push(t.remarks);
    return { key: t.task_key, label: labelOverride || t.title, team: t.team, done, na, late: !!late, note: bits.join(' · '), task: t, can: can.get(t.id) };
  };
  const docsDone = docs.filter((d: any) => ['Uploaded', 'Approved'].includes(d.status)).length;
  const it = tasks.filter((t: any) => t.stage === 'it_prep'), d1 = tasks.filter((t: any) => t.stage === 'day1');
  const teamOrder = ['HR', 'IT', 'Payroll', 'Manager'];
  const phases: Phase[] = [
    { key: 'offer', no: 1, title: 'Offer', when: fmtDate(c.offer_released_at), items: [
      { key: 'off1', label: 'Offer sent', team: 'HR', done: true, auto: true, note: `${rel(c.offer_released_at)} · ${fmtDate(c.offer_released_at)}` },
    ] },
    { key: 'pre', no: 2, title: 'Pre-joining', when: toGo > 0 ? `until ${fmtDate(doj)}` : 'before joining', items: [
      { key: 'pre1', label: 'Onboarding form and PF details submitted', team: 'Candidate', done: !!forms[0]?.submitted_at && !!pfs[0]?.submitted_at, auto: true, note: `Onboarding form ${forms[0]?.submitted_at ? 'submitted' : 'pending'} · PF form ${pfs[0]?.submitted_at ? 'submitted' : 'pending'}`, href: `/onboarding/${id}?tab=forms` },
      { key: 'pre2', label: 'Documents submitted and verified', team: 'HR', done: docs.length > 0 && docsDone === docs.length, auto: true, note: `${docsDone}/${docs.length} documents in`, href: `/onboarding/${id}?tab=documents` },
      { key: 'pre3', label: 'Welcome email sent', team: 'HR', done: !!welcome, auto: true, note: welcome ? `${welcome.status === 'Sandbox' ? 'Logged in sandbox (not really sent)' : 'Sent'} ${rel(welcome.created_at)} at ${clock(welcome.created_at)}` : 'Goes out automatically 24 hours before joining' },
      ...teamOrder.flatMap((tm) => it.filter((t: any) => t.team === tm).map((t: any) => fromTask(t))),
    ] },
    { key: 'day1', no: 3, title: 'Day 1', when: `${fmtDate(doj)} · ${toGo === 0 ? 'today' : rel(doj)}`, locked: d1.length === 0 ? `Opens on the joining date, ${fmtDate(doj)}` : undefined, items: [
      ...teamOrder.flatMap((tm) => d1.filter((t: any) => t.team === tm).map((t: any) => {
        const it0 = fromTask(t);
        if (t.task_key === 'd1_form') it0.note = [day1mail ? `Form link sent ${rel(day1mail.created_at)} at ${clock(day1mail.created_at)}` : '', t.status === 'Completed' ? it0.note : 'Waiting for the employee to fill it in'].filter(Boolean).join(' · ');
        return it0;
      })),
    ] },
  ];
  const all = phases.flatMap((p) => p.items).filter((i) => !i.na);
  const doneN = all.filter((i) => i.done).length;
  const pct = all.length ? Math.round((doneN / all.length) * 100) : 0;
  const stat = (p: Phase) => { const l = p.items.filter((i) => !i.na); const d = l.filter((i) => i.done).length; return { d, n: l.length, state: l.length === 0 ? 'wait' : d === l.length ? 'done' : d === 0 ? 'todo' : 'doing' }; };
  const back = `/onboarding/${id}`;
  const tk = (k: string) => tasks.find((t: any) => t.task_key === k);
  const st = (k: string, yes: string, no: string) => { const t = tk(k); return t?.status === 'Completed' ? { ok: true, v: yes } : t?.due_at && new Date(t.due_at) < new Date() ? { ok: false, late: true, v: 'Overdue' } : { ok: false, v: no }; };
  const buddy = tk('d1_buddy');
  const cards: { icon: string; label: string; ok: boolean; late?: boolean; v: string; sub?: string }[] = [
    { icon: '🤝', label: 'Buddy', ok: !!c.buddy_name || (buddy?.status === 'Completed' && !!buddy?.remarks), v: c.buddy_name || (buddy?.remarks && buddy.status === 'Completed' ? buddy.remarks : 'Not assigned yet'), sub: c.buddy_name ? (c.buddy_email || c.buddy_phone || 'Assigned') : buddy?.status === 'Completed' ? 'Assigned' : undefined },
    { icon: '✉️', label: 'Welcome mail', ok: !!welcome, v: welcome ? 'Sent' : 'In queue', sub: welcome ? `${rel(welcome.created_at)} at ${clock(welcome.created_at)}` : undefined },
    { icon: '📝', label: 'HR details', ...st('d1_form', 'Received', 'In queue') },
    { icon: '📧', label: 'Email ID', ...st('d1_email', 'Created', 'In queue'), sub: tk('d1_email')?.status === 'Completed' ? tk('d1_email')?.remarks : undefined },
    { icon: '💻', label: 'Laptop', ...st('d1_laptop', 'Given', 'Not given yet') },
    { icon: '🧑‍💼', label: 'PeopleHum', ...st('d1_peoplehum', 'Account made', 'Not made yet') },
    { icon: '🪪', label: 'Access card', ...st('d1_card', 'Given', 'Not given yet') },
  ];
  const glance = (
    <div className="mb-6">
      <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-stone-500">At a glance</div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{cards.map((x) => (
        <li key={x.label} style={{ animationDelay: `${cards.indexOf(x) * 70}ms` }} className={cls('pop rounded-xl border p-3', x.ok ? 'border-emerald-200 bg-emerald-50' : x.late ? 'border-rose-200 bg-rose-50' : 'border-stone-200 bg-stone-50')}>
          <div className="flex items-center justify-between text-xs text-stone-500"><span>{x.icon} {x.label}</span><span className={cls('text-base font-bold', x.ok ? 'text-emerald-600' : x.late ? 'text-rose-500' : 'text-stone-300')}>{x.ok ? '✓' : x.late ? '!' : '○'}</span></div>
          <div className={cls('mt-1 text-sm font-semibold', x.ok ? 'text-emerald-900' : x.late ? 'text-rose-800' : 'text-stone-600')}>{x.v}</div>
          {x.sub && <div className="text-[11px] text-stone-500">{x.sub}</div>}
        </li>))}
      </ul>
    </div>
  );
  const heading = c.stage === 'Completed' ? 'Onboarding complete' : toGo === 0 ? 'Joining today' : toGo === -1 ? 'Joined yesterday' : toGo < 0 ? `Joined ${-toGo} days ago` : toGo === 1 ? 'Joining tomorrow' : `Joining in ${toGo} days`;

  return (
    <div className="mb-5 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="aurora hero-bg bg-gradient-to-r from-[#4d0c18] to-[#6b1020] px-5 py-4 text-white"><span aria-hidden className="blob blob1" /><span aria-hidden className="blob blob2" />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><div className="text-xs uppercase tracking-widest text-[#e3ddc0]">Onboarding checklist</div><div className="text-xl font-semibold">{c.name} · {heading}</div></div>
          <div className="w-52"><div className="mb-1 flex justify-between text-xs"><span>{doneN} of {all.length} ticked</span><b>{pct}%</b></div><div className="h-2 rounded-full bg-white/25"><div className="grow shimmer h-full rounded-full bg-[#ffe3a8] transition-all" style={{ width: Math.max(3, pct) + '%' }} /></div></div>
        </div>
        <ol className="mt-4 flex items-center gap-1 text-[11px] sm:text-xs" aria-label="Flow">
          {phases.map((p, i) => { const s = stat(p); return (
            <li key={p.key} className="flex flex-1 items-center gap-1"><span className={cls('flex min-w-0 flex-1 items-center gap-1.5 rounded-full px-2.5 py-1', s.state === 'done' ? 'bg-emerald-400/90 text-emerald-950' : s.state === 'doing' ? 'bg-[#ffe3a8] text-amber-950' : 'bg-white/15 text-white/90')}><b>{s.state === 'done' ? '✓' : p.no}</b><span className="truncate">{p.title}</span></span>{i < phases.length - 1 && <span aria-hidden className="text-white/60">→</span>}</li>
          ); })}
          <li className="flex items-center gap-1"><span aria-hidden className="text-white/60">→</span><span className={cls('rounded-full px-2.5 py-1', c.stage === 'Completed' ? 'bg-emerald-400/90 text-emerald-950' : 'bg-white/15')}>Complete</span></li>
        </ol>
      </div>

      <div className="p-5">
        {glance}
        <ol className="relative space-y-6">
          {phases.map((p, pi) => {
            const s = stat(p);
            return (
              <li key={p.key} className="relative pl-12">
                {pi < phases.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%+8px)] w-0.5 bg-stone-200" aria-hidden />}
                <span className={cls('absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ring-4 ring-white', s.state === 'done' ? 'bg-emerald-500 text-white' : s.state === 'doing' ? 'bg-amber-400 text-amber-950' : 'bg-stone-200 text-stone-600')}>{s.state === 'done' ? '✓' : p.no}</span>
                <div className="mb-2 flex flex-wrap items-baseline gap-x-3"><h3 className="text-base font-semibold">{p.title}</h3><span className="text-xs text-stone-500">{p.when}</span><span className={cls('rounded-full px-2 py-0.5 text-[11px] font-medium', s.state === 'done' ? 'bg-emerald-100 text-emerald-800' : s.state === 'doing' ? 'bg-amber-100 text-amber-800' : 'bg-stone-100 text-stone-500')}>{p.locked ? 'Not opened yet' : s.state === 'done' ? 'All done' : `${s.d}/${s.n} done`}</span></div>
                {p.locked ? <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-500">{p.locked}: HR details form, employee ID, official email, laptop, access card, PeopleHum account, buddy.</p> : (
                  <ul className="space-y-1">
                    {p.items.map((i) => (
                      <li key={i.key + (i.task?.id || '')} className={cls('flex items-start gap-3 rounded-lg border px-3 py-2', i.done ? 'border-emerald-100 bg-emerald-50/40' : i.late ? 'border-rose-200 bg-rose-50/50' : 'border-stone-100 bg-white')}>
                        <div className="pt-0.5"><Tick it={i} back={back} /></div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2"><span className={cls('text-sm font-medium', i.done && 'text-stone-500')}>{i.href ? <Link href={i.href} className="underline decoration-dotted underline-offset-2">{i.label}</Link> : i.label}</span>
                            <span className={cls('rounded-full px-2 py-0.5 text-[11px] font-medium ring-1', TEAM[i.team]?.chip || TEAM.Candidate.chip)}>{TEAM[i.team]?.name || i.team}</span>
                            <span className={cls('text-[11px] font-semibold', i.done ? 'text-emerald-700' : i.na ? 'text-stone-400' : i.late ? 'text-rose-600' : 'text-amber-700')}>{i.done ? 'Done' : i.na ? 'Not needed' : i.late ? 'Overdue' : 'Pending'}</span></div>
                          {i.note && <div className="mt-0.5 text-xs text-stone-500">{i.note}</div>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
          <li className="relative pl-12">
            <span className={cls('absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ring-4 ring-white', c.stage === 'Completed' ? 'bg-emerald-500 text-white' : 'bg-stone-200 text-stone-600')}>{c.stage === 'Completed' ? '✓' : '4'}</span>
            <div className="flex items-baseline gap-3"><h3 className="text-base font-semibold">Onboarding complete</h3><span className="text-xs text-stone-500">{c.stage === 'Completed' ? 'All mandatory items ticked' : 'Marked automatically when every item above is ticked'}</span></div>
          </li>
        </ol>
        <p className="mt-4 text-xs text-stone-400">Tick a box when the step is done. Click a ticked box again to undo it. Each department ticks its own items{user.role === 'hr_admin' ? '; HR can tick any of them' : ''}. Grey items with no box tick themselves from the candidate’s forms and emails.</p>
      </div>
    </div>
  );
}
