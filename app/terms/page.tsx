import Link from 'next/link';
import TopNav from '@/components/landing/TopNav';
import Footer from '@/components/landing/Footer';
import { PLATFORM_CONTACT } from '@/lib/contact';

export const metadata = {
  title: 'Terms of use - InTelleX',
  description: 'The rules for using InTelleX: your account, programmes and payments, acceptable use, and how to reach us.',
};

const UPDATED = '4 December 2026';

const SECTIONS: { h: string; p: string[] }[] = [
  {
    h: 'About these terms',
    p: [
      'InTelleX is a teaching institution run by Looping Binary in Douala, Cameroon. These terms apply when you use the website intellex.loopingbinary.com or the InTelleX Android app, which opens the same website. By creating an account or paying for a programme, you agree to them.',
    ],
  },
  {
    h: 'Your account',
    p: [
      'You need a verified email address to create an account. Give your real name and keep your details up to date: your name appears on your student card, receipts and certificates.',
      'Keep your password to yourself. You are responsible for what happens in your account. If you think someone else has used it, change your password and tell us.',
      'One account per person. Do not share an account or sell access to it.',
    ],
  },
  {
    h: 'Programmes, registration and tuition',
    p: [
      'Each programme page shows its length, level, registration fee and tuition, either in full or monthly. Prices are in FCFA (XAF).',
      'Paying the registration fee books your seat in the next cohort for that programme and gives you a student ID. It does not include tuition. You pay tuition separately, in full or monthly, and it shows in School fees in your dashboard.',
      'Live classes follow the schedule published in your calendar. If a class has to move, we tell you in the app.',
      'Certificates are awarded to students who complete the programme requirements set by their instructors.',
    ],
  },
  {
    h: 'Payments and refunds',
    p: [
      'Payments are made with MTN Mobile Money or Orange Money through our payment provider. Every successful payment gets a receipt you can download in your dashboard.',
      `If you were charged twice or by mistake, we refund the extra payment. For any other refund request, write to us with your receipt number and we will look at it. Contact ${PLATFORM_CONTACT.email} or WhatsApp ${PLATFORM_CONTACT.phoneDisplay}.`,
    ],
  },
  {
    h: 'Using InTelleX fairly',
    p: [
      'Be respectful in classes, messages, discussions and study groups. Do not post anything abusive, hateful, sexual, violent or illegal, and do not harass other learners or staff.',
      'Hand in your own work. Copying, or submitting work written for you, can lead to a failed assignment or removal from a programme.',
      'Do not try to break, overload or get around the security of the platform, or access accounts and data that are not yours.',
      'We can remove content and suspend or close accounts that break these rules. Where it is fair to, we warn you first.',
    ],
  },
  {
    h: 'Course material and your work',
    p: [
      'Lessons, videos, slides and other course material belong to InTelleX or the people who made them. You can use them for your own learning, but do not copy, sell or republish them.',
      'Work you create stays yours. By handing it in, you let your instructors and InTelleX staff view, grade and comment on it.',
    ],
  },
  {
    h: 'AI tutor and outside content',
    p: [
      'The AI tutor gives automatic answers to help you study. It can make mistakes, so check important answers with your instructor.',
      'Some content, such as YouTube videos in the Video hall, comes from other services and is covered by their own terms.',
    ],
  },
  {
    h: 'Availability',
    p: [
      'We work to keep InTelleX running, but it may sometimes be unavailable for maintenance or because of problems outside our control, such as internet or payment provider outages.',
    ],
  },
  {
    h: 'Privacy',
    p: [
      'How we collect and use your data, and how to have your account deleted, is explained in our privacy policy.',
    ],
  },
  {
    h: 'Changes to these terms',
    p: [
      'We may update these terms. When we make an important change, we tell you in the app or by email before it applies. The date at the top shows the latest version.',
    ],
  },
  {
    h: 'Contact',
    p: [`Questions about these terms: ${PLATFORM_CONTACT.email}, or WhatsApp ${PLATFORM_CONTACT.phoneDisplay}.`],
  },
];

export default function TermsPage() {
  return (
    <div className="site">
      <TopNav />
      <main className="mx-auto max-w-[760px] px-5 py-14 sm:py-20">
        <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#009a5a]">Legal</p>
        <h1 className="mt-2 text-[36px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#0c1116]">Terms of use</h1>
        <p className="mt-3 text-[14px] text-[#6b7280]">Last updated {UPDATED}</p>
        <div className="mt-10 space-y-9">
          {SECTIONS.map((s) => (
            <section key={s.h} id={s.h.toLowerCase().replace(/[^a-z0-9]+/g, '-')} className="scroll-mt-24">
              <h2 className="text-[19px] font-semibold text-[#0c1116]">{s.h}</h2>
              {s.p.map((t) => (
                <p key={t} className="mt-3 text-[15.5px] leading-[1.65] text-[#4b5563]">
                  {t}
                  {s.h === 'Privacy' ? (
                    <>
                      {' '}
                      <Link href="/privacy" className="font-semibold text-[#009a5a] underline underline-offset-2">
                        Read the privacy policy
                      </Link>
                      .
                    </>
                  ) : null}
                </p>
              ))}
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
