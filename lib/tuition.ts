/**
 * What a learner pays on the enrol form: the registration fee (first payment only) plus tuition,
 * either the whole programme at once or a number of months. Shared by the form and the server,
 * so the server never trusts an amount sent by the browser.
 */

export type TuitionProgramme = {
  duration: string;
  priceXAF: number;
  monthlyXAF?: number | null;
  registrationFee: number;
};

/** "6 months" → 6. Programmes counted in weeks or hours have no monthly plan. */
export function programmeMonths(duration: string): number {
  const m = /(\d+)\s*month/i.exec(duration || '');
  return m ? Number(m[1]) : 0;
}

/** Month counts a learner can pick: 1 up to one less than the whole programme (the whole is "Pay in full"). */
export function monthChoices(p: TuitionProgramme): number[] {
  const total = programmeMonths(p.duration);
  if (!p.monthlyXAF || total < 2) return [];
  return Array.from({ length: total - 1 }, (_, i) => i + 1);
}

export type TuitionPlan = 'full' | number;

export type TuitionQuote = {
  plan: TuitionPlan;
  registrationXAF: number;
  tuitionXAF: number;
  totalXAF: number;
  /** "Full programme" or "3 months". */
  label: string;
  /** What the whole programme costs on this plan: price in full, or every month paid monthly. */
  planTotalXAF: number;
};

export function parsePlan(raw: unknown, p: TuitionProgramme): TuitionPlan | null {
  if (raw === 'full') return 'full';
  const n = Math.round(Number(raw));
  return monthChoices(p).includes(n) ? n : null;
}

export function quoteTuition(p: TuitionProgramme, plan: TuitionPlan, includeRegistration: boolean): TuitionQuote {
  const registrationXAF = includeRegistration ? Math.max(0, p.registrationFee || 0) : 0;
  const months = programmeMonths(p.duration);
  if (plan === 'full' || !p.monthlyXAF) {
    return {
      plan: 'full',
      registrationXAF,
      tuitionXAF: p.priceXAF,
      totalXAF: registrationXAF + p.priceXAF,
      label: 'Full programme',
      planTotalXAF: p.priceXAF,
    };
  }
  const tuitionXAF = plan * p.monthlyXAF;
  return {
    plan,
    registrationXAF,
    tuitionXAF,
    totalXAF: registrationXAF + tuitionXAF,
    label: `${plan} month${plan === 1 ? '' : 's'}`,
    planTotalXAF: p.monthlyXAF * Math.max(months, plan),
  };
}
