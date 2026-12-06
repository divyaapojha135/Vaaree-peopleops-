import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { pfWorkbook } from '@/lib/excel';
import { audit } from '@/lib/core';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!u || !['hr_admin', 'payroll'].includes(u.role)) return new NextResponse('Forbidden', { status: 403 });
  const c = req.nextUrl.searchParams.get('c');
  const ids = c ? [Number(c)] : (await q('SELECT candidate_id FROM pf_details WHERE submitted_at IS NOT NULL ORDER BY candidate_id')).map((r: any) => r.candidate_id);
  const buf = await pfWorkbook(ids);
  await audit(u.email, 'pf_excel_export', 'candidate', c ?? 'all', { count: ids.length });
  return new NextResponse(new Uint8Array(buf), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="PF DETAILS${c ? '-C' + c : ''}.xlsx"` } });
}
