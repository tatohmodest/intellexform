import { PROGRAMS, formatPrice } from '@/lib/programs';
import type { Program } from '@/lib/types';

/**
 * Public programme catalogue - the core InTelleX product.
 * Source of truth for titles, prices and syllabus topics stays in `lib/programs.ts`;
 * this layer adds the grouping and delivery details the public pages need.
 */

export type ProgrammeCategory = 'software' | 'data' | 'security' | 'marketing' | 'foundations';

export const PROGRAMME_CATEGORIES: { id: ProgrammeCategory; label: string; blurb: string }[] = [
  {
    id: 'software',
    label: 'Software Development',
    blurb: 'Web, backend and mobile engineering.',
  },
  { id: 'data', label: 'Data & AI', blurb: 'Analysis, visualisation and statistics.' },
  { id: 'security', label: 'Cybersecurity', blurb: 'Defensive security and certification prep.' },
  { id: 'marketing', label: 'Digital Marketing', blurb: 'Social media, SEO, content and ads.' },
  {
    id: 'foundations',
    label: 'Foundations',
    blurb: 'Short starter programmes for complete beginners.',
  },
];

const CATEGORY_BY_ID: Record<string, ProgrammeCategory> = {
  'data-analysis': 'data',
  'data-science': 'data',
  cybersecurity: 'security',
  'cybersecurity-ceh': 'security',
  'digital-marketing': 'marketing',
};

/** How every programme is delivered: live group classes + mentorship + self-paced materials. */
export const DELIVERY = [
  {
    id: 'live',
    title: 'Live online classes',
    body: 'Scheduled sessions with your instructor and cohort. Ask questions as you go.',
  },
  {
    id: 'mentorship',
    title: 'Mentorship',
    body: 'Code reviews and guidance from an instructor who knows your progress.',
  },
  {
    id: 'materials',
    title: 'Self-paced materials',
    body: 'Notes, exercises and class materials in your dashboard, available any time.',
  },
  {
    id: 'projects',
    title: 'Practical projects',
    body: 'You build real work for your portfolio, not quizzes for a score.',
  },
] as const;

export type Programme = Program & {
  category: ProgrammeCategory;
  categoryLabel: string;
  /** True for the short "partial" starter programmes. */
  short: boolean;
  format: string;
  prerequisites: string;
  equipment: string[];
};

function prerequisitesFor(p: Program): string {
  const level = p.level.toLowerCase();
  if (level.includes('absolute') || level.startsWith('beginner')) {
    return 'None. You only need to be comfortable using a computer and the internet.';
  }
  return 'Basic programming knowledge (variables, functions, loops). Not sure? Start with a Foundations programme or ask us.';
}

function toProgramme(p: Program): Programme {
  const short = p.type === 'partial';
  const category: ProgrammeCategory = short ? 'foundations' : CATEGORY_BY_ID[p.id] || 'software';
  return {
    ...p,
    category,
    categoryLabel: PROGRAMME_CATEGORIES.find((c) => c.id === category)!.label,
    short,
    format: short ? 'Live classes + self-paced materials' : 'Live classes + mentorship + projects',
    prerequisites: prerequisitesFor(p),
    equipment: [
      'A laptop or desktop computer (Windows, macOS or Linux)',
      'A stable internet connection for live classes',
    ],
  };
}

export const PROGRAMMES: Programme[] = PROGRAMS.map(toProgramme);

export const FLAGSHIP_PROGRAMMES = PROGRAMMES.filter((p) => !p.short);

export function getProgramme(id: string): Programme | undefined {
  return PROGRAMMES.find((p) => p.id === id);
}

export function programmeHref(p: Pick<Program, 'id'>) {
  return `/programmes/${p.id}`;
}

/** Step-by-step enrolment for this programme; the team then confirms cohort and payment on WhatsApp. */
export function enrolHref(p: Pick<Program, 'id'>) {
  return `/programmes/${encodeURIComponent(p.id)}/enrol`;
}

export function priceLabel(xaf: number) {
  return formatPrice(xaf).replace(/ | /g, ' ');
}

/** Roughly what a monthly plan works out to per day, rounded to the nearest 50 XAF. */
export function dailyXaf(monthlyXaf: number) {
  return Math.round(monthlyXaf / 30 / 50) * 50;
}

/** Short numeric form for cards, e.g. "320,000". */
export function priceNumber(xaf: number) {
  return new Intl.NumberFormat('en-US').format(xaf);
}

export const ENROL_STEPS = [
  { title: 'Choose a programme', body: 'Compare syllabus, duration and price. Ask us if you are unsure.' },
  { title: 'Enrol', body: 'Send your enrolment request. We confirm your cohort start date on WhatsApp.' },
  {
    title: 'Invest in yourself',
    body: 'Pay in full or spread it monthly with MTN MoMo or Orange Money. Registration fee applies.',
  },
  { title: 'Learn live', body: 'Join classes, get mentorship and work through projects in your dashboard.' },
  { title: 'Finish with proof', body: 'Complete your projects and earn your InTelleX certificate.' },
] as const;

export const PROGRAMME_FAQ = [
  {
    q: 'When does the next cohort start?',
    a: 'Cohorts open regularly. When you enrol, we confirm the next start date and class schedule with you before you pay.',
  },
  {
    q: 'Can I pay monthly?',
    a: 'Yes. Programmes with a monthly price can be paid month by month instead of in full. We accept MTN MoMo and Orange Money. Nothing is charged automatically: you pay each month when you choose to.',
  },
  {
    q: 'What if I miss a live class?',
    a: 'Session materials are shared in your dashboard, and you can raise questions with your instructor at the next session or in messages.',
  },
  {
    q: 'Do I get a certificate?',
    a: 'Yes. You receive an InTelleX certificate when you complete the programme and its projects.',
  },
  {
    q: 'I am not sure which programme fits me.',
    a: 'Message us on WhatsApp or through the contact form. We will ask about your goals and current level and recommend a starting point.',
  },
] as const;

const SEARCH_STOPWORDS = new Set(['and', 'the', 'for', 'with', 'learn', 'learning', 'course', 'courses', 'de', 'la', 'le', 'les', 'et', 'des', 'du', 'en']);

function normalizeSearch(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9+#.]+/g, ' ')
    .trim();
}

/**
 * Rank programmes for a free-text query (English or French).
 * `translate` maps English copy to the visitor's language so French queries match too.
 */
export function searchProgrammes(query: string, translate: (text: string) => string = (t) => t): Programme[] {
  const tokens = normalizeSearch(query)
    .split(' ')
    .filter((t) => t.length > 1 && !SEARCH_STOPWORDS.has(t));
  if (!tokens.length) return [];
  return PROGRAMMES.map((p, order) => {
    const fields = [p.title, p.shortTitle, p.description, p.categoryLabel, ...p.technologies, ...p.highlights];
    const hay = ` ${normalizeSearch([...fields, ...fields.map(translate)].join(' '))} `;
    const title = normalizeSearch(`${p.title} ${translate(p.title)}`);
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(` ${t}`)) score += title.includes(t) ? 3 : 1;
    }
    return { p, score, order };
  })
    .filter((r) => r.score > 0)
    // Ties follow the catalogue's own order (flagship programmes first).
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((r) => r.p);
}
