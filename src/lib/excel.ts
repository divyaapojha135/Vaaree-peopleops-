import path from 'node:path';
import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { q } from './db';
import { dec } from './crypto';
import { PF_FIELDS, HR_MASTER_COLUMNS } from './schema';
import { ageFrom, ymdOf, fmtDate } from './util';
import { maskAadhaar, maskPan } from './crypto';

const dmy = (v: any) => { const s = ymdOf(v); return s ? s.split('-').reverse().join('/') : ''; };

/** Fills the ORIGINAL PF DETAILS.xlsx template (formatting, column widths, header text untouched): one row per candidate under the header. */
export async function pfWorkbook(candidateIds: number[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path.join(process.cwd(), 'templates', 'PF_DETAILS.xlsx'));
  const ws = wb.worksheets[0];
  let r = 2;
  for (const id of candidateIds) {
    const row = (await q('SELECT data FROM pf_details WHERE candidate_id=$1 AND submitted_at IS NOT NULL', [id]))[0];
    if (!row) continue;
    PF_FIELDS.forEach((f, i) => {
      const raw = row.data[f.key];
      let v: any = raw ?? '';
      if (f.sensitive && raw) v = dec(raw) || '';
      if (f.type === 'date' && v) v = dmy(v);
      if (f.type === 'declaration') v = v ? 'Yes' : '';
      const cell = ws.getCell(r, i + 1);
      cell.value = v === '' ? null : v;
      if (['uan', 'bank_acct', 'aadhaar', 'mobile', 'passport_no'].includes(f.key)) cell.numFmt = '@';
    });
    r++;
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export type MasterRow = Record<string, any>;
/** HR Master export. Headers & order are taken verbatim from HR_MASTER_COLUMNS (duplicates retained). */
export function masterRows(emps: MasterRow[], full: boolean): any[][] {
  return emps.map((e, i) => HR_MASTER_COLUMNS.map((c) => {
    if (c.type === 'serial') return i + 1;
    if (c.type === 'age') return ageFrom(e.date_of_birth);
    if (c.type === 'sens') { const v = dec(e[c.field]) || ''; return full ? v : c.field === 'aadhar_no' ? maskAadhaar(v) : maskPan(v); }
    if (c.type === 'date') return dmy(e[c.field]);
    return e[c.field] ?? '';
  }));
}
export async function loadEmployees(where = '', params: any[] = []) {
  return q(`SELECT * FROM employees ${where} ORDER BY id`, params);
}
export async function masterWorkbook(full: boolean): Promise<Buffer> {
  const emps = await loadEmployees();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('HR Master');
  ws.addRow(HR_MASTER_COLUMNS.map((c) => c.header)); // duplicates ("Kid name", "Kid DOB") preserved as separate columns
  masterRows(emps, full).forEach((r) => ws.addRow(r));
  style(ws, HR_MASTER_COLUMNS.length);
  ['aadhar_no', 'pan_number', 'phone', 'emergency_contact_number', 'current_pincode'].forEach((f) => { const i = HR_MASTER_COLUMNS.findIndex((c) => c.field === f); if (i >= 0) ws.getColumn(i + 1).numFmt = '@'; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
export async function masterValuesForSheets(full = false) {
  const emps = await loadEmployees();
  return [HR_MASTER_COLUMNS.map((c) => c.header), ...masterRows(emps, full)];
}

function style(ws: ExcelJS.Worksheet, cols: number) {
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF55744B' } };
  h.alignment = { vertical: 'middle', wrapText: true };
  for (let i = 1; i <= cols; i++) ws.getColumn(i).width = Math.min(34, Math.max(14, String(h.getCell(i).value ?? '').length + 4));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}
export async function tableWorkbook(title: string, headers: string[], rows: any[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(title.slice(0, 30));
  ws.addRow(headers); rows.forEach((r) => ws.addRow(r)); style(ws, headers.length);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Parse uploaded CSV / XLSX into row objects keyed by the header row. */
export async function parseTable(buf: Buffer, name: string): Promise<Record<string, string>[]> {
  const wb = new ExcelJS.Workbook();
  if (/\.csv$/i.test(name)) await wb.csv.read(Readable.from(buf)); else await wb.xlsx.load(buf as any);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const heads: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => (heads[i] = String(c.value ?? '').trim()));
  const out: Record<string, string>[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const o: Record<string, string> = {};
    row.eachCell({ includeEmpty: true }, (c, i) => {
      let v: any = c.value;
      if (v && typeof v === 'object' && 'text' in v) v = v.text;
      if (v instanceof Date) v = ymdOf(v);
      if (v && typeof v === 'object' && 'result' in v) v = v.result;
      if (heads[i]) o[heads[i]] = String(v ?? '').trim();
    });
    if (Object.values(o).some(Boolean)) out.push(o);
  });
  return out;
}
export const normHead = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Parse dates in YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY */
export function normDate(s: string): string {
  s = (s || '').trim(); if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(s); return isNaN(+d) ? '' : ymdOf(d);
}
export { fmtDate };
