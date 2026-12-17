import { NextRequest, NextResponse } from 'next/server';
import { appUrl } from '@/lib/urls';

export async function POST(req: NextRequest) {
  const res = NextResponse.redirect(new URL('/', appUrl(req)), 303);
  res.cookies.delete('fiec_session');
  return res;
}
