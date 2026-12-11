import { Logo } from './ui';
import { Spotlight } from './Spotlight';
import { WelcomeScene } from './Scenes';
export function PublicShell({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-ivory-100 to-ivory-50">
      <header className="border-b border-sage-100 bg-white/70 px-4 py-3 backdrop-blur"><div className="mx-auto flex max-w-3xl items-center justify-between"><Logo /><span className="chip tone-blue">🔒 Secure personal link</span></div></header>
      <main className="mx-auto max-w-3xl space-y-4 p-4 py-6">{title && <h1 className="text-2xl">{title}</h1>}{children}</main>
      <footer className="pb-8 text-center text-xs text-sage-400">Vaaree PeopleOps · Your data is encrypted and visible only to authorised People/Payroll team members.</footer>
    </div>
  );
}
export function InvalidLink({ msg }: { msg: string }) {
  return <PublicShell><div className="card text-center"><h1>Link unavailable</h1><p className="mt-2 text-sage-600">{msg}</p></div></PublicShell>;
}

export function WelcomeHero({ c, dueIn, pct, mapUrl }: { c: any; dueIn?: number; pct?: number; mapUrl?: string }) {
  const first = String(c.name).split(' ')[0];
  const when = dueIn == null ? '' : dueIn > 1 ? `${dueIn} days to go` : dueIn === 1 ? 'See you tomorrow!' : dueIn === 0 ? 'Today is the day!' : 'Welcome aboard';
  const date = c.date_of_joining ? new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(String(c.date_of_joining).slice(0, 10) + 'T00:00:00Z')) : '';
  return (
    <Spotlight className="hero-bg rounded-3xl bg-gradient-to-br from-[#4d0c18] via-[#6b1020] to-[#85695d] p-6 text-white shadow-md sm:p-8">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: 22 }).map((_, i) => <span key={i} className="confetti" style={{ left: `${(i * 4.7 + 3) % 100}%`, animationDelay: `${(i % 7) * 0.18}s`, background: ['#ffe3a8', '#f7b7a3', '#b9e0c0', '#ffffff', '#9ec5e8'][i % 5] }} />)}</div>
      <div className="floaty relative text-5xl" aria-hidden>🎉</div>
      <h1 className="relative mt-2 text-3xl font-semibold leading-tight sm:text-4xl">Welcome to Vaaree, <span className="shine-text">{first}</span>! <span className="wave" aria-hidden>👋</span></h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[#fff4ec]">We are so happy you are joining us{c.designation ? ` as ${c.designation}` : ''}{c.department ? ` in ${c.department}` : ''}. This page helps you get everything ready, so that your first day feels easy and warm.</p>
      <div className="relative mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div style={{ animationDelay: '250ms' }} className="pop rounded-2xl bg-white/15 p-3 backdrop-blur-sm"><div className="text-[11px] uppercase tracking-widest text-[#e3ddc0]">Your first day</div><div className="mt-0.5 text-sm font-semibold">{date}</div>{when && <div className="text-xs text-[#ffe3a8]">{when}</div>}</div>
        <div style={{ animationDelay: '390ms' }} className="pop rounded-2xl bg-white/15 p-3 backdrop-blur-sm"><div className="text-[11px] uppercase tracking-widest text-[#e3ddc0]">Where and when</div><div className="mt-0.5 text-sm font-semibold">{c.reporting_time || '10:00 AM'}</div><div className="text-xs text-[#fff4ec]">{c.office_location || 'Vaaree office'}</div>{mapUrl && <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex !text-[#181310] items-center gap-1 rounded-full bg-[#fdc83f] px-3 py-1 text-xs font-semibold text-[#181310] transition hover:scale-105 hover:shadow-md">📍 Open in Maps</a>}</div>
        <div style={{ animationDelay: '530ms' }} className="pop rounded-2xl bg-white/15 p-3 backdrop-blur-sm"><div className="text-[11px] uppercase tracking-widest text-[#e3ddc0]">You will be meeting</div><div className="mt-0.5 text-sm font-semibold">{c.reporting_manager || 'Your manager'}</div><div className="text-xs text-[#fff4ec]">Your reporting manager</div></div><div style={{ animationDelay: '670ms' }} className="pop rounded-2xl bg-white/15 p-3 backdrop-blur-sm"><div className="text-[11px] uppercase tracking-widest text-[#e3ddc0]">Your buddy</div>{c.buddy_name ? <><div className="mt-0.5 text-sm font-semibold">{c.buddy_name}</div><div className="mt-1 space-y-0.5 text-xs text-[#fff4ec]">{c.buddy_phone && <div>📞 <a href={`tel:${String(c.buddy_phone).replace(/[^+\d]/g, '')}`} className="!text-white underline underline-offset-2">{c.buddy_phone}</a></div>}{c.buddy_email && <div className="break-all">✉️ <a href={`mailto:${c.buddy_email}`} className="!text-white underline underline-offset-2">{c.buddy_email}</a></div>}</div></> : <><div className="mt-0.5 text-sm font-semibold">Coming soon</div><div className="text-xs text-[#fff4ec]">We will introduce your buddy before day one</div></>}</div>
      </div>
      <div className="relative mt-5 hidden sm:block"><WelcomeScene /></div>
      {pct != null && <div className="relative mt-5"><div className="mb-1 flex justify-between text-xs"><span>Getting ready for day one</span><b>{pct}% done</b></div><div className="h-2.5 rounded-full bg-white/25"><div className="grow shimmer h-full rounded-full bg-[#ffe3a8]" style={{ width: Math.max(4, pct) + '%' }} /></div></div>}
    </Spotlight>
  );
}
export function NextSteps() {
  const steps: [string, string, string][] = [['📝', 'Tell us about you', 'A short onboarding form'], ['🏦', 'PF details', 'So payroll is set up from day one'], ['📎', 'Upload documents', 'ID, education and bank proof'], ['☕', 'Come and say hi', 'Your team and buddy are waiting']];
  return (
    <section className="rounded-2xl border border-sage-100 bg-white p-4 shadow-sm">
      <div className="mb-3 text-sm font-semibold text-sage-700">Here is what happens next</div>
      <ol className="grid gap-3 sm:grid-cols-4">{steps.map(([i, t, d], n) => (
        <li key={t} style={{ animationDelay: `${n * 110}ms` }} className="pop lift rounded-xl bg-ivory-50 p-3"><div className="text-2xl">{i}</div><div className="mt-1 text-sm font-semibold">{n + 1}. {t}</div><div className="text-xs text-sage-500">{d}</div></li>))}</ol>
    </section>
  );
}
