import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

/** Runs a server-action body, then redirects back with a flash message. Errors are shown to the user, never leaked as stack traces. */
export async function run(path: string, fn: () => Promise<string | void>, okMsg = 'Saved'): Promise<never> {
  let msg = okMsg, err = '';
  try { const r = await fn(); if (typeof r === 'string') msg = r; } catch (e: any) { if (e?.digest?.startsWith?.('NEXT_REDIRECT')) throw e; err = e?.message || 'Something went wrong'; }
  revalidatePath('/', 'layout');
  const sep = path.includes('?') ? '&' : '?';
  redirect(`${path}${sep}${err ? 'err=' + encodeURIComponent(err) : 'ok=' + encodeURIComponent(msg)}`);
}
export const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
