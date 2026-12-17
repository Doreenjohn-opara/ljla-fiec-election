import { NextRequest, NextResponse } from 'next/server';
import { tx } from '@/lib/db';
import { getBallotDefinition, getElection, hashCode, newBallotId, newReceipt, phaseOf } from '@/lib/election';

type Body = { code?: string; selections?: Record<string, string> };

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Body;
  if (!body.code || !body.selections || typeof body.selections !== 'object') {
    return NextResponse.json({ ok: false, error: 'Incomplete ballot.' }, { status: 400 });
  }
  try {
    const out = await tx(async (query) => {
      const e = await getElection(query);
      if (phaseOf(e) !== 'open') return { ok: false, error: 'Voting is not open right now.' };

      const [token] = await query<{ used: boolean }>('select used from tokens where code_hash = $1 for update', [hashCode(body.code!)]);
      if (!token) return { ok: false, error: 'That voting code was not recognised.' };
      if (token.used) return { ok: false, error: 'That voting code has already been used.' };

      // Validate one choice per position against the locked ballot.
      const def = await getBallotDefinition(query);
      const rows: { position_id: number; candidate_id: number | null; choice: string }[] = [];
      for (const p of def) {
        if (p.candidates.length === 0) continue;
        const v = body.selections![String(p.id)];
        if (v === 'abstain') rows.push({ position_id: p.id, candidate_id: null, choice: 'abstain' });
        else if (p.candidates.length === 1 && (v === 'yes' || v === 'no')) rows.push({ position_id: p.id, candidate_id: p.candidates[0].id, choice: v });
        else if (p.candidates.length > 1 && p.candidates.some((c) => String(c.id) === v)) rows.push({ position_id: p.id, candidate_id: Number(v), choice: 'candidate' });
        else return { ok: false, error: `Please make a choice for ${p.name}.` };
      }

      const ballotId = newBallotId();
      for (const r of rows) {
        await query('insert into votes (ballot_id, position_id, candidate_id, choice) values ($1,$2,$3,$4)', [ballotId, r.position_id, r.candidate_id, r.choice]);
      }
      await query('update tokens set used = true where code_hash = $1', [hashCode(body.code!)]);
      const receipt = newReceipt();
      await query('insert into receipts (receipt) values ($1)', [receipt]);
      return { ok: true, receipt };
    });
    return NextResponse.json(out);
  } catch (err) {
    // Serialization conflict (e.g. the same code submitted twice at the same moment): only one wins.
    console.error('ballot submit failed', (err as Error).message);
    return NextResponse.json({ ok: false, error: 'Your ballot could not be recorded. Please try again.' }, { status: 409 });
  }
}
