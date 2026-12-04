/** Corner radii (points). Starter values — adjust to match your design system. */
const foundationalRadii = {
  NONE: 0,
  XS: 4,
  S: 8,
  M: 12,
  L: 20,
  FULL: 1000,
} as const;

/** Semantic radii — what each kind of element uses. */
export const Radii = {
  NONE: foundationalRadii.NONE,
  CHECKBOX: foundationalRadii.XS,
  INPUT: foundationalRadii.S,
  TOOLTIP: foundationalRadii.S,
  CONTAINER: foundationalRadii.M,
  CARD: foundationalRadii.M,
  MODAL: foundationalRadii.L,
  BUTTON: foundationalRadii.FULL,
  ICON: foundationalRadii.FULL,
  PILL: foundationalRadii.FULL,
} as const;

export type RadiusToken = keyof typeof Radii;
