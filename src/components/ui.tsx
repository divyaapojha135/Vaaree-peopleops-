import Link from 'next/link';
import React from 'react';
import { cls } from '@/lib/util';

const GREEN = ['Completed', 'Approved', 'Offer Accepted', 'Sent', 'Sandbox', 'Active', 'Submitted', 'Done', 'done', 'Verified'];
const RED = ['Overdue', 'Rejected', 'Failed', 'Acceptance Overdue', 'Offer Declined', 'failed', 'critical'];
const GRAY = ['Not Applicable', 'Offer Withdrawn', 'Closed', 'Withdrawn', 'cancelled', 'Exited', 'Exempt (first-time employment)'];
export function toneOf(s: string) {
  if (GREEN.includes(s)) return 'green';
  if (RED.includes(s)) return 'red';
  if (GRAY.includes(s)) return 'gray';
  if (/overdue/i.test(s)) return 'red';
  return 'amber';
}
export function Badge({ s, tone }: { s: string; tone?: 'green' | 'amber' | 'red' | 'gray' | 'blue' }) {
  return <span className={cls('chip', 'tone-' + (tone || toneOf(s)))}>{s}</span>;
}
export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1><span className="marker">{title}</span></h1>{sub && <p className="mt-0.5 text-sm text-sage-500">{sub}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const err = sp?.err as string, ok = sp?.ok as string;
  if (!err && !ok) return null;
  return <div role="status" className={cls('mb-4 rounded-lg px-3 py-2 text-sm', err ? 'tone-red' : 'tone-green')}>{err || ok}</div>;
}
export const Card = ({ title, children, className, action }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) => (
  <section className={cls('card', className)}>
    {(title || action) && <div className="mb-3 flex items-center justify-between gap-2">{title && <h2>{title}</h2>}{action}</div>}
    {children}
  </section>
);
export function Field({ label, name, type = 'text', defaultValue, required, options, placeholder, hint, rows, readOnly }: { label: string; name: string; type?: string; defaultValue?: any; required?: boolean; options?: (string | { v: string; l: string })[]; placeholder?: string; hint?: string; rows?: number; readOnly?: boolean }) {
  const dv = defaultValue ?? '';
  return (
    <div>
      <label htmlFor={name}>{label}{required && <span className="text-red-600"> *</span>}</label>
      {type === 'select' ? (
        <select id={name} name={name} required={required}>
          <option value="" selected={!dv}>Select…</option>
          {options?.map((o) => typeof o === 'string' ? <option key={o} value={o} selected={o === dv}>{o}</option> : <option key={o.v} value={o.v} selected={o.v === dv}>{o.l}</option>)}
        </select>
      ) : type === 'textarea' ? (
        <textarea id={name} name={name} defaultValue={dv} required={required} rows={rows || 3} placeholder={placeholder} readOnly={readOnly} />
      ) : (
        <input id={name} name={name} type={type} defaultValue={dv} required={required} placeholder={placeholder} readOnly={readOnly} autoComplete="off" />
      )}
      {hint && <p className="mt-1 text-xs text-sage-500">{hint}</p>}
    </div>
  );
}
export const Grid = ({ children, cols = 3 }: { children: React.ReactNode; cols?: 1 | 2 | 3 | 4 }) => (
  <div className={cls('grid gap-3', cols === 1 && 'grid-cols-1', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-2 lg:grid-cols-3', cols === 4 && 'sm:grid-cols-2 lg:grid-cols-4')}>{children}</div>
);
export const Table = ({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: string }) => (
  <div className="overflow-x-auto rounded-lg border border-sage-100">
    <table><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
    {React.Children.count(children) === 0 && <p className="p-6 text-center text-sm text-sage-400">{empty || 'Nothing to show'}</p>}
  </div>
);
export function Progress({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2" aria-label={`${pct}% complete`}>
      <div className="h-2 w-full overflow-hidden rounded-full bg-sage-100"><div className={cls('grow h-full rounded-full', pct === 100 ? 'bg-emerald-500' : 'bg-amber-400')} style={{ width: pct + '%' }} /></div>
      <span className="w-10 text-right text-xs font-medium">{pct}%</span>
    </div>
  );
}
export function Tabs({ base, tabs, active }: { base: string; tabs: [string, string][]; active: string }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-sage-100">
      {tabs.map(([k, l]) => (
        <Link key={k} href={`${base}?tab=${k}`} className={cls('whitespace-nowrap border-b-2 px-3 py-2 text-sm', active === k ? 'border-sage-600 font-semibold text-sage-800' : 'border-transparent text-sage-500 hover:text-sage-800')}>{l}</Link>
      ))}
    </div>
  );
}
export const Kv = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div><dt className="label-muted">{k}</dt><dd className="mt-0.5 break-words font-medium">{v || '—'}</dd></div>
);
export function Logo({ dark }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill={dark ? '#fdc83f' : '#8a1126'} /><path d="M8 10l8 13 8-13" stroke={dark ? '#4d0c18' : '#fff4ec'} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <div className="leading-tight"><div className={cls('text-base font-extrabold lowercase tracking-wide', dark ? 'text-ivory-100' : 'text-sage-800')}>Vaaree</div><div className={cls('text-[10px] uppercase tracking-[0.18em]', dark ? 'text-sage-300' : 'text-sage-500')}>PeopleOps</div></div>
    </div>
  );
}
export function Confirm({ children, msg }: { children: React.ReactNode; msg: string }) { return <span title={msg}>{children}</span>; }
