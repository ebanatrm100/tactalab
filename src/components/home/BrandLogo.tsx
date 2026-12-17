interface BrandLogoProps {
  /** 'dark-surface' is for navy #142E40 headers/footers; 'light-surface' is for white cards. */
  variant?: 'dark-surface' | 'light-surface';
  className?: string;
  textClassName?: string;
  /** Show the brand subtitle under the wordmark. Defaults to true. */
  showSubtitle?: boolean;
}

export function BrandLogo({
  variant = 'dark-surface',
  className = 'h-10 w-10',
  textClassName = 'text-xl',
  showSubtitle = true,
}: BrandLogoProps) {
  const dark = variant === 'dark-surface';
  return (
    <span className="flex items-center gap-2.5">
      <svg
        className={className}
        viewBox="0 0 64 64"
        role="img"
        aria-label="TACTALAB"
        fill="none"
      >
        <rect
          width="64"
          height="64"
          rx="14"
          className={dark ? 'fill-[#62D5BC]' : 'fill-[#142E40]'}
        />
        <g fill={dark ? '#142E40' : '#62D5BC'}>
          {[18, 28, 38, 48].map((row) =>
            [20, 30, 40, 50].map((column) => (
              <circle key={`${column}-${row}`} cx={column} cy={row} r="4.5" />
            )),
          )}
        </g>
        <rect x="54" y="26" width="10" height="16" rx="3" className="fill-[#E9B85B]" />
      </svg>
      <span className="flex flex-col leading-tight">
        <span
          className={`${dark ? 'font-extrabold tracking-tight' : 'font-extrabold'} ${textClassName}`}
          style={
            dark
              ? { color: '#7CE8FF', textShadow: '0 0 18px rgba(124, 232, 255, 0.32)' }
              : { color: '#0B6E99' }
          }
        >
          TACTALAB
        </span>
        {showSubtitle ? (
          <span
            className="text-xs font-medium"
            style={{ color: dark ? '#E8F6FA' : '#173344' }}
          >
            Universal Offline-First Classroom and Accessibility Engine.
          </span>
        ) : null}
      </span>
    </span>
  );
}
