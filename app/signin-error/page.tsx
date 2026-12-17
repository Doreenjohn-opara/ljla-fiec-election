import Link from 'next/link';

export default async function SignInError({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <main className="narrow">
      <div className="card">
        <h1>Couldn&apos;t sign you in</h1>
        <p>{reason || 'Something went wrong. Please try again.'}</p>
        <Link className="btn" href="/claim">Try again</Link>
      </div>
    </main>
  );
}
