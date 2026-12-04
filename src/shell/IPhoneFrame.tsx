import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion, MotionGlobalConfig } from 'framer-motion';
import type { TargetAndTransition } from 'framer-motion';
import appVersion from 'virtual:app-version';
import { ICON_HOVER_VARIANT, LineIcon } from '../design-system/components';
import { DesignSystemGallery } from '../design-system/gallery/DesignSystemGallery';
import { lightThemeVars, useTheme } from '../design-system/theme';
import {
  BorderWidth,
  colors,
  fontFamilies,
  fontWeights,
  cssTransition,
  framerFromDef,
  MotionDuration,
  MotionSpring,
  MotionTransitions,
  Radii,
  Spacing,
  typographyLineHeightMap,
  typographySizeMap,
} from '../design-system/tokens';
import { FRAME_PRESETS, useFrame } from './FrameProvider';
import { ControlTooltip } from './ControlTooltip';
import { DuoControls } from './DuoControls';
import { DuoPoseIcon } from './DuoPoseIcon';
import { DUO_MAX_ANGLE, DUO_TURN_MS, duoPresetFor, duoStateOf, isDuoPreset } from './duo';
import { duoContentFit, duoContentTurns, duoLivePlacement, duoPixelsPerUnit } from './duoModel/duoLayout';
import type { ScreenKind } from './duoModel/duoLayout';
import type { DuoScene, TurnFrame, TurnStyle } from './duoModel/duoScene';
import { FoldTouchSurface } from './duoModel/FoldTouchSurface';
import { useThemeFade } from './useThemeFade';
import { useDragToScroll } from './useDragToScroll';
import { screenFontCSS } from './screenFonts';
import { applyShellColors, shellControl, shellFontFamily, shellControlElevation, shellControlHover, shellControlHoverOnPage, shellControlBadgeOnHover, shellVar, useShellRadius } from './shellTheme';
import { SlowdownPanel } from './slowdown/SlowdownPanel';
import { SLOWDOWN_BAR_HEIGHT } from './slowdown/types';
import { useSlowdown } from './slowdown/useSlowdown';
import { useSlowdownPlayback } from './slowdown/useSlowdownPlayback';

// The 3D engine is only downloaded when the iPhone Duo is actually shown.
const DuoModel = React.lazy(() => import('./duoModel/DuoModel'));
import type { FramePreset } from './FrameProvider';

const FRAME_PADDING = Spacing.M;
const SCREENSHOT_PIXEL_RATIO = 2;
// The hinge counts as "at rest" once its angle has held still this long. A part-folded Duo at rest
// is live: sharp, clickable, and re-photographed whenever its screen changes.
const HINGE_REST_MS = MotionDuration.normal;
// Longest wait, after the page loads, before the 3D Duo is built in the background.
const DUO_WARM_UP_MS = 2000;
// The shortest pause between two photographs of the live, part-folded screen.
const LIVE_PHOTO_GAP_MS = MotionDuration.fast / 2;
// How long the screen is given to lay itself out for another pose before that pose is photographed.
const OTHER_POSE_LAYOUT_MS = 40;
// After another pose has been photographed, the live screen stays covered by its picture this
// long, so a fold that starts straight away never shows a flash of the flat screen.
const FOLD_COVER_LINGER_MS = MotionDuration.fast;
// A picture taken just before a fold is good for this long, even if the screen keeps animating.
const FOLD_PICTURE_KEEPS_MS = MotionDuration.slower * 2;
// Stands in for the hinge when there is no phone frame to read it from.
const NO_HINGE = { get: () => DUO_MAX_ANGLE, subscribe: () => () => undefined };
// Height of the round toolbar controls above the phone (screenshot, theme, etc.). Spacing.L (32)
// rather than XL (40) — a slightly more compact toolbar. The device-size dropdown reuses it as its
// height too, so everything in the row lines up.
const SCREENSHOT_BUTTON_SIZE = Spacing.L;
const TOUCH_DEVICE_QUERY = '(pointer: coarse) and (hover: none)';
const SCREENSHOT_TOOLTIP_ID = 'screenshot-tooltip';
const DEVICE_SIZE_TOOLTIP_ID = 'device-size-tooltip';
const DEVICE_SIZE_TOOLTIP = 'Change device';
const OVERFLOW_TOOLTIP_ID = 'overflow-tooltip';
const OVERFLOW_TOOLTIP = 'More options';
const SAFE_AREA_MENU_LABEL = 'Show safe zone';
const DESIGN_SYSTEM_MENU_LABEL = 'Design System';
const SLOWDOWN_MENU_LABEL = 'Slowdown';
// The Slowdown panel never grows wider than this, so its controls stay grouped on wide windows.
const SLOWDOWN_PANEL_MAX_W = Spacing.XXL * 9;
// Dims the toolbar while Slowdown is recording or reviewing (it can't be used then).
const SLOWDOWN_LOCKED_OPACITY = 0.4;
// The rows of the toolbar's menus (device, screenshot, ⋯) share one height, one padding and one
// icon size, so the same text reads as the same size in each of them.
// Every row is at least this tall, so the spacing reads evenly whether a row has a toggle switch
// (28px tall) or just text — 28 + the XXS vertical padding top and bottom.
const MENU_ROW_MIN_HEIGHT = 44;
const MENU_ROW_PADDING = `${Spacing.XXS}px ${Spacing.S}px`;
// Icons in menu rows: LineIcon size "L", and the device outlines drawn to the same height in a slot
// of the same width, so the labels after them start at the same place in every menu.
const MENU_ICON_SIZE = Spacing.M;
// The Duo's pose pictures (DuoPoseIcon) leave a margin round the drawing on their 24-point canvas,
// so they're drawn a little bigger, with a thinner line, to match the device outlines here.
const MENU_DUO_ICON_SIZE = Spacing.L;
const MENU_DUO_ICON_STROKE = 1;

// The hand-drawn device outline for a device group, as tall as the other menu icons. Every outline
// is drawn the same size (the Duo shown closed), so the icons line up from row to row.
// `arrowDown` draws the same outline with its bottom-right corner opened up for a downward arrow
// (after Tabler's "device-mobile-down"): the "whole screen, top to bottom" screenshot. The arrow
// hangs a little outside the outline's box, so the device itself sits where it does without it.
const DeviceIcon = ({ group, arrowDown = false }: { group: string; arrowDown?: boolean }) => {
  // Outline that stops halfway down the right side and halfway along the bottom, leaving room for
  // the arrow; the plain icon closes the same shape.
  const openBody = group === 'iPhone Duo'
    ? 'M11 31H3A2 2 0 0 1 1 29V3A2 2 0 0 1 3 1H13.5A5.5 5.5 0 0 1 19 6.5V16'
    : 'M11 31H6A5 5 0 0 1 1 26V6A5 5 0 0 1 6 1H14A5 5 0 0 1 19 6V16';
  return (
    <svg
      style={{ height: MENU_ICON_SIZE, width: 'auto', overflow: 'visible' }}
      viewBox="0 0 20 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
    >
      {arrowDown ? (
        <>
          <path d={openBody} />
          <path d="M20 22V32" />
          <path d="M25 27L20 32L15 27" />
        </>
      ) : group === 'iPhone Duo' ? (
        // The Duo is drawn closed, like its outer screen: small corners on the hinge (left) side,
        // big ones on the free (right) side.
        <path d="M3 1H13.5A5.5 5.5 0 0 1 19 6.5V25.5A5.5 5.5 0 0 1 13.5 31H3A2 2 0 0 1 1 29V3A2 2 0 0 1 3 1Z" />
      ) : (
        <rect x="1" y="1" width="18" height="30" rx="5" />
      )}
      {/* What tells the devices apart: the Duo's round camera in the top-right corner, Android's
          speaker and home dot, the iPhone's notch. */}
      {group === 'iPhone Duo' ? (
        <circle cx="14.5" cy="5" r="1.5" fill="currentColor" stroke="none" opacity="0.35" />
      ) : group === 'Android' ? (
        <>
          <circle cx="10" cy="27.5" r="1.5" fill="currentColor" stroke="none" opacity="0.45" />
          <rect x="7" y="3.5" width="6" height="1.5" rx="0.75" fill="currentColor" stroke="none" opacity="0.35" />
        </>
      ) : (
        <rect x="7.5" y="3.5" width="5" height="2" rx="1" fill="currentColor" stroke="none" opacity="0.35" />
      )}
    </svg>
  );
};
// Device-chrome fonts for the iOS system status bar (not brand tokens — OS chrome, like the
// bezel geometry). The Duo's status bar uses a rounded face (`ui-rounded` maps to SF Pro Rounded on
// Apple); the classic iPhone status bar uses SF Pro Text (`-apple-system` on Apple).
const STATUS_BAR_FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif';
const STATUS_BAR_TEXT_FONT = '-apple-system, "SF Pro Text", system-ui, sans-serif';
// Android (Pixel) status bar uses the Roboto / Google Sans system stack.
// Width of the black glass border drawn around the screen (points). The phone's outer size is the
// screen size plus this on every side.
const BEZEL_WIDTH = 10;
// The biggest of the classic phones (every preset but the Duo), bezel included: they all share the
// zoom that fits this one, so they keep their real sizes relative to each other.
const CLASSIC_FIT = (Object.keys(FRAME_PRESETS) as FramePreset[])
  .filter((key) => !isDuoPreset(key))
  .reduce(
    (fit, key) => ({
      w: Math.max(fit.w, FRAME_PRESETS[key].width + BEZEL_WIDTH * 2),
      h: Math.max(fit.h, FRAME_PRESETS[key].height + BEZEL_WIDTH * 2),
    }),
    { w: 0, h: 0 },
  );
// Room around the Duo for its 3D model: the cover swings out towards you as it closes, so the
// model's canvas is this much larger than the phone on every side.
const DUO_CANVAS_MARGIN = 220;
// If the 3D model never reports that a turn has finished, the live screen comes back after this long.
const TURN_GIVE_UP_MS = DUO_TURN_MS * 4;
// The outer screen's round camera, as measured in Xcode's iPhone Duo simulator: a 37pt circle,
// 29.3pt in from the two edges of its corner.
const DUO_CAMERA_SIZE = 37;
const DUO_CAMERA_INSET = 29.3;
// The size the live screen's content is drawn at, and how many stage points each of its points covers.
type LiveContent = { width: number; height: number; fit: number };
// A photograph of the screen for the 3D Duo. `version` is the screen's content version when it
// was taken (see contentVersionRef): a picture is fresh while the screen hasn't changed since.
// `provisional` marks one taken while something on the screen was still animating into place; it
// will do for a fold, but is taken again once the phone is at rest.
type DuoSnapshot = { image: HTMLCanvasElement; rotated: boolean; version: number; provisional: boolean };
const duoScreenKind = (preset: FramePreset): ScreenKind => (duoStateOf(preset)?.pose === 'closed' ? 'outer' : 'inner');
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
const STATUS_BAR_ANDROID_FONT = 'Roboto, "Google Sans", "Noto Sans", system-ui, sans-serif';

// Physical device colours. These are real hardware, not part of any design system, so they're fixed
// values and deliberately don't come from the design-system tokens: the glass bezel, Dynamic Island
// and camera are black on every real phone, and the outer frame is a titanium edge.
const DEVICE_COLORS = {
  bezel: '#000000',
  island: '#000000',
  frameEdge: '#4A4A4D',
} as const;

// The iPhone Duo's combined Wi-Fi / cellular / battery "Levels" status glyph (from the Figma spec).
// Shared by the outer screen (below the corner camera) and the inner screen (top-right status bar).
const DuoLevelsGlyph: React.FC<{ size?: number }> = ({ size = 42 }) => (
  <svg width={size} height={size} viewBox="0 0 42 42" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12.3873 19.0272C12.84 19.4819 13.5457 19.4039 14.1183 18.9103C16.0091 17.2476 18.3659 16.3902 21.0023 16.3902C23.6388 16.3902 26.0089 17.2735 27.8864 18.9103C28.4457 19.4169 29.1514 19.4689 29.6174 19.0272C30.0835 18.5596 30.1501 17.8581 29.6707 17.3645C27.6734 15.377 24.4111 14 21.0023 14C17.5936 14 14.318 15.39 12.334 17.3775C11.8546 17.8581 11.9079 18.5596 12.3873 19.0402V19.0272ZM15.6762 22.2878C16.1955 22.7814 16.8612 22.7295 17.4471 22.2618C18.4058 21.5214 19.6841 21.0147 21.0023 21.0277C22.3073 21.0277 23.5855 21.5214 24.5576 22.2748C25.1434 22.7424 25.8358 22.7684 26.3418 22.2748C26.8345 21.7812 26.9144 21.0277 26.3951 20.5601C25.1035 19.4299 23.1594 18.6375 21.0157 18.6375C18.8719 18.6375 16.9145 19.4299 15.6362 20.5601C15.1835 20.9758 15.0903 21.6902 15.6895 22.2878H15.6762ZM20.1235 26.6006C20.6961 27.1332 21.2953 27.1332 21.8678 26.6006L22.9464 25.5873C23.519 25.0417 23.6388 24.3532 22.9863 23.8856C22.4404 23.5089 21.748 23.2621 21.0023 23.2621C20.2567 23.2621 19.551 23.5089 19.0183 23.8986C18.3659 24.3532 18.499 25.0547 19.0716 25.5873L20.1368 26.6006H20.1235Z"
      fill="currentColor"
    />
    <path
      d="M5.06146 31.8089C4.26519 32.3489 3.17495 32.1442 2.70279 31.3059C1.10949 28.4772 0.189754 25.31 0.0263602 22.0518C-0.166193 18.212 0.699028 14.3931 2.52771 11.0113C4.35639 7.62949 7.07834 4.81457 10.3969 2.87341C13.7154 0.93224 17.5031 -0.0606841 21.3472 0.00287038C25.1912 0.0664248 28.944 1.18402 32.1966 3.23383C35.4491 5.28363 38.0765 8.18699 39.7924 11.6274C41.5083 15.0678 42.2468 18.9133 41.9274 22.7445C41.6564 25.9956 40.6325 29.1307 38.9465 31.9052C38.4469 32.7274 37.3505 32.8959 36.5725 32.3298C35.7945 31.7638 35.6311 30.678 36.1171 29.8477C37.4353 27.5954 38.2374 25.0703 38.4554 22.4551C38.7218 19.2595 38.1058 16.052 36.6746 13.1824C35.2434 10.3128 33.0519 7.89112 30.339 6.1814C27.626 4.47167 24.4958 3.5395 21.2896 3.48649C18.0833 3.43348 14.924 4.26167 12.156 5.88078C9.38807 7.49988 7.11772 9.84778 5.59243 12.6685C4.06715 15.4893 3.34547 18.6746 3.50608 21.8773C3.63751 24.4982 4.3557 27.0485 5.5987 29.3431C6.05697 30.1891 5.85773 31.2689 5.06146 31.8089Z"
      fill="currentColor"
    />
    <rect x="8" y="34" width="4.5" height="4.5" rx="2.25" fill="currentColor" />
    <rect x="15" y="37" width="4.5" height="4.5" rx="2.25" fill="currentColor" />
    <rect x="22" y="37" width="4.5" height="4.5" rx="2.25" fill="currentColor" />
    <rect x="29" y="34" width="4.5" height="4.5" rx="2.25" fill="currentColor" />
  </svg>
);

// Small on/off switch for the ⋯ menu rows. Built here (not from the design system) so the shell
// chrome stays independent of whatever design system is plugged in. The track colour is set in plain
// CSS: dark grey when on, the theme's neutral grey when off. Only the knob's slide is animated.
const MENU_SWITCH_TRACK_W = 40;
const MENU_SWITCH_KNOB = 20;
const MenuSwitch: React.FC<{ isSelected: boolean; onPress: () => void; label: string }> = ({
  isSelected,
  onPress,
  label,
}) => (
  <motion.button
    type="button"
    role="switch"
    aria-checked={isSelected}
    aria-label={label}
    onClick={onPress}
    whileTap={{ scale: 0.97 }}
    className="inline-flex shrink-0 items-center"
    style={{
      width: MENU_SWITCH_TRACK_W,
      height: MENU_SWITCH_KNOB + 4,
      borderRadius: 999,
      padding: 2,
      border: 'none',
      cursor: 'pointer',
      backgroundColor: isSelected ? colors.gray[600] : 'var(--bg-skeletonDark)',
      transition: `background-color ${cssTransition(MotionTransitions.fade.fast)}`,
    }}
  >
    <motion.span
      className="bg-white"
      // Start where it belongs: opening the menu shouldn't replay the slide for a switch that's
      // already on. Only flipping it animates.
      initial={false}
      animate={{ x: isSelected ? MENU_SWITCH_TRACK_W - MENU_SWITCH_KNOB - 4 : 0 }}
      transition={MotionSpring.default}
      style={{ width: MENU_SWITCH_KNOB, height: MENU_SWITCH_KNOB, borderRadius: 999, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.2)' }}
    />
  </motion.button>
);
// A ⋯ menu row holding a switch: the whole row highlights on hover (animating its icon) and a click
// anywhere on it flips the switch. Clicks on the switch itself are left to the switch, so it never
// flips twice; keyboard users reach the switch directly.
const toggleRowProps = (toggle: () => void) => ({
  className: 'flex w-full items-center',
  'data-icon-hover': true,
  onClick: (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('[role="switch"]')) return;
    toggle();
  },
  variants: { [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHover } },
  whileHover: ICON_HOVER_VARIANT,
  // Same as the button rows above: start from an explicit transparent background and use the same
  // transition. Without a starting colour the hover faded in from transparent *black*, flashing a
  // darker grey on the way.
  transition: MotionSpring.default,
  style: {
    backgroundColor: 'transparent',
    minHeight: MENU_ROW_MIN_HEIGHT,
    gap: Spacing.S,
    padding: MENU_ROW_PADDING,
    borderRadius: Radii.INPUT,
    color: 'var(--content-primary)',
    cursor: 'pointer',
  },
});
const SCREENSHOT_TOOLTIP = 'Take screenshot';
const MENU_TITLE_SIZE = typographySizeMap.M.titleStrong ?? Spacing.S;
const MENU_TITLE_LINE_HEIGHT = typographyLineHeightMap.M.titleStrong ?? Spacing.M;
const MENU_SUBTITLE_SIZE = typographySizeMap.M.label ?? Spacing.XS;
const MENU_SUBTITLE_LINE_HEIGHT = typographyLineHeightMap.M.label ?? Spacing.S;
// Small supporting text inside the menus: a device's resolution, a screenshot option's description.
const MENU_DETAIL_SIZE = typographySizeMap.S.label ?? Spacing.XS;
const MENU_DETAIL_LINE_HEIGHT = typographyLineHeightMap.S.label ?? Spacing.S;
// Safe-zone overlay tints: a colour at `strength`% (0–100), scaled by the overlay's fade (--safe-zone).
const SAFE_ZONE_MARGIN_STRENGTH = 30;
const SAFE_ZONE_BUILDABLE_STRENGTH = 22;
const safeZoneTint = (color: string, strength: number) =>
  `color-mix(in srgb, ${color} calc(${strength}% * var(--safe-zone, 0)), transparent)`;

// Text style for the device button's name.
const deviceLabelStyle: React.CSSProperties = {
  fontFamily: shellFontFamily,
  fontSize: `${MENU_SUBTITLE_SIZE}px`,
  fontWeight: fontWeights.Medium,
  lineHeight: `${MENU_SUBTITLE_LINE_HEIGHT}px`,
  whiteSpace: 'nowrap',
};
// Left-to-right order of the toolbar controls (used as CSS `order` so the DOM order can differ).
// Device size sits leftmost as the primary "what am I looking at" control.
const CONTROL_ORDER = {
  deviceSize: Spacing.ZERO,
  screenshot: Spacing.XXXXS,
  overflow: Spacing.XXXS,
} as const;

type IPhoneFrameProps = {
  children: React.ReactNode;
};

const getScreenshotFileName = (suffix = '') => {
  const routeName = window.location.pathname.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-') || 'home';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `prototype-${routeName}${suffix}-${timestamp}.png`;
};

type ScreenshotMode = 'viewport' | 'full';

const SCREENSHOT_MODES: ReadonlyArray<{ mode: ScreenshotMode; label: string; description: string }> = [
  { mode: 'viewport', label: 'Current viewport', description: 'Just what you can see right now' },
  { mode: 'full', label: 'Entire screen', description: 'The whole screen, top to bottom' },
];

// Finds the element inside the phone screen that actually scrolls, so screenshots can respect
// where the user has scrolled to. Returns the scrollable descendant with the largest vertical
// overflow, or null when nothing scrolls (the screen fits the viewport).
// Only scrollers you can actually see count: screens left underneath another one (the list behind
// a pushed page) are skipped, while both panes of a split Duo screen are kept.
const findScrollContainers = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>('*')).filter((el) => {
    if (el.scrollHeight - el.clientHeight <= 1) return false;
    const overflowY = getComputedStyle(el).overflowY;
    if (overflowY !== 'auto' && overflowY !== 'scroll') return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    // Seen if it's the topmost thing on the phone screen at any of a few spots down its middle
    // (menus outside the screen don't count; headers floating over its top don't hide it).
    return [0.35, 0.5, 0.65].some((k) => {
      const hit = document
        .elementsFromPoint(r.left + r.width / 2, r.top + r.height * k)
        .find((node) => root.contains(node));
      return hit !== undefined && el.contains(hit);
    });
  });

const findScrollContainer = (root: HTMLElement): HTMLElement | null => {
  let best: HTMLElement | null = null;
  for (const el of findScrollContainers(root)) {
    if (!best || el.scrollHeight - el.clientHeight > best.scrollHeight - best.clientHeight) best = el;
  }
  return best;
};

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

export const IPhoneFrame: React.FC<IPhoneFrameProps> = ({
  children,
}) => {
  const frame = useFrame();
  const preset = frame?.preset ?? 'medium';
  const setPreset = frame?.setPreset;
  // The layout being drawn. It is normally the preset's; for the Duo it can briefly be another
  // pose's, while that pose is photographed for the 3D model.
  const spec = frame?.spec ?? FRAME_PRESETS[preset];
  // All iPhone Duo poses share one menu entry; the pose is picked with the panel under the phone.
  const isDuo = isDuoPreset(preset);
  // The Duo's pose right now (closed, half open, open), for the screenshot menu's icons.
  const duoPose = duoStateOf(preset)?.pose ?? null;
  const duoState = isDuo ? duoStateOf(preset) : null;
  // How many quarter turns anticlockwise the Duo has been turned (0–3).
  const duoTurns = frame?.duoTurns ?? 0;
  // The hinge moves on every animation frame. Only whether it is somewhere between shut and flat
  // matters here, so this redraws when that changes, not on every frame.
  const hinge = frame?.hinge ?? NO_HINGE;
  const hingeBetween = useSyncExternalStore(hinge.subscribe, () => {
    const angle = hinge.get();
    return angle > 0 && angle < DUO_MAX_ANGLE;
  });
  const deviceW = spec.width + BEZEL_WIDTH * 2;
  const deviceH = spec.height + BEZEL_WIDTH * 2;
  // The space the phone occupies on the page. For the Duo it is the same in every pose (big enough
  // for the open phone), so nothing around it moves while the phone opens and closes.
  const duoOpenSpec = duoState ? FRAME_PRESETS[duoPresetFor('open', duoTurns)] : null;
  const duoClosedSpec = duoState ? FRAME_PRESETS[duoPresetFor('closed', duoTurns)] : null;
  const slotW = duoOpenSpec && duoClosedSpec ? Math.max(duoOpenSpec.width, duoClosedSpec.width) + BEZEL_WIDTH * 2 : deviceW;
  const slotH = duoOpenSpec && duoClosedSpec ? Math.max(duoOpenSpec.height, duoClosedSpec.height) + BEZEL_WIDTH * 2 : deviceH;

  // Bezel corner geometry. Default is the classic uniform iPhone radius; presets may override
  // per-corner (the Duo outer screen is asymmetric — square-ish hinge side, round free side).
  // The bezel is drawn AROUND the screen, so the screen itself is exactly spec.width × spec.height
  // (the real device's points). The screen's radius is the bezel radius minus the bezel width.
  const DEFAULT_BEZEL_RADIUS = 57;
  const BEZEL_SCREEN_GAP = BEZEL_WIDTH;
  const bezelCorners = spec.cornerRadii ?? [
    DEFAULT_BEZEL_RADIUS,
    DEFAULT_BEZEL_RADIUS,
    DEFAULT_BEZEL_RADIUS,
    DEFAULT_BEZEL_RADIUS,
  ];
  const bezelRadius = bezelCorners.map((r) => `${r}px`).join(' ');
  const screenRadius = bezelCorners.map((r) => `${Math.max(0, r - BEZEL_SCREEN_GAP)}px`).join(' ');
  // Switching between the iPhones and the Pixel morphs one phone into the other: the outline, its
  // corner roundness and the camera cutout (notch ⇄ Dynamic Island ⇄ punch-hole) all glide to their
  // new shape. (The Duo has its own motion; "Reduce motion" switches it off.)
  const reduceMotion = useReducedMotion();
  // Coming from the Duo (a 3D model, not a flat shape) the new phone simply appears.
  const wasDuo = useRef(isDuo);
  useEffect(() => {
    wasDuo.current = isDuo;
  }, [isDuo]);
  const morph = (...props: string[]) =>
    isDuo || wasDuo.current || reduceMotion ? undefined : props.map((p) => `${p} ${cssTransition(MotionTransitions.move.normal)}`).join(', ');

  // The safe-area insets for the current preset, used by the do-not-build overlay.
  const overlayInsets = {
    top: spec.safeAreaTop,
    bottom: spec.safeAreaBottom,
    left: spec.safeAreaLeft ?? 0,
    right: spec.safeAreaRight ?? 0,
  };

  // Notch / Dynamic Island geometry (points), read from the preset's measured `cutout` — single
  // source for the drawn chrome AND the classic status-bar layout, so the status bar stays clear
  // of, and correctly aligned to, the chrome. Fallbacks are the Small / Medium measurements.
  const NOTCH_GEO = spec.chrome === 'notch' && spec.cutout ? spec.cutout : { top: 0, width: 170, height: 34 };
  const ISLAND_GEO = spec.chrome === 'island' && spec.cutout ? spec.cutout : { top: 14, width: 126, height: 37 };
  // The cutout's shape, as numbers that can be animated from one phone to the next.
  const cutoutShape =
    spec.chrome === 'island'
      ? { ...ISLAND_GEO, topRadius: ISLAND_GEO.height / 2, bottomRadius: ISLAND_GEO.height / 2 }
      : spec.chrome === 'notch'
        ? { top: 0, width: NOTCH_GEO.width, height: NOTCH_GEO.height, topRadius: 0, bottomRadius: 20 }
        : spec.chrome === 'punch-hole'
          ? { top: 14, width: 18, height: 18, topRadius: 9, bottomRadius: 9 }
          : null;
  // Classic iOS status-bar layout, derived from that geometry so it is dynamic for any chrome width.
  const classicStatusBar =
    spec.chrome === 'notch' || spec.chrome === 'island'
      ? (() => {
          const isNotch = spec.chrome === 'notch';
          const geo = isNotch ? NOTCH_GEO : ISLAND_GEO;
          // Same status-bar size on notch and island phones (matches the iPhone 16e simulator).
          const fontSize = 17;
          const lineHeight = 22;
          const iconScale = 1;
          const iconGap = 7;
          // Dynamic Island: content is vertically centred ON the island. Notch: content sits at the
          // BOTTOM of the notch — bottom-align it to the notch's lower edge so it doesn't dip below.
          const centerY = isNotch ? geo.height - lineHeight / 2 : geo.top + geo.height / 2;
          // signal(18) + wifi(17) + battery(27.4) + the two inner gaps, scaled.
          const iconsWidth = (62.4 + iconGap * 2) * iconScale;
          const chromeRightEdge = spec.width / 2 + geo.width / 2;
          // Notch: right icons 26pt from the screen edge, as measured on the iPhone 16e.
          // The time is centred within the left "ear" (the gap between the screen edge and the notch)
          // so it sits visually halfway, rather than hugging the edge. Island: keep the 27pt margins.
          const leftEar = spec.width / 2 - geo.width / 2;
          const leftPad = isNotch ? 0 : 27;
          const timeEarWidth = isNotch ? leftEar : undefined;
          const rightPad = isNotch ? 26 : Math.min(27, Math.max(6, spec.width - chromeRightEdge - 8 - iconsWidth));
          return { centerY, leftPad, rightPad, timeEarWidth, fontSize, lineHeight, iconScale, iconGap };
        })()
      : null;

  // The window's size. The phone's fit-to-window zoom is worked out from it during render (below),
  // so a new device is drawn at its right zoom straight away instead of one frame later.
  const [viewport, setViewport] = useState<{ w: number; h: number } | null>(() =>
    typeof window === 'undefined' ? null : { w: window.innerWidth, h: window.innerHeight },
  );
  // Page space taken by the pinned toolbar (top) and Duo panel (bottom), including their margins.
  const [chromeRoom, setChromeRoom] = useState<{ top: number; bottom: number }>({ top: FRAME_PADDING, bottom: FRAME_PADDING });
  const [isCapturing, setIsCapturing] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [presetMenuPos, setPresetMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [hoveredPreset, setHoveredPreset] = useState<string | null>(null);
  const presetButtonRef = useRef<HTMLDivElement>(null);
  const [screenshotTooltipOpen, setScreenshotTooltipOpen] = useState(false);
  const [screenshotMenuOpen, setScreenshotMenuOpen] = useState(false);
  const [deviceSizeTooltipOpen, setDeviceSizeTooltipOpen] = useState(false);
  const [overflowTooltipOpen, setOverflowTooltipOpen] = useState(false);
  const [overflowMenuOpen, setOverflowMenuOpen] = useState(false);
  const [safeAreaOverlayOn, setSafeAreaOverlayOn] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(TOUCH_DEVICE_QUERY).matches,
  );
  // The iPhones and the Pixel all share ONE zoom — the one that fits the biggest of them — so they
  // keep their real size difference (Small looks smaller than Large). Fitting each phone separately
  // would squeeze them all to the same height on a smaller screen. The Duo fits on its own.
  const fitW = isDuo ? slotW : CLASSIC_FIT.w;
  const fitH = isDuo ? slotH : CLASSIC_FIT.h;
  const scale = isTouchDevice || !viewport
    ? 1
    : Math.min(
        1,
        Math.max(0, (viewport.w - FRAME_PADDING * 2) / fitW),
        Math.max(0, (viewport.h - chromeRoom.top - chromeRoom.bottom) / fitH),
      );
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const duoControlsRef = useRef<HTMLDivElement>(null);
  const deviceRef = useRef<HTMLDivElement>(null);
  const screenBoxRef = useRef<HTMLDivElement>(null);
  // Slowdown — records the phone screen and replays it slowly (see ./slowdown).
  const slowdownPanelRef = useRef<HTMLDivElement>(null);
  const slowdownVideoRef = useRef<HTMLVideoElement>(null);
  const slowdown = useSlowdown(screenBoxRef);
  const slowdownPlayback = useSlowdownPlayback(slowdownVideoRef, slowdown.selectedTake);
  const slowdownBusy = ['requesting', 'starting', 'locating', 'capturing', 'finalizing'].includes(slowdown.mode);
  const slowdownReviewing = slowdown.mode === 'reviewing' && Boolean(slowdown.selectedTake);
  const slowdownLocked = slowdownBusy || slowdownReviewing;
  // While Slowdown is open the phone stays exactly where it is. A recording is cropped to where the
  // phone was when it started, and Chrome's "sharing this tab" banner (which appears and disappears
  // with the share) changes the page height — re-centring for it made the phone jump on Record/Stop.
  // The layout catches up when Slowdown closes.
  const slowdownFrozenRef = useRef(false);
  slowdownFrozenRef.current = slowdown.open || slowdownBusy;
  // Apple's 3D model of the Duo: 'loading' until it is ready, 'missing' if it isn't installed (the
  // flat phone is shown instead).
  const [duoModelState, setDuoModelState] = useState<'loading' | 'ready' | 'missing'>('loading');
  // Photographs of the real screens, shown on the model's displays while it folds.
  const [duoScreens, setDuoScreens] = useState<Record<ScreenKind, DuoSnapshot | null>>({ inner: null, outer: null });
  // True once the current fold has its first photograph — from then on the model stands in for the
  // live screen until the phone comes to rest again.
  const [foldLive, setFoldLive] = useState(false);
  const duoSceneRef = useRef<DuoScene | null>(null);
  // False while the hinge angle is changing, true once it has held still for a moment.
  const [hingeResting, setHingeResting] = useState(true);
  const hingeRestingRef = useRef(true);
  useEffect(() => {
    let timer = 0;
    const unsubscribe = hinge.subscribe(() => {
      if (hingeRestingRef.current) {
        hingeRestingRef.current = false;
        setHingeResting(false);
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        hingeRestingRef.current = true;
        setHingeResting(true);
      }, HINGE_REST_MS);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [hinge]);
  // Set when the part-folded screen may have changed and needs photographing again.
  const livePhotoDueRef = useRef(false);
  // True while the screen is briefly laid out for the other pose (it must not be photographed as this one).
  const otherPoseShotRef = useRef(false);
  const screenCaptureRef = useRef<HTMLDivElement>(null);
  // A mouse drag on the screen scrolls it, like a finger on a phone.
  useDragToScroll(screenCaptureRef);
  const { theme, toggleTheme } = useTheme();
  // "Dim screen" glides the page's colours instead of snapping them.
  useThemeFade();
  // The tool's own page colours follow Dim screen (set before paint, so there's no flash).
  useLayoutEffect(() => applyShellColors(theme === 'dark' ? 'dark' : 'light'), [theme]);

  // Toolbar corners come from the shared toolbar setting (shellTheme), so every bar stays in sync.
  const toolbarRadius = useShellRadius();

  // The device button's name, and its measured width (so the button can morph between names).
  const deviceLabel = isDuo ? 'iPhone Duo' : spec.label;
  const deviceLabelMeasureRef = useRef<HTMLSpanElement>(null);
  const [deviceLabelWidth, setDeviceLabelWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = deviceLabelMeasureRef.current;
    if (!el) return;
    const measure = () => setDeviceLabelWidth(el.getBoundingClientRect().width);
    measure();
    // Re-measure once web fonts finish loading, in case they change the text width.
    void document.fonts?.ready.then(measure);
  }, [deviceLabel]);

  useEffect(() => {
    const mq = window.matchMedia(TOUCH_DEVICE_QUERY);
    const handler = (e: MediaQueryListEvent) => setIsTouchDevice(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    if (isTouchDevice) return;
    const compute = () => {
      if (slowdownFrozenRef.current) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      // The toolbar is pinned to the top of the page and the Duo panel (when showing) to the bottom;
      // the phone is centred in the space left between them. Opening the Slowdown bar must never
      // move the phone, so it takes no room of its own and just sits along the bottom edge. On the
      // Duo it sits under the Duo panel and lifts that panel by one row, so the room for that row is
      // kept free all the time: the panel then never rides up over the phone (and into recordings).
      const controlsHeight = controlsRef.current?.getBoundingClientRect().height ?? 0;
      const top = FRAME_PADDING + controlsHeight + Spacing.S;
      const bottom =
        FRAME_PADDING +
        (duoControlsRef.current
          ? duoControlsRef.current.getBoundingClientRect().height + Spacing.S + SLOWDOWN_BAR_HEIGHT + Spacing.S
          : 0);
      setChromeRoom((room) => (room.top === top && room.bottom === bottom ? room : { top, bottom }));
      setViewport((v) => (v && v.w === w && v.h === h ? v : { w, h }));
    };
    compute();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(compute);
    if (controlsRef.current) observer?.observe(controlsRef.current);
    if (duoControlsRef.current) observer?.observe(duoControlsRef.current);
    window.addEventListener('resize', compute);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', compute);
    };
  }, [isTouchDevice, isDuo, slowdown.open, slowdownBusy]);

  useEffect(() => {
    if (!screenshotMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScreenshotMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screenshotMenuOpen]);

  useEffect(() => {
    if (!overflowMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverflowMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overflowMenuOpen]);

  // iPhone Duo in 3D. Apple's model is always on screen for the Duo. At rest (shut, or flat open)
  // the live, clickable screen is laid exactly over the model's display. While the phone is
  // folding, a browser can't bend that live screen, so the model shows photographs of it instead.
  const rotated = duoState?.rotated ?? false;
  const useModel = isDuo && duoModelState === 'ready';
  const folding = useModel && hingeBetween;
  // Turning the phone (the Rotate button) is a smooth quarter turn of the 3D model. A phone that is
  // shut or flat open turns as a real one does ('live'): the real screen stays on show, upright as
  // you look at it, and re-arranges itself into its new shape while the glass turns under it. A
  // part-folded phone can't do that (a browser can't bend the live screen), so for the length of
  // its turn the model stands in for the live screen, showing pictures of it ('pictures').
  const [seenView, setSeenView] = useState({ turns: duoTurns, shown: useModel });
  const [turnStyle, setTurnStyle] = useState<TurnStyle | null>(null);
  if (seenView.turns !== duoTurns || seenView.shown !== useModel) {
    setSeenView({ turns: duoTurns, shown: useModel });
    // Only a phone that is already on show turns; one that is just appearing simply appears.
    if (useModel && seenView.shown && seenView.turns !== duoTurns && !reduceMotion) {
      setTurnStyle(hingeBetween ? 'pictures' : 'live');
    }
  }
  const turning = turnStyle !== null;
  const turningRef = useRef(turning);
  turningRef.current = turning;
  const hingeBetweenRef = useRef(hingeBetween);
  hingeBetweenRef.current = hingeBetween;
  // Those waiting for the turn to be over (see the fold preparer).
  const turnWaitersRef = useRef<(() => void)[]>([]);
  useEffect(() => {
    if (!turning) {
      turnWaitersRef.current.splice(0).forEach((resume) => resume());
      return;
    }
    // The model says when it has finished turning; this is only in case it never does.
    const timer = window.setTimeout(() => setTurnStyle(null), TURN_GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [turning, duoTurns]);
  const setRenderPreset = frame?.setRenderPreset;
  const livePose = duoState?.pose;
  /** Photographs the real screen as it is right now (scrolled where it is scrolled). */
  const photographRef = useRef<() => Promise<HTMLCanvasElement | null>>(async () => null);
  photographRef.current = async () => {
    const node = screenBoxRef.current;
    if (!node) return null;
    const { toCanvas } = await import('html-to-image');
    // The screen's web fonts go into the photograph too (packed once and reused, see screenFonts.ts),
    // or its text would fall back to the system font and visibly change as a fold starts.
    const fontEmbedCSS = await screenFontCSS(node);
    // The photograph is taken of a copy of the screen, and a copy forgets how far it was scrolled.
    // So the scroll is briefly turned into a plain shift, which the copy keeps (as for screenshots).
    const capture = screenCaptureRef.current;
    const scroller = capture ? findScrollContainer(capture) : null;
    const scrolled = scroller && capture && scroller.scrollTop > 0 ? scroller.scrollTop : 0;
    const saved = scroller
      ? { transform: scroller.style.transform, height: scroller.style.height, overflow: scroller.style.overflow }
      : null;
    if (scroller && capture && scrolled) {
      scroller.scrollTop = 0;
      scroller.style.transform = `translateY(-${scrolled}px)`;
      scroller.style.height = `${capture.clientHeight + scrolled}px`;
      scroller.style.overflow = 'hidden';
    }
    try {
      return await toCanvas(node, {
        fontEmbedCSS,
        pixelRatio: SCREENSHOT_PIXEL_RATIO,
        width: node.offsetWidth,
        height: node.offsetHeight,
        style: { borderRadius: '0' },
      });
    } finally {
      if (scroller && saved && scrolled) {
        scroller.style.transform = saved.transform;
        scroller.style.height = saved.height;
        scroller.style.overflow = saved.overflow;
        scroller.scrollTop = scrolled;
      }
    }
  };
  // Photographing the screen is slow: with a rich prototype on it, one photograph holds the page
  // up for a few tenths of a second, and nothing else (not even the hinge) can move meanwhile. So
  // the rule is: never photograph while the hinge is moving. Pictures are taken before a fold
  // starts and kept, one per pose; a picture is reused as long as the screen hasn't changed since.
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const useModelRef = useRef(useModel);
  useModelRef.current = useModel;
  const picturesRef = useRef(new Map<FramePreset, DuoSnapshot>());
  // Goes up whenever something on the screen changes (see the watcher below).
  const contentVersionRef = useRef(0);
  // Above zero while the shell itself is restyling or re-laying the screen (that is not news).
  const ownChangesRef = useRef(0);
  const screenObserverRef = useRef<MutationObserver | null>(null);
  const photoQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const coverTimerRef = useRef(0);
  // True while the live screen is covered by its own picture on the model, so it can be laid out
  // for another pose and photographed without anyone seeing it change.
  const [covering, setCovering] = useState(false);
  const isFresh = (target: FramePreset) => {
    const picture = picturesRef.current.get(target);
    return picture !== undefined && !picture.provisional && picture.version === contentVersionRef.current;
  };

  // Watches the screen for changes, so stale pictures are known to be stale.
  useEffect(() => {
    const node = screenBoxRef.current;
    if (!useModel || !node) return;
    // The camera and the screen's fonts are fetched now, so the first fold or turn doesn't wait for them.
    void import('html-to-image');
    void screenFontCSS(node);
    const changed = () => {
      if (ownChangesRef.current === 0) {
        contentVersionRef.current += 1;
        livePhotoDueRef.current = true;
      }
    };
    const observer = new MutationObserver(changed);
    observer.observe(node, { subtree: true, childList: true, attributes: true, characterData: true });
    screenObserverRef.current = observer;
    const events = ['scroll', 'input', 'focusin', 'focusout'] as const;
    events.forEach((type) => node.addEventListener(type, changed, true));
    return () => {
      observer.disconnect();
      screenObserverRef.current = null;
      events.forEach((type) => node.removeEventListener(type, changed, true));
      // Another device is being shown: the kept pictures are let go.
      picturesRef.current.clear();
    };
  }, [useModel]);
  // The screen laying itself out again because the pose changed is the shell's doing, not news.
  useLayoutEffect(() => {
    screenObserverRef.current?.takeRecords();
  }, [spec]);
  useEffect(() => () => window.clearTimeout(coverTimerRef.current), []);

  /** Puts a kept picture on the model's display, unless that display already shows a newer one. */
  const showPicture = useCallback((target: FramePreset) => {
    const picture = picturesRef.current.get(target);
    if (!picture) return;
    const kind = duoScreenKind(target);
    setDuoScreens((current) => {
      const shown = current[kind];
      if (shown && (shown.image === picture.image || shown.version > picture.version)) return current;
      return { ...current, [kind]: picture };
    });
  }, []);
  // When the pose changes mid-fold, the model switches to the picture taken of the new pose.
  useLayoutEffect(() => {
    if (isDuo) showPicture(preset);
  }, [isDuo, preset, showPicture]);

  /**
   * Makes sure there is a fresh picture of the screen as one pose lays it out. For a pose other
   * than the current one, the live screen is covered by its own picture meanwhile (so the current
   * pose is always pictured first). Resolves to whether the picture is there.
   */
  const takePictureRef = useRef<(target: FramePreset, liveJustPictured?: boolean) => Promise<boolean>>(async () => false);
  takePictureRef.current = (target, liveJustPictured = false) => {
    const run = async (): Promise<boolean> => {
      const live = presetRef.current;
      const liveState = duoStateOf(live);
      const targetState = duoStateOf(target);
      if (!useModelRef.current || !liveState || !targetState) return false;
      if (isFresh(target)) {
        if (target === live || duoScreenKind(target) !== duoScreenKind(live)) showPicture(target);
        return true;
      }
      const other = target !== live;
      // (A screen that is animating is never "fresh"; a picture taken a moment ago still covers it.)
      if (other && (!(liveJustPictured || isFresh(live)) || !setRenderPreset)) return false;
      const version = contentVersionRef.current;
      let image: HTMLCanvasElement | null = null;
      let provisional = false;
      // While the screen is laid out for another pose and back, its animations are skipped: the
      // picture should show where things end up, not a moment on the way there (and nothing
      // should still be sliding about once the live screen is back).
      const skippedAnimations = MotionGlobalConfig.skipAnimations;
      ownChangesRef.current += 1;
      try {
        if (other && setRenderPreset) {
          window.clearTimeout(coverTimerRef.current);
          otherPoseShotRef.current = true;
          MotionGlobalConfig.skipAnimations = true;
          flushSync(() => {
            setCovering(true);
            setRenderPreset(target);
          });
          await wait(OTHER_POSE_LAYOUT_MS);
        }
        if (presetRef.current === live && useModelRef.current) {
          const node = screenBoxRef.current;
          provisional = Boolean(node?.getAnimations({ subtree: true }).some((animation) => animation.playState === 'running'));
          image = await photographRef.current();
        }
      } catch (error) {
        console.error('Unable to photograph the screen for the 3D iPhone Duo', error);
      } finally {
        if (other && setRenderPreset) {
          flushSync(() => setRenderPreset(null));
          otherPoseShotRef.current = false;
          coverTimerRef.current = window.setTimeout(() => setCovering(false), FOLD_COVER_LINGER_MS);
          // Give the screen the same moment to land back in its own pose.
          await wait(OTHER_POSE_LAYOUT_MS);
          MotionGlobalConfig.skipAnimations = skippedAnimations;
        }
        // Scroll events from restoring the scroll arrive a moment later; let them pass first.
        await wait(0);
        screenObserverRef.current?.takeRecords();
        ownChangesRef.current -= 1;
      }
      // (Dropped if the phone moved on to another pose while this was being taken.)
      if (!image || presetRef.current !== live || !useModelRef.current) return false;
      const picture: DuoSnapshot = { image, rotated: targetState.rotated, version, provisional };
      picturesRef.current.set(target, picture);
      // The display in use keeps showing its own pose; the other display takes the new picture.
      if (target === live || duoScreenKind(target) !== duoScreenKind(live)) showPicture(target);
      return true;
    };
    // One photograph at a time.
    const result = photoQueueRef.current.then(run, run);
    photoQueueRef.current = result.catch(() => false);
    return result;
  };

  // The Duo controls ask for this before they move the hinge (and when a pose button is pointed
  // at): the current screen is pictured, then the pose the phone is heading for.
  const foldPreparer = frame?.foldPreparer;
  // Which pose was last pictured for a fold, and when.
  const preparedRef = useRef<{ preset: FramePreset | null; at: number }>({ preset: null, at: 0 });
  useEffect(() => {
    if (!foldPreparer) return;
    foldPreparer.current = async (destination, hint = !destination) => {
      // Never while the phone is turning: just pointing at a button does nothing then, and a move
      // that was asked for waits until the turn is over.
      if (turningRef.current) {
        if (hint) return;
        await new Promise<void>((resume) => turnWaitersRef.current.push(resume));
      }
      const live = presetRef.current;
      if (!useModelRef.current || !duoStateOf(live)) return;
      // Turning a phone that is shut or flat open needs no pictures: its real screen stays on show.
      if (destination && !hingeBetweenRef.current && duoStateOf(destination)?.pose === duoStateOf(live)?.pose) return;
      // Just pointing at a button never photographs a phone whose hinge is on the move.
      if (hint && !hingeRestingRef.current) return;
      // A picture taken a moment ago (on pointing at the button, say) is not taken twice.
      const prepared = preparedRef.current;
      const justPictured =
        prepared.preset === live &&
        performance.now() - prepared.at < FOLD_PICTURE_KEEPS_MS &&
        picturesRef.current.has(live);
      if (!justPictured) {
        if (!(await takePictureRef.current(live))) return;
        preparedRef.current = { preset: live, at: performance.now() };
      }
      if (destination && destination !== live && presetRef.current === live) {
        await takePictureRef.current(destination, true);
      }
    };
    return () => {
      foldPreparer.current = null;
    };
  }, [foldPreparer]);

  // A fold begins: the model's pictures take over from the live screen. They are normally ready
  // (see above). If not (the hinge was moved some other way), the screen is pictured now.
  const foldLiveRef = useRef(foldLive);
  foldLiveRef.current = foldLive;
  const duoScreensRef = useRef(duoScreens);
  duoScreensRef.current = duoScreens;
  useEffect(() => {
    if (!folding || !livePose) {
      setFoldLive(false);
      return;
    }
    const shown = duoScreensRef.current[duoScreenKind(preset)];
    // (A picture taken for this fold a moment ago counts, even if the screen has animated since.)
    const justPrepared =
      preparedRef.current.preset === preset && performance.now() - preparedRef.current.at < FOLD_PICTURE_KEEPS_MS;
    const usable =
      shown && shown.rotated === rotated && (foldLiveRef.current || justPrepared || isFresh(preset));
    if (usable) {
      setFoldLive(true);
      return;
    }
    let cancelled = false;
    void takePictureRef.current(preset).then((pictured) => {
      if (pictured && !cancelled) setFoldLive(true);
    });
    return () => {
      cancelled = true;
    };
  }, [folding, livePose, rotated, preset]);
  // Once the fold's pictures are showing, the cover put up while preparing is no longer needed.
  useEffect(() => {
    if (covering && folding && foldLive) {
      window.clearTimeout(coverTimerRef.current);
      setCovering(false);
    }
  }, [covering, folding, foldLive]);

  // A part-folded Duo at rest is live. The model's picture settles sharply onto the glass, what you
  // do on it is passed through to the real screen (see FoldTouchSurface), and the screen is
  // photographed again whenever it changes, so the folded phone keeps up like a real one.
  // Like the real simulator, the blur only plays on the way out of a resting end (fully open, or
  // shut). Once the hinge has come to rest part-folded, the screen stays sharp and live however the
  // hinge is moved next, until the phone is opened flat or shut again.
  const partFolded = folding && livePose !== 'closed';
  const [foldSharp, setFoldSharp] = useState(false);
  useEffect(() => {
    // (Only a rest at an end resets it: shutting the phone from here keeps the inner picture sharp
    // all the way down, and the outer screen brings its own effect.)
    if (!folding) setFoldSharp(false);
    else if (partFolded && foldLive && hingeResting) setFoldSharp(true);
  }, [folding, partFolded, foldLive, hingeResting]);
  const pictureSharp = folding && foldLive && foldSharp;
  const foldSettled = partFolded && pictureSharp;
  useEffect(() => {
    if (!foldSettled) return;
    const node = screenBoxRef.current;
    if (!node) return;
    let stopped = false;
    // Settling may have re-laid the screen out (the fold appears); if so, start with a fresh picture.
    livePhotoDueRef.current = !isFresh(presetRef.current);
    void (async () => {
      // Let the picture finish settling onto the glass before anything holds the page up.
      await wait(HINGE_REST_MS);
      while (!stopped) {
        const moving = node.getAnimations({ subtree: true }).some((animation) => animation.playState === 'running');
        // Never while the hinge is moving or the phone is turning: a photograph would make the motion stutter.
        if ((livePhotoDueRef.current || moving) && hingeRestingRef.current && !turningRef.current && !otherPoseShotRef.current) {
          livePhotoDueRef.current = false;
          // (Not every change shows up as one, an animation for instance: ask for a new picture anyway.)
          if (isFresh(presetRef.current)) contentVersionRef.current += 1;
          await takePictureRef.current(presetRef.current);
        }
        await wait(LIVE_PHOTO_GAP_MS);
      }
    })();
    return () => {
      stopped = true;
    };
  }, [foldSettled, rotated]);

  // Where the model's canvas and the live screen go. The canvas is a square centred on the slot,
  // big enough for the open phone whichever way up it is (and at every angle on the way round), so
  // it is the same size in every orientation and never has to be rebuilt when the phone is turned.
  const duoLongSide = (() => {
    const open = FRAME_PRESETS[duoPresetFor('open', 0)];
    const closed = FRAME_PRESETS[duoPresetFor('closed', 0)];
    return Math.max(open.width, open.height, closed.width, closed.height);
  })();
  const canvasSide = duoLongSide + BEZEL_WIDTH * 2 + DUO_CANVAS_MARGIN * 2;
  const canvasLeft = (slotW - canvasSide) / 2;
  const canvasTop = (slotH - canvasSide) / 2;
  // The 3D Duo is built once and then kept, hidden, while other devices are shown, so switching
  // back to the Duo is instant instead of rebuilding it from scratch. While hidden it keeps the
  // orientation it last had as a Duo, and it draws nothing until it is shown again.
  const duoModelTurns = useRef(0);
  if (duoState) duoModelTurns.current = duoTurns;
  const duoModelPPU = duoPixelsPerUnit(duoLongSide);
  // Built as soon as the Duo is first shown — or, quietly, once the page has finished loading, so
  // even the first switch to the Duo is quick.
  const [duoModelWanted, setDuoModelWanted] = useState(isDuo);
  useEffect(() => {
    if (isDuo) setDuoModelWanted(true);
  }, [isDuo]);
  useEffect(() => {
    const warm = () => setDuoModelWanted(true);
    // Safari has no requestIdleCallback; a plain timer does the same job there.
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: DUO_WARM_UP_MS });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warm, DUO_WARM_UP_MS);
    return () => clearTimeout(id);
  }, []);
  // The live screen sits on the model's display: inner when the open layout is drawn, outer when shut.
  const duoKind: ScreenKind = spec.chrome === 'camera-corner' ? 'outer' : 'inner';
  const placeLive = (kind: ScreenKind, turn: number, contentTurns: number, zoom: number, content: LiveContent) => {
    // The glass's corners and (outer screen) camera, from the layout of the unturned phone.
    const unturned = FRAME_PRESETS[duoPresetFor(kind === 'outer' ? 'closed' : 'open', 0)];
    const unturnedFit = duoContentFit(kind, 0, unturned.width, duoModelPPU);
    const corners = unturned.cornerRadii ?? [DEFAULT_BEZEL_RADIUS, DEFAULT_BEZEL_RADIUS, DEFAULT_BEZEL_RADIUS, DEFAULT_BEZEL_RADIUS];
    const radius = (corner: number) => Math.max(0, corner - BEZEL_SCREEN_GAP) * unturnedFit;
    const cameraFromCorner = DUO_CAMERA_INSET + DUO_CAMERA_SIZE / 2;
    return duoLivePlacement({
      kind,
      turn,
      contentTurns,
      zoom,
      ...content,
      bezel: BEZEL_WIDTH,
      radii: [radius(corners[0]), radius(corners[1]), radius(corners[2]), radius(corners[3])],
      spot:
        kind === 'outer'
          ? { x: (unturned.width / 2 - cameraFromCorner) * unturnedFit, y: -(unturned.height / 2 - cameraFromCorner) * unturnedFit }
          : undefined,
      centerX: slotW / 2,
      centerY: slotH / 2,
      pixelsPerUnit: duoModelPPU,
    });
  };
  // At rest the content is upright on the glass (but see duoOuterLag: the shut phone held
  // upside-down shows its sideways layout, a quarter turn behind).
  const restContentTurns = duoContentTurns(duoKind, duoTurns);
  const restContent: LiveContent = {
    width: spec.width,
    height: spec.height,
    fit: duoContentFit(duoKind, restContentTurns, spec.width, duoModelPPU),
  };
  const restPlacement = useModel ? placeLive(duoKind, duoTurns, restContentTurns, 1, restContent) : null;
  const deviceLeft = restPlacement ? 0 : (slotW - deviceW) / 2;
  const deviceTop = restPlacement ? 0 : (slotH - deviceH) / 2;
  const hideLiveScreen = covering || turnStyle === 'pictures' || (folding && foldLive);

  // A 'live' turn. The 3D model says where the phone is at every moment of it (see TurnFrame), and
  // the live screen is moved to match, straight on the page, without React redrawing anything:
  // its content stays upright while its box changes gradually from the old layout's shape to the
  // new one's (so the content re-arranges itself on the way), cut to the outline of the turning
  // glass. When the turn is over the screen is handed back to the styles React gave it.
  const duoCameraRef = useRef<HTMLButtonElement>(null);
  const restStyleRef = useRef({ width: '', height: '', transform: '', radius: '' });
  restStyleRef.current = {
    width: `${deviceW}px`,
    height: `${deviceH}px`,
    transform: restPlacement?.transform ?? '',
    radius: screenRadius,
  };
  const restContentRef = useRef(restContent);
  restContentRef.current = restContent;
  // The content's size as it is on show right now, and as it was when the turn under way began.
  const liveContentRef = useRef(restContent);
  const turnFromRef = useRef(restContent);
  const liveTurnOnRef = useRef(false);
  const endLiveTurnRef = useRef(() => undefined as void);
  endLiveTurnRef.current = () => {
    if (!liveTurnOnRef.current) return;
    liveTurnOnRef.current = false;
    const rest = restStyleRef.current;
    const device = deviceRef.current;
    if (device) {
      device.style.width = rest.width;
      device.style.height = rest.height;
      device.style.transform = rest.transform;
      device.style.clipPath = '';
    }
    if (screenBoxRef.current) screenBoxRef.current.style.borderRadius = rest.radius;
    if (duoCameraRef.current) duoCameraRef.current.style.transform = '';
    liveContentRef.current = restContentRef.current;
    // (The shell moving the screen about is not news for the screen's pictures.)
    screenObserverRef.current?.takeRecords();
    ownChangesRef.current -= 1;
  };
  const turnFrameRef = useRef<(frame: TurnFrame) => void>(() => undefined);
  turnFrameRef.current = (frame) => {
    if (frame.done) {
      endLiveTurnRef.current();
      return;
    }
    const device = deviceRef.current;
    const screen = screenBoxRef.current;
    if (!device || !screen) return;
    if (frame.start) {
      turnFromRef.current = liveContentRef.current;
      if (!liveTurnOnRef.current) {
        liveTurnOnRef.current = true;
        ownChangesRef.current += 1;
      }
    }
    if (!liveTurnOnRef.current) return;
    const from = turnFromRef.current;
    const between = (start: number, end: number) => start + (end - start) * frame.progress;
    const content: LiveContent = {
      width: between(from.width, restContent.width),
      height: between(from.height, restContent.height),
      fit: between(from.fit, restContent.fit),
    };
    liveContentRef.current = content;
    const contentTurns = frame.turn - (duoKind === 'outer' ? frame.outerLag : 0);
    const placement = placeLive(duoKind, frame.turn, contentTurns, frame.zoom, content);
    device.style.width = `${content.width + BEZEL_WIDTH * 2}px`;
    device.style.height = `${content.height + BEZEL_WIDTH * 2}px`;
    device.style.transform = placement.transform;
    device.style.clipPath = placement.clipPath;
    // On the way round the content is a plain rectangle; only the glass rounds its corners.
    screen.style.borderRadius = '0';
    // The camera is part of the glass, so it goes round with it rather than with the content.
    const camera = duoCameraRef.current;
    if (camera && placement.spot) {
      const offset = spec.cameraOffset ?? { top: DUO_CAMERA_INSET, right: DUO_CAMERA_INSET };
      const half = DUO_CAMERA_SIZE / 2;
      const x = offset.left !== undefined ? offset.left + half : content.width - (offset.right ?? 0) - half;
      const y = offset.top !== undefined ? offset.top + half : content.height - (offset.bottom ?? 0) - half;
      camera.style.transform = `translate(${placement.spot.x - x}px, ${placement.spot.y - y}px)`;
    }
  };
  // (After the 3D model's own layout effect, which is where a turn's first moment is reported.)
  useLayoutEffect(() => {
    if (!liveTurnOnRef.current) liveContentRef.current = restContentRef.current;
  });
  // However a live turn ends (even if the model never says so), the screen is handed back.
  useLayoutEffect(() => {
    if (turnStyle !== 'live') endLiveTurnRef.current();
  }, [turnStyle]);
  // A hinge that starts to move ends a live turn there and then: the fold's pictures take over.
  useEffect(() => {
    if (turnStyle === 'live' && hingeBetween) duoSceneRef.current?.finishTurn();
  }, [turnStyle, hingeBetween]);
  // The status bar steps out for a turn and fades back in once it is over, as on the real phone.
  const duoStatusBarFade: React.CSSProperties = {
    opacity: turnStyle === 'live' ? 0 : 1,
    transition: turnStyle === 'live' ? 'none' : `opacity ${cssTransition(MotionTransitions.fade.normal)}`,
  };

  if (isTouchDevice) {
    return (
      <div className="fixed inset-0" style={{ backgroundColor: shellVar('page') }}>
        {children}
      </div>
    );
  }

  const captureScreenshot = async (mode: ScreenshotMode) => {
    const captureTarget = screenCaptureRef.current;
    if (!captureTarget || isCapturing) return;

    setIsCapturing(true);

    const scroller = findScrollContainer(captureTarget);
    const savedScrollTop = scroller?.scrollTop ?? 0;
    // Every element changed for the picture is noted first, with its whole inline style and scroll
    // position, and put back exactly afterwards. (Putting back single properties is not enough:
    // clearing `overflow` also clears the `overflow-y: auto` that lets a screen scroll.)
    const saved: { el: HTMLElement; style: string | null; scrollTop: number }[] = [];
    const save = (el: HTMLElement) => {
      if (!saved.some((s) => s.el === el)) saved.push({ el, style: el.getAttribute('style'), scrollTop: el.scrollTop });
    };
    let height = captureTarget.clientHeight;
    const width = captureTarget.clientWidth;

    if (mode === 'full') {
      // "Entire screen": every visible scroller grows to its full length, and the boxes around it
      // (screen stacks, panes) grow by just as much and stop cropping, or they would cut the
      // picture back to the phone's height. The screen itself keeps its size on the page (so the
      // phone doesn't jump); only the copy being photographed is made that tall.
      const extraFor = new Map<HTMLElement, number>();
      for (const s of findScrollContainers(captureTarget)) {
        const extra = s.scrollHeight - s.clientHeight;
        for (let el: HTMLElement | null = s; el && el !== captureTarget; el = el.parentElement) {
          extraFor.set(el, Math.max(extraFor.get(el) ?? 0, extra));
        }
      }
      const total = Math.max(0, ...extraFor.values());
      // Other layers as tall as the screen (the one holding a floating tab bar, the Duo's rail) grow
      // by the full amount too, so whatever is pinned to their bottom ends up at the picture's bottom.
      const layers = Array.from(captureTarget.querySelectorAll<HTMLElement>('*')).filter(
        (el) => !extraFor.has(el) && el.offsetHeight >= captureTarget.clientHeight - 1,
      );
      const heights = new Map([...extraFor.keys(), ...layers].map((el) => [el, el.offsetHeight] as const));
      layers.forEach((el) => {
        save(el);
        el.style.height = `${(heights.get(el) ?? 0) + total}px`;
      });
      extraFor.forEach((extra, el) => {
        save(el);
        el.scrollTop = 0;
        el.style.height = `${(heights.get(el) ?? 0) + extra}px`;
        el.style.overflow = 'visible';
      });
      height += total;
    } else if (scroller && savedScrollTop > 0) {
      // 'viewport' with scroll: html-to-image clones the DOM and the clone loses the scroller's
      // scroll position (so it would draw the top of the page). Bake the offset into layout as a
      // transform the clone keeps, so we capture exactly what the user sees. Absolute/fixed
      // header & tab-bar siblings are untouched and stay correct.
      // No design system match — a `position: sticky` element inside the scroller (or content
      // that bleeds above an overlapping header) may not be pixel-perfect; acceptable here.
      save(scroller);
      scroller.scrollTop = 0;
      scroller.style.transform = `translateY(-${savedScrollTop}px)`;
      scroller.style.height = `${captureTarget.clientHeight + savedScrollTop}px`;
      scroller.style.overflow = 'hidden';
    }

    try {
      await document.fonts.ready;
      const { toBlob } = await import('html-to-image');

      const blob = await toBlob(captureTarget, {
        cacheBust: true,
        pixelRatio: SCREENSHOT_PIXEL_RATIO,
        width,
        height,
        canvasWidth: width,
        canvasHeight: height,
        backgroundColor: getComputedStyle(captureTarget).backgroundColor,
        style: mode === 'full' ? { height: `${height}px` } : undefined,
      });

      if (blob) downloadBlob(blob, getScreenshotFileName(mode === 'full' ? '-full' : ''));
    } catch (error) {
      console.error('Unable to capture prototype screenshot', error);
    } finally {
      // Restore the live screen exactly as it was: styles first, then scroll positions (a box can
      // only scroll back once it's its normal size again).
      saved.forEach(({ el, style }) => {
        if (style === null) el.removeAttribute('style');
        else el.setAttribute('style', style);
      });
      saved.forEach(({ el, scrollTop }) => { el.scrollTop = scrollTop; });
      setIsCapturing(false);
    }
  };

  const handleScreenshotButtonClick = () => {
    if (isCapturing) return;
    const captureTarget = screenCaptureRef.current;
    const scroller = captureTarget ? findScrollContainer(captureTarget) : null;
    // Nothing scrolls → no choice to make, capture straight away.
    if (!scroller) {
      void captureScreenshot('viewport');
      return;
    }
    setScreenshotMenuOpen((open) => !open);
  };

  const handleSelectScreenshotMode = (mode: ScreenshotMode) => {
    setScreenshotMenuOpen(false);
    void captureScreenshot(mode);
  };

  // The camera / island / notch is now purely decorative device chrome — the design-system gallery
  // opens from the ⋯ menu, so nothing on the phone itself is interactive.
  const chromeProps = {
    'aria-hidden': true,
    tabIndex: -1,
  } as const;

  // Shared label style for the rows of the toolbar's menus (overflow and screenshot).
  const overflowItemLabelStyle: React.CSSProperties = {
    fontFamily: shellFontFamily,
    fontSize: `${MENU_TITLE_SIZE}px`,
    fontWeight: fontWeights.Medium,
    lineHeight: `${MENU_TITLE_LINE_HEIGHT}px`,
    whiteSpace: 'nowrap',
  };

  // ScreenKit's version number (from package.json, via the `app-version` Vite plugin; see
  // vite.config.ts), shown at the foot of the ⋯ menu, e.g. "v1.0.0".
  const versionLabel = appVersion ? `v${appVersion}` : 'unknown';

  return (
    <div
      ref={containerRef}
      // (Clipped rather than hidden: the Duo's 3D canvas is larger than the phone, and a hidden
      // overflow could still be scrolled to it, shifting the whole page.)
      className="fixed inset-0 flex flex-col items-center justify-center overflow-clip"
      style={{
        backgroundColor: shellVar('page'),
        // Text around the phone uses the tool's own typeface; the screen below resets to the design system's.
        fontFamily: shellFontFamily,
        paddingTop: chromeRoom.top,
        paddingBottom: chromeRoom.bottom,
      }}
    >
      {/* The toolbar, pinned to the top of the page. Kept above the phone so the folded 3D Duo can
          never cover these controls. (Positioned without a transform: its menus are fixed-position.) */}
      <div
        className="absolute inset-x-0 flex justify-center"
        style={{ top: FRAME_PADDING, pointerEvents: 'none' }}
      >
      <div
        ref={controlsRef}
        className="relative z-30 flex justify-center gap-XXS"
        inert={slowdownLocked}
        style={{
          pointerEvents: 'auto',
          // Always fully visible, except dimmed while Slowdown has the prototype locked.
          opacity: slowdownLocked ? SLOWDOWN_LOCKED_OPACITY : 1,
          transition: `opacity ${cssTransition(MotionTransitions.fade.fast)}`,
        }}
      >
        {/* Device-size dropdown — the visible way to switch viewport. Shows the current preset's
            name and opens the same grouped picker (iOS / Android / iPhone Duo) below it. This is
            the only trigger for the size picker now; the phone's camera/island no longer changes
            size (it just double-taps to open the design-system gallery). */}
        {setPreset && (
          <div ref={presetButtonRef} className="relative inline-flex" style={{ order: CONTROL_ORDER.deviceSize }}>
            <motion.button
              type="button"
              onClick={() => {
                if (!presetMenuOpen && presetButtonRef.current) {
                  const r = presetButtonRef.current.getBoundingClientRect();
                  // Centred under the whole toolbar (not just this button), so the two line up.
                  const bar = controlsRef.current?.getBoundingClientRect() ?? r;
                  setPresetMenuPos({ top: r.bottom + Spacing.XXS + 4, left: bar.left + bar.width / 2 });
                }
                setPresetMenuOpen((open) => !open);
              }}
              onMouseEnter={() => setDeviceSizeTooltipOpen(true)}
              onMouseLeave={() => setDeviceSizeTooltipOpen(false)}
              onFocus={() => setDeviceSizeTooltipOpen(true)}
              onBlur={() => setDeviceSizeTooltipOpen(false)}
              variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHoverOnPage } }}
              whileHover={ICON_HOVER_VARIANT}
              whileTap={{ scale: 0.97 }}
              transition={MotionSpring.default}
              aria-label={DEVICE_SIZE_TOOLTIP}
              aria-haspopup="menu"
              aria-expanded={presetMenuOpen}
              aria-describedby={deviceSizeTooltipOpen && !presetMenuOpen ? DEVICE_SIZE_TOOLTIP_ID : undefined}
              className="inline-flex items-center"
              style={{
                height: SCREENSHOT_BUTTON_SIZE,
                gap: Spacing.XXS,
                paddingLeft: Spacing.XS,
                paddingRight: Spacing.XXS,
                borderRadius: toolbarRadius,
                ...shellControl,
                ...shellControlElevation,
                color: 'var(--content-primary)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {/* The device name. When it changes the button morphs: the name area eases to the new
                  name's width while the old name fades out and the new one fades in. */}
              <motion.span
                className="relative inline-flex overflow-hidden"
                initial={false}
                animate={deviceLabelWidth === null ? undefined : { width: deviceLabelWidth }}
                transition={MotionSpring.default}
                style={{ height: MENU_SUBTITLE_LINE_HEIGHT }}
              >
                {/* Invisible copy, measured to know how wide the current name wants to be. */}
                <span ref={deviceLabelMeasureRef} aria-hidden style={{ ...deviceLabelStyle, position: 'absolute', visibility: 'hidden' }}>
                  {deviceLabel}
                </span>
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.span
                    key={deviceLabel}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={framerFromDef(MotionTransitions.fade.fast)}
                    style={deviceLabelStyle}
                  >
                    {deviceLabel}
                  </motion.span>
                </AnimatePresence>
              </motion.span>
              <motion.span
                animate={{ rotate: presetMenuOpen ? 180 : 0 }}
                transition={MotionSpring.default}
                className="inline-flex items-center justify-center"
              >
                <LineIcon name="chevron-down" size="S" color="currentColor" />
              </motion.span>
            </motion.button>
            {deviceSizeTooltipOpen && !presetMenuOpen && (
              <ControlTooltip id={DEVICE_SIZE_TOOLTIP_ID}>{DEVICE_SIZE_TOOLTIP}</ControlTooltip>
            )}
            <AnimatePresence>
              {presetMenuOpen && (
                <>
                  <div
                    aria-hidden
                    onClick={() => setPresetMenuOpen(false)}
                    className="fixed inset-0 z-40"
                  />
                  <div
                    style={{
                      position: 'fixed',
                      top: presetMenuPos?.top ?? 0,
                      left: presetMenuPos?.left ?? 0,
                      transform: 'translateX(-50%)',
                      zIndex: 50,
                    }}
                  >
                  <motion.div
                    role="menu"
                    aria-label="Device size"
                    initial={{ opacity: 0, scale: 0.95, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -4, transition: framerFromDef(MotionTransitions.scaleOut.fast) }}
                    transition={framerFromDef(MotionTransitions.scaleIn.normal)}
                    style={{
                      transformOrigin: 'top center',
                      borderRadius: Radii.CONTAINER,
                      backgroundColor: 'var(--bg-primary)',
                      // Same edge and shadow as the toolbar buttons (shellTheme), so menus and buttons match.
                      ...shellControlElevation,
                      padding: Spacing.XXXS, // same inset as the ⋯ and screenshot menus
                    }}
                  >
                    {(() => {
                      const GROUP_ORDER = ['iPhone', 'iPhone Duo', 'Android'];
                      const orderedKeys = Object.keys(FRAME_PRESETS) as FramePreset[];
                      const groupFor = (k: FramePreset) => FRAME_PRESETS[k].group ?? FRAME_PRESETS[k].platform;
                      const groups: string[] = [];
                      for (const k of orderedKeys) {
                        const g = groupFor(k);
                        if (!groups.includes(g)) groups.push(g);
                      }
                      const rank = (g: string) => { const i = GROUP_ORDER.indexOf(g); return i === -1 ? GROUP_ORDER.length : i; };
                      groups.sort((a, b) => rank(a) - rank(b));


                      // The device outlines (`DeviceIcon`) are as tall as the icons in the ⋯ menu and sit
                      // in a slot as wide as them, so the icons and the names after them line up within
                      // this menu and with the other menus.
                      const ICON_HEIGHT = MENU_ICON_SIZE;

                      // One list, every device under the other: "iPhone (Small)", "iPhone Duo",
                      // "Android (Pixel 8)". The Duo's poses are switched from the panel under the
                      // phone, so it has a single entry that opens it closed.
                      const rows = groups.flatMap((group) => {
                        const keys = group === 'iPhone Duo'
                          ? (['duo-outer'] as FramePreset[])
                          : orderedKeys.filter((k) => groupFor(k) === group);
                        return keys.map((key) => ({ key, group }));
                      });

                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 240 }}>
                          {rows.map(({ key, group }) => {
                            const p = FRAME_PRESETS[key];
                            const selected = key === preset || (isDuoPreset(key) && isDuo);
                            const hovered = hoveredPreset === key;
                            const name = isDuoPreset(key) ? 'iPhone Duo' : `${group} (${p.label})`;
                            return (
                              <motion.button
                                key={key}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  // Re-picking the Duo keeps its current pose.
                                  if (!(isDuoPreset(key) && isDuo)) {
                                    setPreset(key);
                                    if (isDuoPreset(key)) frame?.setHingeAngle(0);
                                  }
                                  setPresetMenuOpen(false);
                                }}
                                whileTap={{ scale: 0.97 }}
                                transition={MotionSpring.default}
                                onMouseEnter={() => setHoveredPreset(key)}
                                onMouseLeave={() => setHoveredPreset(null)}
                                className="flex w-full items-center"
                                style={{
                                  minHeight: MENU_ROW_MIN_HEIGHT,
                                  gap: Spacing.S,
                                  padding: MENU_ROW_PADDING,
                                  border: 'none',
                                  borderRadius: Radii.INPUT,
                                  backgroundColor: (selected || hovered) ? shellControlHover : 'transparent',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  color: 'var(--content-primary)',
                                }}
                              >
                                <span
                                  aria-hidden
                                  style={{ width: MENU_ICON_SIZE, height: ICON_HEIGHT, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                >
                                  <DeviceIcon group={group} />
                                </span>
                                <span style={{
                                  fontFamily: shellFontFamily,
                                  fontSize: `${MENU_TITLE_SIZE}px`,
                                  fontWeight: selected ? fontWeights.SemiBold : fontWeights.Medium,
                                  lineHeight: `${MENU_TITLE_LINE_HEIGHT}px`,
                                  flex: 1,
                                  whiteSpace: 'nowrap',
                                }}>
                                  {name}
                                </span>
                                <span
                                  style={{
                                    // The resolution is secondary information: on most rows it's just quiet grey
                                    // text. On the highlighted (selected or hovered) row it gets a container a step
                                    // darker than the row. Padding and weight stay the same in every state, so
                                    // highlighting a row never changes the badge's width (or the menu's).
                                    backgroundColor: (selected || hovered) ? shellControlBadgeOnHover : 'transparent',
                                    color: (selected || hovered) ? 'var(--content-primary)' : 'var(--content-tertiary)',
                                    fontFamily: shellFontFamily,
                                    fontSize: `${MENU_DETAIL_SIZE}px`,
                                    fontWeight: fontWeights.Medium,
                                    // Extra room between the device name and its resolution.
                                    marginLeft: Spacing.XS,
                                    // Equal-width digits, so every row's badge is the same size and they line up.
                                    fontVariantNumeric: 'tabular-nums',
                                    borderRadius: Radii.BUTTON,
                                    padding: `${Spacing.XXXS}px ${Spacing.XXS}px`,
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                  }}
                                >
                                  {p.width}×{p.height}
                                </span>
                              </motion.button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </motion.div>
                  </div>
                </>
              )}
            </AnimatePresence>
          </div>
        )}
        <div className="relative inline-flex" style={{ order: CONTROL_ORDER.screenshot }}>
          <motion.button
            type="button"
            onClick={handleScreenshotButtonClick}
            onMouseEnter={() => setScreenshotTooltipOpen(!isCapturing)}
            onMouseLeave={() => setScreenshotTooltipOpen(false)}
            onFocus={() => setScreenshotTooltipOpen(!isCapturing)}
            onBlur={() => setScreenshotTooltipOpen(false)}
            disabled={isCapturing}
            variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHoverOnPage } }}
            whileHover={isCapturing ? undefined : ICON_HOVER_VARIANT}
            whileTap={isCapturing ? undefined : { scale: 0.97 }}
            transition={MotionSpring.default}
            aria-label="Take screenshot"
            aria-haspopup="menu"
            aria-expanded={screenshotMenuOpen}
            aria-describedby={screenshotTooltipOpen && !screenshotMenuOpen ? SCREENSHOT_TOOLTIP_ID : undefined}
            className="inline-flex items-center justify-center"
            style={{
              width: SCREENSHOT_BUTTON_SIZE,
              height: SCREENSHOT_BUTTON_SIZE,
              borderRadius: toolbarRadius,
              ...shellControl,
              ...shellControlElevation,
              color: 'var(--content-primary)',
              border: 'none',
              cursor: isCapturing ? 'not-allowed' : 'pointer',
              opacity: isCapturing ? 0.4 : 1,
            }}
          >
            <LineIcon name="screenshot" size="S" color="currentColor" />
          </motion.button>
          {screenshotTooltipOpen && !screenshotMenuOpen && (
            <ControlTooltip id={SCREENSHOT_TOOLTIP_ID}>{SCREENSHOT_TOOLTIP}</ControlTooltip>
          )}
          <AnimatePresence>
            {screenshotMenuOpen && (
              <>
                <div
                  aria-hidden
                  onClick={() => setScreenshotMenuOpen(false)}
                  className="fixed inset-0 z-40"
                />
                <motion.div
                  role="menu"
                  aria-label="Screenshot options"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95, transition: framerFromDef(MotionTransitions.scaleOut.fast) }}
                  transition={framerFromDef(MotionTransitions.scaleIn.normal)}
                  className="absolute left-1/2 z-50 overflow-hidden"
                  style={{
                    top: `calc(100% + ${Spacing.XXS}px)`,
                    transform: 'translateX(-50%)',
                    transformOrigin: 'top center',
                    width: 'max-content',
                    minWidth: Spacing.XXL * 3,
                    borderRadius: Radii.CONTAINER,
                    backgroundColor: 'var(--bg-primary)',
                    // Same edge and shadow as the toolbar buttons (shellTheme), so menus and buttons match.
                    ...shellControlElevation,
                    padding: Spacing.XXXS,
                  }}
                >
                  {SCREENSHOT_MODES.map((option) => (
                    <motion.button
                      key={option.mode}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectScreenshotMode(option.mode)}
                      variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHover } }}
              whileHover={ICON_HOVER_VARIANT}
                      whileTap={{ scale: 0.97 }}
                      transition={MotionSpring.default}
                      className="flex w-full items-center"
                      style={{
                        minHeight: MENU_ROW_MIN_HEIGHT,
                        gap: Spacing.S,
                        padding: MENU_ROW_PADDING,
                        border: 'none',
                        borderRadius: Radii.INPUT,
                        backgroundColor: 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                        color: 'var(--content-primary)',
                      }}
                    >
                      {/* The selected device's outline, in the same slot as the icons of the other
                          menus; "Entire screen" adds a downward arrow to it. */}
                      <span
                        aria-hidden
                        style={{ width: MENU_ICON_SIZE, height: MENU_ICON_SIZE, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        {/* On the Duo it's the same picture as the pose button that's on under the
                            phone (closed, half open, open), turned the way the Duo is. */}
                        {duoPose ? (
                          <DuoPoseIcon
                            pose={duoPose}
                            size={MENU_DUO_ICON_SIZE}
                            strokeWidth={MENU_DUO_ICON_STROKE}
                            turns={frame?.duoTurns ?? 0}
                            arrowDown={option.mode === 'full'}
                          />
                        ) : (
                          <DeviceIcon
                            group={FRAME_PRESETS[preset].group ?? FRAME_PRESETS[preset].platform}
                            arrowDown={option.mode === 'full'}
                          />
                        )}
                      </span>
                      <span className="flex flex-col" style={{ gap: Spacing.HAIRLINE }}>
                        {/* Same label style as the rows of the other toolbar menus. */}
                        <span style={{ ...overflowItemLabelStyle, color: 'var(--content-primary)' }}>
                          {option.label}
                        </span>
                        <span
                          style={{
                            fontFamily: shellFontFamily,
                            // The same small size as the resolution in the device menu.
                            fontSize: `${MENU_DETAIL_SIZE}px`,
                            fontWeight: fontWeights.Medium,
                            lineHeight: `${MENU_DETAIL_LINE_HEIGHT}px`,
                            color: 'var(--content-secondary)',
                          }}
                        >
                          {option.description}
                        </span>
                      </span>
                    </motion.button>
                  ))}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
        {/* Overflow menu (⋯) — the less-used controls live here so the toolbar stays focused on the
            essentials (device size, screenshot). Holds: light/dark mode (a plain
            selectable item) and the Show-safe-zone toggle. */}
        <div className="relative inline-flex" style={{ order: CONTROL_ORDER.overflow }}>
          <motion.button
            type="button"
            onClick={() => setOverflowMenuOpen((open) => !open)}
            onMouseEnter={() => setOverflowTooltipOpen(true)}
            onMouseLeave={() => setOverflowTooltipOpen(false)}
            onFocus={() => setOverflowTooltipOpen(true)}
            onBlur={() => setOverflowTooltipOpen(false)}
            variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHoverOnPage } }}
              whileHover={ICON_HOVER_VARIANT}
            whileTap={{ scale: 0.97 }}
            transition={MotionSpring.default}
            aria-label={OVERFLOW_TOOLTIP}
            aria-haspopup="menu"
            aria-expanded={overflowMenuOpen}
            aria-describedby={overflowTooltipOpen && !overflowMenuOpen ? OVERFLOW_TOOLTIP_ID : undefined}
            className="inline-flex items-center justify-center"
            style={{
              width: SCREENSHOT_BUTTON_SIZE,
              height: SCREENSHOT_BUTTON_SIZE,
              borderRadius: toolbarRadius,
              ...shellControl,
              ...shellControlElevation,
              color: 'var(--content-primary)',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <LineIcon name="more-horizontal" size="S" color="currentColor" />
          </motion.button>
          {overflowTooltipOpen && !overflowMenuOpen && (
            <ControlTooltip id={OVERFLOW_TOOLTIP_ID}>{OVERFLOW_TOOLTIP}</ControlTooltip>
          )}
          <AnimatePresence>
            {overflowMenuOpen && (
              <>
                <div aria-hidden onClick={() => setOverflowMenuOpen(false)} className="fixed inset-0 z-40" />
                <motion.div
                  role="menu"
                  aria-label="More options"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95, transition: framerFromDef(MotionTransitions.scaleOut.fast) }}
                  transition={framerFromDef(MotionTransitions.scaleIn.normal)}
                  // overflow-visible (not hidden); rows are inset by the container padding, so nothing
                  // needs clipping.
                  className="absolute left-1/2 z-50"
                  style={{
                    top: `calc(100% + ${Spacing.XXS}px)`,
                    transform: 'translateX(-50%)',
                    transformOrigin: 'top center',
                    width: 'max-content',
                    minWidth: Spacing.XXL * 4,
                    borderRadius: Radii.CONTAINER,
                    backgroundColor: 'var(--bg-primary)',
                    // Same edge and shadow as the toolbar buttons (shellTheme), so menus and buttons match.
                    ...shellControlElevation,
                    padding: Spacing.XXXS,
                  }}
                >
                  {/* Slowdown — record an interaction and replay it slowly to inspect its motion. */}
                  <motion.button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setGalleryOpen(false);
                      setOverflowMenuOpen(false);
                      setPresetMenuOpen(false);
                      setScreenshotMenuOpen(false);
                      slowdown.show();
                    }}
                    variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHover } }}
              whileHover={ICON_HOVER_VARIANT}
                    whileTap={{ scale: 0.97 }}
                    transition={MotionSpring.default}
                    className="flex w-full items-center"
                    style={{
                      minHeight: MENU_ROW_MIN_HEIGHT,
                      gap: Spacing.S,
                      padding: MENU_ROW_PADDING,
                      border: 'none',
                      borderRadius: Radii.INPUT,
                      backgroundColor: 'transparent',
                      color: 'var(--content-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <LineIcon name="keyframes" size="L" color="currentColor" />
                    <span style={overflowItemLabelStyle}>{SLOWDOWN_MENU_LABEL}</span>
                  </motion.button>

                  {/* Design System — opens the right-hand gallery panel (the phone chrome is no
                      longer interactive, so this is the way in). */}
                  <motion.button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setGalleryOpen(true);
                      setOverflowMenuOpen(false);
                    }}
                    variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHover } }}
              whileHover={ICON_HOVER_VARIANT}
                    whileTap={{ scale: 0.97 }}
                    transition={MotionSpring.default}
                    className="flex w-full items-center"
                    style={{
                      minHeight: MENU_ROW_MIN_HEIGHT,
                      gap: Spacing.S,
                      padding: MENU_ROW_PADDING,
                      border: 'none',
                      borderRadius: Radii.INPUT,
                      backgroundColor: 'transparent',
                      color: 'var(--content-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <LineIcon name="grid" size="L" color="currentColor" />
                    <span style={overflowItemLabelStyle}>{DESIGN_SYSTEM_MENU_LABEL}</span>
                  </motion.button>

                  {/* Dim screen — a toggle. On = what we treat as dark mode: it dims the area around
                      the phone (and the device frame), never the app content inside the screen. */}
                  <motion.div
                    {...toggleRowProps(toggleTheme)}
                  >
                    <LineIcon name="moon" size="L" color="currentColor" />
                    <span style={{ ...overflowItemLabelStyle, flex: 1 }}>Dim screen</span>
                    <MenuSwitch isSelected={theme === 'dark'} onPress={toggleTheme} label="Dim screen" />
                  </motion.div>

                  {/* Show safe zone — a toggle. Kept open when tapped so you can watch the do-not-build
                      overlay appear on the phone behind the (transparent) menu. */}
                  <motion.div
                    {...toggleRowProps(() => setSafeAreaOverlayOn((on) => !on))}
                  >
                    <LineIcon name="visible" size="L" color="currentColor" />
                    <span style={{ ...overflowItemLabelStyle, flex: 1 }}>{SAFE_AREA_MENU_LABEL}</span>
                    <MenuSwitch
                      isSelected={safeAreaOverlayOn}
                      onPress={() => setSafeAreaOverlayOn((on) => !on)}
                      label={SAFE_AREA_MENU_LABEL}
                    />
                  </motion.div>

                  {/* Version stamp (see versionLabel).
                      Smallest design-system text size, muted, with a hairline separator above it. */}
                  <div
                    style={{
                      marginTop: Spacing.XXXS,
                      padding: `${Spacing.XXS}px ${Spacing.S}px`,
                      borderTop: `${BorderWidth.S}px solid var(--border-default)`,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: shellFontFamily,
                        fontSize: `${typographySizeMap.S.label ?? Spacing.XS}px`,
                        lineHeight: `${typographyLineHeightMap.S.label ?? Spacing.M}px`,
                        color: 'var(--content-tertiary)',
                      }}
                    >
                      {versionLabel}
                    </span>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
      </div>

      {/* The slot: the page space the phone occupies. */}
      <div
        style={{
          position: 'relative',
          width: slotW * scale,
          height: slotH * scale,
          transition: morph('width', 'height'),
        }}
      >
        {/* The stage: unscaled device points, scaled to fit the page. */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: slotW,
            height: slotH,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
        {duoModelWanted && duoModelState !== 'missing' && (
          <div
            style={{
              position: 'absolute',
              left: canvasLeft,
              top: canvasTop,
              visibility: useModel ? undefined : 'hidden',
            }}
          >
            <React.Suspense fallback={null}>
            <DuoModel
              width={canvasSide}
              height={canvasSide}
              pixelsPerUnit={duoModelPPU}
              pixelRatio={Math.min(window.devicePixelRatio || 1, 2)}
              hinge={hinge}
              turns={duoModelTurns.current}
              stageScale={scale}
              turnAnimated={turnStyle ?? false}
              onTurnFrame={(frame) => turnFrameRef.current(frame)}
              onTurnEnd={() => setTurnStyle(null)}
              settled={pictureSharp}
              screens={duoScreens}
              onReady={(scene) => {
                duoSceneRef.current = scene;
                setDuoModelState(scene ? 'ready' : 'missing');
              }}
            />
            </React.Suspense>
          </div>
        )}
        {/* The folded phone is a picture; this passes clicks, drags and scrolls to the real screen. */}
        {hideLiveScreen && (
          <FoldTouchSurface
            scene={duoSceneRef.current}
            getScreen={() => screenBoxRef.current}
            live={foldSettled && !turning}
            onActivity={() => {
              livePhotoDueRef.current = true;
            }}
          />
        )}
        <div
          ref={deviceRef}
          style={{
            position: 'absolute',
            left: deviceLeft,
            top: deviceTop,
            // On the 3D Duo, the live screen is fitted to the model's display…
            transform: restPlacement?.transform,
            transformOrigin: 'top left',
            // …and is transparent (but still laid out, to be photographed and used) while the model folds.
            opacity: hideLiveScreen ? 0 : undefined,
            width: deviceW,
            height: deviceH,
            borderRadius: bezelRadius,
            padding: BEZEL_WIDTH,
            // The 3D Duo's body is the model; otherwise the phone is drawn here.
            backgroundColor: useModel ? 'transparent' : DEVICE_COLORS.bezel,
            // The titanium edge ring keeps the black phone visible against the dark surroundings.
            boxShadow: useModel
              ? 'none'
              : isDuo
                ? `0 0 0 2px ${DEVICE_COLORS.frameEdge}`
                : `0 0 0 2px ${DEVICE_COLORS.frameEdge}, 0 40px 80px rgba(0, 0, 0, 0.5)`,
            transition: morph('width', 'height', 'left', 'top', 'border-radius'),
          }}
        >
          {/* Screens render in light mode by default. Pin the ENTIRE screen surface to the light colour roles —
              not just the app content, but the device status bar and home indicator that overlay it —
              so "Dim screen" only affects the area around the phone (the device itself keeps its real
              hardware colours), never anything drawn on the screen itself. */}
          <div
            ref={screenBoxRef}
            className="relative h-full w-full overflow-hidden bg-primary"
            style={{ ...lightThemeVars, fontFamily: fontFamilies.body, borderRadius: screenRadius, transition: morph('border-radius') }}
          >
            <div
              ref={screenCaptureRef}
              inert={slowdownReviewing}
              data-screenshot-target="prototype-screen"
              className="absolute inset-0 overflow-hidden bg-primary"
              // Also pin the capture target itself: screenshots clone this subtree in isolation, so the
              // light colour roles (and the screen's font) must live on the captured node, not only on its ancestor above.
              style={{ ...lightThemeVars, fontFamily: fontFamilies.body }}
            >
              {children}
            </div>
            {/* Slowdown review: the recorded take is shown over the (frozen) live screen. */}
            {slowdownReviewing && slowdown.selectedTake && (
              <div className="absolute inset-0 bg-primary" style={{ zIndex: 60 }} data-slowdown-review>
                <video
                  key={slowdown.selectedTake.id}
                  ref={slowdownVideoRef}
                  src={slowdown.selectedTake.url}
                  aria-label={`Recording: ${slowdown.selectedTake.name}`}
                  muted
                  playsInline
                  preload="auto"
                  disablePictureInPicture
                  className="pointer-events-none h-full w-full"
                  style={{ objectFit: 'contain' }}
                />
              </div>
            )}
            {/* The front camera cutout. One shape for every classic phone, so switching device
                morphs it: the notch (flush with the top edge, rounded below) ⇄ the Dynamic Island
                (a floating pill) ⇄ the Pixel's punch-hole (a small circle). */}
            {cutoutShape && (
              <button
                type="button"
                {...chromeProps}
                className="absolute left-1/2 z-50 -translate-x-1/2 cursor-default"
                style={{
                  top: cutoutShape.top,
                  width: cutoutShape.width,
                  height: cutoutShape.height,
                  borderTopLeftRadius: cutoutShape.topRadius,
                  borderTopRightRadius: cutoutShape.topRadius,
                  borderBottomLeftRadius: cutoutShape.bottomRadius,
                  borderBottomRightRadius: cutoutShape.bottomRadius,
                  backgroundColor: DEVICE_COLORS.island,
                  border: 'none',
                  padding: 0,
                  transition: morph(
                    'top', 'width', 'height',
                    'border-top-left-radius', 'border-top-right-radius',
                    'border-bottom-left-radius', 'border-bottom-right-radius',
                  ),
                }}
              />
            )}
            {/* iPhone Duo inner screen: the camera sits under the display, so nothing is drawn —
                content shows over it, and every spot on the screen can be tapped, as on the device. */}
            {/* iPhone Duo outer screen: a round camera in the top-right corner. Measured in the
                Xcode iPhone Duo simulator: a 37pt circle, 29.3pt from the top and right edges. */}
            {spec.chrome === 'camera-corner' && (
              <button
                ref={duoCameraRef}
                type="button"
                {...chromeProps}
                className="absolute z-50 cursor-default"
                style={{
                  ...(spec.cameraOffset ?? { top: DUO_CAMERA_INSET, right: DUO_CAMERA_INSET }),
                  width: DUO_CAMERA_SIZE,
                  height: DUO_CAMERA_SIZE,
                  borderRadius: 999,
                  backgroundColor: DEVICE_COLORS.island,
                  border: 'none',
                  padding: 0,
                }}
              />
            )}
            {/* iPhone Duo OUTER screen status bar — time above the combined Wi-Fi/cellular/battery
                "Levels" glyph, in the right-hand chrome strip below the corner camera. Theme content
                colour so it stays legible in dark mode. */}
            {spec.chrome === 'camera-corner' && !spec.hideStatusBar && (
              <div
                aria-hidden
                className="pointer-events-none absolute z-50 flex flex-col items-center"
                // (In the rail, which is on the side the camera is on.)
                style={{ top: 80, ...(spec.safeAreaLeft ? { left: 26 } : { right: 26 }), width: 44, gap: 6, color: 'var(--content-primary)', ...duoStatusBarFade }}
              >
                <span
                  style={{
                    fontFamily: STATUS_BAR_FONT,
                    fontWeight: fontWeights.Bold,
                    fontSize: 16,
                    lineHeight: '20px',
                    letterSpacing: 0.5,
                  }}
                >
                  9:41
                </span>
                <DuoLevelsGlyph />
              </div>
            )}
            {/* iPhone Duo INNER screen, LANDSCAPE — the status bar sits at the top of the 84pt rail
                down the right edge (same layout as the outer screen: time above the "Levels" glyph),
                centred in the rail. Theme content colour for dark mode. */}
            {spec.chrome === 'under-display' && spec.orientation === 'landscape' && (
              <div
                aria-hidden
                className="pointer-events-none absolute z-50 flex flex-col items-center"
                style={{
                  top: 28,
                  right: ((spec.safeAreaRight ?? 0) - 44) / 2,
                  width: 44,
                  gap: 6,
                  color: 'var(--content-primary)',
                  ...duoStatusBarFade,
                }}
              >
                <span
                  style={{
                    fontFamily: STATUS_BAR_FONT,
                    fontWeight: fontWeights.Bold,
                    fontSize: 16,
                    lineHeight: '20px',
                    letterSpacing: 0.5,
                  }}
                >
                  9:41
                </span>
                <DuoLevelsGlyph />
              </div>
            )}
            {/* iPhone Duo INNER screen, PORTRAIT — the one pose with normal horizontal bars: the time
                and the Wi-Fi/cellular/battery "Levels" glyph sit in the TOP safe area, anchored to the
                top-right corner. The bar is as tall as the top safe area and vertically centres its
                contents, so app content (pushed down by safeAreaTop) sits below it. */}
            {spec.chrome === 'under-display' && spec.orientation === 'portrait' && (
              <div
                aria-hidden
                className="pointer-events-none absolute left-0 right-0 top-0 z-50 flex items-center justify-end"
                style={{ height: spec.safeAreaTop, paddingRight: 26, gap: 10, color: 'var(--content-primary)', ...duoStatusBarFade }}
              >
                <span
                  style={{
                    fontFamily: STATUS_BAR_FONT,
                    fontWeight: fontWeights.Bold,
                    fontSize: 16,
                    lineHeight: '20px',
                    letterSpacing: 0.5,
                  }}
                >
                  9:41
                </span>
                <DuoLevelsGlyph />
              </div>
            )}
            {/* Classic iPhone system status bar (notch + Dynamic Island presets): time on the left,
                cellular/Wi-Fi/battery on the right, flanking the chrome. Always present in the top
                safe area so app content (pushed down by safeAreaTop) sits below it. Time + icons
                taken from the Figma spec; theme content colour for dark-mode support. */}
            {classicStatusBar && (
              <div
                aria-hidden
                className="pointer-events-none absolute left-0 right-0 top-0 z-40 flex items-center justify-between"
                style={{
                  // Height = 2× the chrome's vertical centre so `items-center` vertically centres the
                  // time and icons ON the notch / Dynamic Island. Right padding clears the chrome.
                  height: classicStatusBar.centerY * 2,
                  paddingLeft: classicStatusBar.leftPad,
                  paddingRight: classicStatusBar.rightPad,
                  color: 'var(--content-primary)',
                }}
              >
                <span
                  style={{
                    fontFamily: STATUS_BAR_TEXT_FONT,
                    fontWeight: fontWeights.SemiBold,
                    fontSize: classicStatusBar.fontSize,
                    lineHeight: `${classicStatusBar.lineHeight}px`,
                    letterSpacing: -0.408,
                    // On the notch, centre the time within the left ear (visually halfway).
                    width: classicStatusBar.timeEarWidth,
                    textAlign: classicStatusBar.timeEarWidth ? 'center' : undefined,
                  }}
                >
                  9:41
                </span>
                {/* Signal / Wi-Fi / battery as three separate glyphs so the gap between them is
                    controllable (`iconGap`). Each is scaled by `iconScale`. */}
                <div className="flex items-center" style={{ gap: classicStatusBar.iconGap * classicStatusBar.iconScale }}>
                  <svg
                    width={18 * classicStatusBar.iconScale}
                    height={13 * classicStatusBar.iconScale}
                    viewBox="0 0 18 13"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M10 4C10 3.44772 10.4477 3 11 3H12C12.5523 3 13 3.44772 13 4V12C13 12.5523 12.5523 13 12 13H11C10.4477 13 10 12.5523 10 12V4Z" fill="currentColor" />
                    <path d="M15 2C15 1.44772 15.4477 1 16 1H17C17.5523 1 18 1.44772 18 2V12C18 12.5523 17.5523 13 17 13H16C15.4477 13 15 12.5523 15 12V2Z" fill="currentColor" />
                    <path d="M5 7.5C5 6.94772 5.44772 6.5 6 6.5H7C7.55228 6.5 8 6.94772 8 7.5V12C8 12.5523 7.55228 13 7 13H6C5.44772 13 5 12.5523 5 12V7.5Z" fill="currentColor" />
                    <path d="M0 10C0 9.44772 0.447715 9 1 9H2C2.55228 9 3 9.44772 3 10V12C3 12.5523 2.55228 13 2 13H1C0.447715 13 0 12.5523 0 12V10Z" fill="currentColor" />
                  </svg>
                  <svg
                    width={17 * classicStatusBar.iconScale}
                    height={13 * classicStatusBar.iconScale}
                    viewBox="26 0 17 13"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M32.1152 10.0848C33.535 8.85917 35.6144 8.8593 37.0342 10.0848C37.1056 10.1507 37.1475 10.2443 37.1494 10.3426C37.1514 10.4408 37.1136 10.5355 37.0449 10.6043L34.8213 12.8943C34.7562 12.9615 34.6678 12.9997 34.5752 12.9998C34.4825 12.9998 34.3933 12.9616 34.3281 12.8943L32.1045 10.6043C32.0359 10.5354 31.998 10.4408 32 10.3426C32.002 10.2443 32.0438 10.1506 32.1152 10.0848ZM29.1094 7.26152C32.1685 4.35693 36.9058 4.35693 39.9648 7.26152C40.0339 7.32962 40.0732 7.42331 40.0742 7.52128C40.0751 7.61915 40.0373 7.71357 39.9697 7.783L38.6846 9.1082C38.5521 9.24347 38.338 9.24678 38.2022 9.11503C37.1977 8.1866 35.8912 7.67165 34.5361 7.67168C33.1818 7.67225 31.876 8.18713 30.8721 9.11503C30.7362 9.24677 30.5221 9.24354 30.3897 9.1082L29.1045 7.783C29.0367 7.71365 28.9992 7.61921 29 7.52128C29.0009 7.42332 29.0404 7.32961 29.1094 7.26152ZM26.1074 4.44218C30.7993 -0.147426 38.2007 -0.147363 42.8926 4.44218C42.9605 4.51037 42.9994 4.60373 43 4.70097C43.0005 4.79806 42.9625 4.89184 42.8955 4.96074L41.6094 6.28593C41.4769 6.42191 41.2616 6.42362 41.127 6.28984C39.3393 4.55507 36.9666 3.5878 34.5 3.58769C32.0334 3.58781 29.6608 4.55507 27.8731 6.28984C27.7385 6.42373 27.523 6.42208 27.3906 6.28593L26.1035 4.96074C26.0366 4.89181 25.9995 4.79803 26 4.70097C26.0006 4.60373 26.0395 4.51032 26.1074 4.44218Z"
                      fill="currentColor"
                    />
                  </svg>
                  <svg
                    width={27.4 * classicStatusBar.iconScale}
                    height={13 * classicStatusBar.iconScale}
                    viewBox="50 0 27.4 13"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      opacity={0.35}
                      d="M54 0.527344H71C72.9178 0.527344 74.4727 2.08222 74.4727 4V9C74.4727 10.9178 72.9178 12.4727 71 12.4727H54C52.0822 12.4727 50.5273 10.9178 50.5273 9V4C50.5273 2.08222 52.0822 0.527344 54 0.527344Z"
                      stroke="currentColor"
                      strokeWidth={1.05509}
                    />
                    <path
                      opacity={0.4}
                      d="M76 5V9.22034C76.8491 8.86291 77.4012 8.0314 77.4012 7.11017C77.4012 6.18894 76.8491 5.35744 76 5"
                      fill="currentColor"
                    />
                    <path
                      d="M52 4C52 2.89543 52.8954 2 54 2H71C72.1046 2 73 2.89543 73 4V9C73 10.1046 72.1046 11 71 11H54C52.8954 11 52 10.1046 52 9V4Z"
                      fill="currentColor"
                    />
                  </svg>
                </div>
              </div>
            )}
            {/* Android (Pixel) system status bar. Per Google's system-bars guidance the clock (and
                notification icons) sit on the LEFT and the system icons — signal / Wi-Fi / battery —
                on the RIGHT, with 16dp edge margins. Centred vertically on the punch-hole. Roboto
                clock; the signal / Wi-Fi / battery glyphs are the real Pixel icons exported from
                Figma. Theme content colour for dark-mode support. */}
            {spec.chrome === 'punch-hole' && (
              <div
                aria-hidden
                className="pointer-events-none absolute left-0 right-0 top-0 z-40 flex items-center justify-between"
                style={{ height: 46, paddingLeft: 20, paddingRight: 20, color: 'var(--content-primary)' }}
              >
                <span
                  style={{
                    fontFamily: STATUS_BAR_ANDROID_FONT,
                    fontWeight: fontWeights.Medium,
                    fontSize: 14,
                    lineHeight: '18px',
                  }}
                >
                  9:41
                </span>
                {/* Real Pixel status-bar icons exported from Figma, order Wi-Fi →
                    Signal → Battery, cropped to their content and recoloured to the theme. */}
                <div className="flex items-center" style={{ gap: 5 }}>
                  <svg width={17.8} height={13.4} viewBox="4.38 9 45.7 34.4" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M27.4996 37.2774C29.1871 37.2774 30.5552 38.6456 30.5553 40.3331C30.5553 42.0206 29.1871 43.3888 27.4996 43.3888C25.8123 43.3885 24.4449 42.0205 24.4449 40.3331C24.445 38.6458 25.8123 37.2777 27.4996 37.2774ZM27.2232 27.3468C31.3913 27.3472 35.1333 29.1856 37.6764 32.0841C38.5667 33.0989 38.4656 34.6439 37.4508 35.5343C36.4361 36.4245 34.8919 36.3233 34.0016 35.3087C32.3467 33.4225 29.9239 32.2365 27.2223 32.2364H27.2193C25.9365 32.235 24.668 32.5077 23.4996 33.0372C22.3312 33.5667 21.2895 34.3402 20.4449 35.3058C19.5561 36.3219 18.0118 36.4251 16.9957 35.5362C15.9797 34.6474 15.8765 33.1031 16.7652 32.087C18.0693 30.5962 19.678 29.4017 21.482 28.5841C23.2853 27.7669 25.2425 27.3449 27.2223 27.3468V29.7911L27.2232 27.3468ZM27.2242 18.1808C30.3373 18.1776 33.4187 18.8061 36.2818 20.0284C39.1467 21.2515 41.7336 23.0436 43.8853 25.296C44.8177 26.2722 44.7823 27.8195 43.8062 28.752C42.8301 29.6845 41.2827 29.649 40.3502 28.6729C38.6557 26.8992 36.6189 25.4877 34.3629 24.5245C32.1068 23.5613 29.6782 23.0664 27.2252 23.0694H27.2184C24.7655 23.0664 22.3376 23.5614 20.0816 24.5245C17.8255 25.4877 15.7879 26.8991 14.0934 28.6729C13.1608 29.6489 11.6134 29.6845 10.6373 28.752C9.66124 27.8196 9.62594 26.2722 10.5582 25.296C12.7099 23.0437 15.2969 21.2515 18.1617 20.0284C21.0245 18.8062 24.1056 18.1778 27.2184 18.1808L27.2223 20.6251L27.2242 18.1808ZM27.2242 9.01376C36.1494 9.0144 44.231 12.6451 50.065 18.504C51.0173 19.4607 51.0138 21.0085 50.0572 21.961C49.1006 22.9132 47.5527 22.9097 46.6002 21.9532C41.6457 16.9778 34.7958 13.9025 27.2223 13.9024H27.2184C23.6178 13.8978 20.0522 14.6071 16.7271 15.9884C13.4019 17.3698 10.3828 19.3965 7.84531 21.9513C6.89393 22.909 5.34608 22.9143 4.38828 21.963C3.43048 21.0117 3.42533 19.4638 4.37656 18.506C7.3692 15.493 10.9295 13.1029 14.8512 11.4737C18.772 9.84487 22.9766 9.0086 27.2223 9.01376V11.4581L27.2242 9.01376Z"
                      fill="currentColor"
                    />
                  </svg>
                  <svg width={14} height={14} viewBox="9.47 9.47 36.06 36.06" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M12.2225 33.9169C13.7413 33.9169 14.9725 35.1481 14.9725 36.6669V42.7782C14.9725 44.2969 13.7413 45.5282 12.2225 45.5282C10.7038 45.5282 9.47258 44.2969 9.47252 42.7782V36.6669C9.47258 35.1481 10.7038 33.9169 12.2225 33.9169ZM32.6942 17.7225C34.213 17.7225 35.4442 18.9537 35.4442 20.4725V42.7782C35.4441 44.2969 34.2129 45.5282 32.6942 45.5282C31.1757 45.528 29.9443 44.2967 29.9442 42.7782V20.4725C29.9442 18.9539 31.1756 17.7227 32.6942 17.7225ZM42.7782 9.47252C44.2969 9.47258 45.5282 10.7038 45.5282 12.2225V42.7782C45.5281 44.2969 44.2969 45.5281 42.7782 45.5282C41.2594 45.5282 40.0282 44.2969 40.0282 42.7782V12.2225C40.0282 10.7037 41.2594 9.47252 42.7782 9.47252ZM22.3055 25.6669C23.8242 25.667 25.0555 26.8982 25.0555 28.4169V42.7772C25.0555 44.2959 23.8242 45.5271 22.3055 45.5272C20.7867 45.5272 19.5555 44.296 19.5555 42.7772V28.4169C19.5555 26.8981 20.7867 25.6669 22.3055 25.6669Z"
                      fill="currentColor"
                    />
                  </svg>
                  <svg width={17.9} height={12.5} viewBox="4.58 11.46 45.84 32.08" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M6.59697 13.472C7.88629 12.1827 9.63497 11.4583 11.4583 11.4583H38.9583C40.7817 11.4583 42.5304 12.1827 43.8197 13.472C45.109 14.7613 45.8333 16.51 45.8333 18.3333V18.7265C46.791 19.0651 47.6711 19.615 48.403 20.347C49.6923 21.6363 50.4167 23.385 50.4167 25.2083V29.7917C50.4167 31.615 49.6923 33.3637 48.403 34.653C47.6711 35.385 46.791 35.9349 45.8333 36.2735V36.6667C45.8333 38.49 45.109 40.2387 43.8197 41.528C42.5304 42.8173 40.7817 43.5417 38.9583 43.5417H11.4583C9.63497 43.5417 7.88629 42.8173 6.59697 41.528C5.30766 40.2387 4.58333 38.49 4.58333 36.6667V18.3333C4.58333 16.51 5.30766 14.7613 6.59697 13.472ZM11.4583 16.0417C10.8505 16.0417 10.2677 16.2831 9.83788 16.7129C9.40811 17.1427 9.16667 17.7255 9.16667 18.3333V36.6667C9.16667 37.2745 9.40811 37.8573 9.83788 38.2871C10.2677 38.7169 10.8505 38.9583 11.4583 38.9583H38.9583C39.5661 38.9583 40.149 38.7169 40.5788 38.2871C41.0086 37.8573 41.25 37.2745 41.25 36.6667V34.375C41.25 33.1093 42.276 32.0833 43.5417 32.0833C44.1495 32.0833 44.7324 31.8419 45.1621 31.4121C45.5919 30.9823 45.8333 30.3995 45.8333 29.7917V25.2083C45.8333 24.6005 45.5919 24.0177 45.1621 23.5879C44.7324 23.1581 44.1495 22.9167 43.5417 22.9167C42.276 22.9167 41.25 21.8907 41.25 20.625V18.3333C41.25 17.7255 41.0086 17.1427 40.5788 16.7129C40.149 16.2831 39.5661 16.0417 38.9583 16.0417H11.4583ZM16.0417 20.625C17.3073 20.625 18.3333 21.651 18.3333 22.9167V32.0833C18.3333 33.349 17.3073 34.375 16.0417 34.375C14.776 34.375 13.75 33.349 13.75 32.0833V22.9167C13.75 21.651 14.776 20.625 16.0417 20.625ZM25.2083 20.625C26.474 20.625 27.5 21.651 27.5 22.9167V32.0833C27.5 33.349 26.474 34.375 25.2083 34.375C23.9427 34.375 22.9167 33.349 22.9167 32.0833V22.9167C22.9167 21.651 23.9427 20.625 25.2083 20.625ZM34.375 20.625C35.6407 20.625 36.6667 21.651 36.6667 22.9167V32.0833C36.6667 33.349 35.6407 34.375 34.375 34.375C33.1094 34.375 32.0833 33.349 32.0833 32.0833V22.9167C32.0833 21.651 33.1094 20.625 34.375 20.625Z"
                      fill="currentColor"
                    />
                  </svg>
                </div>
              </div>
            )}
            {/* The Duo's folding region is only drawn by the "Show safe zone" overlay below — the
                screen itself stays clean, as on the real device. */}

            <div
              aria-hidden
              className="pointer-events-none absolute left-1/2 z-50 -translate-x-1/2"
              style={{
                bottom: 8,
                width: spec.platform === 'Android' ? 108 : 134,
                height: spec.platform === 'Android' ? 4 : 5,
                borderRadius: 999,
                backgroundColor: 'var(--content-primary)',
                opacity: 0.9,
              }}
            />

            {/* Safe-zone overlay: red = safe-area margins (content must not go here), green = the
                buildable area a designer/AI should build within. Toggled by "Show safe zone" in the
                ⋯ overflow menu. */}
            {/* Fades in gently, and out a little quicker so switching it off feels responsive. */}
            {/* Always mounted (see below); only its colours fade. */}
              <motion.div
                aria-hidden
                className="pointer-events-none absolute inset-0 z-40"
                initial={false}
                // The fade runs on a number (--safe-zone, 0 → 1) that every tint below multiplies its
                // colour's strength by. Fading colours is a plain repaint; fading the layer's opacity
                // instead made Chrome move the screen onto separate graphics layers mid-fade, which
                // made the prototype content underneath flicker.
                animate={
                  (safeAreaOverlayOn
                    ? { '--safe-zone': 1, transition: framerFromDef(MotionTransitions.fade.slow) }
                    : { '--safe-zone': 0, transition: framerFromDef(MotionTransitions.fade.normal) }) as TargetAndTransition
                }
                style={{ '--safe-zone': 0 } as React.CSSProperties}
              >
                {overlayInsets.top > 0 && (
                  <div
                    className="absolute"
                    style={{ top: 0, left: 0, right: 0, height: overlayInsets.top, backgroundColor: safeZoneTint(colors.red[400], SAFE_ZONE_MARGIN_STRENGTH) }}
                  />
                )}
                {overlayInsets.bottom > 0 && (
                  <div
                    className="absolute"
                    style={{ bottom: 0, left: 0, right: 0, height: overlayInsets.bottom, backgroundColor: safeZoneTint(colors.red[400], SAFE_ZONE_MARGIN_STRENGTH) }}
                  />
                )}
                {overlayInsets.left > 0 && (
                  <div
                    className="absolute"
                    style={{ top: overlayInsets.top, bottom: overlayInsets.bottom, left: 0, width: overlayInsets.left, backgroundColor: safeZoneTint(colors.red[400], SAFE_ZONE_MARGIN_STRENGTH) }}
                  />
                )}
                {overlayInsets.right > 0 && (
                  <div
                    className="absolute"
                    style={{ top: overlayInsets.top, bottom: overlayInsets.bottom, right: 0, width: overlayInsets.right, backgroundColor: safeZoneTint(colors.red[400], SAFE_ZONE_MARGIN_STRENGTH) }}
                  />
                )}
                {/* Green buildable area. When the Duo is part-folded it is split into two panes with
                    the fold as the gutter, and the fold band fills that gutter between the top and
                    bottom margins — nothing overlaps, so every red band is the same colour. */}
                {(() => {
                  const fold = spec.foldRegion;
                  const buildable = {
                    backgroundColor: safeZoneTint(colors.green[400], SAFE_ZONE_BUILDABLE_STRENGTH),
                  };
                  const margin = { backgroundColor: safeZoneTint(colors.red[400], SAFE_ZONE_MARGIN_STRENGTH) };
                  if (fold?.axis === 'vertical') {
                    const start = fold.center - fold.thickness / 2;
                    const end = fold.center + fold.thickness / 2;
                    const y = { top: overlayInsets.top, bottom: overlayInsets.bottom };
                    return (
                      <>
                        <div className="absolute" style={{ ...y, left: overlayInsets.left, width: start - overlayInsets.left, ...buildable }} />
                        <div className="absolute" style={{ ...y, left: start, width: fold.thickness, ...margin }} />
                        <div className="absolute" style={{ ...y, left: end, right: overlayInsets.right, ...buildable }} />
                      </>
                    );
                  }
                  if (fold?.axis === 'horizontal') {
                    const start = fold.center - fold.thickness / 2;
                    const end = fold.center + fold.thickness / 2;
                    const x = { left: overlayInsets.left, right: overlayInsets.right };
                    return (
                      <>
                        <div className="absolute" style={{ ...x, top: overlayInsets.top, height: start - overlayInsets.top, ...buildable }} />
                        <div className="absolute" style={{ ...x, top: start, height: fold.thickness, ...margin }} />
                        <div className="absolute" style={{ ...x, top: end, bottom: overlayInsets.bottom, ...buildable }} />
                      </>
                    );
                  }
                  return (
                    <div
                      className="absolute"
                      style={{ top: overlayInsets.top, bottom: overlayInsets.bottom, left: overlayInsets.left, right: overlayInsets.right, ...buildable }}
                    />
                  );
                })()}
              </motion.div>

          </div>
        </div>
        </div>
      </div>

      {/* Pinned to the bottom of the page: the iPhone Duo controls (pose, rotate, hinge angle) and,
          below them (never beside them), the Slowdown panel when it is open. The phone always
          leaves room for both rows, see chromeRoom. */}
      {(isDuo || slowdown.open) && (
        <div
          className="absolute inset-x-0 flex flex-col items-center"
          style={{ bottom: FRAME_PADDING, gap: Spacing.S, paddingLeft: FRAME_PADDING, paddingRight: FRAME_PADDING, pointerEvents: 'none' }}
        >
          {isDuo && (
            <div inert={slowdownLocked} style={{ opacity: slowdownLocked ? SLOWDOWN_LOCKED_OPACITY : 1 }}>
              <DuoControls ref={duoControlsRef} />
            </div>
          )}
          {slowdown.open && (
            <div className="flex justify-center" style={{ width: '100%', maxWidth: SLOWDOWN_PANEL_MAX_W }}>
              <SlowdownPanel slowdown={slowdown} playback={slowdownPlayback} panelRef={slowdownPanelRef} />
            </div>
          )}
        </div>
      )}

      {/* Mounted OUTSIDE the phone frame so it docks to the right edge of the whole window and is
          not affected by the phone's scale transform. */}
      <DesignSystemGallery isOpen={galleryOpen} onClose={() => setGalleryOpen(false)} />
    </div>
  );
};
