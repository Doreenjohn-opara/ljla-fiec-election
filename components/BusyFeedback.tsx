'use client';
import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Gives instant feedback while the server works: the clicked button shows a spinner and
 * a thin bar runs along the top of the page. Cleared when the next page arrives.
 */
export default function BusyFeedback() {
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    document.documentElement.classList.remove('is-busy');
    document.querySelectorAll<HTMLButtonElement>('button[data-busy]').forEach((b) => {
      b.removeAttribute('data-busy');
      b.disabled = false;
    });
  }, [pathname, search]);

  useEffect(() => {
    let safety: ReturnType<typeof setTimeout> | undefined;
    const busy = () => {
      document.documentElement.classList.add('is-busy');
      clearTimeout(safety);
      safety = setTimeout(() => document.documentElement.classList.remove('is-busy'), 15000);
    };
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      // React marks server-action submits as handled (defaultPrevented), so don't skip those; forms that
      // stay on the same page (fetch-driven or showing their own state) opt out with data-nobusy.
      if (form.hasAttribute('data-nobusy')) return;
      busy();
      const btn = e.submitter as HTMLButtonElement | null;
      if (btn) {
        btn.setAttribute('data-busy', '');
        // Disable after the browser has read the button's value, to block double clicks.
        setTimeout(() => { btn.disabled = true; }, 0);
        setTimeout(() => { btn.removeAttribute('data-busy'); btn.disabled = false; }, 15000);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element).closest('a');
      if (!a || a.target || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      busy();
    };
    document.addEventListener('submit', onSubmit);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('submit', onSubmit);
      document.removeEventListener('click', onClick);
      clearTimeout(safety);
    };
  }, []);
  return null;
}
