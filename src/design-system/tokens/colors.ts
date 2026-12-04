/**
 * Colour tokens — STARTER PALETTE.
 *
 * This is a neutral placeholder so the template works out of the box. Replace the values in
 * `colors` with your own brand palette, and point the semantic roles below at them. Keep the
 * role NAMES (background.primary, content.secondary, border.default, …) — the prototype shell,
 * and Tailwind config read colours through these roles.
 */
export const colors = {
  black: '#000000',
  white: '#FFFFFF',

  gray: {
    50: '#F7F7F8',
    100: '#EEEEF0',
    200: '#DEDEE2',
    300: '#C4C4CA',
    400: '#A1A1AA',
    500: '#7B7B85',
    600: '#5C5C66',
    700: '#44444C',
    800: '#2C2C32',
    900: '#1C1C20',
    1000: '#111113',
  },

  blue: {
    50: '#EAF2FF',
    100: '#D3E4FF',
    200: '#A8C8FF',
    300: '#7CABFF',
    400: '#4F8DFF',
    500: '#2A72F5',
    600: '#1C5BD6',
    700: '#1747AB',
    800: '#123683',
    900: '#0C255C',
    1000: '#071737',
  },

  green: {
    50: '#E8F8EE',
    100: '#C9EFD6',
    200: '#96DFB0',
    300: '#62CC89',
    400: '#34B865',
    500: '#1F9A4E',
    600: '#167D3F',
    700: '#106131',
    800: '#0B4824',
    900: '#073018',
    1000: '#03190C',
  },

  yellow: {
    50: '#FFF8E1',
    100: '#FFEDB3',
    200: '#FFDF7A',
    300: '#FFD047',
    400: '#F5BC1A',
    500: '#D69F0A',
    600: '#AD7F06',
    700: '#856104',
    800: '#5E4403',
    900: '#3B2A02',
    1000: '#1F1601',
  },

  red: {
    50: '#FFECEB',
    100: '#FFD3D0',
    200: '#FFA9A3',
    300: '#FF7E75',
    400: '#F5544A',
    500: '#DB3A30',
    600: '#B52C23',
    700: '#8E211A',
    800: '#691812',
    900: '#46100B',
    1000: '#250806',
  },

  whiteAlpha: {
    0: 'rgba(255, 255, 255, 0)',
    5: 'rgba(255, 255, 255, 0.05)',
    10: 'rgba(255, 255, 255, 0.1)',
    15: 'rgba(255, 255, 255, 0.15)',
    25: 'rgba(255, 255, 255, 0.25)',
    50: 'rgba(255, 255, 255, 0.5)',
    75: 'rgba(255, 255, 255, 0.75)',
  },

  blackAlpha: {
    0: 'rgba(0, 0, 0, 0)',
    5: 'rgba(0, 0, 0, 0.05)',
    10: 'rgba(0, 0, 0, 0.1)',
    15: 'rgba(0, 0, 0, 0.15)',
    25: 'rgba(0, 0, 0, 0.25)',
    50: 'rgba(0, 0, 0, 0.5)',
    75: 'rgba(0, 0, 0, 0.75)',
  },
} as const;

export const colorRoles = {
  background: {
    primary: colors.white,
    primaryInverse: colors.gray[900],
    secondary: colors.gray[50],
    secondaryInverse: colors.gray[800],
    tertiary: colors.gray[100],
    tertiaryInverse: colors.gray[700],

    accentLight: colors.blue[50],
    accentMid: colors.blue[500],
    accentDark: colors.blue[800],

    positiveLight: colors.green[50],
    positiveMid: colors.green[500],
    positiveDark: colors.green[800],
    warningLight: colors.yellow[50],
    warningMid: colors.yellow[400],
    warningDark: colors.yellow[800],
    negativeLight: colors.red[50],
    negativeMid: colors.red[500],
    negativeDark: colors.red[800],

    overlay: colors.blackAlpha[50],
    overlayLight: colors.blackAlpha[10],
    overlayInverse: colors.whiteAlpha[25],
    transparent: colors.whiteAlpha[0],

    disabled: colors.gray[100],
    skeletonLight: colors.blackAlpha[5],
    skeletonMid: colors.blackAlpha[10],
    skeletonDark: colors.blackAlpha[15],
  },

  content: {
    primary: colors.gray[900],
    primaryInverse: colors.white,
    secondary: colors.gray[600],
    secondaryInverse: colors.gray[200],
    tertiary: colors.gray[500],
    tertiaryInverse: colors.gray[400],

    onColor: colors.white,
    disabled: colors.gray[400],

    accent: colors.blue[600],
    positive: colors.green[600],
    warning: colors.yellow[700],
    negative: colors.red[600],
  },

  border: {
    transparent: colors.whiteAlpha[0],
    default: colors.gray[200],
    strong: colors.gray[400],
    selected: colors.gray[900],
    selectedInverse: colors.white,
    focused: colors.blue[500],

    positiveMid: colors.green[400],
    warningMid: colors.yellow[400],
    negativeMid: colors.red[400],

    disabled: colors.gray[300],
  },
} as const;

/** Shape shared by light and dark roles: same role names, any colour value. */
export type ColorRoleSet = {
  [Group in keyof typeof colorRoles]: { [Role in keyof (typeof colorRoles)[Group]]: string };
};

export const darkModeColorRoles: ColorRoleSet = {
  background: {
    primary: colors.black,
    primaryInverse: colors.gray[50],
    secondary: colors.gray[1000],
    secondaryInverse: colors.gray[100],
    tertiary: colors.gray[900],
    tertiaryInverse: colors.gray[200],

    accentLight: colors.blue[1000],
    accentMid: colors.blue[400],
    accentDark: colors.blue[100],

    positiveLight: colors.green[1000],
    positiveMid: colors.green[400],
    positiveDark: colors.green[100],
    warningLight: colors.yellow[1000],
    warningMid: colors.yellow[300],
    warningDark: colors.yellow[100],
    negativeLight: colors.red[1000],
    negativeMid: colors.red[400],
    negativeDark: colors.red[100],

    overlay: colors.whiteAlpha[25],
    overlayLight: colors.whiteAlpha[10],
    overlayInverse: colors.blackAlpha[25],
    transparent: colors.whiteAlpha[0],

    disabled: colors.gray[900],
    skeletonLight: colors.whiteAlpha[5],
    skeletonMid: colors.whiteAlpha[10],
    skeletonDark: colors.whiteAlpha[15],
  },

  content: {
    primary: colors.gray[50],
    primaryInverse: colors.gray[900],
    secondary: colors.gray[300],
    secondaryInverse: colors.gray[600],
    tertiary: colors.gray[400],
    tertiaryInverse: colors.gray[500],

    onColor: colors.white,
    disabled: colors.gray[600],

    accent: colors.blue[300],
    positive: colors.green[300],
    warning: colors.yellow[300],
    negative: colors.red[300],
  },

  border: {
    transparent: colors.whiteAlpha[0],
    default: colors.gray[800],
    strong: colors.gray[600],
    selected: colors.gray[50],
    selectedInverse: colors.gray[900],
    focused: colors.blue[400],

    positiveMid: colors.green[400],
    warningMid: colors.yellow[300],
    negativeMid: colors.red[400],

    disabled: colors.gray[700],
  },
};

export type Colors = typeof colors;
export type ColorRoles = ColorRoleSet;
export type BackgroundRole = keyof typeof colorRoles.background;
export type ContentRole = keyof typeof colorRoles.content;
export type BorderRole = keyof typeof colorRoles.border;
