import './_boot';
import { db } from '../src/lib/db';
db().then(() => { console.log('Migrations applied.'); process.exit(0); }).catch((e) => { console.error(e); process.exit(1); });
