import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { encryptBuf, decryptBuf } from './crypto';
import { q, one } from './db';

const dir = () => { const d = path.resolve(process.env.STORAGE_DIR || './storage'); fs.mkdirSync(d, { recursive: true }); return d; };
export const ALLOWED = new Map([['application/pdf', 'pdf'], ['image/jpeg', 'jpg'], ['image/png', 'png']]);
export const MAX_BYTES = 5 * 1024 * 1024;

export function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 4).toString() === '%PDF') return 'application/pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}
export async function saveUpload(file: File, meta: { owner_type: string; owner_id: number | null; kind: string; by: string }, allowDocx = false) {
  if (!file || !file.size) throw new Error('No file selected');
  if (file.size > MAX_BYTES) throw new Error('File is larger than 5 MB');
  const buf = Buffer.from(await file.arrayBuffer());
  let mime = sniff(buf);
  if (!mime && allowDocx && buf.subarray(0, 2).toString() === 'PK') mime = 'application/octet-stream';
  if (!mime) throw new Error('Only PDF, JPG or PNG files are accepted');
  const key = crypto.randomUUID() + '.bin';
  fs.writeFileSync(path.join(dir(), key), encryptBuf(buf), { mode: 0o600 });
  const safeName = file.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  const r = await one<{ id: number }>('INSERT INTO files(owner_type,owner_id,kind,file_name,mime,size,storage_key,uploaded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [meta.owner_type, meta.owner_id, meta.kind, safeName, mime, buf.length, key, meta.by]);
  return r!.id;
}
export async function readFileById(id: number) {
  const f = await one<any>('SELECT * FROM files WHERE id=$1', [id]);
  if (!f) return null;
  return { meta: f, data: decryptBuf(fs.readFileSync(path.join(dir(), f.storage_key))) };
}
export async function deleteFileById(id: number) {
  const f = await one<any>('SELECT * FROM files WHERE id=$1', [id]);
  if (!f) return;
  try { fs.unlinkSync(path.join(dir(), f.storage_key)); } catch {}
  await q('DELETE FROM files WHERE id=$1', [id]);
}
