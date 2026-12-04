import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/getUser';
import { getReceipt } from '@/lib/receipts';
import { receiptPng } from '@/lib/receiptImage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The signed-in learner's receipt as a PNG. */
export async function GET(_req: Request, { params }: { params: { tx: string } }) {
  const session = getSessionUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const r = await getReceipt(session.uid, params.tx);
  if (!r) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  try {
    const png = await receiptPng(r);
    return new NextResponse(png, {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="InTelleX-receipt-${r.number}.png"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('receipt image:', err);
    return NextResponse.json({ error: 'image_failed' }, { status: 500 });
  }
}
