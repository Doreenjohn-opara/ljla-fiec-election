import Link from 'next/link';
import Countdown from '@/components/Countdown';
import { fmt, getBallotDefinition, getElection, phaseOf } from '@/lib/election';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const e = await getElection();
  const phase = phaseOf(e);
  const positions = phase === 'setup' ? [] : await getBallotDefinition();

  return (
    <main>
      <section className="card hero">
        <span className="pill gold-pill" style={{ background: 'var(--gold)', color: 'var(--navy)' }}>
          {({ setup: 'Being prepared', upcoming: 'Voting opens soon', open: 'Voting is open', closed: 'Voting has closed', published: 'Results published' } as const)[phase]}
        </span>
        <h1 style={{ marginTop: '.6rem' }}>{e.title}</h1>
        <p className="muted">Conducted by the LJLA Independent Electoral Committee (FIEC)</p>
        {phase === 'upcoming' && e.opens_at && <Countdown to={new Date(e.opens_at).toISOString()} label="Voting opens" />}
        {phase === 'open' && e.closes_at && <Countdown to={new Date(e.closes_at).toISOString()} label="Voting closes" />}
        <div className="row" style={{ marginTop: '1rem' }}>
          {phase === 'open' && <Link className="btn gold" href="/claim">Vote now</Link>}
          {phase === 'open' && <Link className="btn secondary" href="/vote">I already have my voting code</Link>}
          {phase === 'published' && <Link className="btn gold" href="/results">See the results</Link>}
          {phase !== 'setup' && <Link className="btn secondary" href="/candidates">Meet the candidates</Link>}
        </div>
      </section>

      <div className="grid">
        <div className="card">
          <h2>When</h2>
          <p><b>Opens:</b> {fmt(e.opens_at)}<br /><b>Closes:</b> {fmt(e.closes_at)}</p>
          {phase === 'setup' && <p className="muted small">FIEC will announce the dates soon.</p>}
        </div>
        <div className="card">
          <h2>Positions</h2>
          {positions.length ? (
            <ul>{positions.map((p) => <li key={p.id}>{p.name} <span className="muted small">({p.candidates.length === 1 ? 'unopposed' : `${p.candidates.length} candidates`})</span></li>)}</ul>
          ) : <p className="muted">To be announced.</p>}
        </div>
      </div>

      <div className="card">
        <h2>How voting works</h2>
        <ol className="stack" style={{ paddingLeft: '1.2rem' }}>
          <li><b>Sign in with your @ljla.academy Google account.</b> FIEC checks that you are on the Vanguards voter roll.</li>
          <li><b>Get your private voting code.</b> You are then signed out. The code is not linked to your name, so nobody can tell how you voted.</li>
          <li><b>Vote with your code.</b> Choose one candidate per position. For an unopposed candidate, vote Yes or No. You can also abstain.</li>
          <li><b>Keep your receipt.</b> After the results are published, you can check that your receipt is on the list of counted ballots.</li>
        </ol>
        <p className="muted small">Each voter gets one code, and each code works only once. Once you submit your ballot you can&apos;t change it.</p>
      </div>
    </main>
  );
}
