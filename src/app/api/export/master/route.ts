import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { masterWorkbook } from '@/lib/excel';
import { audit } from '@/lib/core';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!u || !['hr_admin', 'payroll'].includes(u.role)) return new NextResponse('Forbidden', { status: 403 });
  const full = req.nextUrl.searchParams.get('full') === '1' && u.role === 'hr_admin';
  const buf = await masterWorkbook(full);
  await audit(u.email, 'hr_master_export', 'employees', 'all', { unmasked: full });
  return new NextResponse(new Uint8Array(buf), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': 'attachment; filename="HR Master.xlsx"' } });
}
