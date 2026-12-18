'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  ['/admin', 'Dashboard'],
  ['/admin/setup', 'Ballot & settings'],
  ['/admin/voters', 'Voter roll'],
  ['/admin/results', 'Results'],
  ['/admin/audit', 'Audit log'],
  ['/admin/team', 'Team'],
] as const;

/** One row of tabs. On phones it scrolls sideways and stays pinned to the top while you scroll the page. */
export default function AdminNav() {
  const path = usePathname();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [path]);
  return (
    <nav className="admin-nav no-print" aria-label="Admin sections" ref={ref}>
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
