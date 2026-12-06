import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { tableWorkbook } from '@/lib/excel';
import { fmtDate } from '@/lib/util';
import { markStatementGenerated, fnfTotal } from '@/lib/offboarding';

export const dynamic = 'force-dynamic';
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const u = await getUser();
  if (!u || !['payroll', 'hr_admin'].includes(u.role)) return new NextResponse('Forbidden', { status: 403 });
  const id = Number(params.id);
  const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
  const f = await one<any>('SELECT * FROM fnf WHERE offboarding_id=$1', [id]);
  if (!o || !f) return new NextResponse('Not found', { status: 404 });
  const n = (v: any) => Number(v) || 0;
  const rows: any[][] = [
    ['Employee', o.employee_name], ['Employee ID', o.emp_code], ['Designation', o.designation], ['Department', o.department], ['Resignation date', fmtDate(o.resignation_date)], ['Last working day', fmtDate(o.confirmed_lwd)],
    ['Notice period (days)', o.notice_period_days], ['Shortfall (days)', o.shortfall_days], ['', ''],
    ['EARNINGS', ''], ['Pending salary', n(f.pending_salary)], ['Leave encashment', n(f.leave_encashment)], ['Pending reimbursements', n(f.pending_reimbursements)],
    ['DEDUCTIONS', ''], ['Notice period recovery', n(f.notice_recovery)], ['Asset recovery', n(f.asset_recovery)], ['Other deductions', n(f.other_deductions)],
    ['', ''], ['NET FNF PAYABLE', fnfTotal(f)], ['Approved by', f.approved_by || 'Pending Payroll approval'], ['Status', f.approved_at ? 'Approved' : 'Draft – not approved'],
  ];
  const buf = await tableWorkbook('FNF Statement', ['Item', 'Value'], rows);
  await markStatementGenerated(u, id);
  return new NextResponse(new Uint8Array(buf), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="FNF-${o.employee_name.replace(/\W+/g, '_')}.xlsx"` } });
}
