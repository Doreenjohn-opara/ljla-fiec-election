import Link from 'next/link';
import { getAdmin, getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'FIEC Admin' };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) {
    return (
      <main className="narrow"><div className="card stack">
        <h1>FIEC Admin</h1>
        <p>Sign in with your LJLA Google account. Only FIEC officers and observers can get in.</p>
        <a className="btn" href="/auth/google?next=/admin">Sign in with Google</a>
      </div></main>
    );
  }
  const admin = await getAdmin();
  if (!admin) {
    return (
      <main className="narrow"><div className="card stack">
        <h1>No admin access</h1>
        <p><b>{s.email}</b> is not an FIEC officer or observer.</p>
        <form action="/auth/signout" method="post"><button className="btn secondary">Sign out</button></form>
      </div></main>
    );
  }
  return (
    <main>
      <div className="spread no-print" style={{ marginBottom: '.75rem' }}>
        <div><span className="pill navy">FIEC Admin</span> <span className="muted small">{admin.email} · {admin.role === 'officer' ? 'Officer' : 'Observer (read-only)'}</span></div>
        <form action="/auth/signout" method="post"><button className="linkbtn small">Sign out</button></form>
      </div>
      <nav className="admin-nav">
        <Link href="/admin">Dashboard</Link>
        <Link href="/admin/setup">Ballot &amp; settings</Link>
        <Link href="/admin/voters">Voter roll</Link>
        <Link href="/admin/results">Results</Link>
        <Link href="/admin/audit">Audit log</Link>
        <Link href="/admin/team">Team</Link>
      </nav>
      {children}
    </main>
  );
}
