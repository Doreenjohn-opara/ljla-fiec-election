'use client';
/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';

const SIZE = 320; // square, plenty for the largest avatar on screen

/** Lets an officer pick a photo, then crops and shrinks it in the browser before upload (usually 20–40 KB). */
export default function PhotoInput({ current }: { current?: string }) {
  const [data, setData] = useState('');
  const [remove, setRemove] = useState(false);
  const [error, setError] = useState('');
  const preview = data || (!remove && current) || '';

  async function pick(file: File | undefined) {
    setError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Choose an image file (JPG, PNG, HEIC or WebP).');
    try {
      const bmp = await createImageBitmap(file);
      const side = Math.min(bmp.width, bmp.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
      setData(canvas.toDataURL('image/jpeg', 0.82));
      setRemove(false);
    } catch {
      setError('That image could not be read. Try a JPG or PNG.');
    }
  }

  return (
    <div className="stack" style={{ gap: '.5rem' }}>
      <span style={{ fontWeight: 500, fontSize: '.95rem' }}>Photo</span>
      <div className="row">
        {preview ? <img src={preview} alt="Photo preview" className="avatar lg" /> : <span className="avatar lg" aria-hidden>?</span>}
        <div className="stack" style={{ gap: '.4rem', flex: 1, minWidth: 180 }}>
          <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} />
          {(current || data) && (
            <label className="row small" style={{ flexDirection: 'row', fontWeight: 400 }}>
              <input type="checkbox" checked={remove} style={{ width: 'auto' }} onChange={(e) => { setRemove(e.target.checked); if (e.target.checked) setData(''); }} />
              Remove photo
            </label>
          )}
          <span className="muted small">Cropped to a square and resized automatically.</span>
        </div>
      </div>
      {error && <p className="alert small" style={{ margin: 0 }}>{error}</p>}
      <input type="hidden" name="photo_data" value={data} />
      <input type="hidden" name="photo_remove" value={remove ? '1' : ''} />
    </div>
  );
}
