import { basisLabel, fmt, type computeResults } from '@/lib/election';

type R = Awaited<ReturnType<typeof computeResults>>;

export default function ResultsView({ r }: { r: R }) {
  return (
    <div className="stack">
      <div className="grid stats">
        <div className="card stat"><b>{r.ballots}</b><span>ballots cast</span></div>
        <div className="card stat"><b>{r.eligible}</b><span>eligible voters</span></div>
        <div className="card stat"><b>{r.turnoutPct.toFixed(1)}%</b><span>turnout</span></div>
      </div>
      {r.positions.filter((p) => p.kind !== 'empty').map((p) => (
        <section key={p.position.id} className="card">
          <div className="spread">
            <h2 style={{ margin: 0 }}>{p.position.name}</h2>
            <span className={`pill ${p.winner ? '' : p.tie ? 'warn' : 'bad'}`}>{p.winner ? `Winner: ${p.winner.name}` : p.tie ? 'Tie' : 'No winner'}</span>
          </div>
          <p className="muted small" style={{ marginTop: '.5rem' }}>{p.outcome}</p>
          {p.kind === 'contested' ? (
            <table><thead><tr><th>Candidate</th><th>Votes</th><th style={{ width: '40%' }}>Share of valid votes</th></tr></thead><tbody>
              {p.candidates.map((c) => (
                <tr key={c.id}><td>{c.name}{p.winner?.id === c.id && ' 🏆'}</td><td>{c.votes}</td>
                  <td><div className="row" style={{ flexWrap: 'nowrap' }}><div className="bar" style={{ flex: 1 }}><div style={{ width: `${c.pct}%` }} /></div><span className="small">{c.pct.toFixed(1)}%</span></div></td></tr>
              ))}
              <tr><td className="muted">Abstained</td><td className="muted">{p.abstain}</td><td /></tr>
            </tbody></table>
          ) : (
            <table><tbody>
              <tr><td>Yes to {p.candidates[0].name}</td><td><b>{p.yes}</b></td></tr>
              <tr><td>No</td><td>{p.no}</td></tr>
              <tr><td className="muted">Abstained</td><td className="muted">{p.abstain}</td></tr>
              <tr><td>Approval</td><td><b>{(p.approvalPct ?? 0).toFixed(1)}%</b> <span className="muted small">(threshold {r.election.threshold_pct}%: {basisLabel[r.election.threshold_basis]})</span></td></tr>
            </tbody></table>
          )}
        </section>
      ))}
      <p className="muted small">Voting: {fmt(r.election.opens_at)} to {fmt(r.election.closes_at)}.{r.election.published_at && ` Results published ${fmt(r.election.published_at)}.`}</p>
    </div>
  );
}
