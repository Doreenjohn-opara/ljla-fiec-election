/* eslint-disable @next/next/no-img-element */
export default function Avatar({ name, src, large }: { name: string; src?: string; large?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  if (src && (src.startsWith('/api/photo/') || src.startsWith('https://'))) {
    return <img className={`avatar${large ? ' lg' : ''}`} src={src} alt={name} loading="lazy" decoding="async" width={large ? 84 : 56} height={large ? 84 : 56} />;
  }
  return <span className={`avatar${large ? ' lg' : ''}`} aria-hidden>{initials}</span>;
}
