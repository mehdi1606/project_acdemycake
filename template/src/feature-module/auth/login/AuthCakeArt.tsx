import React from 'react';

/**
 * A two-tier couture cake drawn in gold line, as if by hand: the stand, the tiers, the drip,
 * the swags and the sugar rose appear one after the other, then the pearls and a few sparkles.
 * Pure SVG + CSS (login.css). With reduced motion it is shown already drawn.
 */
const AuthCakeArt: React.FC<{ className?: string }> = ({ className = '' }) => {
  // Own gradient ids: the page holds two drawings (phone + computer) and one is hidden.
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const gold = `slCakeGold${uid}`;
  const halo = `slCakeHalo${uid}`;
  const line = (d: string, i: number, extra = '') => (
    <path key={i} className={`sl-cake__ln ${extra}`.trim()} d={d} pathLength={1} style={{ ['--i' as string]: i } as React.CSSProperties} />
  );
  const pearls = Array.from({ length: 7 }, (_, k) => 84 + k * 12);
  const sparkles = [
    { x: 30, y: 70, s: 1, d: 0 },
    { x: 206, y: 52, s: 0.8, d: 0.6 },
    { x: 214, y: 150, s: 0.6, d: 1.3 },
    { x: 22, y: 160, s: 0.7, d: 1.9 },
    { x: 168, y: 26, s: 0.55, d: 2.4 },
  ];
  return (
    <svg className={`sl-cake ${className}`.trim()} viewBox="0 0 240 250" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3D9A4" />
          <stop offset="0.5" stopColor="#C5912C" />
          <stop offset="1" stopColor="#E9C77F" />
        </linearGradient>
        <radialGradient id={halo} cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" stopColor="#C5912C" stopOpacity="0.22" />
          <stop offset="1" stopColor="#C5912C" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="sl-cake__halo" cx="120" cy="140" rx="118" ry="104" fill={`url(#${halo})`} />
      <g className="sl-cake__body" stroke={`url(#${gold})`}>
        {/* stand */}
        {line('M28 196 a92 11 0 1 0 184 0 a92 11 0 1 0 -184 0', 0)}
        {line('M104 207 L112 226 H128 L136 207 M90 232 H150', 1)}
        {/* bottom tier */}
        {line('M48 192 V138 Q48 130 56 130 H184 Q192 130 192 138 V192', 2)}
        {line('M48 146 q8 10 16 0 q8 14 16 0 q8 8 16 0 q8 16 16 0 q8 10 16 0 q8 12 16 0 q8 8 16 0 q8 14 16 0 q8 10 16 0', 3)}
        {line('M48 166 q24 16 48 0 q24 16 48 0 q24 16 48 0', 4, 'sl-cake__ln--fine')}
        {/* top tier */}
        {line('M78 130 V94 Q78 86 86 86 H154 Q162 86 162 94 V130', 5)}
        {line('M78 106 q14 10 28 0 q14 10 28 0 q14 10 28 0', 6, 'sl-cake__ln--fine')}
        {/* sugar rose + leaves */}
        {line('M120 84 c-11 -1 -16 -13 -6 -18 c10 -5 19 5 11 12 c-6 5 -12 -3 -5 -6', 7)}
        {line('M106 82 q-12 -6 -17 1 q9 5 17 -1 M134 82 q12 -6 17 1 q-9 5 -17 -1', 8)}
        <g className="sl-cake__pearls">
          {pearls.map((x, k) => (
            <circle key={x} cx={x} cy={124} r={2.2} style={{ ['--k' as string]: k } as React.CSSProperties} />
          ))}
        </g>
      </g>
      <g className="sl-cake__sparkles">
        {sparkles.map((p, k) => (
          <g key={k} transform={`translate(${p.x} ${p.y}) scale(${p.s})`}>
            <path
              d="M0 -10 C1 -2 2 -1 10 0 C2 1 1 2 0 10 C-1 2 -2 1 -10 0 C-2 -1 -1 -2 0 -10 Z"
              style={{ ['--d' as string]: `${p.d}s` } as React.CSSProperties}
            />
          </g>
        ))}
      </g>
    </svg>
  );
};

export default AuthCakeArt;
