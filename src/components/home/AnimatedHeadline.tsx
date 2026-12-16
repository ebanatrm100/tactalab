import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../../lib/reducedMotion';

const CYCLE = ['BRAILLE', 'AUDIO', 'CAPTIONS', 'EASY-READ', 'TACTILE'] as const;
const INTERVAL_MS = 3500;
const STATIC_TEXT = CYCLE.join(' • ');

export function AnimatedHeadline() {
  const [index, setIndex] = useState(0);
  const [reduced, setReduced] = useState(() => prefersReducedMotion());

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % CYCLE.length);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [reduced]);

  return (
    <>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-2xl font-black sm:text-3xl lg:text-4xl">
        <span style={{ color: '#FFFFFF' }}>ONE LESSON.</span>
        <span aria-hidden="true" style={{ color: '#62D5BC' }}>
          {' '}
          /{' '}
        </span>
        <span style={{ color: '#FFFFFF' }}>EVERY LEARNER.</span>
      </p>
      {reduced ? (
        <p className="mt-3 max-w-3xl text-base font-semibold" style={{ color: '#FFFFFF' }}>{STATIC_TEXT}</p>
      ) : (
        <p
          aria-hidden="true"
          className="headline-cycle mt-3 text-2xl font-black sm:text-3xl lg:text-4xl"
          style={{ color: '#62D5BC' }}
        >
          <span key={CYCLE[index]} className="headline-cycle__word">
            {CYCLE[index]}
          </span>
        </p>
      )}
      <p className="sr-only">{STATIC_TEXT}</p>
    </>
  );
}