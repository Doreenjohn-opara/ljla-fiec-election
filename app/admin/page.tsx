import Flash from '@/components/Flash';
import { actionLabels, type LifecycleAction } from '@/lib/actions-meta';
import { q } from '@/lib/db';
import { fmt, getBallotDefinition, getElection, phaseOf, toLocalInput } from '@/lib/election';
import { getAdmin } from '@/lib/session';
import { approveAction, cancelAction, requestAction } from './actions';

type SP = Promise<{ ok?: string; err?: string }>;

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  // Each page checks access itself: the layout's check alone does not stop this page from rendering.
  const admin = await getAdmin();
  if (!admin) return null;
  const officer = admin.role === 'officer';
  const e = await getElection();
  const phase = phaseOf(e);
  const [{ eligible, issued }] = await q<{ eligible: number; issued: number }>(
    'select count(*)::int as eligible, count(*) filter (where code_issued)::int as issued from voters');
  const [{ cast }] = await q<{ cast: number }>('select count(*)::int as cast from receipts');
  const pending = await q<{ id: number; action: LifecycleAction; payload: string; requested_by: string; requested_at: Date }>(
    "select * from pending_actions where status='pending' order by id");
  const def = await getBallotDefinition();

  const checklist = [
    { done: !!(e.opens_at && e.closes_at), text: 'Voting times set' },
    { done: def.length > 0, text: `${def.length} position(s) created` },
    { done: def.length > 0 && def.every((p) => p.candidates.length > 0), text: 'Every position has a candidate' },
    { done: eligible > 0, text: `${eligible} voter(s) on the roll` },
  ];

  const available: LifecycleAction[] =
    phase === 'setup' ? ['schedule'] :
    phase === 'upcoming' ? ['unschedule', 'extend'] :
    phase === 'open' ? ['extend', 'close'] :
    phase === 'closed' ? ['publish'] : [];

  const pct = (n: number) => (eligible ? Math.round((n / eligible) * 100) : 0);

  return (
    <div className="stack">
      <Flash sp={sp} />
      <div className="card">
        <div className="spread">
          <h1 style={{ margin: 0 }}>{e.title}</h1>
          <span className="pill">{({ setup: 'Setup (unlocked)', upcoming: 'Scheduled: not open yet', open: 'VOTING OPEN', closed: 'Voting closed', published: 'Results published' } as const)[phase]}</span>
        </div>
        <p className="muted" style={{ marginTop: '.5rem' }}>Opens {fmt(e.opens_at)} · Closes {fmt(e.closes_at)}</p>
      </div>

      <div className="grid stats">
        <div className="card stat"><b>{eligible}</b><span>eligible voters</span></div>
        <div className="card stat"><b>{issued}</b><span>codes collected ({pct(issued)}%)</span></div>
        <div className="card stat"><b>{cast}</b><span>ballots cast ({pct(cast)}% turnout)</span></div>
      </div>
      {(phase === 'open' || phase === 'upcoming') && (
        <p className="muted small">Live results are hidden from everyone, FIEC included, until voting closes. Only turnout is shown.</p>
      )}

      {pending.length > 0 && (
        <div className="card">
          <h2>Waiting for a second officer</h2>
          {pending.map((p) => (
            <div key={p.id} className="spread" style={{ padding: '.6rem 0', borderBottom: '1px solid var(--line)' }}>
              <div><b>{actionLabels[p.action]}</b>{p.payload && <> → {fmt(p.payload)}</>}<br /><span className="muted small">Requested by {p.requested_by}, {fmt(p.requested_at)}</span></div>
              {officer && (
                <div className="row">
                  {p.requested_by !== admin.email && <form action={approveAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Approve</button></form>}
                  <form action={cancelAction}><input type="hidden" name="id" value={p.id} /><button className="btn secondary small">Cancel</button></form>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {phase === 'setup' && (
        <div className="card">
          <h2>Ready to lock?</h2>
          <ul style={{ listStyle: 'none', paddingLeft: 0 }}>{checklist.map((c) => <li key={c.text}>{c.done ? '✅' : '⬜️'} {c.text}</li>)}</ul>
          <p className="muted small">Locking publishes the candidate list and freezes the ballot, voter roll and settings. Voting then opens and closes automatically at the set times.</p>
        </div>
      )}

      {officer && available.length > 0 && (
        <div className="card">
          <h2>Election controls</h2>
          <p className="muted small">{e.approvals_required > 1 ? 'Each action needs approval from a second FIEC officer.' : 'Single-officer mode: actions take effect immediately.'}</p>
          <div className="stack">
            {available.map((a) => (
              <form key={a} action={requestAction} className="row">
                <input type="hidden" name="action" value={a} />
                {a === 'extend' && <input type="datetime-local" name="closes_at" defaultValue={toLocalInput(e.closes_at)} required style={{ maxWidth: 260 }} />}
                <button className={`btn ${a === 'close' || a === 'unschedule' ? 'secondary' : ''}`}>{actionLabels[a]}</button>
              </form>
            ))}
          </div>
        </div>
      )}

      {officer && phase !== 'open' && (
        <details className="card" style={{ borderColor: '#f3c2c2' }}>
          <summary style={{ color: 'var(--red)' }}>Reset the election (for test runs)</summary>
          <div className="stack" style={{ marginTop: '.75rem' }}>
            <p className="small" style={{ margin: 0 }}>
              Use this after a mock election to start again. The <b>FIEC team</b> and the <b>audit log</b> are always kept, and the reset is recorded in the log.
              {e.approvals_required > 1 && ' A second officer must approve it on this dashboard.'}
            </p>
            <ul className="small" style={{ margin: 0 }}>
              <li><b>Reset votes and codes:</b> deletes all ballots, receipts and voting codes, and unlocks the election. Candidates, voter roll and settings stay, so you can run another test straight away.</li>
              <li><b>Full reset:</b> also deletes all positions, candidates and the voter roll, and clears the voting times and threshold.</li>
            </ul>
            <p className="alert small" style={{ margin: 0 }}>This cannot be undone. Download any results or ballot files you want to keep first.</p>
            {(['reset_votes', 'reset_all'] as const).map((a) => (
              <form key={a} action={requestAction} className="row">
                <input type="hidden" name="action" value={a} />
                <input name="confirm" placeholder="Type RESET" autoComplete="off" required style={{ maxWidth: 150 }} />
                <button className="btn danger">{actionLabels[a]}</button>
              </form>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
