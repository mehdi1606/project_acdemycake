/** Gold line drawings of the three gelatin forms (powder, sheets, hydrated mass). */
import React from 'react';
import { SourceType, TargetType } from './engine/gelatin';

export type Kind = SourceType | TargetType;

/* ── line art ─────────────────────────────────────────────────────────── */
export const GelArt: React.FC<{ kind: Kind; className?: string }> = ({ kind, className }) => {
  if (kind === 'SHEETS') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="14" y="10" width="32" height="44" rx="3" transform="rotate(-8 30 32)" className="ga-fill2" />
        <rect x="18" y="8" width="32" height="44" rx="3" className="ga-fill" />
        <g className="ga-line">
          <rect x="18" y="8" width="32" height="44" rx="3" />
          <path d="M18 20 L30 8 M18 32 L42 8 M18 44 L50 12 M22 52 L50 24 M34 52 L50 36 M46 52 L50 48" />
          <path d="M30 52 L18 40 M42 52 L18 28 M50 48 L18 16 M50 36 L26 8 M50 24 L38 8" />
        </g>
      </svg>
    );
  }
  if (kind === 'GELATIN_MASS') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path d="M12 26 L32 16 L52 26 L52 44 L32 54 L12 44 Z" className="ga-fill" />
        <g className="ga-line">
          <path d="M12 26 L32 16 L52 26 L32 36 Z" />
          <path d="M12 26 L12 44 L32 54 L52 44 L52 26 M32 36 L32 54" />
          <path d="M20 29 q3 -2 6 0 M36 22 q3 -2 6 0" className="ga-shine" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M8 50 Q20 24 32 22 Q44 24 56 50 Z" className="ga-fill" />
      <g className="ga-line">
        <path d="M8 50 Q20 24 32 22 Q44 24 56 50 Z" />
        <path d="M6 50 H58" />
      </g>
      <g className="ga-dots">
        <circle cx="24" cy="38" r="1.4" /><circle cx="32" cy="32" r="1.4" /><circle cx="40" cy="40" r="1.4" />
        <circle cx="30" cy="44" r="1.2" /><circle cx="18" cy="46" r="1.1" /><circle cx="46" cy="46" r="1.1" />
        <circle cx="36" cy="12" r="1.2" /><circle cx="28" cy="8" r="1" /><circle cx="40" cy="6" r="0.9" />
      </g>
    </svg>
  );
};

