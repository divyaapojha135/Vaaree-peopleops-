'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import * as ob from '@/lib/onboarding';
import { kick } from '@/lib/jobs';
import { q } from '@/lib/db';
import { PRIVACY_NOTICE } from '@/lib/schema';
import { automation } from '@/lib/core';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
async function wrap(path: string, fn: () => Promise<string | void>): Promise<never> {
  let msg = '', err = '';
  try { msg = (await fn()) || 'Saved'; } catch (e: any) { if (e?.digest?.startsWith?.('NEXT_REDIRECT')) throw e; err = e.message || 'Something went wrong'; }
  revalidatePath(path);
  redirect(`${path}?${err ? 'err=' + encodeURIComponent(err) : 'ok=' + encodeURIComponent(msg)}`);
}
async function cand(kind: 'offer' | 'onboard' | 'joining', tok: string) {
  const r = await ob.candidateFromToken(kind, tok);
  if (!r.c) throw new Error(r.error!);
  return r.c;
}

export async function offerRespond(fd: FormData) {
  const tok = s(fd, 'token');
  await wrap(`/offer/${tok}`, async () => {
    const c = await cand('offer', tok);
    if (s(fd, 'decision') === 'accept') { await ob.acceptOffer(c.id); return 'Thank you! Your offer is accepted.'; }
    await ob.declineOffer(c.id, s(fd, 'reason')); return 'You have declined the offer.';
  });
}
export async function consentAction(fd: FormData) {
  const tok = s(fd, 'token');
  await wrap(`/onboard/${tok}`, async () => {
    const c = await cand('onboard', tok);
    if (!fd.get('agree')) throw new Error('Please tick the consent box to continue');
    const a = await automation();
    await q('UPDATE candidates SET consent_at=now() WHERE id=$1', [c.id]);
    await q('INSERT INTO consents(subject_type,subject_id,notice_version) VALUES($1,$2,$3)', ['candidate', c.id, a.notice_version]);
  });
}
export async function saveFormAction(fd: FormData) {
  const tok = s(fd, 'token');
  await wrap(`/onboard/${tok}`, async () => {
    const c = await cand('onboard', tok);
    const answers: Record<string, any> = {};
    for (const k of new Set([...fd.keys()])) if (k.startsWith('q_')) { const all = fd.getAll(k).map(String); answers[k.slice(2)] = all.length > 1 ? all : all[0]; }
    const submit = fd.get('intent') === 'submit';
    await ob.saveOnboardingForm(c.id, answers, submit, 'candidate');
    return submit ? 'Onboarding form submitted' : 'Draft saved';
  });
}
export async function savePfAction(fd: FormData) {
  const tok = s(fd, 'token');
  await wrap(`/onboard/${tok}`, async () => {
    const c = await cand('onboard', tok);
    const input: Record<string, string> = {};
    for (const [k, v] of fd.entries()) if (k.startsWith('pf_')) input[k.slice(3)] = String(v);
    const submit = fd.get('intent') === 'submit';
    await ob.savePfForm(c.id, input, submit, 'candidate');
    return submit ? 'PF details submitted' : 'Draft saved';
  });
}
export async function uploadDocAction(fd: FormData) {
  const tok = s(fd, 'token');
  await wrap(`/onboard/${tok}`, async () => {
    const c = await cand('onboard', tok);
    await ob.uploadDocument(c.id, s(fd, 'doc'), fd.get('file') as File, 'candidate');
    await kick();
    return 'Document uploaded';
  });
}
export async function firstTimeAction(fd: FormData) {
  const tok = s(fd, 'token');
  await wrap(`/onboard/${tok}`, async () => {
    const c = await cand('onboard', tok);
    if (c.first_time_status === 'Approved' && fd.get('on') === '0') throw new Error('Contact Payroll to change an approved exception');
    await ob.setFirstTime(c.id, fd.get('on') === '1', 'candidate');
    return fd.get('on') === '1' ? 'Marked as first-time employment. Payroll will review.' : 'Exception removed';
  });
}
export async function day1Action(fd: FormData) {
  const tok = s(fd, 'token');
  await wrap(`/joining/${tok}`, async () => {
    const c = await cand('joining', tok);
    const input: Record<string, string> = {};
    for (const [k, v] of fd.entries()) if (k.startsWith('d_')) input[k.slice(2)] = String(v);
    if (!fd.get('declare')) throw new Error('Please confirm the declaration');
    await ob.submitDay1(c.id, input, 'employee');
    await kick();
    return 'Thank you! Your HR details have been submitted. Welcome to Vaaree.';
  });
}
