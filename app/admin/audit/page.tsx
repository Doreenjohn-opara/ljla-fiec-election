import { fmt, verifyAuditChain } from '@/lib/election';
import { getAdmin } from '@/lib/session';

export default async function Audit() {
  if (!(await getAdmin())) return null;
  const { ok, brokenAt, rows } = await verifyAuditChain();
  return (
    <div className="stack">
      <div className="card">
        <div className="spread"><h2 style={{ margin: 0 }}>Audit log</h2><a className="btn secondary small" href="/api/export/audit">Export CSV</a></div>
        <p className="muted small">Every admin action is recorded here. Each entry carries a fingerprint of the one before it, so editing or deleting any entry breaks the chain. Voter activity is deliberately <b>not</b> logged, to protect ballot secrecy.</p>
        {ok ? <p className="ok">✅ Chain intact: all {rows.length} entries verified.</p> : <p className="alert">⚠️ Chain broken at entry #{brokenAt}. The log may have been tampered with. Inform all observers.</p>}
      </div>
      <div className="card scroll">
        <table className="rtable"><thead><tr><th>#</th><th>When</th><th>Who</th><th>Action</th><th>Details</th><th>Fingerprint</th></tr></thead><tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.id}><td className="lead"><span className="hide-d"><code>{r.action}</code> </span><span className="muted small">#{r.id}</span></td><td data-label="When" className="small">{fmt(r.at)}</td><td data-label="Who" className="small break">{r.actor}</td><td className="hide-m"><code>{r.action}</code></td><td data-label="Details" className="small">{r.details}</td><td data-label="Fingerprint"><code className="small muted">{r.hash.slice(0, 10)}</code></td></tr>
          ))}
        </tbody></table>
      </div>
    </div>
  );
}
