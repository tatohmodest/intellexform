import Link from 'next/link';
import { ArrowRight, CalendarDays } from 'lucide-react';
import { FLAGSHIP_PROGRAMMES, priceNumber } from '@/lib/programmes';
import { NEXT_COHORT, programmeCover } from '@/lib/programmeCovers';

/** Order on the dashboard: the programmes people ask about most first. */
const ORDER = [
  'fullstack',
  'cybersecurity',
  'data-analysis',
  'flutter-mobile-design',
  'python',
  'digital-marketing',
  'data-science',
  'cybersecurity-ceh',
  'javascript',
  'react-native-mobile-design',
  'mern',
  'pern',
  'django',
];

/** "Career programmes" on the learner dashboard: cohort banner plus a swipeable row of programme cards. */
export default function ProgrammeShelf() {
  const list = [...FLAGSHIP_PROGRAMMES].sort((a, b) => {
    const ia = ORDER.indexOf(a.id);
    const ib = ORDER.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  return (
    <section className="mt-8">
      <Link
        href="/dashboard/apply?programme=fullstack"
        className="relative flex items-center gap-4 overflow-hidden rounded-[20px] bg-[#0c1116] p-5 text-white sm:p-6"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(0,179,105,.55), transparent 65%)' }}
        />
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#00b369]">
          <CalendarDays size={22} />
        </span>
        <div className="relative min-w-0 flex-1">
          <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#5ce39a]">Next cohort</p>
          <p className="mt-0.5 text-[17px] font-semibold leading-snug sm:text-[19px]">
            Classes start {NEXT_COHORT.label}. Register now.
          </p>
          <p className="mt-0.5 text-[13px] text-[#aab4be]">Full Stack from 55,000 XAF / month · MoMo or Orange Money</p>
        </div>
        <ArrowRight size={18} className="relative shrink-0 opacity-80" />
      </Link>

      <div className="mb-4 mt-8 flex items-center justify-between gap-3">
        <h2 className="text-[21px] leading-tight">Career programmes</h2>
        <Link href="/dashboard/apply" className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-[var(--green-deep)]">
          See all <ArrowRight size={13} />
        </Link>
      </div>
      <div className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {list.slice(0, 6).map((p) => (
          <Link
            key={p.id}
            href={`/dashboard/apply?programme=${p.id}`}
            className="group w-[78%] shrink-0 snap-start overflow-hidden rounded-[20px] border border-[#e7e9ec] bg-white transition-shadow hover:shadow-[0_18px_40px_-28px_rgba(12,17,22,.45)] sm:w-auto"
          >
            <div className="relative aspect-[16/9] overflow-hidden bg-[#eef8f2]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={programmeCover(p.id)}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
              <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11.5px] font-semibold backdrop-blur">
                {p.duration}
              </span>
            </div>
            <div className="p-4">
              <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[var(--green-deep)]">{p.categoryLabel}</p>
              <p className="mt-1 line-clamp-2 text-[16px] font-semibold leading-snug">{p.title}</p>
              <p className="mt-1 text-[13px] text-[#4b5563]">{p.level}</p>
              <div className="mt-3 flex items-end justify-between gap-2 border-t border-[#f0f1f3] pt-3">
                <p className="text-[13px] text-[#4b5563]">
                  <span className="text-[17px] font-semibold text-[var(--ink)]">{priceNumber(p.priceXAF)}</span> XAF
                  {p.monthlyXAF ? <span className="block text-[12px]">or {priceNumber(p.monthlyXAF)} / month</span> : null}
                </p>
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#0c1116] text-white">
                  <ArrowRight size={15} />
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
