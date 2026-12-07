import './_boot';
import { seedDemo } from '../src/lib/seed';

seedDemo(process.argv.includes('--reset')).then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
