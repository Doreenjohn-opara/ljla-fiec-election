import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { computeResults, getElection, phaseOf } from '@/lib/election';
import { getAdmin } from '@/lib/session';

const csv = (rows: (string | number | null)[][]) =>
  rows.map((r) => r.map((c) => {
    const s = c === null ? '' : String(c);
    return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n') + '\n';

const file = (name: string, body: string) =>
  new NextResponse(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}"` } });

async function anonymousBallots() {
  const rows = await q<{ ballot_id: string; position: string; choice: string; candidate: string | null }>(`
    select v.ballot_id, p.name as position, v.choice, c.name as candidate
    from votes v join positions p on p.id = v.position_id left join candidates c on c.id = v.candidate_id
    order by v.ballot_id, p.sort, p.id`);
  return csv([['ballot_id', 'position', 'choice', 'candidate'], ...rows.map((r) => [r.ballot_id, r.position, r.choice, r.candidate])]);
}

export async function GET(_: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const phase = phaseOf(await getElection());

  if (kind === 'public-ballots') {
    if (phase !== 'published') return new NextResponse('Not available until results are published.', { status: 403 });
    return file('ljla-fiec-anonymous-ballots.csv', await anonymousBallots());
  }

  const admin = await getAdmin();
  if (!admin) return new NextResponse('Forbidden', { status: 403 });
  const sealed = phase !== 'closed' && phase !== 'published';

  switch (kind) {
    case 'voters': {
      const rows = await q<{ email: string; full_name: string; code_issued: boolean }>('select * from voters order by full_name, email');
      return file('voter-roll.csv', csv([['email', 'full_name', 'code_collected'], ...rows.map((r) => [r.email, r.full_name, r.code_issued ? 'yes' : 'no'])]));
    }
    case 'audit': {
      const rows = await q<{ id: number; at: Date; actor: string; action: string; details: string; prev_hash: string; hash: string }>('select * from audit_log order by id');
      return file('audit-log.csv', csv([['id', 'at_utc', 'actor', 'action', 'details', 'prev_hash', 'hash'], ...rows.map((r) => [r.id, new Date(r.at).toISOString(), r.actor, r.action, r.details, r.prev_hash, r.hash])]));
    }
    case 'ballots':
      if (sealed) return new NextResponse('Sealed until voting closes.', { status: 403 });
      return file('anonymous-ballots.csv', await anonymousBallots());
    case 'results': {
      if (sealed) return new NextResponse('Sealed until voting closes.', { status: 403 });
      const r = await computeResults();
      const out: (string | number | null)[][] = [['position', 'type', 'option', 'votes', 'percent', 'outcome']];
      for (const p of r.positions) {
        if (p.kind === 'contested') for (const c of p.candidates) out.push([p.position.name, 'contested', c.name, c.votes, c.pct.toFixed(1), p.winner?.id === c.id ? 'WINNER' : '']);
        if (p.kind === 'unopposed') { out.push([p.position.name, 'unopposed', `YES ${p.candidates[0].name}`, p.yes, (p.approvalPct ?? 0).toFixed(1), p.outcome]); out.push([p.position.name, 'unopposed', 'NO', p.no, null, '']); }
        if (p.kind !== 'empty') out.push([p.position.name, p.kind, 'ABSTAIN', p.abstain, null, '']);
      }
      out.push(['TURNOUT', '', `${r.ballots} of ${r.eligible}`, r.ballots, r.turnoutPct.toFixed(1), '']);
      return file('results.csv', csv(out));
    }
  }
  return new NextResponse('Not found', { status: 404 });
}
