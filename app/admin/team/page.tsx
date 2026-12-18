import Flash from '@/components/Flash';
import { q } from '@/lib/db';
import { allowedDomain, getAdmin } from '@/lib/session';
import { addAdmin, removeAdmin } from '../actions';

export default async function Team({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  // Each page checks access itself: the layout's check alone does not stop this page from rendering.
  const admin = await getAdmin();
  if (!admin) return null;
  const officer = admin.role === 'officer';
  const team = await q<{ email: string; role: string; added_by: string }>('select * from admins order by role, email');
  const boot = (process.env.FIEC_OFFICERS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return (
    <div className="stack">
      <Flash sp={sp} />
      <div className="card">
        <h2>FIEC team</h2>
        <p className="muted small"><b>Officers</b> run the election. <b>Observers</b> (e.g. one agent per candidate) get read-only access to the dashboard, voter roll, results and audit log. Nobody who is standing for election should be on this list.</p>
        <table className="rtable"><thead><tr><th>Email</th><th>Role</th><th>Added by</th>{officer && <th />}</tr></thead><tbody>
          {boot.map((b) => <tr key={b}><td className="lead break">{b}</td><td data-label="Role"><span className="pill">officer</span></td><td data-label="Added by" className="muted small">server configuration</td>{officer && <td className="hide-m" />}</tr>)}
          {team.filter((t) => !boot.includes(t.email)).map((t) => (
            <tr key={t.email}><td className="lead break">{t.email}</td><td data-label="Role"><span className={`pill ${t.role === 'observer' ? 'navy' : ''}`}>{t.role}</span></td><td data-label="Added by" className="muted small break">{t.added_by}</td>
              {officer && <td className="act">{t.email !== admin.email && <form action={removeAdmin}><input type="hidden" name="email" value={t.email} /><button className="btn secondary small">Remove</button></form>}</td>}</tr>
          ))}
        </tbody></table>
      </div>
      {officer && (
        <form action={addAdmin} className="card row">
          <input name="email" type="email" placeholder={`name@${allowedDomain()}`} required style={{ flex: 1, minWidth: 220 }} />
          <select name="role" style={{ maxWidth: 160 }}><option value="observer">Observer</option><option value="officer">Officer</option></select>
          <button className="btn">Add</button>
        </form>
      )}
    </div>
  );
}
