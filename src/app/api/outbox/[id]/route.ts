import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { dec } from '@/lib/crypto';
import { audit } from '@/lib/core';

export const dynamic = 'force-dynamic';
// Full message body (incl. live links) – HR Admin only, audited. Used to test sandbox emails.
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const u = await getUser();
  if (!u || u.role !== 'hr_admin') return new NextResponse('Forbidden', { status: 403 });
  const m = await one<any>('SELECT * FROM email_log WHERE id=$1', [Number(params.id)]);
  if (!m) return new NextResponse('Not found', { status: 404 });
  await audit(u.email, 'view_email_body', 'email', m.id);
  return new NextResponse(`To: ${m.to_addr}\nCc: ${m.cc || ''}\nSubject: ${m.subject}\nStatus: ${m.status}\n\n${dec(m.body_enc) || ''}`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
