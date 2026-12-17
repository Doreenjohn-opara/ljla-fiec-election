/* eslint-disable @next/next/no-img-element */
export default function Avatar({ name, src, large }: { name: string; src?: string; large?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  if (src && /^https:\/\//.test(src)) return <img className={`avatar${large ? ' lg' : ''}`} src={src} alt={name} referrerPolicy="no-referrer" />;
  return <span className={`avatar${large ? ' lg' : ''}`} aria-hidden>{initials}</span>;
}
