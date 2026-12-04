'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BadgeCheck, CalendarDays, Clock, FileDown, GraduationCap, Signal } from 'lucide-react';
import DirectPayForm from '@/components/payments/DirectPayForm';

export type SeatProgramme = {
  id: string;
  title: string;
  categoryLabel: string;
  duration: string;
  level: string;
  description: string;
  technologies: string[];
  priceXAF: number;
  monthlyXAF: number | null;
  registrationFee: number;
  cover: string;
};

const n = (x: number) => Math.round(x).toLocaleString('en-US');

/**
 * "Book your seat": pick a programme, pay the registration fee with MoMo or Orange Money,
 * and become a student on the spot (student ID, cohort, receipt).
 */
export default function BookSeat({
  programmes,
  initialId,
  cohortLabel,
}: {
  programmes: SeatProgramme[];
  initialId: string | null;
  cohortLabel: string;
}) {
  const router = useRouter();
  const [id, setId] = useState(() => (programmes.some((p) => p.id === initialId) ? initialId! : programmes[0]?.id));
  const p = useMemo(() => programmes.find((x) => x.id === id) || programmes[0], [programmes, id]);
  if (!p) return null;

  return (
    <div className="mx-auto max-w-[620px] pb-10">
      <p className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold" style={{ background: '#e8f8f0', color: 'var(--green-deep)' }}>
        <CalendarDays size={13} /> Next cohort · {cohortLabel}
      </p>
      <h1 className="mt-3 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em]">
        Book your seat. <span className="block" style={{ color: 'var(--green)' }}>Become a student today.</span>
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
        Pick your programme and pay the registration fee with MoMo or Orange Money. You get your student ID right away.
      </p>

      {/* Programme picker */}
      <div className="-mx-4 mt-6 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {programmes.map((x) => {
          const on = x.id === p.id;
          return (
            <button
              key={x.id}
              type="button"
              onClick={() => setId(x.id)}
              className="flex shrink-0 snap-start items-center gap-2.5 rounded-full border py-1.5 pl-1.5 pr-4 text-[13.5px] font-semibold transition"
              style={{ borderColor: on ? 'var(--green-deep)' : 'var(--line)', background: on ? '#e8f8f0' : '#fff' }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.cover} alt="" className="h-8 w-8 rounded-full object-cover" />
              {x.title.replace(/ Development$/, '')}
            </button>
          );
        })}
      </div>

      {/* Selected programme */}
      <section className="mt-5 overflow-hidden rounded-[24px] border bg-white" style={{ borderColor: 'var(--line)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.cover} alt="" className="aspect-[16/9] w-full object-cover" />
        <div className="p-5">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--green-deep)' }}>{p.categoryLabel}</p>
          <h2 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em]">{p.title}</h2>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]" style={{ color: 'var(--ink-soft)' }}>
            <span className="inline-flex items-center gap-1"><Clock size={13} /> {p.duration}</span>
            <span className="inline-flex items-center gap-1"><Signal size={13} /> {p.level}</span>
          </div>
          <p className="mt-3 text-[14.5px] leading-relaxed" style={{ color: 'var(--ink-soft)' }}>{p.description}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {p.technologies.slice(0, 8).map((t) => (
              <span key={t} className="rounded-full border px-2.5 py-0.5 text-[12px] font-medium" style={{ borderColor: 'var(--line)' }}>{t}</span>
            ))}
          </div>
          <div className="mt-4 rounded-2xl px-4 py-3 text-[13.5px]" style={{ background: 'var(--paper-dim, #f7f8f7)' }}>
            <span className="font-semibold">Tuition:</span> {n(p.priceXAF)} FCFA
            {p.monthlyXAF ? <> or {n(p.monthlyXAF)} FCFA a month</> : null}. It is paid separately and shows in School fees.
          </div>
        </div>
      </section>

      {/* What registration gives */}
      <section className="mt-5 rounded-[24px] bg-[#0c1116] p-5 text-white">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#5ce39a]">Pay today</p>
            <p className="mt-1 text-[34px] font-semibold leading-none tracking-[-0.03em]">
              {n(p.registrationFee)} <span className="text-[16px] font-semibold text-[#aab4be]">FCFA registration</span>
            </p>
          </div>
        </div>
        <ul className="mt-4 space-y-2.5 text-[14px] text-[#d6dbe0]">
          {[
            [BadgeCheck, 'Your student ID, the moment the payment goes through'],
            [CalendarDays, `Your seat in the ${cohortLabel} cohort`],
            [GraduationCap, 'Full student dashboard: classes, assignments, grades, fees'],
            [FileDown, 'A receipt you can download as a PDF or an image'],
          ].map(([Icon, text]) => {
            const I = Icon as typeof BadgeCheck;
            return (
              <li key={text as string} className="flex items-start gap-2.5">
                <I size={17} className="mt-0.5 shrink-0 text-[#00b369]" />
                {text as string}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-5">
        <DirectPayForm
          key={p.id}
          amountXAF={p.registrationFee}
          label="Pay registration"
          extraBody={{ kind: 'student_registration', programmeId: p.id }}
          onPaid={(data) => {
            if (data.continueHref) router.push(data.continueHref);
          }}
        />
      </div>

      <p className="mt-6 text-center text-[13px]" style={{ color: 'var(--ink-soft)' }}>
        Applying through your school or a partner?{' '}
        <Link href="/dashboard/apply?form=1" className="font-semibold" style={{ color: 'var(--green-deep)' }}>
          Use the application form
        </Link>
      </p>
    </div>
  );
}
