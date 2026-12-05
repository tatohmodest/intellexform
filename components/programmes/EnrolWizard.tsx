'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays, Lock, MessageCircle, Minus, Plus } from 'lucide-react';
import { RadioOption, StepCard, StepHeading, StepNav } from '@/components/forms/StepForm';
import DirectPayForm from '@/components/payments/DirectPayForm';
import { useT } from '@/components/i18n/I18nRoot';
import { buildWhatsappLink } from '@/lib/whatsapp';
import { monthChoices, quoteTuition, type TuitionPlan } from '@/lib/tuition';

export type EnrolProgramme = {
  id: string;
  title: string;
  duration: string;
  level: string;
  priceXAF: number;
  monthlyXAF?: number;
  registrationFee: number;
  logoUrl: string;
  categoryLabel: string;
  /** Full programmes can be booked by paying only the registration fee. */
  canRegisterOnly?: boolean;
};

type Choice = 'full' | 'monthly' | 'register';

const money = (xaf: number) => new Intl.NumberFormat('en-US').format(xaf);

/**
 * Enrol and pay on the spot: choose the whole programme, a number of months, or registration only,
 * sign in (or create an account) if needed, then pay with MTN MoMo or Orange Money.
 * After payment the learner lands on their receipt and student card.
 */
export default function EnrolWizard({
  programme: p,
  signedIn,
  isStudent,
  cohortLabel,
  initial,
}: {
  programme: EnrolProgramme;
  signedIn: boolean;
  isStudent: boolean;
  cohortLabel: string;
  initial?: { choice?: string; months?: string; pay?: string };
}) {
  const router = useRouter();
  const t = useT();
  const months = monthChoices(p);
  const canMonthly = months.length > 0;
  const canRegister = Boolean(p.canRegisterOnly && p.registrationFee > 0 && !isStudent);

  const [choice, setChoice] = useState<Choice>(() => {
    const c = initial?.choice;
    if (c === 'monthly' && canMonthly) return 'monthly';
    if (c === 'register' && canRegister) return 'register';
    return 'full';
  });
  const [count, setCount] = useState(() => {
    const n = Number(initial?.months);
    return months.includes(n) ? n : Math.min(2, months[months.length - 1] || 1);
  });
  const [step, setStep] = useState(() => (signedIn && initial?.pay === '1' ? 1 : 0));

  const plan: TuitionPlan = choice === 'monthly' ? count : 'full';
  const quote = useMemo(() => quoteTuition(p, plan, !isStudent), [p, plan, isStudent]);
  const totalMonths = months.length + 1;
  const saving = p.monthlyXAF && totalMonths > 1 ? p.monthlyXAF * totalMonths - p.priceXAF : 0;
  const payXAF = choice === 'register' ? p.registrationFee : quote.totalXAF;

  const enrolPath = (pay: boolean) => {
    const q = new URLSearchParams({ choice });
    if (choice === 'monthly') q.set('months', String(count));
    if (pay) q.set('pay', '1');
    return `/programmes/${p.id}/enrol?${q.toString()}`;
  };
  const signupHref = `/signup?next=${encodeURIComponent(enrolPath(true))}`;
  const loginHref = `/login?next=${encodeURIComponent(enrolPath(true))}`;

  const next = () => {
    if (!signedIn) return router.push(signupHref);
    setStep(1);
  };

  const whatsapp = buildWhatsappLink(`Hello InTelleX, I have a question about ${p.title}.`);

  return (
    <StepCard step={step} total={2} onClose={() => router.push(`/programmes/${p.id}`)}>
      {step === 0 ? (
        <>
          <StepHeading
            label={`${t('Step')} 01`}
            title={t('How would you like to pay?')}
            hint={`${t('Classes start')} ${cohortLabel}. ${t('Pay with MTN MoMo or Orange Money.')}`}
          />
          <div role="radiogroup" className="flex flex-col gap-1">
            <RadioOption
              label={t('Pay in full')}
              hint={saving > 0 ? `${t('Save')} ${money(saving)} XAF` : t('One payment, nothing more to think about')}
              aside={<span className="text-[15px] font-bold text-[var(--navy)]">{money(p.priceXAF)} XAF</span>}
              selected={choice === 'full'}
              onClick={() => setChoice('full')}
            />
            {canMonthly ? (
              <RadioOption
                label={t('Pay by the month')}
                hint={t('Choose how many months you pay now')}
                aside={
                  <span className="text-[15px] font-bold text-[var(--navy)]">
                    {money(p.monthlyXAF!)} <span className="text-[12px] font-medium">XAF{t('/mo')}</span>
                  </span>
                }
                selected={choice === 'monthly'}
                onClick={() => setChoice('monthly')}
              />
            ) : null}
            {choice === 'monthly' && canMonthly ? (
              <div className="mb-2 ml-1 mt-1 flex items-center justify-between gap-3 rounded-2xl bg-[#f6f7f9] px-4 py-3">
                <span className="text-[14px] font-semibold text-[var(--navy)]">{t('Months to pay now')}</span>
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={t('Fewer months')}
                    disabled={count <= months[0]}
                    onClick={() => setCount((c) => Math.max(months[0], c - 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#dfe3e8] bg-white disabled:opacity-40"
                  >
                    <Minus size={15} />
                  </button>
                  <span className="w-[86px] text-center text-[15px] font-bold text-[var(--navy)]">
                    {count} {count === 1 ? t('month') : t('months')}
                  </span>
                  <button
                    type="button"
                    aria-label={t('More months')}
                    disabled={count >= months[months.length - 1]}
                    onClick={() => setCount((c) => Math.min(months[months.length - 1], c + 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#dfe3e8] bg-white disabled:opacity-40"
                  >
                    <Plus size={15} />
                  </button>
                </span>
              </div>
            ) : null}
            {canRegister ? (
              <RadioOption
                label={t('Register only for now')}
                hint={t('Book your seat and get your student ID. Pay tuition later, monthly or in full.')}
                aside={<span className="text-[15px] font-bold text-[var(--navy)]">{money(p.registrationFee)} XAF</span>}
                selected={choice === 'register'}
                onClick={() => setChoice('register')}
              />
            ) : null}
          </div>

          <div className="mt-5 rounded-2xl border border-[#e7e9ec] px-4 py-3 text-[14px]">
            {choice === 'register' ? (
              <Row k={t('Registration fee')} v={`${money(p.registrationFee)} XAF`} />
            ) : (
              <>
                <Row k={`${t('Tuition')} · ${t(quote.label)}`} v={`${money(quote.tuitionXAF)} XAF`} />
                {quote.registrationXAF ? <Row k={t('Registration fee (once)')} v={`${money(quote.registrationXAF)} XAF`} /> : null}
              </>
            )}
            <div className="mt-2 flex justify-between border-t border-[#eef0f2] pt-2 text-[15.5px] font-bold text-[var(--navy)]">
              <span>{t('You pay today')}</span>
              <span>{money(payXAF)} XAF</span>
            </div>
          </div>

          {!signedIn ? (
            <p className="mt-4 flex items-start gap-2 text-[13px] text-[#8a909a]">
              <Lock size={14} className="mt-0.5 shrink-0" />
              <span>
                {t('Next, create your free account (or')}{' '}
                <Link href={loginHref} className="font-semibold text-[var(--green-deep)] underline underline-offset-2">
                  {t('sign in')}
                </Link>
                {t('). You come straight back here to pay.')}
              </span>
            </p>
          ) : null}

          <StepNav onNext={next} nextLabel={signedIn ? t('Continue to payment') : t('Create account and pay')} backLabel={t('Back')} />
        </>
      ) : (
        <>
          <StepHeading
            label={`${t('Step')} 02`}
            title={t('Pay with mobile money')}
            hint={t('We send a prompt to your phone. Approve it and your place is confirmed on this page.')}
          />
          <div className="mb-5 rounded-3xl bg-[#f6f7f9] p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.logoUrl} alt="" className="h-6 w-6 object-contain" />
              </span>
              <div className="min-w-0">
                <div className="text-[16px] font-bold text-[var(--navy)]">{t(p.title)}</div>
                <div className="flex items-center gap-1 text-[13px] text-[#8a909a]">
                  <CalendarDays size={13} /> {t('Classes start')} {cohortLabel}
                </div>
              </div>
            </div>
            <div className="mt-4 text-[14px]">
              {choice === 'register' ? (
                <Row k={t('Registration fee')} v={`${money(p.registrationFee)} XAF`} />
              ) : (
                <>
                  <Row k={`${t('Tuition')} · ${t(quote.label)}`} v={`${money(quote.tuitionXAF)} XAF`} />
                  {quote.registrationXAF ? <Row k={t('Registration fee (once)')} v={`${money(quote.registrationXAF)} XAF`} /> : null}
                </>
              )}
              <div className="mt-2 flex justify-between border-t border-[#e7e9ec] pt-2 text-[15.5px] font-bold text-[var(--navy)]">
                <span>{t('Total')}</span>
                <span>{money(payXAF)} XAF</span>
              </div>
            </div>
          </div>

          <DirectPayForm
            key={`${choice}-${count}`}
            amountXAF={payXAF}
            label={t('Pay')}
            loginHref={loginHref}
            extraBody={
              choice === 'register'
                ? { kind: 'student_registration', programmeId: p.id }
                : { kind: 'programme_tuition', programmeId: p.id, plan }
            }
            onPaid={(data) => {
              if (data.continueHref) router.push(data.continueHref);
            }}
          />

          <div className="mt-6 flex items-center justify-between gap-3 text-[13.5px]">
            <button type="button" onClick={() => setStep(0)} className="font-semibold text-[var(--navy)]/70 hover:text-[var(--navy)]">
              ← {t('Change plan')}
            </button>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-[var(--green-deep)]">
              <MessageCircle size={15} /> {t('Questions? WhatsApp us')}
            </a>
          </div>
        </>
      )}
    </StepCard>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 py-0.5">
      <span className="text-[#6b7280]">{k}</span>
      <span className="text-right font-semibold text-[var(--navy)]">{v}</span>
    </div>
  );
}
