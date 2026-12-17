export default function Flash({ sp }: { sp: { ok?: string; err?: string } }) {
  if (sp.err) return <p className="alert" role="alert">{sp.err}</p>;
  if (sp.ok) return <p className="ok" role="status">{sp.ok}</p>;
  return null;
}
