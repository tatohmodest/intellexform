import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/getUser';
import { isOfficialStudent } from '@/lib/learn/studentAccess';
import StudentApplicationWizard from '@/components/dashboard/StudentApplicationWizard';
import BookSeat, { type SeatProgramme } from '@/components/dashboard/BookSeat';
import { FLAGSHIP_PROGRAMMES } from '@/lib/programmes';
import { NEXT_COHORT, programmeCover } from '@/lib/programmeCovers';

export const dynamic = 'force-dynamic';

/** Order of the programme picker: the ones people ask about most first. */
const ORDER = ['fullstack', 'cybersecurity', 'data-analysis', 'flutter-mobile-design', 'python', 'digital-marketing'];

export default async function ApplyPage({ searchParams }: { searchParams: { programme?: string; form?: string } }) {
  const session = getSessionUser();
  if (!session) redirect('/login?next=/dashboard/apply');
  if (await isOfficialStudent(session.uid)) redirect('/dashboard');

  // Partner / institution applicants keep the reviewed application form.
  if (searchParams.form === '1') return <StudentApplicationWizard />;

  const programmes: SeatProgramme[] = FLAGSHIP_PROGRAMMES.filter((p) => p.registrationFee > 0)
    .sort((a, b) => {
      const ia = ORDER.indexOf(a.id);
      const ib = ORDER.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })
    .map((p) => ({
      id: p.id,
      title: p.title,
      categoryLabel: p.categoryLabel,
      duration: p.duration,
      level: p.level,
      description: p.description,
      technologies: p.technologies,
      priceXAF: p.priceXAF,
      monthlyXAF: p.monthlyXAF ?? null,
      registrationFee: p.registrationFee,
      cover: programmeCover(p.id),
    }));

  return <BookSeat programmes={programmes} initialId={searchParams.programme || null} cohortLabel={NEXT_COHORT.label} />;
}
