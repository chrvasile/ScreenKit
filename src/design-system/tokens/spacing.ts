/** Spacing scale (points). Starter values on a 4pt grid — adjust to match your design system. */
export const Spacing = {
  ZERO: 0,
  HAIRLINE: 1,
  XXXXS: 2,
  XXXS: 4,
  XXS: 8,
  XS: 12,
  S: 16,
  M: 24,
  L: 32,
  XL: 40,
  XXL: 64,
} as const;

export type SpacingToken = keyof typeof Spacing;
