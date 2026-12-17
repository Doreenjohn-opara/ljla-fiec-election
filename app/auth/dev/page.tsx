import { notFound, redirect } from 'next/navigation';
import { allowedDomain, createSession, devLoginEnabled, isAllowedEmail } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function DevLogin({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  if (!devLoginEnabled()) notFound();
  const { next = '/claim', error } = await searchParams;
  async function login(fd: FormData) {
    'use server';
    if (!devLoginEnabled()) return;
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const n = String(fd.get('next') || '/claim');
    if (!isAllowedEmail(email)) redirect(`/auth/dev?error=1&next=${encodeURIComponent(n)}`);
    await createSession({ email, name: email.split('@')[0] });
    redirect(n.startsWith('/') && !n.startsWith('//') ? n : '/claim');
  }
  return (
    <main className="narrow">
      <div className="card">
        <span className="pill warn">Local testing only</span>
        <h1>Test sign-in</h1>
        <p className="muted">Google sign-in isn&apos;t configured, so this page stands in for it. It is switched off in production.</p>
        {error && <p className="alert">Use an @{allowedDomain()} address.</p>}
        <form action={login} className="stack">
          <input type="hidden" name="next" value={next} />
          <label>School email<input name="email" type="email" placeholder={`name@${allowedDomain()}`} required autoFocus /></label>
          <button className="btn">Sign in</button>
        </form>
      </div>
    </main>
  );
}
