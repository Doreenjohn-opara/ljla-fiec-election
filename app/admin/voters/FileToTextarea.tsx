'use client';
export default function FileToTextarea({ target }: { target: string }) {
  return (
    <input
      type="file"
      accept=".csv,.txt,text/csv"
      onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const el = document.getElementById(target) as HTMLTextAreaElement | null;
        if (el) el.value = await f.text();
      }}
    />
  );
}
