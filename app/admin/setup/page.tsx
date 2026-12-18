import Avatar from '@/components/Avatar';
import Flash from '@/components/Flash';
import { basisLabel, getBallotDefinition, getElection, toLocalInput } from '@/lib/election';
import { getAdmin } from '@/lib/session';
import { addPosition, deleteCandidate, deletePosition, movePosition, saveCandidate, saveSettings } from '../actions';

export default async function Setup({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  // Each page checks access itself: the layout's check alone does not stop this page from rendering.
  const admin = await getAdmin();
  if (!admin) return null;
  const e = await getElection();
  const editable = admin.role === 'officer' && e.status === 'setup';
  const def = await getBallotDefinition();

  return (
    <div className="stack">
      <Flash sp={sp} />
      {!editable && <p className="notice">{e.status !== 'setup' ? 'The ballot is locked. Nothing here can be changed now.' : 'Observers have read-only access.'}</p>}

      <form action={saveSettings} className="card stack">
        <h2>Election settings</h2>
        <fieldset disabled={!editable} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <label>Election title<input name="title" defaultValue={e.title} /></label>
          <div className="grid">
            <label>Voting opens (Lagos time)<input type="datetime-local" name="opens_at" defaultValue={toLocalInput(e.opens_at)} /></label>
            <label>Voting closes (Lagos time)<input type="datetime-local" name="closes_at" defaultValue={toLocalInput(e.closes_at)} /></label>
          </div>
          <h3 style={{ marginTop: '.5rem' }}>Unopposed candidates</h3>
          <p className="muted small" style={{ margin: 0 }}>When only one candidate stands, voters choose Yes or No. The candidate wins only if their approval reaches this threshold.</p>
          <div className="grid">
            <label>Approval needed (%)<input type="number" name="threshold_pct" min={1} max={100} step="0.1" defaultValue={e.threshold_pct} /></label>
            <label>Calculated as
              <select name="threshold_basis" defaultValue={e.threshold_basis}>
                {Object.entries(basisLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <label>Officer approvals for lock / close / publish
            <select name="approvals_required" defaultValue={e.approvals_required}>
              <option value={2}>2 officers (recommended)</option>
              <option value={1}>1 officer</option>
            </select>
          </label>
          {editable && <button className="btn">Save settings</button>}
        </fieldset>
      </form>

      <div className="card stack">
        <h2>Positions &amp; candidates</h2>
        {def.map((p, i) => (
          <section key={p.id} className="card" style={{ background: '#fbfcfb' }}>
            <div className="spread">
              <h3 style={{ margin: 0 }}>{p.name} <span className="muted small">({p.candidates.length === 1 ? 'unopposed: Yes/No vote' : `${p.candidates.length} candidates`})</span></h3>
              {editable && (
                <div className="row">
                  {i > 0 && <form action={movePosition}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="dir" value="up" /><button className="btn secondary small" aria-label="Move up">↑</button></form>}
                  {i < def.length - 1 && <form action={movePosition}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="dir" value="down" /><button className="btn secondary small" aria-label="Move down">↓</button></form>}
                  <form action={deletePosition}><input type="hidden" name="id" value={p.id} /><button className="btn secondary small">Remove position</button></form>
                </div>
              )}
            </div>
            {p.candidates.map((c) => (
              <details key={c.id} style={{ marginTop: '.75rem' }}>
                <summary><span className="row" style={{ display: 'inline-flex' }}><Avatar name={c.name} src={c.photo_url} /> {c.name}</span></summary>
                <form action={saveCandidate} className="stack" style={{ marginTop: '.5rem' }}>
                  <fieldset disabled={!editable} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
                    <input type="hidden" name="id" value={c.id} />
                    <label>Name<input name="name" defaultValue={c.name} required /></label>
                    <label>Manifesto<textarea name="manifesto" defaultValue={c.manifesto} style={{ fontFamily: 'inherit' }} maxLength={2000} /></label>
                    <label>Photo link (https://…)<input name="photo_url" defaultValue={c.photo_url} /></label>
                    {editable && <div className="row"><button className="btn small">Save</button></div>}
                  </fieldset>
                </form>
                {editable && <form action={deleteCandidate}><input type="hidden" name="id" value={c.id} /><button className="linkbtn small" style={{ color: 'var(--red)' }}>Remove {c.name}</button></form>}
              </details>
            ))}
            {editable && (
              <details style={{ marginTop: '.75rem' }}>
                <summary>+ Add candidate</summary>
                <form action={saveCandidate} className="stack" style={{ marginTop: '.5rem' }}>
                  <input type="hidden" name="position_id" value={p.id} />
                  <label>Name<input name="name" required /></label>
                  <label>Manifesto<textarea name="manifesto" style={{ fontFamily: 'inherit' }} maxLength={2000} /></label>
                  <label>Photo link (https://…, optional)<input name="photo_url" /></label>
                  <button className="btn small">Add candidate</button>
                </form>
              </details>
            )}
          </section>
        ))}
        {editable && (
          <form action={addPosition} className="row">
            <input name="name" placeholder="New position, e.g. President" style={{ flex: 1, minWidth: 200 }} required />
            <button className="btn">Add position</button>
          </form>
        )}
      </div>
    </div>
  );
}
