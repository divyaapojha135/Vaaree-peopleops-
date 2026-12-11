'use server';
import { run, str } from '@/lib/action-helpers';
import { guard } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { enc } from '@/lib/crypto';
import { audit } from '@/lib/core';
import { HR_MASTER_COLUMNS } from '@/lib/schema';
import { sheetsReplace } from '@/lib/google';
import { masterValuesForSheets } from '@/lib/excel';

export async function updateEmployeeAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(`/employees/${id}`, async () => {
    const u = await guard('hr_admin');
    const cols = HR_MASTER_COLUMNS.filter((c) => !['sl_no', 'age'].includes(c.field));
    const set: string[] = [], vals: any[] = [id];
    for (const c of cols) {
      let v = str(fd, c.field);
      if (c.type === 'sens') { if (!v) continue; if (c.field === 'aadhar_no' && !/^\d{12}$/.test(v.replace(/\s/g, ''))) throw new Error('Aadhar No. must be 12 digits'); if (c.field === 'pan_number' && !/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(v)) throw new Error('Pan Number is invalid'); vals.push(enc(c.field === 'pan_number' ? v.toUpperCase() : v.replace(/\s/g, ''))); }
      else if (c.type === 'date') { if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${c.header} must be a valid date`); vals.push(v || null); }
      else vals.push(v || null);
      set.push(`${c.field}=$${vals.length}`);
    }
    if (str(fd, 'employee_id')) { const dup = await one('SELECT 1 FROM employees WHERE employee_id=$1 AND id<>$2', [str(fd, 'employee_id'), id]); if (dup) throw new Error('Employee ID already in use'); }
    await q(`UPDATE employees SET ${set.join(', ')}, updated_at=now() WHERE id=$1`, vals);
    await audit(u.email, 'employee_update', 'employee', id);
    return 'Record updated';
  });
}
export async function pushSheetsAction(fd: FormData) {
  await run('/employees', async () => {
    const u = await guard('hr_admin');
    const full = !!fd.get('full') && process.env.OPEN_ACCESS === 'false';
    const values = await masterValuesForSheets(full);
    await sheetsReplace(values);
    await audit(u.email, 'sheets_export', 'employees', 'all', { rows: values.length - 1, unmasked: full });
    return `Pushed ${values.length - 1} employee(s) to Google Sheets`;
  });
}

export async function addReviewAction(fd: FormData) {
  const id = Number(fd.get('id'));
  await run(`/employees/${id}`, async () => {
    const u = await guard('hr_admin');
    const n = (k: string) => Math.max(1, Math.min(5, Number(fd.get(k)) || 3));
    const period = str(fd, 'period'); if (!period) throw new Error('Please enter the review period, e.g. H1 2026');
    await q('INSERT INTO employee_reviews(employee_id,period,reviewed_on,reviewer,performance,quality,teamwork,ownership,learning,attendance,strengths,improvements,recognition) VALUES($1,$2,CURRENT_DATE,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
      [id, period, str(fd, 'reviewer') || u.name, n('performance'), n('quality'), n('teamwork'), n('ownership'), n('learning'), n('attendance'), str(fd, 'strengths') || null, str(fd, 'improvements') || null, str(fd, 'recognition') || null]);
    await audit(u.email, 'add_review', 'employee', id);
    return 'Review added';
  });
}
export async function loadSampleReviewsAction() {
  await run('/employees', async () => {
    await guard('hr_admin');
    const { addSampleReviews } = await import('@/lib/scorecard');
    return `Loaded ${await addSampleReviews()} sample reviews for demo employees`;
  });
}
