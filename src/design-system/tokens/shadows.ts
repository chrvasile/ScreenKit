/** Elevation shadows (CSS box-shadow). Starter values — adjust to match your design system. */
export const Shadows = {
  NONE: 'none',
  S: '0 1px 2px rgba(0, 0, 0, 0.08)',
  M: '0 4px 12px rgba(0, 0, 0, 0.10)',
  L: '0 12px 32px rgba(0, 0, 0, 0.14)',
} as const;

export type ShadowToken = keyof typeof Shadows;
