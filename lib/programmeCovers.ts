/**
 * Cover art for programme cards (public/programmes/covers). One 3D render per family, all on the same pale mint
 * so the cards line up as one set. Made with ElevenLabs (Seedream 5.5); see intellex-video/print-kit for the sources.
 */
const COVER_BY_ID: Record<string, string> = {
  fullstack: 'web',
  mern: 'mern',
  pern: 'pern',
  django: 'django',
  javascript: 'javascript',
  webfundamentals: 'web',
  htmlcss: 'web',
  jsessentials: 'javascript',
  'react-basics': 'mern',
  'data-analysis': 'data',
  'data-science': 'ml',
  python: 'python',
  'python-basics': 'python',
  'flutter-mobile-design': 'mobile',
  'react-native-mobile-design': 'reactnative',
  cybersecurity: 'cyber',
  'cybersecurity-ceh': 'ceh',
  'digital-marketing': 'marketing',
};

export function programmeCover(id: string): string {
  return `/programmes/covers/${COVER_BY_ID[id] || 'web'}.webp`;
}

/** The next cohort, as announced on the flyers. Change it here when a new date is set. */
export const NEXT_COHORT = { iso: '2027-01-17', label: '17 January 2027', short: '17 Jan 2027' } as const;
