import { AccessibilityIllustration } from './AccessibilityIllustration';
import { AnimatedHeadline } from './AnimatedHeadline';

interface HeroSectionProps {
  t: (key: string) => string;
}

export function HeroSection({ t }: HeroSectionProps) {
  return (
    <section className="bg-navy text-white" aria-labelledby="hero-title">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-16">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#62D5BC]">
            {t('heroEyebrow')}
          </p>
          <h1 id="hero-title" className="mt-3 text-4xl font-black leading-tight sm:text-5xl lg:text-6xl" style={{ color: '#FFFFFF' }}>
            ONE LESSON. EVERY LEARNER.
          </h1>
          <AnimatedHeadline />
          <p className="mt-5 max-w-xl text-lg text-white">
            One learning experience. Multiple accessible ways to understand, participate and succeed.
          </p>
          <p className="mt-3 max-w-xl text-base text-[#D9E3E6]">
            TACTALAB transforms standard learning materials into Braille, audio, captions, easy-read text
            and tactile pages. Teachers publish one lesson; learners choose how they read, hear or touch it.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="#portals"
              className="inline-flex min-h-11 items-center rounded-xl bg-[#E9B85B] px-5 font-bold text-[#142E40] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
            >
              {t('choosePortal')}
            </a>
            <a
              href="#accessibility"
              className="inline-flex min-h-11 items-center rounded-xl border border-[#62D5BC] px-5 font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
            >
              {t('howItWorks')}
            </a>
          </div>
        </div>
        <div id="accessibility" className="rounded-2xl bg-white p-4 text-[#142E40] sm:p-6">
          <AccessibilityIllustration />
        </div>
      </div>
    </section>
  );
}