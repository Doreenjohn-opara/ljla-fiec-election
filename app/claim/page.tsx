import Link from 'next/link';
import { q } from '@/lib/db';
import { fmt, getElection, phaseOf } from '@/lib/election';
import { allowedDomain, getSession } from '@/lib/session';
import ClaimForm from './ClaimForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vote' };

export default async function Claim() {
  const e = await getElection();
  const phase = phaseOf(e);
  const s = await getSession();

  let body: React.ReactNode;
  if (phase !== 'open') {
    body = (
      <>
        <h1>Voting is not open</h1>
        <p>{phase === 'upcoming' ? `Voting opens ${fmt(e.opens_at)}.` : phase === 'setup' ? 'FIEC has not scheduled the election yet.' : 'Voting has closed.'}</p>
        <Link className="btn secondary" href="/">Back to home</Link>
      </>
    );
  } else if (!s) {
    body = (
      <>
        <div className="steps"><span className="on">Sign in</span><span>Your code</span><span>Ballot</span><span>Receipt</span></div>
        <h1>Sign in to vote</h1>
        <p>Use your <b>@{allowedDomain()}</b> Google account. It is only used to check that you&apos;re on the voter roll and haven&apos;t already collected a code.</p>
        <a className="btn block" href="/auth/google?next=/claim">Sign in with Google</a>
        <p className="muted small" style={{ marginTop: '1rem' }}>Already have a voting code? <Link href="/vote">Go to the ballot</Link>.</p>
      </>
    );
  } else {
    const [voter] = await q<{ code_issued: boolean }>('select code_issued from voters where email = $1', [s.email]);
    if (!voter) {
      body = (
        <>
          <h1>You&apos;re not on the voter roll</h1>
          <p>You are signed in as <b>{s.email}</b>, which is not on the Vanguards class voter roll.</p>
          <p className="muted">If you think this is a mistake, contact FIEC before voting closes ({fmt(e.closes_at)}).</p>
          <form action="/auth/signout" method="post"><button className="btn secondary">Sign out and try another account</button></form>
        </>
      );
    } else if (voter.code_issued) {
      body = (
        <>
          <h1>Your code has already been issued</h1>
          <p>A voting code was already issued for <b>{s.email}</b>. Use it to vote if you haven&apos;t yet.</p>
          <p className="muted small">For your anonymity, FIEC can&apos;t see or resend your code. If you didn&apos;t collect it yourself, report this to FIEC right away.</p>
          <div className="row"><Link className="btn" href="/vote">Go to the ballot</Link>
            <form action="/auth/signout" method="post"><button className="btn secondary">Sign out</button></form></div>
        </>
      );
    } else {
      body = <ClaimForm />;
    }
  }
  return <main className="narrow"><div className="card">{body}</div></main>;
}
