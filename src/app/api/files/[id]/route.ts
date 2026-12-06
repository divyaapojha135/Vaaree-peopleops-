import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { readFileById } from '@/lib/storage';
import { verifyToken } from '@/lib/crypto';
import { audit } from '@/lib/core';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const f = await readFileById(Number(params.id));
  if (!f) return new NextResponse('Not found', { status: 404 });
  let allowed = false, who = 'candidate';
  const u = await getUser();
  if (u && ['hr_admin', 'payroll'].includes(u.role)) { allowed = true; who = u.email; }
  else {
    // Candidates may only fetch their own files via their secure link
    const t = verifyToken<any>(req.nextUrl.searchParams.get('t'));
    if (t && f.meta.owner_type === 'candidate' && f.meta.owner_id === t.id && ['onboard', 'offer'].includes(t.k)) {
      const c = await one<any>('SELECT token_version FROM candidates WHERE id=$1', [t.id]);
      if (c && c.token_version === t.v && (t.k === 'onboard' || f.meta.kind === 'offer_letter')) allowed = true;
    }
  }
  if (!allowed) return new NextResponse('Forbidden', { status: 403 });
  await audit(who, 'file_download', 'file', f.meta.id, { kind: f.meta.kind });
  return new NextResponse(new Uint8Array(f.data), { headers: { 'content-type': f.meta.mime || 'application/octet-stream', 'content-disposition': `inline; filename="${f.meta.file_name}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}
