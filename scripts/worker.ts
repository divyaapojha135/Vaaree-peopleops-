// Standalone worker for production (set DISABLE_INPROCESS_SCHEDULER=1 on the web process if you run this).
import './_boot';
import { tick } from '../src/lib/automation';
console.log('Vaaree worker started – ticking every 30s');
const run = async () => { try { const r = await tick(); if (r.ran) console.log(new Date().toISOString(), 'jobs run:', r.ran); } catch (e) { console.error(e); } };
run(); setInterval(run, 30_000);
