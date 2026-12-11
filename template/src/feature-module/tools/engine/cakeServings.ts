/**
 * Cake Serving Calculator — the calculation engine.
 *
 * Pure, deterministic functions (no AI, no network): the same dimensions always give the same
 * servings. All lengths are in centimetres, areas in cm². Kept free of React so future pastry
 * calculators can reuse the same pattern (shape → area → portions).
 */

export type CakeShape = 'round' | 'square' | 'rectangle' | 'hexagon' | 'heart';
export type Dimension = 'diameter' | 'side' | 'width' | 'length' | 'height';
export type PortionKey = 'small' | 'medium' | 'large';

export interface CakeDimensions {
  /** Round: diameter. Square: side. Hexagon: flat-to-flat width. Rectangle & heart: width. */
  size: number;
  /** Rectangle & heart only: length. */
  length: number;
  height: number;
}

export interface CakeSettings {
  /** Share of the bounding rectangle a heart mould fills. Admin-configurable. */
  heartCoefficient: number;
  /** Height (cm) from which a full-height serving counts fully. Admin-configurable. */
  heightReference: number;
}

export interface Portion {
  key: PortionKey;
  /** cm */
  width: number;
  depth: number;
  /** cm² */
  area: number;
}

export interface ServingResult {
  key: PortionKey;
  portion: Portion;
  servings: number;
}

export const DEFAULT_SETTINGS: CakeSettings = { heartCoefficient: 0.67, heightReference: 10.16 };

/** 1 × 2 in, 1.5 × 2 in and 2 × 2 in: wedding, standard and generous servings. */
export const PORTIONS: Portion[] = [
  { key: 'small', width: 2.54, depth: 5.08, area: 12.9032 },
  { key: 'medium', width: 3.81, depth: 5.08, area: 19.3548 },
  { key: 'large', width: 5.08, depth: 5.08, area: 25.8064 },
];

export const SHAPES: CakeShape[] = ['round', 'square', 'rectangle', 'hexagon', 'heart'];

export const LIMITS = {
  size: { min: 8, max: 60, step: 0.5 },
  height: { min: 4, max: 30, step: 0.5 },
};

/** Above 6 in, a full-height slice is a big slice: the page shows a small note. */
export const TALL_CAKE_CM = 15.24;

export const DEFAULT_SHAPE: CakeShape = 'round';
export const DEFAULT_DIMENSIONS: CakeDimensions = { size: 20, length: 20, height: 10 };

/** The dimensions each shape asks for, in order (height is always last). */
export const DIMENSIONS_OF: Record<CakeShape, Dimension[]> = {
  round: ['diameter', 'height'],
  square: ['side', 'height'],
  rectangle: ['width', 'length', 'height'],
  hexagon: ['width', 'height'],
  heart: ['width', 'length', 'height'],
};

export const usesLength = (shape: CakeShape) => shape === 'rectangle' || shape === 'heart';

/** Top surface of the cake, in cm². */
export function cakeArea(shape: CakeShape, d: CakeDimensions, s: CakeSettings = DEFAULT_SETTINGS): number {
  switch (shape) {
    case 'round':
      return (Math.PI * d.size * d.size) / 4;
    case 'square':
      return d.size * d.size;
    case 'rectangle':
      return d.size * d.length;
    case 'hexagon':
      // Regular hexagon measured flat to flat (between two opposite parallel sides).
      return (Math.sqrt(3) / 2) * d.size * d.size;
    case 'heart':
      return d.size * d.length * s.heartCoefficient;
    default:
      return 0;
  }
}

/** Lower cakes give proportionally less per full-height serving; taller ones are capped at 1. */
export function heightFactor(height: number, s: CakeSettings = DEFAULT_SETTINGS): number {
  const ref = s.heightReference > 0 ? s.heightReference : DEFAULT_SETTINGS.heightReference;
  return Math.min(1, height / ref);
}

/**
 * Estimated servings for each portion size, all served at full cake height.
 * A tiny epsilon keeps exact divisions (24.0000000001 vs 23.9999999999) on the right side.
 */
export function servings(shape: CakeShape, d: CakeDimensions, s: CakeSettings = DEFAULT_SETTINGS): ServingResult[] {
  const area = cakeArea(shape, d, s);
  const factor = heightFactor(d.height, s);
  return PORTIONS.map((portion) => ({
    key: portion.key,
    portion,
    servings: Math.max(0, Math.floor((area / portion.area) * factor + 1e-9)),
  }));
}

/** Guest counts the calculator accepts. */
export const GUESTS = { min: 1, max: 500 };

/** Length ÷ width used when a size is proposed: a 4:5 rectangle (e.g. 16 × 20) and a heart as wide as long. */
export const PROPOSED_RATIO: Partial<Record<CakeShape, number>> = { rectangle: 1.25, heart: 1 };

export interface SizeProposal {
  dims: CakeDimensions;
  /** false when even the biggest cake of this shape (60 cm) does not serve everyone. */
  fits: boolean;
}

/**
 * The smallest cake of this shape and height that serves `guests` portions of the chosen size,
 * on the sliders' 0.5 cm steps. Found by trying each step, so the proposal always agrees with
 * servings() exactly.
 */
export function sizeForGuests(
  shape: CakeShape, guests: number, portion: PortionKey, height: number, s: CakeSettings = DEFAULT_SETTINGS,
): SizeProposal {
  const ratio = PROPOSED_RATIO[shape] ?? 1;
  const { min, max, step } = LIMITS.size;
  const make = (size: number): CakeDimensions => ({
    size,
    length: Math.min(max, Math.max(min, Math.ceil((size * ratio) / step) * step)),
    height,
  });
  const count = (d: CakeDimensions) => servings(shape, d, s).find((r) => r.key === portion)?.servings ?? 0;
  for (let size = min; size <= max + 1e-9; size += step) {
    const d = make(size);
    if (count(d) >= guests) return { dims: d, fits: true };
  }
  return { dims: make(max), fits: false };
}
