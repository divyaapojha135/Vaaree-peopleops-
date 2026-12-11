import { enc, dec } from './crypto';
import { q, one } from './db';

/** Reading details from uploaded documents is OFF unless an Anthropic API key is configured (ANTHROPIC_API_KEY) and DOC_AI is not 'off'. */
export const aiEnabled = () => !!(process.env.ANTHROPIC_API_KEY || process.env.DOC_AI_STUB) && process.env.DOC_AI !== 'off';

/** Keys that hold sensitive values; they are encrypted at rest in candidates.extracted. */
const SENSITIVE = new Set(['aadhaar', 'pan', 'bank_acct']);

const PROMPTS: Record<string, string> = {
  aadhaar_front: 'This is the FRONT of an Indian Aadhaar card. Return JSON with keys: aadhaar_name (full name), dob (YYYY-MM-DD), gender (Male, Female or Other), aadhaar (the 12 digit number, digits only).',
  aadhaar_back: 'This is the BACK of an Indian Aadhaar card. Return JSON with keys: permanent_address (the full address as one line including pincode), father_name (only if the address starts with S/O or D/O followed by a name, otherwise empty).',
  pan_front: 'This is an Indian PAN card. Return JSON with keys: pan_name (name on the card), father_name (father name on the card), dob (YYYY-MM-DD), pan (the 10 character PAN).',
  cancelled_cheque: 'This is a cancelled cheque from an Indian bank. Return JSON with keys: bank_name, ifsc (11 characters), bank_acct (account number, digits only).',
  pf_passbook: 'This is an EPFO (PF) passbook. Return JSON with keys: uan (12 digit Universal Account Number), prev_pf_no (the member id / PF account number, e.g. KN/BLR/0012345/000/0001234).',
  pf_service_history: 'This is an EPFO service history. Return JSON with keys: uan (12 digit number), prev_pf_no (member id / PF account number of the earliest employer), first_pf_doj (the earliest date of joining, YYYY-MM-DD).',
};
export const readableDocs = Object.keys(PROMPTS);

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const CHECK: Record<string, (v: string) => string> = {
  aadhaar: (v) => { const d = v.replace(/\D/g, ''); return /^\d{12}$/.test(d) ? d : ''; },
  pan: (v) => { const d = v.replace(/\s/g, '').toUpperCase(); return /^[A-Z]{5}\d{4}[A-Z]$/.test(d) ? d : ''; },
  ifsc: (v) => { const d = v.replace(/\s/g, '').toUpperCase(); return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(d) ? d : ''; },
  bank_acct: (v) => { const d = v.replace(/\D/g, ''); return /^\d{6,20}$/.test(d) ? d : ''; },
  uan: (v) => { const d = v.replace(/\D/g, ''); return /^\d{12}$/.test(d) ? d : ''; },
  dob: (v) => (isDate(v) ? v : ''), first_pf_doj: (v) => (isDate(v) ? v : ''),
  gender: (v) => (['Male', 'Female', 'Other'].includes(v) ? v : ''),
};
const clean = (o: Record<string, any>) => {
  const out: Record<string, string> = {};
  for (const [k, raw] of Object.entries(o || {})) { const v = String(raw ?? '').trim().slice(0, 500); if (!v) continue; const c = CHECK[k] ? CHECK[k](v) : v; if (c) out[k] = c; }
  return out;
};

async function callModel(docType: string, mime: string, data: Buffer): Promise<Record<string, string>> {
  if (process.env.DOC_AI_STUB) { try { return clean(JSON.parse(process.env.DOC_AI_STUB)[docType] || {}); } catch { return {}; } } // local testing only
  const block = mime === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: data.toString('base64') } }
    : { type: 'image', source: { type: 'base64', media_type: mime, data: data.toString('base64') } };
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.DOC_AI_MODEL || 'claude-haiku-5-5', max_tokens: 500, messages: [{ role: 'user', content: [block, { type: 'text', text: PROMPTS[docType] + ' Read only what is printed on the document. If a value is not clearly visible leave it empty. Reply with the JSON object only.' }] }] }),
    signal: AbortSignal.timeout(40000),
  });
  if (!r.ok) throw new Error('reader ' + r.status);
  const j: any = await r.json();
  const txt: string = (j.content || []).map((c: any) => c.text || '').join('');
  const m = txt.match(/\{[\s\S]*\}/);
  return m ? clean(JSON.parse(m[0])) : {};
}

/** Best effort: read a freshly uploaded document and remember what was found. Never throws. Returns the keys found. */
export async function extractAndStore(candId: number, docType: string, mime: string, data: Buffer): Promise<string[]> {
  if (!aiEnabled() || !PROMPTS[docType]) return [];
  try {
    const found = await callModel(docType, mime, data);
    const keys = Object.keys(found);
    if (!keys.length) return [];
    const row = await one<any>('SELECT extracted FROM candidates WHERE id=$1', [candId]);
    const ex = row?.extracted || {};
    ex.fields = ex.fields || {}; ex.src = ex.src || {};
    for (const k of keys) { ex.fields[k] = SENSITIVE.has(k) ? enc(found[k]) : found[k]; ex.src[k] = docType; }
    if (docType === 'pf_passbook' || docType === 'pf_service_history') { ex.fields.prev_employment = 'Yes'; ex.src.prev_employment = docType; }
    await q('UPDATE candidates SET extracted=$2 WHERE id=$1', [candId, JSON.stringify(ex)]);
    return keys;
  } catch { return []; }
}

/** What was read from documents, decrypted, with the document each value came from. */
export function readExtracted(raw: any): { values: Record<string, string>; src: Record<string, string> } {
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries<string>(raw?.fields || {})) values[k] = SENSITIVE.has(k) ? dec(v) || '' : v;
  return { values, src: raw?.src || {} };
}
