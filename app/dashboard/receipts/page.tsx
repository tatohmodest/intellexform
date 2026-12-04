import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronRight, Receipt as ReceiptIcon } from 'lucide-react';
import { getSessionUser } from '@/lib/auth/getUser';
import { listReceipts, xaf } from '@/lib/receipts';
import PageHeader from '@/components/dashboard/PageHeader';

export const dynamic = 'force-dynamic';

export default async function ReceiptsPage() {
  const session = getSessionUser();
  if (!session) redirect('/login?next=/dashboard/receipts');
  const receipts = await listReceipts(session.uid);

  return (
    <div className="mx-auto max-w-[720px]">
      <PageHeader art="/doodles/unboxing.svg" title="Receipts" description="Every payment you made on InTelleX. Download any of them as a PDF or an image." />
      {receipts.length === 0 ? (
        <div className="rounded-[20px] border border-dashed px-5 py-10 text-center" style={{ borderColor: 'var(--line)' }}>
          <p className="text-[17px] font-semibold">No payments yet</p>
          <p className="mt-1 text-[14px]" style={{ color: 'var(--ink-soft)' }}>
            When you pay with MoMo or Orange Money, the receipt appears here straight away.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {receipts.map((r) => (
            <li key={r.transactionId}>
              <Link
                href={`/dashboard/receipts/${encodeURIComponent(r.transactionId)}`}
                className="flex items-center gap-4 rounded-[18px] border bg-white px-4 py-3.5 transition hover:shadow-card"
                style={{ borderColor: 'var(--line)' }}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: '#e8f8f0', color: 'var(--green-deep)' }}>
                  <ReceiptIcon size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{r.item}</span>
                  <span className="block text-[12.5px]" style={{ color: 'var(--ink-soft)' }}>
                    {r.number} · {r.paidAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · {r.method}
                  </span>
                </span>
                <span className="shrink-0 text-[15px] font-semibold">{xaf(r.amountXAF)}</span>
                <ChevronRight size={16} className="shrink-0" style={{ color: 'var(--ink-soft)' }} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
