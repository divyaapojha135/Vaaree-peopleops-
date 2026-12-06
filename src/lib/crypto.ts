import crypto from 'node:crypto';

function key(): Buffer {
  const k = process.env.DATA_ENCRYPTION_KEY;
  if (k && /^[0-9a-f]{64}$/i.test(k)) return Buffer.from(k, 'hex');
  if (process.env.NODE_ENV === 'production') throw new Error('DATA_ENCRYPTION_KEY (64 hex chars) is required in production');
  return crypto.createHash('sha256').update('vaaree-dev-only-key').digest(); // dev fallback only
}
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET (32+ chars) is required in production');
  return 'vaaree-dev-only-session-secret-change-me-0123456789';
}
const b64u = (b: Buffer) => b.toString('base64url');

export function encryptBuf(buf: Buffer): Buffer {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), enc]);
}
export function decryptBuf(buf: Buffer): Buffer {
  const iv = buf.subarray(1, 13), tag = buf.subarray(13, 29), data = buf.subarray(29);
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]);
}
const PFX = 'enc:v1:';
export function enc(v: string | null | undefined): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (String(v).startsWith(PFX)) return String(v);
  return PFX + encryptBuf(Buffer.from(String(v), 'utf8')).toString('base64');
}
export function dec(v: string | null | undefined): string | null {
  if (!v) return null;
  if (!String(v).startsWith(PFX)) return String(v);
  try { return decryptBuf(Buffer.from(String(v).slice(PFX.length), 'base64')).toString('utf8'); } catch { return null; }
}

// Passwords: scrypt
export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString('hex')}$${h.toString('hex')}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [v, salt, hash] = stored.split('$');
  if (v !== 's1') return false;
  const h = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
}

// Signed, expiring tokens (sessions and secure links). Stateless; revocable through a version counter.
export function signToken(payload: Record<string, any>, ttlSeconds: number): string {
  const body = b64u(Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds })));
  const sig = b64u(crypto.createHmac('sha256', secret()).update(body).digest());
  return `${body}.${sig}`;
}
export function verifyToken<T = any>(tok: string | undefined | null): (T & { exp: number }) | null {
  if (!tok || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const exp = b64u(crypto.createHmac('sha256', secret()).update(body).digest());
  const a = Buffer.from(sig), b = Buffer.from(exp);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!p.exp || p.exp < Date.now() / 1000) return null;
    return p;
  } catch { return null; }
}

export const rand = (n = 16) => crypto.randomBytes(n).toString('hex');

// Masking helpers
export const maskAadhaar = (v?: string | null) => (v ? 'XXXX XXXX ' + v.replace(/\D/g, '').slice(-4) : '');
export const maskPan = (v?: string | null) => (v ? v.slice(0, 2) + 'XXXXX' + v.slice(-3) : '');
export const maskAcct = (v?: string | null) => (v ? '•'.repeat(Math.max(0, v.length - 4)) + v.slice(-4) : '');
export const maskGeneric = (v?: string | null) => (v ? '•'.repeat(Math.max(0, v.length - 3)) + v.slice(-3) : '');
