import { NextResponse, NextRequest } from 'next/server';
// Adds the pathname header (for active nav) and gates private areas on the presence of a session cookie.
// Real verification (signature, expiry, active user, role) happens server-side in requireUser()/guard().
export function middleware(req: NextRequest) {
  const p = req.nextUrl.pathname;
  const publicPath = p.startsWith('/login') || p.startsWith('/offer/') || p.startsWith('/onboard/') || p.startsWith('/joining/') || p.startsWith('/api/cron') || p.startsWith('/_next') || p.startsWith('/api/public');
  if (process.env.OPEN_ACCESS !== 'false' && p.startsWith('/login')) return NextResponse.redirect(new URL('/dashboard', req.url));
  if (process.env.OPEN_ACCESS === 'false' && !publicPath && !req.cookies.get('vp_session')) return NextResponse.redirect(new URL('/login', req.url));
  const h = new Headers(req.headers); h.set('x-pathname', p);
  return NextResponse.next({ request: { headers: h } });
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
