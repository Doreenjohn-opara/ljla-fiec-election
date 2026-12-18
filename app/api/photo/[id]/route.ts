import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

/** Serves a candidate's uploaded photo. The ?v= revision in the URL changes on every upload, so browsers can cache it for good. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new NextResponse('Not found', { status: 404 });
  const [row] = await q<{ photo_data: string }>('select photo_data from candidates where id = $1', [id]);
  const m = row?.photo_data.match(/^data:image\/jpeg;base64,(.+)$/);
  if (!m) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(Buffer.from(m[1], 'base64'), {
    headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' },
  });
}
