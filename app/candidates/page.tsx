import Avatar from '@/components/Avatar';
import { getBallotDefinition, getElection, phaseOf } from '@/lib/election';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Candidates' };

export default async function Candidates() {
  const e = await getElection();
  if (phaseOf(e) === 'setup') {
    return <main><div className="card"><h1>Candidates</h1><p className="muted">FIEC will publish the final candidate list when the election is scheduled.</p></div></main>;
  }
  const positions = await getBallotDefinition();
  return (
    <main>
      <h1>Meet the candidates</h1>
      <p className="muted">Candidates are listed alphabetically here. On the ballot, their order is shuffled for each voter.</p>
      {positions.map((p) => (
        <section key={p.id} className="card">
          <div className="spread"><h2>{p.name}</h2>{p.candidates.length === 1 && <span className="pill navy">Unopposed: Yes/No vote</span>}</div>
          <div className="stack">
            {[...p.candidates].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
              <div key={c.id} className="row" style={{ alignItems: 'flex-start' }}>
                <Avatar name={c.name} src={c.photo_url} large />
                <div style={{ flex: 1, minWidth: 200 }}>
                  <h3>{c.name}</h3>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{c.manifesto || <span className="muted">No manifesto submitted.</span>}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
