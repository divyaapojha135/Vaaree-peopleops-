import { q, one } from './db';
import { automation, audit, notify } from './core';
import { sendTemplate, retryDue } from './email';
import { scheduleJob } from './jobs';
import { addHours, addDays, istDate, ymdOf, fmtDate, daysBetween, todayIST } from './util';
import * as ob from './onboarding';
import * as off from './offboarding';
import { bullet, openTasks } from './tasks';
import { googleConfigured, driveCreateFolder, driveUpload } from './google';
import { readFileById } from './storage';
import { docLabel } from './schema';

type Job = { id: number; kind: string; ref_id: number; payload: any; attempts: number };

async function handle(j: Job) {
  const id = j.ref_id;
  const a = await automation();
  switch (j.kind) {
    case 'offer_send': return ob.releaseOffer(id);
    case 'offer_reminder': {
      const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
      if (c && ['Offer Released', 'Acceptance Pending'].includes(c.status)) await sendTemplate('offer_reminder', await ob.candCtx(c), { dedupe: `offerrem:${id}:${new Date(c.offer_deadline).getTime()}`, ref: { type: 'candidate', id } });
      return;
    }
    case 'offer_overdue': {
      const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
      if (!c || !['Offer Released', 'Acceptance Pending', 'Acceptance Overdue'].includes(c.status)) return;
      await ob.markOverdue(id);
      await sendTemplate('offer_overdue_hr', await ob.candCtx(c), { dedupe: `offerover:${id}:${new Date(c.offer_deadline).getTime()}`, ref: { type: 'candidate', id } });
      await notify({ role: 'hr_admin', title: `Offer acceptance overdue: ${c.name}`, link: `/onboarding/${id}`, severity: 'critical' });
      await q('UPDATE candidates SET overdue_notified_at=now() WHERE id=$1', [id]);
      return;
    }
    case 'drive_folder': return driveFolder(id);
    case 'drive_sync': return driveSync(id, j.payload.file_id);
    case 'docs_email': {
      const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
      if (!c || !c.accepted_at || ['Offer Withdrawn', 'Offer Declined'].includes(c.status)) return;
      const p = await ob.progress(id);
      await sendTemplate('prejoining_docs', await ob.candCtx(c, { pending_items: bullet(p.pending.map((i) => ({ title: i.label }))) }), { dedupe: `docs:${id}`, ref: { type: 'candidate', id } });
      if (!p.complete) await scheduleJob('docs_reminder', `cand:${id}:docrem:0`, addHours(new Date(), a.docs_reminder_every_hours), { type: 'candidate', id });
      return;
    }
    case 'docs_reminder': {
      const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
      if (!c || !c.accepted_at || ['Offer Withdrawn', 'Offer Declined'].includes(c.status) || c.stage === 'Closed') return;
      const p = await ob.progress(id);
      if (p.complete) return; // reminders stop automatically
      if (istDate(c.date_of_joining, '23:59') < new Date()) return; // joined; HR follows up manually
      await sendTemplate('docs_reminder', await ob.candCtx(c, { pending_items: bullet(p.pending.map((i) => ({ title: i.state === 'Rejected' ? `${i.label} (needs correction: ${i.note || ''})` : i.label }))) }), { dedupe: `docrem:${id}:${j.id}`, ref: { type: 'candidate', id } });
      await scheduleJob('docs_reminder', `cand:${id}:docrem:n${j.id}`, addHours(new Date(), a.docs_reminder_every_hours), { type: 'candidate', id });
      return;
    }
    case 'it_intimation': return ob.runItIntimation(id);
    case 'welcome': return ob.runWelcome(id);
    case 'day1': return ob.runDay1(id);
    // ---- offboarding ----
    case 'mgr_reminder': {
      const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
      if (!o || o.stage !== 'Manager Approval') return;
      const overdue = new Date(o.manager_deadline) < new Date();
      await sendTemplate('manager_reminder', await off.ctxFor(o), { dedupe: `mgrrem:${id}:${j.id}`, ref: { type: 'offboarding', id } });
      if (overdue) {
        await sendTemplate('hr_alert', await off.ctxFor(o, { extra_note: `ESCALATION: Manager approval overdue – ${o.employee_name}`, pending_tasks: `${o.reporting_manager || 'Reporting manager'} has not confirmed the last working day (due ${fmtDate(o.manager_deadline)}).` }), { dedupe: `mgrover:${id}:${ymdOf(new Date())}`, ref: { type: 'offboarding', id } });
        await notify({ role: 'hr_admin', title: `Manager approval overdue: ${o.employee_name}`, link: `/offboarding/${id}`, severity: 'critical' });
      }
      await scheduleJob('mgr_reminder', `off:${id}:mgr_rem:n${j.id}`, addHours(new Date(), a.manager_reminder_hours), { type: 'offboarding', id });
      return;
    }
    case 'hr_overdue': {
      const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
      if (o?.stage === 'HR Acceptance') await notify({ role: 'hr_admin', title: `HR acceptance overdue: ${o.employee_name}`, link: `/offboarding/${id}`, severity: 'critical' });
      return;
    }
    case 'lwd': return off.runLwd(id);
    case 'exit_reminder': {
      const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
      if (!o || !['Pre-Exit', 'Clearance'].includes(o.stage)) return;
      const pend = await openTasks('offboarding', id);
      if (!pend.length) return;
      await sendTemplate('exit_clearance_reminder', await off.ctxFor(o, { pending_tasks: bullet(pend.map((t: any) => ({ title: `${t.title} (${t.team})` }))) }), { dedupe: `exitrem:${id}:${j.id}`, ref: { type: 'offboarding', id } });
      if (istDate(o.confirmed_lwd) <= new Date() || true) await scheduleJob('exit_reminder', `off:${id}:exit_rem:n${j.id}`, addHours(new Date(), 24), { type: 'offboarding', id });
      return;
    }
    case 'force_deact': {
      const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
      if (o && ['Pre-Exit', 'Clearance'].includes(o.stage) && !o.deactivation_sent_at) await off.sendDeactivation(id, true, 'automation (policy deadline)');
      return;
    }
    case 'fnf_reminder': {
      const o = await one<any>('SELECT * FROM offboarding WHERE id=$1', [id]);
      if (!o || ['Completed', 'Withdrawn'].includes(o.stage)) return;
      const pend = await q("SELECT title,team FROM tasks WHERE ref_type='offboarding' AND ref_id=$1 AND stage='fnf' AND status IN ('Pending','In Progress')", [id]);
      if (!pend.length && o.stage !== 'Deactivation') { /* nothing pending */ }
      const left = daysBetween(todayIST(), o.fnf_due_date);
      const ctx = await off.ctxFor(o, { pending_tasks: bullet(pend.map((t: any) => ({ title: `${t.title} (${t.team})` }))), days_remaining: String(left) });
      await sendTemplate('fnf_reminder', ctx, { dedupe: `fnfrem:${id}:${j.id}`, ref: { type: 'offboarding', id } });
      if (left < 0) {
        await sendTemplate('fnf_escalation', ctx, { dedupe: `fnfesc:${id}:${ymdOf(new Date())}`, ref: { type: 'offboarding', id } });
        await q('UPDATE offboarding SET fnf_escalated_at=now() WHERE id=$1', [id]);
        await notify({ role: 'hr_admin', title: `FNF overdue: ${o.employee_name}`, body: `${-left} days past deadline`, link: `/offboarding/${id}`, severity: 'critical' });
      }
      await scheduleJob('fnf_reminder', `off:${id}:fnf_rem:n${j.id}`, addHours(new Date(), a.fnf_reminder_every_hours), { type: 'offboarding', id });
      return;
    }
    default: throw new Error('Unknown job kind ' + j.kind);
  }
}

async function driveFolder(id: number) {
  if (!(await googleConfigured())) return;
  const c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c || c.drive_folder_id) return;
  const a = await automation();
  const fid = await driveCreateFolder(`${c.name} (C${String(id).padStart(4, '0')}) – Onboarding`, [a.hr_email, a.payroll_email]);
  await q('UPDATE candidates SET drive_folder_id=$2 WHERE id=$1', [id, fid]);
}
async function driveSync(id: number, fileId: number) {
  if (!(await googleConfigured())) return;
  let c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]);
  if (!c.drive_folder_id) { await driveFolder(id); c = await one<any>('SELECT * FROM candidates WHERE id=$1', [id]); }
  const f = await readFileById(fileId);
  if (!f || f.meta.drive_file_id) return;
  const ext = f.meta.file_name.split('.').pop();
  const gid = await driveUpload(c.drive_folder_id, `${docLabel(f.meta.kind)}.${ext}`, f.meta.mime, f.data);
  await q('UPDATE files SET drive_file_id=$2 WHERE id=$1', [fileId, gid]);
}

/** Overdue-task sweep: notifies HR once per overdue task; also flags offers & stale clearances. */
async function sweep() {
  const rows = await q("SELECT * FROM tasks WHERE status IN ('Pending','In Progress') AND due_at < now() AND overdue_notified_at IS NULL AND stage NOT IN ('hr_approval') LIMIT 50");
  if (rows.length) {
    const byRef = new Map<string, any[]>();
    for (const t of rows) { const k = t.ref_type + ':' + t.ref_id; byRef.set(k, [...(byRef.get(k) || []), t]); }
    for (const [k, list] of byRef) {
      const [type, rid] = k.split(':');
      const who = type === 'candidate' ? (await one<any>('SELECT name FROM candidates WHERE id=$1', [rid]))?.name : (await one<any>('SELECT employee_name FROM offboarding WHERE id=$1', [rid]))?.employee_name;
      const body = list.map((t: any) => `• ${t.title} (${t.team}) – due ${fmtDate(t.due_at)}`).join('\n');
      await sendTemplate('hr_alert', { extra_note: `Overdue tasks – ${who}`, pending_tasks: body }, { dedupe: `overdue:${list.map((t: any) => t.id).join('-')}`, ref: { type, id: Number(rid) } });
      await notify({ role: 'hr_admin', title: `${list.length} overdue task(s): ${who}`, body, link: type === 'candidate' ? `/onboarding/${rid}` : `/offboarding/${rid}`, severity: 'critical' });
      await q('UPDATE tasks SET overdue_notified_at=now() WHERE id = ANY($1)', [list.map((t: any) => t.id)]);
    }
  }
  // Overdue offers whose job may have been missed
  for (const c of await q("SELECT id FROM candidates WHERE status IN ('Offer Released','Acceptance Pending') AND offer_deadline < now()")) await ob.markOverdue(c.id);
}

let running = false;
export async function tick() {
  if (running) return { ran: 0 };
  running = true;
  let ran = 0;
  try {
    for (let guard = 0; guard < 6; guard++) {
      const due = await q("UPDATE jobs SET status='running', attempts=attempts+1 WHERE id IN (SELECT id FROM jobs WHERE status='pending' AND run_at <= now() ORDER BY run_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING *").catch(async () =>
        q("UPDATE jobs SET status='running', attempts=attempts+1 WHERE id IN (SELECT id FROM jobs WHERE status='pending' AND run_at <= now() ORDER BY run_at LIMIT 20) RETURNING *"));
      if (!due.length) break;
      for (const j of due) {
        try { await handle(j); await q("UPDATE jobs SET status='done', done_at=now(), last_error=NULL WHERE id=$1", [j.id]); }
        catch (e: any) {
          const dead = j.attempts >= 5;
          await q('UPDATE jobs SET status=$2, last_error=$3, run_at=$4 WHERE id=$1', [j.id, dead ? 'failed' : 'pending', String(e.message).slice(0, 300), new Date(Date.now() + 60_000 * j.attempts)]);
          if (dead) await notify({ role: 'hr_admin', title: `Automation job failed: ${j.kind}`, body: e.message, severity: 'critical' });
        }
        ran++;
      }
    }
    await retryDue();
    await sweep();
  } finally { running = false; }
  return { ran };
}
