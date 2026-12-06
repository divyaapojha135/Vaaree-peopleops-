import { NextRequest, NextResponse } from 'next/server';
import { tick } from '@/lib/automation';
import crypto from 'node:crypto';

export const dynamic = 'force-dynamic';
// For external schedulers (Vercel Cron, Supabase pg_cron + http, GitHub Actions…): GET/POST with  Authorization: Bearer $CRON_SECRET
async function handler(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const got = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!secret || got.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(secret))) return new NextResponse('Unauthorized', { status: 401 });
  return NextResponse.json(await tick());
}
export const GET = handler, POST = handler;
