import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Bell, CalendarDays, CheckCircle2, FileDown, ImageDown, LayoutDashboard } from 'lucide-react';
import { getSessionUser } from '@/lib/auth/getUser';
import { getReceipt, receiptDate, xaf } from '@/lib/receipts';
import { getStudentMembership } from '@/lib/learn/studentAccess';
import { NEXT_COHORT } from '@/lib/programmeCovers';

export const dynamic = 'force-dynamic';

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: { tx: string };
  searchParams: { welcome?: string };
}) {
  const session = getSessionUser();
  const tx = decodeURIComponent(params.tx);
  if (!session) redirect(`/login?next=/dashboard/receipts/${encodeURIComponent(tx)}`);
  const [r, membership] = await Promise.all([getReceipt(session.uid, tx), getStudentMembership(session.uid)]);
  if (!r) notFound();

  const welcome = searchParams.welcome === '1' && membership.isStudent;
  const firstName = (r.payer || '').split(/\s+/)[0] || 'there';
  const base = `/api/receipts/${encodeURIComponent(r.transactionId)}`;
  const rows: Array<[string, string]> = [
    ['Receipt number', r.number],
    ['Date paid', receiptDate(r.paidAt)],
    ['Paid by', r.payer],
    ...(r.matricule ? ([['Student ID', r.matricule]] as Array<[string, string]>) : []),
    ['Payment method', r.phone ? `${r.method} · ${r.phone}` : r.method],
    ['Transaction', r.transactionId],
  ];

  return (
    <div className="mx-auto max-w-[560px] pb-10">
      {welcome ? (
        <section className="pt-2 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full" style={{ background: '#e8f8f0', color: 'var(--green-deep)' }}>
            <CheckCircle2 size={34} />
          </span>
          <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--green-deep)' }}>
            Seat booked
          </p>
          <h1 className="mt-1.5 text-[30px] font-semibold leading-[1.1] tracking-[-0.03em]">
            Welcome to InTelleX, <span style={{ color: 'var(--green)' }}>{firstName}.</span>
          </h1>
          <p className="mx-auto mt-2 max-w-[420px] text-[15px] leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            You are now a student. Here is your student card and your receipt.
          </p>

          {/* Digital student card */}
          <div className="relative mt-6 overflow-hidden rounded-[24px] bg-[#0c1116] p-6 text-left text-white shadow-[0_30px_60px_-30px_rgba(12,17,22,.7)]">
            <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full" style={{ background: 'radial-gradient(circle, rgba(0,179,105,.5), transparent 65%)' }} />
            <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.06) 1.2px, transparent 1.2px)', backgroundSize: '16px 16px' }} />
            <div className="relative flex items-center justify-between">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="InTelleX" className="h-9 w-auto -ml-2" />
              <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#5ce39a]">Student</span>
            </div>
            <p className="relative mt-6 text-[22px] font-semibold tracking-[-0.02em]">{r.payer}</p>
            <p className="relative mt-0.5 text-[14px] text-[#aab4be]">{membership.program || r.item.replace(/^Registration · /, '')}</p>
            <div className="relative mt-5 grid grid-cols-2 gap-4">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8b95a1]">Student ID</p>
                <p className="mt-0.5 font-mono text-[16px] font-semibold">{membership.matricule || '—'}</p>
              </div>
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8b95a1]">Cohort</p>
                <p className="mt-0.5 text-[16px] font-semibold">{membership.cohort || NEXT_COHORT.label}</p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <Link href="/dashboard/receipts" className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: 'var(--green-deep)' }}>
          <ArrowLeft size={15} /> All receipts
        </Link>
      )}

      {/* Receipt */}
      <section className="mt-6 overflow-hidden rounded-[24px] border bg-white" style={{ borderColor: 'var(--line)' }}>
        <div className="flex items-center justify-between bg-[#0c1116] px-5 py-4 text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="InTelleX" className="h-8 w-auto -ml-2" />
          <div className="text-right">
            <p className="text-[16px] font-semibold">Receipt</p>
            <p className="text-[12px] text-[#9aa4ae]">{r.number}</p>
          </div>
        </div>
        <div className="px-5 pb-5 pt-5">
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold" style={{ background: '#e8f8f0', color: 'var(--green-deep)' }}>
            <CheckCircle2 size={13} /> PAID
          </span>
          <p className="mt-3 text-[34px] font-semibold leading-none tracking-[-0.03em]">{xaf(r.amountXAF)}</p>
          <p className="mt-1.5 text-[14px]" style={{ color: 'var(--ink-soft)' }}>{r.item}</p>
          <dl className="mt-5 border-t" style={{ borderColor: 'var(--line)' }}>
            {rows.map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-4 border-b py-2.5 text-[13.5px]" style={{ borderColor: 'var(--line)' }}>
                <dt style={{ color: 'var(--ink-soft)' }}>{k}</dt>
                <dd className="break-all text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <a href={`${base}/pdf`} download className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-[#0c1116] text-[15px] font-semibold text-white">
          <FileDown size={18} /> PDF
        </a>
        <a href={`${base}/image`} download className="flex h-[52px] items-center justify-center gap-2 rounded-full border bg-white text-[15px] font-semibold" style={{ borderColor: 'var(--line)' }}>
          <ImageDown size={18} /> Image
        </a>
      </div>

      {welcome ? (
        <section className="mt-8">
          <h2 className="text-[18px] font-semibold">What happens next</h2>
          <ul className="mt-3 space-y-2.5">
            {[
              [CalendarDays, `Classes start ${NEXT_COHORT.label}`, 'Your classes show in Calendar and Classroom as soon as they are scheduled.'],
              [Bell, 'Turn on alerts', 'Get a notification for every class, assignment, grade and message.'],
              [LayoutDashboard, 'Explore your dashboard', 'Tutorials, the AI tutor and the library are open to you now.'],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof Bell;
              return (
                <li key={title as string} className="flex gap-3 rounded-[18px] border bg-white p-4" style={{ borderColor: 'var(--line)' }}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: '#e8f8f0', color: 'var(--green-deep)' }}>
                    <I size={18} />
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold">{title as string}</span>
                    <span className="block text-[13.5px]" style={{ color: 'var(--ink-soft)' }}>{body as string}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <Link href="/dashboard" className="mt-5 flex h-[52px] items-center justify-center rounded-full bg-[#00b369] text-[16px] font-semibold text-white">
            Go to my dashboard
          </Link>
        </section>
      ) : null}
    </div>
  );
}
