import Link from 'next/link';
import { requireUser, OPEN_ACCESS } from '@/lib/auth';
import { NAV, ROLE_LABEL } from '@/lib/schema';
import { Logo } from '@/components/ui';
import { logoutAction, markNotificationsRead } from '../actions';
import { q } from '@/lib/db';
import { fmtDT, cls } from '@/lib/util';
import { automation } from '@/lib/core';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // first visit may load the demo data into an empty database

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const nav = NAV.filter((n) => n.roles.includes(u.role));
  const notes = await q('SELECT * FROM notifications WHERE (to_role=$1 OR lower(to_email)=lower($2)) ORDER BY id DESC LIMIT 8', [u.role, u.email]);
  const unread = notes.filter((n: any) => !n.read).length;
  const a = await automation();
  const path = headers().get('x-pathname') || '';
  const NavList = (
    <nav className="space-y-0.5">
      {nav.map((n) => (
        <Link key={n.href} href={n.href} className={cls('flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sage-100 transition-all duration-150 hover:translate-x-1 hover:!bg-brand-400 hover:font-semibold hover:!text-[#181310] hover:shadow-md')}>
          <span className="w-4 text-center opacity-70" aria-hidden>{n.icon}</span>{n.label}
        </Link>
      ))}
    </nav>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-sage-800 p-4 lg:flex">
        <div className="mb-6 px-2"><Logo dark /></div>
        {NavList}
        <div className="mt-auto rounded-lg bg-sage-900/40 p-3 text-xs text-sage-200">
          <div className="font-medium text-ivory-100">{u.name}</div><div>{ROLE_LABEL[u.role]}</div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {OPEN_ACCESS && <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900">Open access: sign-in is switched off, so anyone with this link can see everything. Use demo data only. Set OPEN_ACCESS=false to turn sign-in back on.</div>}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-sage-100 bg-ivory-50/90 px-4 py-2.5 backdrop-blur">
          <details className="relative lg:hidden">
            <summary className="btn-ghost" aria-label="Menu">☰ Menu</summary>
            <div className="absolute left-0 mt-2 w-64 rounded-xl bg-sage-800 p-3 shadow-xl">{NavList}</div>
          </details>
          <div className="hidden items-center gap-2 lg:flex">
            {a.email_mode === 'sandbox' ? <span className="chip tone-amber">Sandbox mode · emails are logged, not sent</span> : <span className="chip tone-green">Live email</span>}
          </div>
          <div className="flex items-center gap-2">
            {a.email_mode === 'sandbox' && <span className="chip tone-amber lg:hidden">Sandbox</span>}
            <details className="relative">
              <summary className="btn-ghost" aria-label="Notifications">🔔{unread > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[10px] text-white">{unread}</span>}</summary>
              <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-sage-100 bg-white p-2 shadow-xl">
                {notes.length === 0 && <p className="p-3 text-sm text-sage-400">No notifications</p>}
                {notes.map((n: any) => (
                  <Link key={n.id} href={n.link || '#'} className={cls('block rounded-lg p-2 text-sm hover:bg-sage-50', !n.read && 'bg-ivory-100')}>
                    <div className="flex items-center gap-2"><span className={cls('h-2 w-2 rounded-full', n.severity === 'critical' ? 'bg-red-500' : n.severity === 'warn' ? 'bg-amber-400' : 'bg-sage-400')} /><span className="font-medium">{n.title}</span></div>
                    {n.body && <div className="mt-0.5 line-clamp-2 whitespace-pre-line text-xs text-sage-500">{n.body}</div>}
                    <div className="mt-0.5 text-[10px] text-sage-400">{fmtDT(n.at)}</div>
                  </Link>
                ))}
                {unread > 0 && <form action={markNotificationsRead}><button className="btn-ghost btn-sm mt-1 w-full">Mark all read</button></form>}
              </div>
            </details>
            <span className="hidden text-sm sm:inline">{u.name}</span>
            {!OPEN_ACCESS && <form action={logoutAction}><button className="btn-ghost btn-sm">Sign out</button></form>}
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
