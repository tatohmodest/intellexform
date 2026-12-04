import TopNav from '@/components/landing/TopNav';
import Footer from '@/components/landing/Footer';
import { PLATFORM_CONTACT } from '@/lib/contact';

export const metadata = {
  title: 'Privacy policy - InTelleX',
  description: 'What InTelleX collects, why, who processes it, and how to have your account deleted.',
};

const UPDATED = '4 December 2026';

const SECTIONS: { h: string; p: string[] }[] = [
  {
    h: 'Who we are',
    p: [
      'InTelleX is a teaching institution run by Looping Binary in Cameroon. This policy covers the website intellex.loopingbinary.com and the InTelleX Android app, which opens the same website.',
    ],
  },
  {
    h: 'What we collect',
    p: [
      'Account details you give us: your name, email address, phone number and password (stored only as a hash).',
      'Your learning record: the programmes and courses you join, attendance, assignments and files you hand in, grades, messages to instructors and study groups, and questions you ask the AI tutor.',
      'Payment records: the amount, the programme, the date and the payment reference. Mobile Money and Orange Money payments are handled by our payment provider; we never see or store your PIN.',
      'Alerts: if you turn on notifications, a device token so we can send you class, assignment, grade, message and payment alerts.',
      'Technical data: cookies that keep you signed in, and basic server logs (IP address, browser, pages requested) used for security and fixing errors.',
    ],
  },
  {
    h: 'Why we use it',
    p: [
      'To run your classes and your account, take payments, send you the alerts you asked for, answer you, keep the platform secure, and improve our teaching. We do not sell your data and we do not show third-party ads.',
    ],
  },
  {
    h: 'Who processes it for us',
    p: [
      'Only services we need to run the platform: our hosting and database, the mobile-money payment provider, Google Firebase (app notifications), email delivery, video for live classes, media storage for files you upload, and OpenAI for AI-tutor answers. Each receives only what it needs for that job.',
    ],
  },
  {
    h: 'Camera and microphone',
    p: [
      'The app asks for the camera and microphone only when you join a live class or record something. Nothing is recorded or sent unless you use those features.',
    ],
  },
  {
    h: 'How long we keep it',
    p: [
      'We keep your account and learning record while your account is open, so your certificates and grades stay available. Payment records are kept as long as the law requires.',
    ],
  },
  {
    h: 'Deleting your account',
    p: [
      `Write to ${PLATFORM_CONTACT.email} or message us on WhatsApp at ${PLATFORM_CONTACT.phoneDisplay} from the email or number on your account and ask us to delete it. We delete your account and learning data, except payment records we must keep by law, and confirm when it is done.`,
    ],
  },
  {
    h: 'Your choices',
    p: [
      'You can correct your details in your dashboard, turn notifications off in the app or in your phone settings, and ask us for a copy of your data at any time.',
    ],
  },
  {
    h: 'Contact',
    p: [`Questions about this policy: ${PLATFORM_CONTACT.email}, or WhatsApp ${PLATFORM_CONTACT.phoneDisplay}.`],
  },
];

export default function PrivacyPage() {
  return (
    <div className="site">
      <TopNav />
      <main className="mx-auto max-w-[760px] px-5 py-14 sm:py-20">
        <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#009a5a]">Legal</p>
        <h1 className="mt-2 text-[36px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#0c1116]">Privacy policy</h1>
        <p className="mt-3 text-[14px] text-[#6b7280]">Last updated {UPDATED}</p>
        <div className="mt-10 space-y-9">
          {SECTIONS.map((s) => (
            <section key={s.h} id={s.h.toLowerCase().replace(/[^a-z0-9]+/g, '-')} className="scroll-mt-24">
              <h2 className="text-[19px] font-semibold text-[#0c1116]">{s.h}</h2>
              {s.p.map((t) => (
                <p key={t} className="mt-3 text-[15.5px] leading-[1.65] text-[#4b5563]">
                  {t}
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
