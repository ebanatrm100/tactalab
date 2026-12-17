interface InstitutionalFooterProps {
  t: (key: string) => string;
}

export function InstitutionalFooter({ t }: InstitutionalFooterProps) {
  return (
    <footer className="border-t border-[#C8D8DA] bg-[#142E40] text-white">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <p className="text-lg font-extrabold tracking-tight" style={{ color: '#7CE8FF', textShadow: '0 0 18px rgba(124, 232, 255, 0.32)' }}>TACTALAB</p>
            <p className="mt-2 max-w-sm text-sm" style={{ color: '#E8F6FA' }}>
              Universal Offline-First Classroom and Accessibility Engine.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wide text-[#62D5BC]">
              Accessibility statement
            </h2>
            <p className="mt-2 text-sm text-[#C8D8DA]">
              TACTALAB targets WCAG 2.2 AA. One lesson becomes Braille, audio, captions, easy-read and
              tactile outputs, so learners with disabilities can take part in the same classroom.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wide text-[#62D5BC]">Choose a portal</h2>
            <ul className="mt-2 space-y-1 text-sm">
              <li>
                <a className="text-white underline decoration-[#62D5BC] underline-offset-2" href="/">
                  Portal selection
                </a>
              </li>
              <li>
                <a className="text-white underline decoration-[#62D5BC] underline-offset-2" href="/login">
                  Sign in
                </a>
              </li>
            </ul>
          </div>
        </div>
        <p className="mt-8 border-t border-[#3A5468] pt-5 text-xs text-[#B9C7D1]">
          TACTALAB works offline after the first visit. This page shows no private dashboards, learner
          names or staff lists.
        </p>
      </div>
    </footer>
  );
}