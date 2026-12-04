import { NextResponse } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { getSessionUser } from '@/lib/auth/getUser';
import { getReceipt } from '@/lib/receipts';
import ReceiptPdf from '@/lib/pdf/ReceiptPdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The signed-in learner's receipt as an A5 PDF. */
export async function GET(_req: Request, { params }: { params: { tx: string } }) {
  const session = getSessionUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const r = await getReceipt(session.uid, params.tx);
  if (!r) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  try {
    const buffer = await renderToBuffer(ReceiptPdf({ r }));
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="InTelleX-receipt-${r.number}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('receipt pdf:', err);
    return NextResponse.json({ error: 'pdf_failed' }, { status: 500 });
  }
}
