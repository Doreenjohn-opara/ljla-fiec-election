import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { getElection, hashCode, phaseOf } from '@/lib/election';

/** Checks a voting code without using it up. */
export async function POST(req: NextRequest) {
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  if (phaseOf(await getElection()) !== 'open') return NextResponse.json({ ok: false, error: 'Voting is not open right now.' });
  if (!code || typeof code !== 'string') return NextResponse.json({ ok: false, error: 'Enter your voting code.' });
  const [t] = await q<{ used: boolean }>('select used from tokens where code_hash = $1', [hashCode(code)]);
  if (!t) return NextResponse.json({ ok: false, error: 'That code was not recognised. Check it and try again.' });
  if (t.used) return NextResponse.json({ ok: false, error: 'That code has already been used to vote.' });
  return NextResponse.json({ ok: true });
}
