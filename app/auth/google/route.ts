import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { allowedDomain, devLoginEnabled } from '@/lib/session';
import { appUrl, safeNext } from '@/lib/urls';

export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get('next'));
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    if (devLoginEnabled()) return NextResponse.redirect(new URL(`/auth/dev?next=${encodeURIComponent(next)}`, appUrl(req)));
    return new NextResponse('Google sign-in is not configured (GOOGLE_CLIENT_ID missing).', { status: 500 });
  }
  const state = randomBytes(16).toString('hex');
  const nonce = randomBytes(16).toString('hex');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${appUrl(req)}/auth/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    hd: allowedDomain(),
    prompt: 'select_account',
    state,
    nonce,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set('fiec_oauth', JSON.stringify({ state, nonce, next }), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 600,
  });
  return res;
}
