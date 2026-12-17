import Link from 'next/link';
import ResultsView from '@/components/ResultsView';
import { computeResults, fmt, getElection, phaseOf } from '@/lib/election';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Results' };

export default async function Results() {
  const e = await getElection();
  if (phaseOf(e) !== 'published') {
    return (
      <main><div className="card"><h1>Results</h1>
        <p className="muted">Results will appear here once FIEC has verified and published them after voting closes{e.closes_at ? ` (${fmt(e.closes_at)})` : ''}.</p>
        <p className="muted small">Nobody, including FIEC, can see any results while voting is open.</p>
      </div></main>
    );
  }
  const r = await computeResults();
  return (
    <main>
      <div className="spread"><h1>Official results</h1>
        <div className="row no-print"><Link className="btn secondary small" href="/receipts">Check my receipt</Link><a className="btn secondary small" href="/api/export/public-ballots">Download anonymous ballots (CSV)</a></div></div>
      <p className="muted">{e.title}. Certified by the LJLA Independent Electoral Committee (FIEC).</p>
      <ResultsView r={r} />
      <div className="card small">
        <h3>Recount it yourself</h3>
        <p className="muted" style={{ margin: 0 }}>The anonymous ballot file lists every ballot under a random ID, with no names, codes, receipts or times. Anyone can add it up and check that these totals are right.</p>
      </div>
    </main>
  );
}
