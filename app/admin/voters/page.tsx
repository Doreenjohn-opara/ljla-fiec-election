import Flash from '@/components/Flash';
import { q } from '@/lib/db';
import { getElection } from '@/lib/election';
import { allowedDomain, getAdmin } from '@/lib/session';
import { importVoters, removeVoter } from '../actions';
import FileToTextarea from './FileToTextarea';

export default async function Voters({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  // Each page checks access itself: the layout's check alone does not stop this page from rendering.
  const admin = await getAdmin();
  if (!admin) return null;
  const e = await getElection();
  const editable = admin.role === 'officer' && e.status === 'setup';
  const voters = await q<{ email: string; full_name: string; code_issued: boolean }>('select * from voters order by full_name, email');

  return (
    <div className="stack">
      <Flash sp={sp} />
      {editable && (
        <form action={importVoters} className="card stack">
          <h2>Import the class list</h2>
          <p className="muted small" style={{ margin: 0 }}>Paste rows of <code>email, full name</code>, or choose a CSV file. Only @{allowedDomain()} addresses are accepted. Existing voters are updated, not duplicated.</p>
          <FileToTextarea target="csv" />
          <textarea id="csv" name="csv" placeholder={`ada.obi@${allowedDomain()}, Ada Obi\ntunde.bello@${allowedDomain()}, Tunde Bello`} required />
          <button className="btn">Import voters</button>
        </form>
      )}
      {!editable && <p className="notice">{e.status !== 'setup' ? 'The voter roll is frozen. It was locked when the election was scheduled.' : 'Observers have read-only access.'}</p>}
      <div className="card">
        <div className="spread"><h2 style={{ margin: 0 }}>Voter roll ({voters.length})</h2><a className="btn secondary small" href="/api/export/voters">Export CSV</a></div>
        <p className="muted small">&ldquo;Code collected&rdquo; shows who has taken a voting code. Whether that code was used, and how, cannot be traced back to the voter.</p>
        <div className="scroll"><table className="rtable">
          <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Code collected</th>{editable && <th />}</tr></thead>
          <tbody>
            {voters.map((v, i) => (
              <tr key={v.email}><td className="muted hide-m">{i + 1}</td><td className="lead">{v.full_name || <span className="muted">—</span>}</td><td data-label="Email" className="break">{v.email}</td>
                <td data-label="Code collected">{v.code_issued ? <span className="pill">Yes</span> : <span className="muted">No</span>}</td>
                {editable && <td className="act"><form action={removeVoter}><input type="hidden" name="email" value={v.email} /><button className="btn secondary small">Remove</button></form></td>}</tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
