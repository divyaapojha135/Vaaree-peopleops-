import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { buildReport } from '@/lib/reports';
import { tableWorkbook } from '@/lib/excel';
import { audit } from '@/lib/core';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!u || !['hr_admin', 'payroll'].includes(u.role)) return new NextResponse('Forbidden', { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams) as any;
  const r = await buildReport(sp.type || 'onboarding', sp);
  const buf = await tableWorkbook(r.title, r.headers, r.rows);
  await audit(u.email, 'report_export', 'report', sp.type, { rows: r.rows.length });
  return new NextResponse(new Uint8Array(buf), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="${r.title.replace(/[^\w ]/g, '')}.xlsx"` } });
}
