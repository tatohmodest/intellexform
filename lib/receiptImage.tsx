import { readFile } from 'fs/promises';
import path from 'path';
import { ImageResponse } from 'next/og';
import { receiptDate, xaf, type Receipt } from '@/lib/receipts';

const INK = '#0c1116';
const DEEP = '#009a5a';
const SOFT = '#4b5563';
const LINE = '#e7e9ec';

/** A receipt drawn as a 1080x1350 PNG, easy to share on WhatsApp. */
export async function receiptPng(r: Receipt): Promise<ArrayBuffer> {
  const logo = `data:image/png;base64,${(await readFile(path.join(process.cwd(), 'public', 'logo.png'))).toString('base64')}`;
  const rows: Array<[string, string]> = [
    ['Receipt number', r.number],
    ['Date paid', receiptDate(r.paidAt)],
    ['Paid by', r.payer],
    ...(r.matricule ? ([['Student ID', r.matricule]] as Array<[string, string]>) : []),
    ['Payment method', r.phone ? `${r.method} (${r.phone})` : r.method],
    ['Transaction', r.transactionId],
  ];

  const image = new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#f3fbf7', padding: 48 }}>
        <div style={{ display: 'flex', flexDirection: 'column', background: '#fff', borderRadius: 32, overflow: 'hidden', border: `2px solid ${LINE}`, flex: 1 }}>
          <div style={{ display: 'flex', background: INK, padding: '36px 48px', justifyContent: 'space-between', alignItems: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={logo} width={200} height={80} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <div style={{ color: '#fff', fontSize: 40, fontWeight: 700 }}>Receipt</div>
              <div style={{ color: '#9aa4ae', fontSize: 24, marginTop: 4 }}>{r.number}</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', padding: '40px 48px' }}>
            <div style={{ display: 'flex' }}>
              <div style={{ background: '#e8f8f0', color: DEEP, fontSize: 24, fontWeight: 700, padding: '8px 20px', borderRadius: 99 }}>PAID</div>
            </div>
            <div style={{ fontSize: 84, fontWeight: 700, color: INK, marginTop: 20, letterSpacing: -2 }}>{xaf(r.amountXAF)}</div>
            <div style={{ fontSize: 28, color: SOFT, marginTop: 6 }}>{r.item}</div>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 34, borderTop: `2px solid ${LINE}` }}>
              {rows.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '18px 0', borderBottom: `2px solid ${LINE}`, fontSize: 26 }}>
                  <span style={{ color: SOFT }}>{k}</span>
                  <span style={{ color: INK, fontWeight: 700, maxWidth: 620, textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', marginTop: 'auto', padding: '26px 48px', justifyContent: 'space-between', fontSize: 22, color: '#8b95a1', borderTop: `2px solid ${LINE}` }}>
            <span>InTelleX by Looping Binary · Douala</span>
            <span style={{ color: DEEP, fontWeight: 700 }}>intellex.loopingbinary.com</span>
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350 },
  );
  return image.arrayBuffer();
}
