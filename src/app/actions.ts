'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { str } from '@/lib/action-helpers';
import { login, logout, guard, getUser } from '@/lib/auth';
import { q } from '@/lib/db';

export async function loginAction(fd: FormData) {
  const r = await login(str(fd, 'email'), String(fd.get('password') ?? ''));
  if (!r.ok) redirect('/login?err=' + encodeURIComponent(r.error!));
  redirect('/dashboard');
}
export async function logoutAction() { logout(); redirect('/login'); }
export async function markNotificationsRead() {
  const u = await getUser(); if (!u) return;
  await q('UPDATE notifications SET read=TRUE WHERE (to_role=$1 OR lower(to_email)=lower($2))', [u.role, u.email]);
  revalidatePath('/', 'layout');
}
