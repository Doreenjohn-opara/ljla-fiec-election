import ResultsView from '@/components/ResultsView';
import PrintButton from '@/components/PrintButton';
import { computeResults, fmt, getElection, phaseOf } from '@/lib/election';
import { getAdmin } from '@/lib/session';

export default async function AdminResults() {
  if (!(await getAdmin())) return null;
  const e = await getElection();
  const phase = phaseOf(e);
  if (phase !== 'closed' && phase !== 'published') {
    return <div className="card"><h2>Results are sealed</h2><p className="muted">Results can only be seen after voting closes ({fmt(e.closes_at)}). This stops anyone leaking or reacting to partial results.</p></div>;
  }
  const r = await computeResults();
  return (
    <div className="stack">
      <div className="spread no-print">
        <span className={`pill ${phase === 'published' ? '' : 'warn'}`}>{phase === 'published' ? 'Published' : 'Provisional: not yet published'}</span>
        <div className="row">
          <PrintButton />
          <a className="btn secondary small" href="/api/export/results">Results CSV</a>
          <a className="btn secondary small" href="/api/export/ballots">Anonymous ballots CSV</a>
        </div>
      </div>
      <div className="card">
        <h1>Result sheet: {e.title}</h1>
        <p className="muted">LJLA Independent Electoral Committee (FIEC) · {phase === 'published' ? `Published ${fmt(e.published_at)}` : 'Provisional'}</p>
      </div>
      <ResultsView r={r} />
      <div className="card">
        <h3>Certification</h3>
        <p className="small">We certify that these results were produced by the FIEC electronic voting system and checked against the anonymous ballot record.</p>
        <div className="grid" style={{ marginTop: '2rem' }}>
          {['FIEC Chair', 'FIEC Officer', 'Observer'].map((t) => <div key={t}><hr /><span className="small">{t}: name, signature &amp; date</span></div>)}
        </div>
      </div>
    </div>
  );
}
