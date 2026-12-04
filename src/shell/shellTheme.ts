import { useSyncExternalStore } from 'react';

/*
 * The prototype tool's own look — the page around the phone and the toolbars (top toolbar, Duo bar,
 * Slowdown bar). It deliberately does NOT come from src/design-system, so a team can swap in their
 * own design system for their prototypes without changing how the tool itself looks.
 *
 * Everything here is driven by one set of settings, `shellTuning`. The defaults below are the
 * template's look; change them here and every toolbar updates (setShellTuning also changes them
 * while the app runs). Colours are
 * published as CSS variables (`--shell-*`) on the page root and fade with the rest of the page when
 * Dim screen is toggled.
 */

/**
 * The tool's own typeface, Allo (SIL Open Font License; loaded from the allo-font package in
 * src/main.tsx). Used for the toolbars, menus and panels around the phone. Screens inside the
 * phone use the design system's fonts (Allo too, in the starter).
 */
export const shellFontFamily = "'Allo', -apple-system, BlinkMacSystemFont, system-ui, sans-serif";

/** Corner radius choices for the toolbars. "full" makes fully rounded ends. */
export const SHELL_RADIUS_OPTIONS = ['2', '4', '8', '12', '16', '24', '48', 'full'] as const;
export type ShellRadiusOption = (typeof SHELL_RADIUS_OPTIONS)[number];
const FULL_RADIUS = 999;

export type ShellTuning = {
  page: { light: string; dark: string };
  /** Toolbar surface. */
  surface: { light: string; dark: string };
  radius: ShellRadiusOption;
  /** Hairline around each toolbar. Use solid colours: the outline is built from overlapping copies. */
  stroke: { width: number; light: string; dark: string };
  /** The soft, wide shadow under each toolbar. */
  shadow: { depth: number; blur: number; lightOpacity: number; darkOpacity: number };
  /** The tight shadow right under the edge, which grounds it. */
  contactShadow: { depth: number; blur: number; lightOpacity: number; darkOpacity: number };
};

export const DEFAULT_SHELL_TUNING: ShellTuning = {
  page: { light: '#F1F1F1', dark: '#2D2F33' },
  // Dark: charcoal buttons, the design system's background primaryInverse (#1C1C20), with no edge
  // or shadow.
  surface: { light: '#FFFFFF', dark: '#1C1C20' },
  radius: '12',
  stroke: { width: 0.5, light: '#DEDEE2', dark: 'rgba(0, 0, 0, 0)' },
  shadow: { depth: 1, blur: 8, lightOpacity: 0.08, darkOpacity: 0 },
  contactShadow: { depth: 0.5, blur: 1, lightOpacity: 0.08, darkOpacity: 0 },
};

/** Hover colours aren't tunable yet. */
// Hover colours. Copied from the design system rather than read from it, so the tool keeps its look
// when a team swaps in their own.
// - Inside a bar or menu (Duo bar buttons, menu rows): light "secondary" (#F7F7F8), dark
//   "secondaryInverse" (#2C2C32).
const HOVER = { light: '#F7F7F8', dark: '#2C2C32' };
// - Buttons standing on the page (top toolbar, Slowdown's buttons): dark uses "tertiaryInverse"
//   (#44444C), because #2C2C32 is almost the dark page colour and the button would vanish into it.
const HOVER_ON_PAGE = { light: '#F7F7F8', dark: '#44444C' };

// ── The live settings (a tiny store any component can subscribe to) ─────────────────────────────

let tuning: ShellTuning = DEFAULT_SHELL_TUNING;
let mode: 'light' | 'dark' = 'light';
const listeners = new Set<() => void>();

export const getShellTuning = () => tuning;
export const setShellTuning = (next: ShellTuning) => {
  tuning = next;
  writeVars();
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The current settings; re-renders the component when they change. */
export const useShellTuning = () => useSyncExternalStore(subscribe, getShellTuning, getShellTuning);

/** The toolbars' corner radius in points ("full" → fully rounded). */
export const radiusValue = (option: ShellRadiusOption) => (option === 'full' ? FULL_RADIUS : Number(option));
export const useShellRadius = () => radiusValue(useShellTuning().radius);

// ── CSS variables ───────────────────────────────────────────────────────────────────────────────

const black = (opacity: number) => `rgba(0, 0, 0, ${opacity})`;
/** A #RRGGBB colour at zero strength — same hue, fully see-through. */
const clear = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0)`;
};

/** The colours for one mode, as written to `--shell-<name>`. */
const colorsFor = (t: ShellTuning, m: 'light' | 'dark') => ({
  page: t.page[m],
  controlBg: t.surface[m],
  controlHover: HOVER[m],
  // The hover colour at zero strength: the resting background of buttons that sit flat on a bar.
  // Fading from this to controlHover only changes strength, never hue (fading from see-through
  // white or black instead flashed a lighter or darker grey on the way).
  controlHoverClear: clear(HOVER[m]),
  controlHoverOnPage: HOVER_ON_PAGE[m],
  // The Duo hinge slider's track. Dark uses the bar's hover colour (#2C2C32); light keeps a 15% dark
  // tint, because the light hover is near-white and the white knob would vanish on it.
  controlTrack: m === 'light' ? black(0.15) : HOVER.dark,
  // A small tag (like the size badge) on a highlighted menu row: always a step darker than the row.
  // Light: a 10% dark tint over the #F7F7F8 row. Dark: the charcoal toolbar surface on the #2C2C32 row.
  controlBadgeOnHover: m === 'light' ? black(0.1) : t.surface.dark,
  controlEdge: t.stroke[m],
  controlShadow: black(m === 'light' ? t.shadow.lightOpacity : t.shadow.darkOpacity),
  controlContact: black(m === 'light' ? t.contactShadow.lightOpacity : t.contactShadow.darkOpacity),
});

/** Light-mode defaults, used as fallbacks and as the starting values for the Dim screen fade. */
export const shellColors = { light: colorsFor(DEFAULT_SHELL_TUNING, 'light') } as const;
export type ShellColorName = keyof (typeof shellColors)['light'];

/** CSS variable for a shell colour, e.g. shellVar('page') → 'var(--shell-page, …)'. */
export const shellVar = (name: ShellColorName) => `var(--shell-${name}, ${shellColors.light[name]})`;

const writeVars = () => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [name, value] of Object.entries(colorsFor(tuning, mode))) root.style.setProperty(`--shell-${name}`, value);
  // Sizes don't fade, so they're plain variables.
  root.style.setProperty('--shell-stroke-width', `${tuning.stroke.width}px`);
  root.style.setProperty('--shell-shadow-depth', `${tuning.shadow.depth}px`);
  root.style.setProperty('--shell-shadow-blur', `${tuning.shadow.blur}px`);
  root.style.setProperty('--shell-contact-depth', `${tuning.contactShadow.depth}px`);
  root.style.setProperty('--shell-contact-blur', `${tuning.contactShadow.blur}px`);
};

/** Switches the tool's colours to light or dark (Dim screen). */
export const applyShellColors = (next: 'light' | 'dark') => {
  mode = next;
  writeVars();
};

// ── Styles the toolbars use ─────────────────────────────────────────────────────────────────────

/**
 * The toolbar style, in one place. `shellControl` is the surface; `shellControlElevation` adds the
 * stroke and the two shadows. All three are drop shadows (a CSS filter), so on a shape made of
 * several pieces — like the Duo bar and its sliding hinge panel — they follow the outline of the
 * whole shape instead of drawing seams between the pieces. The stroke is four 0-blur copies nudged
 * out by its width in each direction, which together trace a crisp outline.
 */
export const shellControl = { backgroundColor: shellVar('controlBg') } as const;
export const shellControlHover = shellVar('controlHover');
export const shellControlHoverClear = shellVar('controlHoverClear');
export const shellControlHoverOnPage = shellVar('controlHoverOnPage');
export const shellControlTrack = shellVar('controlTrack');
export const shellControlBadgeOnHover = shellVar('controlBadgeOnHover');

const W = 'var(--shell-stroke-width, 0px)';
const edge = shellVar('controlEdge');
export const shellControlElevation = {
  filter: [
    `drop-shadow(${W} 0 0 ${edge})`,
    `drop-shadow(calc(-1 * ${W}) 0 0 ${edge})`,
    `drop-shadow(0 ${W} 0 ${edge})`,
    `drop-shadow(0 calc(-1 * ${W}) 0 ${edge})`,
    `drop-shadow(0 var(--shell-contact-depth, 0.5px) var(--shell-contact-blur, 1px) ${shellVar('controlContact')})`,
    `drop-shadow(0 var(--shell-shadow-depth, 1px) var(--shell-shadow-blur, 8px) ${shellVar('controlShadow')})`,
  ].join(' '),
} as const;
