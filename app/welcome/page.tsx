import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/getUser';
import WelcomeSlides from '@/components/app/WelcomeSlides';

export const metadata: Metadata = {
  title: 'Welcome - InTelleX',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

/** The app's first screen (the Android app opens here instead of the marketing home). */
export default function WelcomePage() {
  if (getSessionUser()) redirect('/dashboard');
  return <WelcomeSlides />;
}
