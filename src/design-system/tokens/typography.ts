/**
 * Typography tokens — STARTER SCALE.
 *
 * Uses Allo, a free typeface by Josh Puckett (SIL Open Font License; loaded from the allo-font
 * package in `src/main.tsx`), falling back to the device's system font. To use your own font: add @font-face rules in `src/index.css` (font files go in
 * `public/fonts/`), then change `fontFamilies` below.
 */
export const TypographyWeight = {
  REGULAR: 'Regular',
  MEDIUM: 'Medium',
  SEMIBOLD: 'SemiBold',
  BOLD: 'Bold',
} as const;

export type TypographyWeightName = (typeof TypographyWeight)[keyof typeof TypographyWeight];

const BODY_FONT_STACK =
  "'Allo', -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, 'Segoe UI', Roboto, sans-serif";
const DISPLAY_FONT_STACK =
  "'Allo', -apple-system, BlinkMacSystemFont, 'SF Pro Display', system-ui, 'Segoe UI', Roboto, sans-serif";

export const fontFamilies = {
  header: DISPLAY_FONT_STACK,
  body: BODY_FONT_STACK,
} as const;

export const fontWeights = {
  Regular: 400,
  Medium: 500,
  SemiBold: 600,
  Bold: 700,
} as const;

export type TypographyType =
  | 'display'
  | 'headline'
  | 'title'
  | 'titleStrong'
  | 'body'
  | 'bodyStrong'
  | 'bodyLink'
  | 'label'
  | 'labelStrong'
  | 'buttonLabel';

export type TypographySize = 'L' | 'M' | 'S';

export const typographySizeMap: Record<TypographySize, Record<TypographyType, number>> = {
  L: {
    display: 40,
    headline: 28,
    title: 20,
    titleStrong: 20,
    body: 17,
    bodyStrong: 17,
    bodyLink: 17,
    label: 15,
    labelStrong: 15,
    buttonLabel: 17,
  },
  M: {
    display: 34,
    headline: 22,
    title: 17,
    titleStrong: 17,
    body: 15,
    bodyStrong: 15,
    bodyLink: 15,
    label: 13,
    labelStrong: 13,
    buttonLabel: 15,
  },
  S: {
    display: 28,
    headline: 20,
    title: 15,
    titleStrong: 15,
    body: 13,
    bodyStrong: 13,
    bodyLink: 13,
    label: 11,
    labelStrong: 11,
    buttonLabel: 13,
  },
};

export const typographyLineHeightMap: Record<TypographySize, Record<TypographyType, number>> = {
  L: {
    display: 48,
    headline: 34,
    title: 25,
    titleStrong: 25,
    body: 22,
    bodyStrong: 22,
    bodyLink: 22,
    label: 20,
    labelStrong: 20,
    buttonLabel: 22,
  },
  M: {
    display: 41,
    headline: 28,
    title: 22,
    titleStrong: 22,
    body: 20,
    bodyStrong: 20,
    bodyLink: 20,
    label: 18,
    labelStrong: 18,
    buttonLabel: 20,
  },
  S: {
    display: 34,
    headline: 25,
    title: 20,
    titleStrong: 20,
    body: 18,
    bodyStrong: 18,
    bodyLink: 18,
    label: 13,
    labelStrong: 13,
    buttonLabel: 18,
  },
};

export const typographyDefaultWeights: Record<TypographyType, TypographyWeightName> = {
  display: 'Bold',
  headline: 'Bold',
  title: 'Medium',
  titleStrong: 'SemiBold',
  body: 'Regular',
  bodyStrong: 'SemiBold',
  bodyLink: 'Regular',
  label: 'Regular',
  labelStrong: 'SemiBold',
  buttonLabel: 'SemiBold',
};

/** Which font family each type uses. */
export const typographyFamily = (type: TypographyType): string =>
  type === 'display' || type === 'headline' ? fontFamilies.header : fontFamilies.body;

export const typography = {
  families: fontFamilies,
  weights: fontWeights,
  sizes: typographySizeMap,
  lineHeights: typographyLineHeightMap,
  defaultWeights: typographyDefaultWeights,
} as const;
