'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import CopyButton from '@/components/CopyButton';

type Cand = { id: number; name: string; manifesto: string; photo_url: string };
type Pos = { id: number; name: string; candidates: Cand[] };

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export default function Ballot({ positions, closesAt }: { positions: Pos[]; closesAt: string | null }) {
  const [step, setStep] = useState<'code' | 'ballot' | 'review' | 'done'>('code');
  const [code, setCode] = useState('');
  const [sel, setSel] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [order, setOrder] = useState<Pos[]>(positions);

  useEffect(() => {
    // Candidate order is shuffled independently for every voter.
    setOrder(positions.map((p) => ({ ...p, candidates: shuffle(p.candidates) })));
    const saved = sessionStorage.getItem('fiec_code');
    if (saved) setCode(saved);
  }, [positions]);

  const missing = useMemo(() => order.filter((p) => !sel[p.id]), [order, sel]);

  const label = (p: Pos) => {
    const v = sel[p.id];
    if (v === 'abstain') return 'Abstain';
    if (v === 'yes') return `YES to ${p.candidates[0].name}`;
    if (v === 'no') return `NO to ${p.candidates[0].name}`;
    return p.candidates.find((c) => String(c.id) === v)?.name ?? '—';
  };

  async function checkCode(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true); setError('');
    const r = await fetch('/api/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }).then((x) => x.json());
    setBusy(false);
    if (r.ok) setStep('ballot'); else setError(r.error);
  }

  async function submit() {
    setBusy(true); setError('');
    const r = await fetch('/api/ballot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, selections: sel }) })
      .then((x) => x.json()).catch(() => ({ ok: false, error: 'Network error. Check your connection and try again.' }));
    setBusy(false);
    if (r.ok) { setReceipt(r.receipt); setStep('done'); sessionStorage.removeItem('fiec_code'); window.scrollTo(0, 0); }
    else setError(r.error);
  }

  const steps = (
    <div className="steps"><span>Sign in</span><span className={step === 'code' ? 'on' : ''}>Your code</span>
      <span className={step === 'ballot' || step === 'review' ? 'on' : ''}>Ballot</span><span className={step === 'done' ? 'on' : ''}>Receipt</span></div>
  );

  if (step === 'code') {
    return (
      <form className="card stack" onSubmit={checkCode} data-nobusy>
        {steps}
        <h1>Enter your voting code</h1>
        <label>Voting code
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="VNG-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} required style={{ fontFamily: 'ui-monospace, monospace', fontSize: '1.2rem', letterSpacing: '.08em' }} />
        </label>
        {error && <p className="alert">{error}</p>}
        <button className="btn block" disabled={busy}>{busy ? 'Checking…' : 'Open my ballot'}</button>
        <p className="muted small">No code yet? <Link href="/claim">Sign in to get one</Link>.</p>
      </form>
    );
  }

  if (step === 'done') {
    return (
      <div className="card stack">
        {steps}
        <h1>✅ Your vote has been recorded</h1>
        <p>Thank you for voting. Keep this receipt number. When results are published, you can check that it is on the list of counted ballots.</p>
        <div className="code">{receipt}</div>
        <div className="row"><CopyButton text={receipt} label="Copy receipt" /><Link className="btn secondary small" href="/">Back to home</Link></div>
        <p className="muted small">Your receipt proves your ballot was counted. It does not show who you voted for.</p>
      </div>
    );
  }

  if (step === 'review') {
    return (
      <div className="card stack">
        {steps}
        <h1>Check your choices</h1>
        <table><tbody>
          {order.map((p) => <tr key={p.id}><th style={{ width: '40%' }}>{p.name}</th><td><b>{label(p)}</b></td></tr>)}
        </tbody></table>
        <p className="notice">Once you submit, your ballot is final and cannot be changed.</p>
        {error && <p className="alert">{error}</p>}
        <div className="row">
          <button className="btn secondary" onClick={() => setStep('ballot')} disabled={busy}>Change my choices</button>
          <button className="btn" style={{ flex: 1 }} onClick={submit} disabled={busy}>{busy ? 'Submitting…' : 'Submit my ballot'}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="card">{steps}<h1>Your ballot</h1>
        <p className="muted small">Pick one option per position. Candidates are shown in random order.{closesAt && <> Voting closes {new Date(closesAt).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' })} WAT.</>}</p>
      </div>
      {order.map((p) => {
        const unopposed = p.candidates.length === 1;
        const options = unopposed
          ? [
            { v: 'yes', who: `Yes: ${p.candidates[0].name}`, why: 'I approve this candidate for the position', c: p.candidates[0] },
            { v: 'no', who: 'No', why: 'I do not approve this candidate', c: null },
          ]
          : p.candidates.map((c) => ({ v: String(c.id), who: c.name, why: c.manifesto, c }));
        return (
          <fieldset key={p.id} className="card stack" style={{ border: '1px solid var(--line)' }}>
            <legend className="sr-only" />
            <div className="spread"><h2 style={{ margin: 0 }}>{p.name}</h2>{unopposed && <span className="pill navy">Unopposed</span>}</div>
            {unopposed && <p className="muted small" style={{ margin: 0 }}>Only one candidate is standing. They need enough Yes votes to reach the threshold FIEC has set.</p>}
            {options.map((o) => (
              <label key={o.v} className={`option${sel[p.id] === o.v ? ' sel' : ''}`}>
                <input type="radio" name={`p${p.id}`} checked={sel[p.id] === o.v} onChange={() => setSel({ ...sel, [p.id]: o.v })} />
                {o.c && <Avatar name={o.c.name} src={o.c.photo_url} />}
                <span><span className="who">{o.who}</span>{o.why && <span className="why" style={{ display: 'block', whiteSpace: 'pre-wrap' }}>{o.why.length > 220 ? o.why.slice(0, 220) + '…' : o.why}</span>}</span>
              </label>
            ))}
            <label className={`option${sel[p.id] === 'abstain' ? ' sel' : ''}`}>
              <input type="radio" name={`p${p.id}`} checked={sel[p.id] === 'abstain'} onChange={() => setSel({ ...sel, [p.id]: 'abstain' })} />
              <span><span className="who">Abstain</span><span className="why" style={{ display: 'block' }}>I don&apos;t wish to vote for this position</span></span>
            </label>
          </fieldset>
        );
      })}
      {missing.length > 0 && <p className="notice">Still to choose: {missing.map((p) => p.name).join(', ')}</p>}
      <button className="btn block" disabled={missing.length > 0} onClick={() => { setStep('review'); window.scrollTo(0, 0); }}>Review my ballot</button>
    </div>
  );
}
