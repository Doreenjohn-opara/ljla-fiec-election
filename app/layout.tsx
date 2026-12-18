import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Rubik } from 'next/font/google';
import './globals.css';
import { Suspense } from 'react';
import BusyFeedback from '@/components/BusyFeedback';

const rubik = Rubik({ subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'LJLA – FIEC Election', template: '%s · LJLA – FIEC' },
  description: 'Vanguards class election, run by the LJLA Independent Electoral Committee (FIEC).',
  icons: { icon: '/ljla-logo.png' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#196624', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={rubik.className}>
        <Suspense fallback={null}><BusyFeedback /></Suspense>
        <header className="topbar">
          <Link href="/" className="brand">
            <Image src="/ljla-logo.png" alt="LJLA logo" width={44} height={44} priority />
            <span>
              <strong>LJLA – FIEC</strong>
              <small>Vanguards Class Election</small>
            </span>
          </Link>
          <nav>
            <Link href="/candidates">Candidates</Link>
            <Link href="/results">Results</Link>
          </nav>
        </header>
        {children}
        <footer className="footer">
          <p>Lateef Jakande Leadership Academy · Independent Electoral Committee (FIEC)</p>
          <p className="muted">Your ballot is secret: it is stored with no link to your name or email.</p>
        </footer>
      </body>
    </html>
  );
}
