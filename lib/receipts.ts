import { getDb } from '@/lib/repo';
import type { Order } from '@/lib/types';

/** One paid order, shaped for a receipt (screen, PDF and image all use this). */
export type Receipt = {
  transactionId: string;
  number: string;
  item: string;
  kindLabel: string;
  amountXAF: number;
  paidAt: Date;
  payer: string;
  email: string;
  phone: string;
  method: string;
  matricule: string | null;
};

const KIND_LABEL: Record<string, string> = {
  student_registration: 'Student registration',
  programme_tuition: 'Programme tuition',
  cert_subscription: 'Student membership',
  teacher_course: 'Course',
  session_booking: 'Mentorship session',
  catalogue: 'Course',
};

/** Short, stable receipt number from the transaction id: RC-2026-7F3K9Q. */
export function receiptNumber(tx: string, paidAt: Date): string {
  let h = 0;
  for (let i = 0; i < tx.length; i++) h = (h * 31 + tx.charCodeAt(i)) >>> 0;
  return `RC-${paidAt.getFullYear()}-${h.toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
}

function maskPhone(raw: string | undefined): string {
  const d = String(raw || '').replace(/\D/g, '').slice(-9);
  return d.length === 9 ? `${d.slice(0, 3)} ${d.slice(3, 4)}** *${d.slice(7)}` : '';
}

function methodOf(o: Order): string {
  // Orange ids are short (PREFIX_XXXX); MTN ids carry a timestamp (PREFIX_ms_rand).
  const op = o.operator || (o.transactionId.split('_').length === 2 ? 'ORANGE' : null);
  if (op === 'ORANGE') return 'Orange Money';
  if (op === 'MTN') return 'MTN Mobile Money';
  return 'Mobile Money';
}

function toReceipt(o: Order, matricule: string | null): Receipt {
  const paidAt = new Date(o.paidAt || o.createdAt);
  return {
    transactionId: o.transactionId,
    number: receiptNumber(o.transactionId, paidAt),
    item: o.courseName,
    kindLabel: KIND_LABEL[o.kind || 'catalogue'] || 'Payment',
    amountXAF: o.amountXAF,
    paidAt,
    payer: o.fullName,
    email: o.email || '',
    phone: maskPhone(o.phone || o.whatsapp),
    method: methodOf(o),
    matricule,
  };
}

async function matriculeOf(userId: string): Promise<string | null> {
  const db = await getDb();
  const rec = await db.collection('student_records').findOne({ userId });
  return String(rec?.matricule || rec?.studentCode || '') || null;
}

/** Every paid order of this learner, newest first. */
export async function listReceipts(userId: string): Promise<Receipt[]> {
  const db = await getDb();
  const rows = (await db
    .collection('orders')
    .find({ userId, status: 'paid' }, { projection: { _id: 0 } })
    .sort({ paidAt: -1 })
    .limit(200)
    .toArray()) as unknown as Order[];
  const matricule = await matriculeOf(userId);
  return rows.map((o) => toReceipt(o, matricule));
}

/** One receipt, only for the learner who paid it. */
export async function getReceipt(userId: string, transactionId: string): Promise<Receipt | null> {
  const db = await getDb();
  const o = (await db
    .collection('orders')
    .findOne({ transactionId, userId, status: 'paid' }, { projection: { _id: 0 } })) as unknown as Order | null;
  if (!o) return null;
  return toReceipt(o, await matriculeOf(userId));
}

export function receiptDate(d: Date): string {
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Douala' });
}

export function xaf(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} FCFA`;
}
