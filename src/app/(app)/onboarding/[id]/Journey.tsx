import Link from 'next/link';
import { q } from '@/lib/db';
import { canUpdateTask } from '@/lib/tasks';
import { TaskForm } from '@/components/TaskForm';
import { todayIST, ymdOf, daysBetween, fmtDate, cls } from '@/lib/util';

const TEAM_STYLE: Record<string, { name: string; chip: string; dot: string }> = {
  HR: { name: 'HR', chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-500' },
  IT: { name: 'IT', chip: 'bg-sky-50 text-sky-800 ring-sky-200', dot: 'bg-sky-500' },
  Payroll: { name: 'Payroll', chip: 'bg-violet-50 text-violet-800 ring-violet-200', dot: 'bg-violet-500' },
  Manager: { name: 'Reporting manager', chip: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
};
const rel = (d: string | Date | null | undefined) => {
  if (!d) return '';
  const n = daysBetween(todayIST(), ymdOf(d));
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`;
};
const time = (d: any) => (d ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d)) : '');

type State = 'done' | 'overdue' | 'doing' | 'todo' | 'na';
const stateOf = (t: any): State => (t.status === 'Completed' ? 'done' : t.status === 'Not Applicable' ? 'na' : t.due_at && new Date(t.due_at) < new Date() ? 'overdue' : t.status === 'In Progress' ? 'doing' : 'todo');
const STATE_UI: Record<State, { label: string; cls: string; icon: string }> = {
  done: { label: 'Done', cls: 'bg-emerald-100 text-emerald-800', icon: '✓' },
  overdue: { label: 'Overdue', cls: 'bg-rose-100 text-rose-800', icon: '!' },
  doing: { label: 'In progress', cls: 'bg-sky-100 text-sky-800', icon: '…' },
  todo: { label: 'To do', cls: 'bg-amber-100 text-amber-800', icon: '○' },
  na: { label: 'Not needed', cls: 'bg-stone-100 text-stone-500', icon: '–' },
};

function Upd({ t, back }: { t: any; back: string }) {
  return <details className="text-xs"><summary className="inline-block cursor-pointer rounded-md border border-stone-200 px-2 py-0.5 font-medium text-stone-600 hover:bg-stone-50">Update status</summary><div className="mt-1.5"><TaskForm t={t} back={back} canEdit /></div></details>;
}
function Step({ state, title, sub, children }: { state: State; title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  const u = STATE_UI[state];
  return (
    <li className="flex gap-3 py-2.5">
      <span className={cls('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', u.cls)} aria-hidden>{u.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2"><span className={cls('text-sm font-medium', state === 'done' && 'text-stone-500 line-through decoration-stone-300')}>{title}</span><span className={cls('rounded-full px-2 py-0.5 text-[11px] font-medium', u.cls)}>{u.label}</span></div>
        {sub && <div className="mt-0.5 text-xs text-stone-500">{sub}</div>}
        {children && <div className="mt-1.5">{children}</div>}
      </div>
    </li>
  );
}

export async function Journey({ c, id, user, sensitive }: { c: any; id: number; user: any; sensitive: boolean }) {
  const tasks = await q("SELECT * FROM tasks WHERE ref_type='candidate' AND ref_id=$1 ORDER BY id", [id]);
  const mails = await q("SELECT template_key,status,created_at FROM email_log WHERE ref_type='candidate' AND ref_id=$1 ORDER BY id", [id]);
  const can = new Map<number, boolean>();
  for (const t of tasks) can.set(t.id, await canUpdateTask(user, t));
  const doj = ymdOf(c.date_of_joining), today = todayIST(), daysToJoin = daysBetween(today, doj);
  const mail = (k: string) => mails.find((m: any) => m.template_key === k && ['Sent', 'Sandbox'].includes(m.status)) || mails.find((m: any) => m.template_key === k);
  const welcome = mail('welcome_email'), day1form = mail('day1_form');
  const sentText = (m: any) => (m ? (['Sent', 'Sandbox'].includes(m.status) ? `${m.status === 'Sandbox' ? 'Logged (sandbox, not really sent)' : 'Sent'} ${rel(m.created_at)} at ${time(m.created_at)}` : `Email ${m.status.toLowerCase()}`) : null);
  const stageTasks = (s: string) => tasks.filter((t: any) => t.stage === s);
  const it = stageTasks('it_prep'), d1 = stageTasks('day1');
  const inDay1 = tasks.length > 0 && (d1.length > 0 || c.stage === 'Day 1');
  const heading = c.stage === 'Completed' ? `Onboarding complete 🎉` : daysToJoin === 0 ? 'Joining today 🎉' : daysToJoin === -1 ? 'Joined yesterday' : daysToJoin < 0 ? `Joined ${-daysToJoin} days ago` : daysToJoin === 1 ? 'Joining tomorrow' : `Joining in ${daysToJoin} days`;
  const live = tasks.filter((t: any) => t.status !== 'Not Applicable');
  const pct = live.length ? Math.round((live.filter((t: any) => t.status === 'Completed').length / live.length) * 100) : 0;
  const teams = ['HR', 'IT', 'Payroll', 'Manager'].filter((tm) => d1.some((t: any) => t.team === tm));
  const buddy = d1.filter((t: any) => t.task_key.startsWith('d1_buddy'));
  const back = `/onboarding/${id}`;
  const taskRow = (t: any) => {
    const st = stateOf(t);
    const bits: string[] = [];
    if (t.status === 'Completed') bits.push(`Done ${rel(t.completed_at)}${t.completed_by ? ' by ' + t.completed_by : ''}`);
    else if (t.due_at) bits.push(`Due ${rel(t.due_at)} (${fmtDate(t.due_at)})`);
    if (t.remarks && t.status === 'Completed') bits.push(t.remarks);
    return <Step key={t.id} state={st} title={t.title} sub={bits.join(' · ') || undefined}>{can.get(t.id) && t.status !== 'Completed' && <Upd t={t} back={back} />}</Step>;
  };

  return (
    <div className="mb-5 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#3b4a35] to-[#5d7352] px-5 py-4 text-white">
        <div><div className="text-xs uppercase tracking-widest text-[#e3ddc0]">Onboarding journey</div><div className="text-xl font-semibold">{c.name} · {heading}</div><div className="text-xs text-[#dfe6d8]">Joining date {fmtDate(doj)} · who needs to do what, department by department</div></div>
        {tasks.length > 0 && <div className="w-48"><div className="mb-1 flex justify-between text-xs"><span>Checklist</span><b>{pct}%</b></div><div className="h-2 rounded-full bg-white/25"><div className="h-full rounded-full bg-[#ffe3a8]" style={{ width: Math.max(3, pct) + '%' }} /></div></div>}
      </div>

      <div className="grid gap-px bg-stone-100 lg:grid-cols-3">
        {/* Before joining */}
        <section className="bg-white p-5">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-stone-400">1 · Before joining</h3>
          <ul className="divide-y divide-stone-100">
            <Step state={c.accepted_at ? 'done' : 'todo'} title="Offer accepted" sub={c.accepted_at ? `${rel(c.accepted_at)} · ${fmtDate(c.accepted_at)}` : 'Waiting for the candidate'} />
            <Step state={welcome && ['Sent', 'Sandbox'].includes(welcome.status) ? 'done' : daysToJoin <= 1 && c.accepted_at ? 'overdue' : 'todo'} title="Welcome email" sub={sentText(welcome) || 'Goes out automatically 24 hours before joining'}><span className={cls('inline-block rounded-full px-2 py-0.5 text-[11px] ring-1', TEAM_STYLE.HR.chip)}>HR</span></Step>
            {it.length > 0 ? it.map(taskRow) : <Step state="todo" title="IT preparation" sub="Appears 7 days before joining" />}
          </ul>
        </section>

        {/* Day 1 */}
        <section className="bg-white p-5 lg:col-span-2">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-stone-400">2 · Day 1{daysToJoin === 0 ? ' · today' : ''}</h3>
          {!inDay1 ? <p className="rounded-xl bg-stone-50 p-4 text-sm text-stone-500">The Day 1 checklist opens on the joining date ({fmtDate(doj)}): HR details form, laptop handover, access card, PeopleHum account and buddy.</p> : (
            <div className="grid gap-4 md:grid-cols-2">
              {teams.map((tm) => (
                <div key={tm} className="rounded-xl border border-stone-200 p-3">
                  <div className="mb-1 flex items-center gap-2"><i className={cls('h-2.5 w-2.5 rounded-full', TEAM_STYLE[tm].dot)} /><span className="text-sm font-semibold">{TEAM_STYLE[tm].name}</span><span className="text-xs text-stone-400">{d1.filter((t: any) => t.team === tm && t.status === 'Completed').length}/{d1.filter((t: any) => t.team === tm).length} done</span></div>
                  <ul className="divide-y divide-stone-100">
                    {d1.filter((t: any) => t.team === tm).map((t: any) => t.task_key === 'd1_form' && day1form ? <Step key={t.id} state={stateOf(t)} title={t.title} sub={`Form link ${sentText(day1form)?.toLowerCase()}${t.status === 'Completed' ? ' · submitted' : ' · waiting for the employee'}`}>{can.get(t.id) && t.status !== 'Completed' && <Upd t={t} back={back} />}</Step> : taskRow(t))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {buddy.length > 0 && (
            <div className="mt-4 rounded-xl bg-[#fbf6e6] p-3 ring-1 ring-[#ecdfb4]">
              <div className="text-sm font-semibold">🤝 Buddy programme</div>
              <p className="text-xs text-stone-600">{buddy.every((t: any) => t.status === 'Completed') ? 'Complete: a buddy is assigned and has checked in.' : 'Assign a buddy on day 1, then the manager confirms the welcome check-in.'}</p>
            </div>
          )}
          {tasks.length > 0 && <p className="mt-3 text-right text-xs"><Link href={`/onboarding/${id}?tab=checklist`} className="underline">Open the full checklist →</Link></p>}
        </section>
      </div>
    </div>
  );
}
