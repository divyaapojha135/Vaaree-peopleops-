export const TZ = 'Asia/Kolkata';
const IST = '+05:30';
export const now = () => new Date();
export const addHours = (d: Date | string, h: number) => new Date(new Date(d).getTime() + h * 3600_000);
export const addDays = (d: Date | string, n: number) => addHours(d, n * 24);
/** 'YYYY-MM-DD' (+ optional HH:mm) interpreted in Asia/Kolkata -> Date */
export function istDate(ymd: string | Date, hm = '00:00'): Date {
  const s = ymd instanceof Date ? ymdOf(ymd) : String(ymd).slice(0, 10);
  return new Date(`${s}T${hm.length === 5 ? hm : '00:00'}:00${IST}`);
}
export function ymdOf(d: Date | string | null | undefined): string {
  if (!d) return '';
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const dt = new Date(d);
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(dt);
  return p;
}
export const todayIST = () => ymdOf(new Date());
export const fmtDate = (d: any) => (d ? new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }).format(typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? istDate(d, '12:00') : new Date(d)) : '—');
export const fmtDT = (d: any) => (d ? new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(d)) + ' IST' : '—');
export const daysBetween = (a: string | Date, b: string | Date) => Math.round((istDate(b).getTime() - istDate(a).getTime()) / 86400_000);
export const daysFromToday = (d: string | Date | null) => (d ? daysBetween(todayIST(), d) : 0);
export function ageFrom(dob?: string | Date | null): number | '' {
  if (!dob) return '';
  const t = todayIST().split('-').map(Number), b = ymdOf(dob).split('-').map(Number);
  let a = t[0] - b[0];
  if (t[1] < b[1] || (t[1] === b[1] && t[2] < b[2])) a--;
  return a;
}
export const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
export const cls = (...a: any[]) => a.filter(Boolean).join(' ');
export const appUrl = () => (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:3000')).replace(/\/$/, '');
export const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const phoneOk = (s: string) => /^[+\d][\d\s-]{7,15}$/.test(s);
