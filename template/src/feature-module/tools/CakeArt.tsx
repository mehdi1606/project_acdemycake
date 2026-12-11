/**
 * Drawings for the Cake Serving Calculator, all plain SVG computed from the dimensions:
 * the five shape icons, a 3D cake that follows the sliders with its measurement guides,
 * and the three cake slices. Brand colours: burgundy, baby pink, champagne gold, sponge cream.
 */
import React from 'react';
import { CakeShape, PortionKey } from './engine/cakeServings';

export const C = {
  burg: '#731C3B',
  burgDeep: '#4E1027',
  pink: '#F5D5E1',
  pinkDeep: '#E9B4C8',
  gold: '#C5912C',
  goldLt: '#F3D58E',
  sponge: '#F3DDB8',
  spongeDark: '#E2C08C',
  cream: '#FFF8F3',
};

type Pt = [number, number];

/** Top outline of each shape, centred on 0,0, in "cm" (x = width, y = depth, +y towards the viewer). */
export function outline(shape: CakeShape, w: number, l: number): Pt[] {
  const pts: Pt[] = [];
  switch (shape) {
    case 'round':
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        pts.push([(Math.cos(a) * w) / 2, (Math.sin(a) * w) / 2]);
      }
      return pts;
    case 'square':
      return [[-w / 2, -w / 2], [w / 2, -w / 2], [w / 2, w / 2], [-w / 2, w / 2]];
    case 'rectangle':
      return [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]];
    case 'hexagon': {
      // Pointy front/back, flat left/right: the horizontal width is the flat-to-flat measure.
      const r = w / Math.sqrt(3);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3 + Math.PI / 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return pts;
    }
    case 'heart': {
      // Classic parametric heart, point towards the viewer, scaled to w × l.
      const raw: Pt[] = [];
      for (let i = 0; i < 90; i++) {
        const t = (i / 90) * Math.PI * 2;
        raw.push([16 * Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
      }
      const xs = raw.map((p) => p[0]); const ys = raw.map((p) => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      return raw.map(([x, y]) => [((x - minX) / (maxX - minX) - 0.5) * w, ((y - minY) / (maxY - minY) - 0.5) * l]);
    }
    default:
      return pts;
  }
}

const path = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ') + ' Z';

/** Small flat icon for the shape picker. */
export const ShapeIcon: React.FC<{ shape: CakeShape }> = ({ shape }) => {
  const pts = outline(shape, shape === 'rectangle' ? 40 : 30, shape === 'rectangle' ? 26 : 30).map(([x, y]) => [x + 24, y + 24] as Pt);
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="ck-shape__icon">
      <path d={path(pts)} />
    </svg>
  );
};

interface Cake3DProps {
  shape: CakeShape;
  size: number;
  length: number;
  height: number;
  labels: { size: string; length?: string; height: string };
}

/**
 * The cake in 3D (an oblique projection), drawn to scale from the sliders, with arrows that
 * show where each measure is taken.
 */
export const Cake3D: React.FC<Cake3DProps> = ({ shape, size, length, height, labels }) => {
  const W = 360, H = 300, TILT = 0.46;
  const l = shape === 'rectangle' || shape === 'heart' ? length : size;
  const span = Math.max(size, l, 1);
  const k = (196 / Math.max(span, 21)) * Math.min(1, span / 30 + 0.35); // scale: big cakes fill, small ones look small
  const hPx = Math.min(130, height * k * 0.95);
  const cx = W / 2 - 34;
  const topY = 92 + (130 - hPx) * 0.35;

  const top = outline(shape, size * k, l * k).map(([x, y]) => [cx + x, topY + y * TILT] as Pt);
  const bottom = top.map(([x, y]) => [x, y + hPx] as Pt);

  // Visible wall pieces: edges whose outward normal faces the viewer (down the screen), back to front.
  const n = top.length;
  const ccx = top.reduce((a, p) => a + p[0], 0) / n;
  const ccy = top.reduce((a, p) => a + p[1], 0) / n;
  const walls: { d: string; depth: number; light: number; base: string }[] = [];
  for (let i = 0; i < n; i++) {
    const a = top[i], b = top[(i + 1) % n];
    let nx = b[1] - a[1], ny = -(b[0] - a[0]);
    const mx = (a[0] + b[0]) / 2 - ccx, my = (a[1] + b[1]) / 2 - ccy;
    if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    if (ny <= 0.0001) continue;
    const len = Math.hypot(nx, ny) || 1;
    const j = (i + 1) % n;
    walls.push({
      d: path([a, b, bottom[j], bottom[i]]),
      depth: (a[1] + b[1]) / 2,
      light: 0.62 + 0.38 * Math.max(0, (nx / len) * -0.55 + (ny / len) * 0.85),
      base: `M${bottom[i][0].toFixed(2)},${(bottom[i][1] - 4).toFixed(2)} L${bottom[j][0].toFixed(2)},${(bottom[j][1] - 4).toFixed(2)}`,
    });
  }
  walls.sort((p, q) => p.depth - q.depth);

  const xs = top.map((p) => p[0]); const ys = top.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const midY = topY;
  const fmt = (v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)} cm`;
  const showLength = shape === 'rectangle' || shape === 'heart';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ck-cake3d" direction="ltr" style={{ direction: 'ltr' }} role="img" aria-label={`${labels.size} ${fmt(size)}, ${labels.height} ${fmt(height)}`}>
      <defs>
        <linearGradient id="ckTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor={C.pink} />
        </linearGradient>
        <linearGradient id="ckWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.pink} />
          <stop offset="1" stopColor={C.pinkDeep} />
        </linearGradient>
        <marker id="ckArrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,1 L9,5 L0,9 Z" fill={C.burg} />
        </marker>
      </defs>

      {/* board */}
      <ellipse cx={cx} cy={topY + hPx + (maxY - minY) / 2 + 10} rx={(maxX - minX) / 2 + 26} ry={((maxY - minY) / 2 + 12)} fill="#F4ECE6" />
      <ellipse cx={cx} cy={topY + hPx + (maxY - minY) / 2 + 6} rx={(maxX - minX) / 2 + 22} ry={((maxY - minY) / 2 + 9)} fill="#FFFFFF" stroke="#EADBD2" />

      <path d={path(bottom)} fill={C.pinkDeep} />
      {walls.map((w, i) => (
        <g key={i}>
          <path d={w.d} fill="url(#ckWall)" stroke="url(#ckWall)" strokeWidth="0.6" />
          <path d={w.d} fill={C.burgDeep} opacity={(1 - w.light) * 0.35} />
          {n <= 6 && <path d={w.d} fill="none" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.8" />}
        </g>
      ))}
      {/* gold ribbon at the base */}
      {walls.map((w, i) => (
        <path key={`r${i}`} d={w.base} fill="none" stroke={C.gold} strokeWidth="3" strokeLinecap="round" opacity="0.9" />
      ))}
      <path d={path(top)} fill="url(#ckTop)" stroke="#FFFFFF" strokeWidth="1.5" />
      {/* piped pearls along the top edge */}
      {top.filter((_, i) => i % Math.max(1, Math.round(n / 22)) === 0 && n > 6).map(([x, y], i) => (
        <circle key={`p${i}`} cx={x} cy={y} r="2.6" fill="#FFFFFF" stroke={C.pinkDeep} strokeWidth="0.6" />
      ))}

      {/* width / diameter / side: across the top, through the centre */}
      <line x1={minX + 4} y1={midY} x2={maxX - 4} y2={midY} stroke={C.burg} strokeWidth="1.6" strokeDasharray="0" markerStart="url(#ckArrow)" markerEnd="url(#ckArrow)" />
      <g transform={`translate(${cx}, ${midY - 12})`}>
        <rect x="-44" y="-11" width="88" height="20" rx="10" fill={C.burg} />
        <text x="0" y="3.5" textAnchor="middle" className="ck-cake3d__tag">{fmt(size)}</text>
      </g>

      {showLength && (
        <>
          <line x1={cx} y1={minY + 3} x2={cx} y2={maxY - 3} stroke={C.gold} strokeWidth="1.6" markerStart="url(#ckArrow)" markerEnd="url(#ckArrow)" />
          <g transform={`translate(${cx + 52}, ${midY + 22})`}>
            <rect x="-40" y="-11" width="80" height="20" rx="10" fill={C.gold} />
            <text x="0" y="3.5" textAnchor="middle" className="ck-cake3d__tag">{fmt(length)}</text>
          </g>
        </>
      )}

      {/* height: on the right, along the wall */}
      <line x1={maxX + 22} y1={topY} x2={maxX + 22} y2={topY + hPx} stroke={C.burg} strokeWidth="1.6" markerStart="url(#ckArrow)" markerEnd="url(#ckArrow)" />
      <line x1={maxX + 4} y1={topY} x2={maxX + 30} y2={topY} stroke={C.burg} strokeWidth="0.8" strokeDasharray="3 3" />
      <line x1={maxX + 4} y1={topY + hPx} x2={maxX + 30} y2={topY + hPx} stroke={C.burg} strokeWidth="0.8" strokeDasharray="3 3" />
      <g transform={`translate(${maxX + 64}, ${topY + hPx / 2})`}>
        <rect x="-36" y="-11" width="72" height="20" rx="10" fill="#FFFFFF" stroke={C.burg} />
        <text x="0" y="3.5" textAnchor="middle" className="ck-cake3d__tag ck-cake3d__tag--dark">{fmt(height)}</text>
      </g>
    </svg>
  );
};

/** One cake slice, its width drawn in proportion (small 1, medium 1.5, large 2). */
export const Slice: React.FC<{ portion: PortionKey }> = ({ portion }) => {
  const w = portion === 'small' ? 22 : portion === 'medium' ? 33 : 44;
  const x0 = 60 - w / 2;
  const d = 30; // depth offset (oblique)
  const h = 52;
  const top = 26;
  const layers = [0, 1, 2, 3, 4];
  return (
    <svg viewBox="0 0 120 110" className="ck-slice" aria-hidden="true">
      <ellipse cx="60" cy="100" rx="46" ry="7" fill="rgba(0,0,0,0.18)" />
      {/* side (depth) */}
      <path d={`M${x0 + w},${top} L${x0 + w + d * 0.6},${top - d * 0.45} L${x0 + w + d * 0.6},${top - d * 0.45 + h} L${x0 + w},${top + h} Z`} fill={C.pinkDeep} />
      {/* top */}
      <path d={`M${x0},${top} L${x0 + d * 0.6},${top - d * 0.45} L${x0 + w + d * 0.6},${top - d * 0.45} L${x0 + w},${top} Z`} fill="#FFFFFF" />
      {/* front cut: sponge and cream layers */}
      {layers.map((i) => (
        <rect key={i} x={x0} y={top + (i * h) / 5} width={w} height={h / 5} fill={i % 2 === 0 ? C.sponge : C.cream} />
      ))}
      <rect x={x0} y={top} width={w} height={h} fill="none" stroke={C.pink} strokeWidth="2.2" />
      <circle cx={x0 + w / 2 + d * 0.3} cy={top - d * 0.24} r="3.4" fill={C.goldLt} stroke={C.gold} strokeWidth="0.8" />
    </svg>
  );
};
