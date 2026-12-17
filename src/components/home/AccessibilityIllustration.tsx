export function AccessibilityIllustration() {
  return (
    <svg
      viewBox="0 0 640 360"
      className="h-auto w-full"
      role="img"
      aria-labelledby="a11y-diagram-title a11y-diagram-desc"
      xmlns="http://www.w3.org/2000/svg"
    >
      <title id="a11y-diagram-title">One lesson becomes five accessible formats</title>
      <desc id="a11y-diagram-desc">
        A single lesson enters the TACTALAB accessibility engine and branches into Braille, Audio, Captions,
        Easy-Read and Tactile outputs.
      </desc>

      {/* Subtle braille-dot background */}
      <g fill="#142E40" opacity="0.10">
        {Array.from({ length: 48 }, (_, index) => {
          const column = index % 16;
          const row = Math.floor(index / 16);
          return (
            <circle
              key={index}
              cx={30 + column * 38}
              cy={24 + row * 28}
              r="2.4"
            />
          );
        })}
      </g>

      {/* Input node */}
      <g>
        <rect x="18" y="150" width="120" height="60" rx="12" fill="#FFFFFF" stroke="#0D8278" strokeWidth="3" />
        <text x="78" y="176" textAnchor="middle" fontSize="17" fontWeight="700" fill="#142E40">
          One standard
        </text>
        <text x="78" y="198" textAnchor="middle" fontSize="17" fontWeight="700" fill="#142E40">
          lesson
        </text>
      </g>

      {/* Engine node */}
      <g>
        <rect x="196" y="140" width="150" height="80" rx="14" fill="#0D8278" />
        <text x="271" y="174" textAnchor="middle" fontSize="15" fontWeight="700" fill="#FFFFFF">
          TACTALAB
        </text>
        <text x="271" y="196" textAnchor="middle" fontSize="15" fontWeight="700" fill="#FFFFFF">
          Accessibility Engine
        </text>
      </g>

      {/* Branch lines */}
      <g stroke="#62D5BC" strokeWidth="3" fill="none">
        <path d="M138 180 H196" />
        <path d="M346 170 H402" />
        <path d="M346 180 H402" />
        <path d="M346 190 H402" />
        <path d="M346 200 H402" />
        <path d="M346 210 H402" />
      </g>

      {/* Output nodes */}
      {[
        { x: 408, y: 112, title: 'Braille', fill: '#62D5BC', ink: '#142E40' },
        { x: 408, y: 152, title: 'Audio', fill: '#142E40', ink: '#62D5BC' },
        { x: 408, y: 192, title: 'Captions', fill: '#E9B85B', ink: '#142E40' },
        { x: 408, y: 232, title: 'Easy-Read', fill: '#E8F0F2', ink: '#142E40' },
        { x: 408, y: 272, title: 'Tactile', fill: '#62D5BC', ink: '#142E40' },
      ].map((node) => (
        <g key={node.title}>
          <rect
            x={node.x}
            y={node.y}
            width="140"
            height="38"
            rx="19"
            fill={node.fill}
            stroke="#142E40"
            strokeWidth="2"
          />
          <text
            x={node.x + 70}
            y={node.y + 24}
            textAnchor="middle"
            fontSize="16"
            fontWeight="700"
            fill={node.ink}
          >
            {node.title}
          </text>
        </g>
      ))}

      <text x="320" y="340" textAnchor="middle" fontSize="14" fill="#425B69">
        Works offline, on a phone or a laptop
      </text>
    </svg>
  );
}