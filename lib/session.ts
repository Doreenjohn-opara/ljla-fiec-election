import 'server-only';
import { cache } from 'react';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { q } from './db';

const COOKIE = 'fiec_session';

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 24 || s.startsWith('change-me')) {
    if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is missing or too short');
    return new TextEncoder().encode('dev-only-secret-do-not-use-in-production');
  }
  return new TextEncoder().encode(s);
}
export function secretBytes() {
  return secret();
}

export const allowedDomain = () => (process.env.ALLOWED_DOMAIN || 'ljla.academy').toLowerCase();
export const isAllowedEmail = (email: string) => email.toLowerCase().endsWith('@' + allowedDomain());

export type Session = { email: string; name: string };

export async function createSession(s: Session) {
  const token = await new SignJWT({ name: s.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(s.email.toLowerCase())
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 2,
  });
}

export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return { email: String(payload.sub), name: String(payload.name || '') };
  } catch {
    return null;
  }
});

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export type Role = 'officer' | 'observer';
export async function getRole(email: string): Promise<Role | null> {
  const boot = (process.env.FIEC_OFFICERS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (boot.includes(email.toLowerCase())) return 'officer';
  const rows = await q<{ role: Role }>('select role from admins where email = $1', [email.toLowerCase()]);
  return rows[0]?.role ?? null;
}

export const getAdmin = cache(async (): Promise<(Session & { role: Role }) | null> => {
  const s = await getSession();
  if (!s) return null;
  const role = await getRole(s.email);
  return role ? { ...s, role } : null;
});

export async function requireOfficer() {
  const a = await getAdmin();
  if (!a || a.role !== 'officer') throw new Error('Only FIEC officers can do this.');
  return a;
}

export const devLoginEnabled = () => process.env.DEV_LOGIN === 'true' && process.env.NODE_ENV !== 'production';
