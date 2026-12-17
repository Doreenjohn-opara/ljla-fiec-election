import { NextRequest, NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { allowedDomain, createSession, isAllowedEmail } from '@/lib/session';
import { appUrl } from '@/lib/urls';

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

function fail(req: NextRequest, msg: string) {
  return NextResponse.redirect(new URL(`/signin-error?reason=${encodeURIComponent(msg)}`, appUrl(req)));
}

export async function GET(req: NextRequest) {
  const raw = req.cookies.get('fiec_oauth')?.value;
  const p = req.nextUrl.searchParams;
  if (!raw) return fail(req, 'Your sign-in session expired. Please try again.');
  const saved = JSON.parse(raw) as { state: string; nonce: string; next: string };
  if (p.get('error')) return fail(req, 'Sign-in was cancelled.');
  if (p.get('state') !== saved.state || !p.get('code')) return fail(req, 'Sign-in could not be verified. Please try again.');

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: p.get('code')!,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${appUrl(req)}/auth/callback`,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenRes.ok) return fail(req, 'Google did not accept the sign-in. Please try again.');
  const { id_token } = (await tokenRes.json()) as { id_token?: string };
  if (!id_token) return fail(req, 'Google did not return an identity.');

  let claims;
  try {
    ({ payload: claims } = await jwtVerify(id_token, JWKS, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: process.env.GOOGLE_CLIENT_ID!,
    }));
  } catch {
    return fail(req, 'Your Google identity could not be verified.');
  }
  const email = String(claims.email || '').toLowerCase();
  if (claims.nonce !== saved.nonce || claims.email_verified !== true || claims.hd !== allowedDomain() || !isAllowedEmail(email)) {
    return fail(req, `Please sign in with your @${allowedDomain()} school account.`);
  }
  await createSession({ email, name: String(claims.name || '') });
  const res = NextResponse.redirect(new URL(saved.next, appUrl(req)));
  res.cookies.delete('fiec_oauth');
  return res;
}
