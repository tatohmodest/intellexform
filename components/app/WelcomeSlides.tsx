'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import BrandLogo from '@/components/BrandLogo';

type Slide = {
  kicker: string;
  title: string;
  accent: string;
  body: string;
  art: string;
  chips?: string[];
};

/** Everything here is true today: live classes, reviewed projects, MoMo/Orange Money, no card. */
const SLIDES: Slide[] = [
  {
    kicker: 'Welcome to InTelleX',
    title: 'Learn tech live,',
    accent: 'with a real instructor.',
    body: 'Live classes with a cohort at your stage, and a person who answers your questions. Not another video you watch alone.',
    art: '/doodles/sittingreading.svg',
  },
  {
    kicker: 'Career programmes',
    title: 'One clear path,',
    accent: 'from zero to job-ready.',
    body: 'Pick a direction and follow it in order, module by module, until you have real projects to show.',
    art: '/doodles/sprinting.svg',
    chips: ['Full Stack', 'Data', 'Cybersecurity', 'Mobile', 'Python', 'Marketing'],
  },
  {
    kicker: 'Reviewed work',
    title: 'Build it, and',
    accent: 'someone checks it.',
    body: 'Every module ends with a project. Your instructor reviews it line by line, and an AI tutor helps between classes.',
    art: '/doodles/levitate.svg',
  },
  {
    kicker: 'Simple payment',
    title: 'Pay with MoMo',
    accent: 'or Orange Money.',
    body: 'Monthly or all at once. No card, no auto-renewal: nothing is ever charged without you.',
    art: '/doodles/jumping.svg',
  },
];

export default function WelcomeSlides() {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const go = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <main
      className="fixed inset-0 flex flex-col bg-white text-[#0c1116]"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-center justify-between px-6 pt-5">
        <BrandLogo href="/welcome" height={26} />
        {!last ? (
          <button type="button" onClick={() => go(SLIDES.length - 1)} className="text-[14px] font-semibold text-[#4b5563]">
            Skip
          </button>
        ) : null}
      </div>

      <div
        ref={track}
        className="flex flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SLIDES.map((s) => (
          <section key={s.kicker} className="flex w-full shrink-0 snap-center flex-col px-6">
            <div className="relative mt-4 flex flex-1 items-center justify-center">
              <div className="absolute h-[62vw] max-h-[320px] w-[62vw] max-w-[320px] rounded-full bg-[#f3fbf7]" />
              <div
                className="absolute h-[62vw] max-h-[320px] w-[62vw] max-w-[320px] rounded-full"
                style={{ backgroundImage: 'radial-gradient(rgba(12,17,22,.09) 1.2px, transparent 1.2px)', backgroundSize: '16px 16px', maskImage: 'radial-gradient(circle, #000 55%, transparent 72%)', WebkitMaskImage: 'radial-gradient(circle, #000 55%, transparent 72%)' }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.art} alt="" className="relative max-h-[38vh] w-[78%] max-w-[360px] select-none object-contain" draggable={false} />
            </div>
            <div className="pb-4 pt-2">
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#009a5a]">{s.kicker}</p>
              <h1 className="mt-2 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em]">
                {s.title}
                <span className="block text-[#00b369]">{s.accent}</span>
              </h1>
              <p className="mt-3 text-[15.5px] leading-[1.55] text-[#4b5563]">{s.body}</p>
              {s.chips ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {s.chips.map((c) => (
                    <span key={c} className="rounded-full border border-[#e7e9ec] px-3 py-1 text-[13px] font-medium">
                      {c}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        ))}
      </div>

      <div className="px-6 pb-6">
        <div className="mb-5 flex items-center gap-1.5">
          {SLIDES.map((s, i) => (
            <button
              key={s.kicker}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => go(i)}
              className="h-2 rounded-full transition-all"
              style={{ width: i === index ? 24 : 8, background: i === index ? '#00b369' : '#e7e9ec' }}
            />
          ))}
        </div>
        {last ? (
          <div className="space-y-3">
            <Link href="/signup" className="flex h-[52px] w-full items-center justify-center rounded-full bg-[#00b369] text-[16px] font-semibold text-white">
              Create my account
            </Link>
            <Link href="/login" className="flex h-[52px] w-full items-center justify-center rounded-full border border-[#e7e9ec] text-[16px] font-semibold">
              I already have an account
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link href="/login" className="flex h-[52px] flex-1 items-center justify-center rounded-full border border-[#e7e9ec] text-[15px] font-semibold">
              Sign in
            </Link>
            <button type="button" onClick={() => go(index + 1)} className="flex h-[52px] flex-1 items-center justify-center rounded-full bg-[#0c1116] text-[15px] font-semibold text-white">
              Next
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
