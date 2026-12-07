import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { q, one } from './db';
import { signToken, verifyToken, verifyPassword } from './crypto';
import { NAV, Role } from './schema';

export type User = { id: number; email: string; name: string; role: Role };
const COOKIE = 'vp_session';

export async function login(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const u = await one<any>('SELECT * FROM users WHERE lower(email)=lower($1)', [email.trim()]);
  if (!u || !u.active) { await fakeDelay(); return { ok: false, error: 'Invalid email or password' }; }
  if (u.locked_until && new Date(u.locked_until) > new Date()) return { ok: false, error: 'Account temporarily locked. Try again in 15 minutes.' };
  if (!verifyPassword(password, u.password_hash)) {
    const f = u.failed_logins + 1;
    await q('UPDATE users SET failed_logins=$2, locked_until=$3 WHERE id=$1', [u.id, f >= 5 ? 0 : f, f >= 5 ? new Date(Date.now() + 15 * 60_000) : null]);
    await q('INSERT INTO audit_logs(actor,action,entity,detail) VALUES($1,$2,$3,$4)', [email, 'login_failed', 'user', '{}']);
    return { ok: false, error: 'Invalid email or password' };
  }
  await q('UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=$1', [u.id]);
  cookies().set(COOKIE, signToken({ uid: u.id }, 8 * 3600), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 8 * 3600 });
  await q('INSERT INTO audit_logs(actor,action,entity,entity_id) VALUES($1,$2,$3,$4)', [u.email, 'login', 'user', String(u.id)]);
  return { ok: true };
}
const fakeDelay = () => new Promise((r) => setTimeout(r, 400));
export function logout() { cookies().delete(COOKIE); }

/** Sign-in is switched off unless OPEN_ACCESS=false. Everyone then acts as the first active HR admin. */
export const OPEN_ACCESS = process.env.OPEN_ACCESS !== 'false';
export async function getUser(): Promise<User | null> {
  if (OPEN_ACCESS) {
    const find = () => one<User>("SELECT id,email,name,role FROM users WHERE role='hr_admin' AND active ORDER BY id LIMIT 1");
    const u = await find();
    if (u) return u;
    // Empty database on a fresh deployment: load the fictional demo data once, then continue.
    const g = globalThis as any;
    g.__vseed = g.__vseed || import('./seed').then((m) => m.seedDemo(false)).catch((e) => { g.__vseed = null; throw e; });
    await g.__vseed;
    return (await find()) || null;
  }
  const t = verifyToken<{ uid: number }>(cookies().get(COOKIE)?.value);
  if (!t) return null;
  const u = await one<User & { active: boolean }>('SELECT id,email,name,role,active FROM users WHERE id=$1', [t.uid]);
  return u && u.active ? u : null;
}
export async function requireUser(roles?: Role[]): Promise<User> {
  const u = await getUser();
  if (!u) { if (OPEN_ACCESS) throw new Error('No HR admin user exists in the database.'); redirect('/login'); }
  if (roles && !roles.includes(u.role)) redirect('/dashboard?denied=1');
  return u;
}
export const canAccessPath = (role: Role, path: string) => NAV.some((n) => path.startsWith(n.href) && n.roles.includes(role));
/** Throws if the acting user lacks one of the roles (use inside server actions). */
export async function guard(...roles: Role[]): Promise<User> {
  const u = await getUser();
  if (!u || (roles.length && !roles.includes(u.role))) throw new Error('Not authorised');
  return u;
}
export const isHR = (u: User) => u.role === 'hr_admin';
