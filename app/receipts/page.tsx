import { q } from '@/lib/db';
import { getElection, phaseOf } from '@/lib/election';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Check your receipt' };

export default async function Receipts({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const e = await getElection();
  if (phaseOf(e) !== 'published') {
    return <main className="narrow"><div className="card"><h1>Check your receipt</h1><p className="muted">The list of counted receipts is published along with the results.</p></div></main>;
  }
  const { r } = await searchParams;
  const all = await q<{ receipt: string }>('select receipt from receipts order by receipt');
  const wanted = (r || '').trim().toUpperCase();
  const found = wanted ? all.some((x) => x.receipt === wanted) : null;
  return (
    <main className="narrow">
      <div className="card stack">
        <h1>Check your receipt</h1>
        <form className="row" method="get">
          <input name="r" defaultValue={r} placeholder="R-XXXXX-XXXXX" style={{ flex: 1, fontFamily: 'ui-monospace, monospace' }} autoComplete="off" />
          <button className="btn">Check</button>
        </form>
        {found === true && <p className="ok">✅ <b>{wanted}</b> is on the list. Your ballot was counted.</p>}
        {found === false && <p className="alert">❌ <b>{wanted}</b> is not on the list. Check for typos, then report it to FIEC within the dispute window.</p>}
      </div>
      <div className="card">
        <h2>All {all.length} counted receipts</h2>
        <p className="muted small">Receipts are not linked to how anyone voted.</p>
        <div style={{ columns: 2, fontFamily: 'ui-monospace, monospace', fontSize: '.85rem' }}>
          {all.map((x) => <div key={x.receipt}>{x.receipt}</div>)}
        </div>
      </div>
    </main>
  );
}
