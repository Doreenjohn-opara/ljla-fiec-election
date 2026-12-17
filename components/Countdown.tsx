'use client';
import { useEffect, useState } from 'react';

export default function Countdown({ to, label }: { to: string; label: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const ms = Math.max(0, new Date(to).getTime() - now);
  if (ms === 0) return <p><b>{label}: now. Refresh the page.</b></p>;
  const s = Math.floor(ms / 1000);
  const parts: [number, string][] = [[Math.floor(s / 86400), 'days'], [Math.floor((s % 86400) / 3600), 'hrs'], [Math.floor((s % 3600) / 60), 'min'], [s % 60, 'sec']];
  return (
    <div>
      <p className="muted" style={{ marginBottom: '.4rem' }}>{label} in</p>
      <div className="countdown" aria-live="off">
        {parts.map(([v, u]) => <div key={u}><b>{v}</b><small>{u}</small></div>)}
      </div>
    </div>
  );
}
