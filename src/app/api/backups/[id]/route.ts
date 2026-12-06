import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { readBackup } from '@/lib/backup';
import { audit } from '@/lib/core';
export const dynamic = 'force-dynamic';
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const u = await getUser();
  if (!u || u.role !== 'hr_admin') return new NextResponse('Forbidden', { status: 403 });
  const b = await readBackup(Number(params.id));
  if (!b) return new NextResponse('Not found', { status: 404 });
  await audit(u.email, 'backup_download', 'backup', params.id);
  return new NextResponse(new Uint8Array(b.data), { headers: { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${b.name}"` } });
}
