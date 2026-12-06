import { tick } from './lib/automation';
// Jobs themselves live in Postgres, so a restart loses nothing – this timer just drains due jobs every minute.
export function startScheduler() {
  const g = globalThis as any;
  if (g.__vpTimer || process.env.DISABLE_INPROCESS_SCHEDULER === '1') return;
  g.__vpTimer = setInterval(() => { tick().catch((e) => console.error('[scheduler]', e.message)); }, 60_000);
}
