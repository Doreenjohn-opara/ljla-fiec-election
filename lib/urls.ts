import type { NextRequest } from 'next/server';
export const appUrl = (req: NextRequest) => (process.env.APP_URL || req.nextUrl.origin).replace(/\/$/, '');
/** Only allow redirects to paths on this site. */
export const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/claim');
