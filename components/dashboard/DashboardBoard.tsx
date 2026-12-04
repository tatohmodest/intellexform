import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CalendarDays, Megaphone } from 'lucide-react';
import type { AnnouncementView } from '@/lib/staff/store';
import { FLAGSHIP_PROGRAMMES, priceNumber } from '@/lib/programmes';
import { NEXT_COHORT, programmeCover } from '@/lib/programmeCovers';
import { REGISTRATION_FEE } from '@/lib/positioning';

/** The programmes people ask about most, first. */
const FEATURED = ['fullstack', 'cybersecurity', 'data-analysis', 'flutter-mobile-design', 'python', 'digital-marketing'];

/** Real dashboard features, shown to students in place of programme adverts. */
const STUDENT_TILES = [
  { href: '/dashboard/tutor', title: 'AI tutor', body: 'Ask about any lesson, any time.', doodle: 'reading', bg: '#effaf4' },
  { href: '/dashboard/library', title: 'Library', body: 'Turn a book into a guided lesson path.', doodle: 'sittingreading', bg: '#f4f1ff' },
  { href: '/dashboard/videos', title: 'Video hall', body: 'Watch and take notes side by side.', doodle: 'coffee', bg: '#fff7e6' },
  { href: '/dashboard/courses', title: 'Tutorials', body: 'Self-paced tutorials to practise between classes.', doodle: 'plant', bg: '#eef5ff' },
];

const ANN_BG = ['#effaf4', '#fff7e6'];

const when = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/**
 * "What's on" board at the top of the learner dashboard: a bento grid with the next cohort,
 * the latest announcements and programme cards (or study tools, for students).
 */
export default function DashboardBoard({ announcements, isStudent }: { announcements: AnnouncementView[]; isStudent: boolean }) {
  const programmes = FEATURED.map((id) => FLAGSHIP_PROGRAMMES.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 4);
  const news = announcements.slice(0, 2);

  return (
    <section className="mt-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[21px] leading-tight">What&apos;s on at InTelleX</h2>
        <Link
          href={isStudent ? '/dashboard/announcements' : '/dashboard/apply'}
          className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-[var(--green-deep)]"
        >
          {isStudent ? 'All news' : 'All programmes'} <ArrowRight size={13} />
        </Link>
      </div>

      <div className="grid auto-rows-[minmax(140px,auto)] grid-cols-2 gap-3 lg:grid-cols-4">
        {/* Feature tile: the next cohort */}
        <Link
          href={isStudent ? '/dashboard/calendar' : '/dashboard/apply'}
          className="group relative col-span-2 row-span-2 flex min-h-[300px] flex-col justify-between overflow-hidden rounded-[24px] bg-[#0c1116] p-6 text-white"
        >
          <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full" style={{ background: 'radial-gradient(circle, rgba(0,179,105,.45), transparent 65%)' }} />
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.06) 1.2px, transparent 1.2px)', backgroundSize: '18px 18px' }} />
          <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#5ce39a]">
            <CalendarDays size={13} /> Next cohort
          </span>
          <div className="relative">
            <p className="text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[36px]">
              Classes start
              <span className="block text-[#00b369]">{NEXT_COHORT.label}</span>
            </p>
            <p className="mt-2 max-w-[360px] text-[14px] leading-relaxed text-[#aab4be]">
              {isStudent
                ? 'Your classes show in Calendar and Classroom as soon as they are scheduled.'
                : `Book your seat with the ${priceNumber(REGISTRATION_FEE)} FCFA registration fee. Pay tuition later, monthly or in full.`}
            </p>
            <span className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[#00b369] px-5 text-[14.5px] font-semibold transition-transform group-hover:translate-x-0.5">
              {isStudent ? 'Open calendar' : 'Book your seat'} <ArrowRight size={16} />
            </span>
          </div>
        </Link>

        {/* Announcements */}
        {news.length > 0 ? (
          news.map((a, i) => (
            <Link
              key={a.id}
              href="/dashboard/announcements"
              className="group col-span-2 flex gap-4 overflow-hidden rounded-[24px] border border-[#e7e9ec] p-5 transition-shadow hover:shadow-[0_18px_40px_-28px_rgba(12,17,22,.45)]"
              style={{ background: ANN_BG[i % ANN_BG.length] }}
            >
              <div className="min-w-0 flex-1">
                <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.12em] text-[var(--green-deep)]">
                  <Megaphone size={13} /> Announcement · {when(a.createdAt)}
                </p>
                <p className="mt-2 line-clamp-2 text-[17px] font-semibold leading-snug">{a.title}</p>
                <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-[#4b5563]">{a.body}</p>
              </div>
              {a.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.imageUrl} alt="" className="hidden h-24 w-24 shrink-0 rounded-2xl object-cover sm:block" />
              ) : (
                <ArrowUpRight size={18} className="shrink-0 text-[#4b5563] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              )}
            </Link>
          ))
        ) : (
          <div className="col-span-2 flex items-center gap-4 rounded-[24px] border border-[#e7e9ec] bg-white p-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/doodles/meditating.svg" alt="" className="h-20 w-auto select-none" />
            <div>
              <p className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-[var(--green-deep)]">Announcements</p>
              <p className="mt-1 text-[15px] font-semibold">No news yet.</p>
              <p className="text-[13px] text-[#4b5563]">Class news and school notices will show here.</p>
            </div>
          </div>
        )}

        {/* Programme adverts for learners, study tools for students */}
        {isStudent
          ? STUDENT_TILES.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                className="group flex flex-col justify-between overflow-hidden rounded-[24px] border border-[#e7e9ec] p-4 transition-shadow hover:shadow-[0_18px_40px_-28px_rgba(12,17,22,.45)]"
                style={{ background: t.bg }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/doodles/${t.doodle}.svg`} alt="" className="h-16 w-auto self-end select-none" />
                <div>
                  <p className="text-[16px] font-semibold">{t.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[12.5px] text-[#4b5563]">{t.body}</p>
                </div>
              </Link>
            ))
          : programmes.map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/apply?programme=${p.id}`}
                className="group relative flex min-h-[190px] flex-col justify-end overflow-hidden rounded-[24px] bg-[#eef8f2]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={programmeCover(p.id)}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#0c1116]/90 via-[#0c1116]/35 to-transparent" />
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#0c1116] backdrop-blur">
                  {p.duration}
                </span>
                <div className="relative p-4 text-white">
                  <p className="line-clamp-2 text-[15px] font-semibold leading-snug">{p.title.replace(/ Development$/, '')}</p>
                  <p className="mt-0.5 text-[12px] text-white/75">
                    {p.monthlyXAF ? `${priceNumber(p.monthlyXAF)} XAF / month` : `${priceNumber(p.priceXAF)} XAF`}
                  </p>
                </div>
              </Link>
            ))}
      </div>
    </section>
  );
}
