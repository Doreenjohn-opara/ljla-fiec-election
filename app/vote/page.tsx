import Link from 'next/link';
import { fmt, getBallotDefinition, getElection, phaseOf } from '@/lib/election';
import Ballot from './Ballot';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ballot' };

export default async function VotePage() {
  const e = await getElection();
  const phase = phaseOf(e);
  if (phase !== 'open') {
    return (
      <main className="narrow"><div className="card">
        <h1>Voting is not open</h1>
        <p>{phase === 'upcoming' ? `Voting opens ${fmt(e.opens_at)}.` : 'Voting is closed.'}</p>
        <Link className="btn secondary" href="/">Back to home</Link>
      </div></main>
    );
  }
  const positions = (await getBallotDefinition()).filter((p) => p.candidates.length > 0);
  return <main className="narrow"><Ballot positions={positions} closesAt={e.closes_at ? new Date(e.closes_at).toISOString() : null} /></main>;
}
