interface BrandLogoProps {
  /** 'invert' is for navy backgrounds; 'on-surface' is for light cards. */
  variant?: 'on-surface' | 'invert';
  className?: string;
  textClassName?: string;
}

export function BrandLogo({
  variant = 'on-surface',
  className = 'h-10 w-10',
  textClassName = 'text-xl',
}: BrandLogoProps) {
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
          className={variant === 'invert' ? 'fill-[#62D5BC]' : 'fill-[#142E40]'}
        />
        <g fill={variant === 'invert' ? '#142E40' : '#62D5BC'}>
          {[18, 28, 38, 48].map((row) =>
            [20, 30, 40, 50].map((column) => (
              <circle key={`${column}-${row}`} cx={column} cy={row} r="4.5" />
            )),
          )}
        </g>
        <rect x="54" y="26" width="10" height="16" rx="3" className="fill-[#E9B85B]" />
      </svg>
      <span className={`font-black tracking-wide ${textClassName}`}>TACTALAB</span>
    </span>
  );
}