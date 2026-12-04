import React, { createContext, useCallback, useContext, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { duoPoseForAngle, duoPresetFor, duoStateOf, duoTurnsOf } from './duo';

// 'camera-corner' is the Duo outer screen's small round camera cutout in the top-right corner.
// 'under-display' is the Duo inner screen: the FaceTime camera is hidden under the display, so
// there is no visible cutout (system chrome instead lives in the safe-area strip).
export type FrameChrome = 'notch' | 'island' | 'punch-hole' | 'camera-corner' | 'under-display';
export type FramePlatform = 'iOS' | 'Android';
export type FramePreset =
  | 'small'
  | 'medium'
  | 'large'
  | 'android'
  | 'duo-outer'
  | 'duo-outer-landscape'
  | 'duo-outer-landscape-flipped'
  | 'duo-inner-landscape'
  | 'duo-inner-landscape-folded'
  | 'duo-inner-portrait'
  | 'duo-inner-portrait-folded';

export type FrameSpec = {
  label: string;
  platform: FramePlatform;
  width: number;
  height: number;
  chrome: FrameChrome;
  safeAreaTop: number;
  safeAreaBottom: number;
  // Optional. Absent on classic single-screen phones; used by the iPhone Duo poses below.
  orientation?: 'portrait' | 'landscape';
  // The folding (hinge) region on a partially-folded Duo pose: a safe-area band across the middle
  // of the screen that content should avoid. Absent = flat/unfolded, so there is NO such region and
  // content may span the full width. `center` and `thickness` are in points; a 'vertical' band is a
  // vertical strip centred at x=`center`.
  foldRegion?: { axis: 'vertical' | 'horizontal'; center: number; thickness: number };
  // Horizontal safe-area insets, needed for the Duo's side-mounted island. Default 0.
  safeAreaLeft?: number;
  safeAreaRight?: number;
  // Heading this preset appears under in the size-picker menu. Defaults to `platform`.
  group?: string;
  // Per-corner bezel radius in points, clockwise from top-left: [topLeft, topRight, bottomRight,
  // bottomLeft]. Absent = the default uniform radius. The Duo's outer screen is asymmetric — the
  // hinge (left) corners are nearly square while the free (right) corners are strongly rounded.
  cornerRadii?: [number, number, number, number];
  // Size and position (points) of the notch or Dynamic Island, for 'notch' / 'island' chrome.
  // `top` is the gap from the top of the screen; the cutout is always centred horizontally.
  cutout?: { top: number; width: number; height: number };
  // 'camera-corner' only: where the round outer camera sits (points from the screen edges).
  // Defaults to the top-right corner, 29.3pt in from each edge.
  cameraOffset?: { top?: number; right?: number; bottom?: number; left?: number };
  // Hide the drawn status bar (iOS hides it on the Duo's outer screen in landscape).
  hideStatusBar?: boolean;
};

// Sizes in logical points — the values the browser sees as CSS pixels.
// The three iPhones each show one generation of front-camera cutout. Every number was MEASURED in
// Xcode 27.2's simulator (iOS 27.2): size and safe areas from UIKit, cutout from the masked screen.
//   Small:  iPhone 16e        — 390×844, notch 170×34.
//   Medium: iPhone 17         — 402×874, the original Dynamic Island 126×37 (14pt from the top).
//   Large:  iPhone 18 Pro Max — 440×956, the newer, narrower Dynamic Island 95×37 (iPhone 18 Pro
//           onwards; same 14pt from the top).
// Screen corners: ~47pt on the Small phone (the default) and ~55pt on Medium / Large (cornerRadii
// is the bezel's radius, i.e. the screen's plus the 10pt bezel).
// Android: Pixel 8 (centred punch-hole camera)
//
// iPhone Duo (launched Sep 2026): a book-style foldable with an outer screen and a larger inner
// screen. The inner screen's camera sits under the display (no visible cutout).
// Every number below was MEASURED in Xcode 27.2's iPhone Duo simulator (iOS 27.2), by reading
// UIKit's safeAreaInsets and reservedRegions in each pose, and matches Apple's HIG:
//   - Sizes: 466×678 pt (outer) and 669×951 pt (inner), both @3×.
//   - The RAIL: on the outer screen and the inner screen in LANDSCAPE, the status bar and controls
//     live in an 84pt strip down the right edge (the camera's edge). The inner screen in PORTRAIT
//     uses a normal 82pt status bar across the top instead. The rail stays on the RIGHT in both
//     landscape orientations (turning the open phone upside-down moves only the hidden camera, to
//     the bottom-left), so one landscape preset covers both.
//   - Every pose has a 34pt home-indicator inset at the bottom.
//   - The fold: iOS reports a 40pt keep-clear band (the hinge line ± 20pt margins), centred on the
//     inner screen. It's only active when the device is partially folded.
export const FRAME_PRESETS: Record<FramePreset, FrameSpec> = {
  small: {
    label: 'Small', platform: 'iOS', group: 'iPhone', width: 390, height: 844, chrome: 'notch',
    safeAreaTop: 47, safeAreaBottom: 34, cutout: { top: 0, width: 170, height: 34 },
  },
  medium: {
    label: 'Medium', platform: 'iOS', group: 'iPhone', width: 402, height: 874, chrome: 'island',
    safeAreaTop: 62, safeAreaBottom: 34, cutout: { top: 14, width: 126, height: 37 },
    cornerRadii: [65, 65, 65, 65],
  },
  large: {
    label: 'Large', platform: 'iOS', group: 'iPhone', width: 440, height: 956, chrome: 'island',
    safeAreaTop: 62, safeAreaBottom: 34, cutout: { top: 14, width: 95, height: 37 },
    cornerRadii: [65, 65, 65, 65],
  },
  android: { label: 'Pixel 8', platform: 'Android', width: 412, height: 915, chrome: 'punch-hole', safeAreaTop: 44, safeAreaBottom: 24 },
    'duo-outer': {
    // Outer screen (closed).
    //   - Round camera in the top-right corner; the status bar and controls live in the 84pt rail
    //     down the RIGHT edge, so the safe-area inset is on the right.
    //   - Asymmetric bezel: left (hinge) corners ~16pt, right (free) corners ~66pt.
    //   - 34pt home-indicator inset at the bottom; no top or left inset.
    label: 'Outer', platform: 'iOS', group: 'iPhone Duo', orientation: 'portrait',
    width: 466, height: 678, chrome: 'camera-corner',
    safeAreaTop: 0, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 84,
    cornerRadii: [16, 66, 66, 16],
  },
  'duo-outer-landscape': {
    // Outer screen (closed), rotated a quarter turn anticlockwise — the same turn that takes the
    // open phone to 'duo-inner-portrait'. Measured in the simulator:
    //   - 678×466. The rail turns with the camera: it is on the LEFT, with the camera top-left.
    //   - iOS hides the status bar in this pose (the rail only holds the camera and controls).
    //   - Bezel corners rotate with the device: the hinge (square-ish) side is now at the bottom.
    label: 'Outer (rotated)', platform: 'iOS', group: 'iPhone Duo', orientation: 'landscape',
    width: 678, height: 466, chrome: 'camera-corner',
    safeAreaTop: 0, safeAreaBottom: 34, safeAreaLeft: 84, safeAreaRight: 0,
    cornerRadii: [66, 66, 16, 16],
    cameraOffset: { top: 29.3, left: 29.3 },
    hideStatusBar: true,
  },
  'duo-outer-landscape-flipped': {
    // Outer screen (closed), three quarter turns anticlockwise (the upside-down of
    // 'duo-outer-landscape'). Measured in the simulator: 678×466, the camera bottom-right and the
    // rail on the RIGHT; the hinge side is at the top. Status bar hidden, as in the other landscape
    // pose. (There is no upside-down portrait layout: turned that way the shut phone keeps showing
    // 'duo-outer-landscape', sideways, as every iPhone does. See duoOuterLag.)
    label: 'Outer (rotated, upside-down)', platform: 'iOS', group: 'iPhone Duo', orientation: 'landscape',
    width: 678, height: 466, chrome: 'camera-corner',
    safeAreaTop: 0, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 84,
    cornerRadii: [16, 16, 66, 66],
    cameraOffset: { bottom: 29.3, right: 29.3 },
    hideStatusBar: true,
  },
  'duo-inner-landscape': {
    // Inner screen (open, landscape).
    //   - Under-display camera, so no visible cutout.
    //   - Per Apple, controls "remain on the side when the device opens in landscape": the status
    //     bar sits in the same 84pt rail down the RIGHT edge as on the outer screen, so the
    //     reserved inset is on the right and there is no top inset.
    //   - Corners: the same body as the outer screen, so the same ~66pt free corners.
    label: 'Inner (landscape)', platform: 'iOS', group: 'iPhone Duo', orientation: 'landscape',
    width: 951, height: 669, chrome: 'under-display',
    safeAreaTop: 0, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 84,
    cornerRadii: [66, 66, 66, 66],
  },
  'duo-inner-landscape-folded': {
    // Inner screen, partially folded (open like a book). Identical to 'duo-inner-landscape' (rail on
    // the right) but with an extra region down the MIDDLE — the fold — that content must not cross.
    // iOS reports it as a 40pt band (hinge ± 20pt margins) centred at x = 951/2.
    // (When fully open / flat, there is no fold region — see the preset above.)
    label: 'Inner (landscape, folded)', platform: 'iOS', group: 'iPhone Duo', orientation: 'landscape',
    width: 951, height: 669, chrome: 'under-display',
    safeAreaTop: 0, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 84,
    cornerRadii: [66, 66, 66, 66],
    foldRegion: { axis: 'vertical', center: 475.5, thickness: 40 },
  },
  'duo-inner-portrait': {
    // Inner screen (open, portrait) — the same inner display as 'duo-inner-landscape' rotated 90°,
    // so it keeps EXACTLY the same aspect ratio (669×951 is 951×669 swapped, ratio ≈ 1.42).
    //   - Under-display camera, so no visible cutout.
    //   - The one pose with normal horizontal bars: an 82pt status bar across the TOP, right-aligned.
    label: 'Inner (portrait)', platform: 'iOS', group: 'iPhone Duo', orientation: 'portrait',
    width: 669, height: 951, chrome: 'under-display',
    safeAreaTop: 82, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0,
    cornerRadii: [66, 66, 66, 66],
  },
  'duo-inner-portrait-folded': {
    // Inner screen, partially folded, portrait. Identical to 'duo-inner-portrait' but with the extra
    // folding/hinge safe area — here the fold runs HORIZONTALLY across the middle (splitting the
    // display into a top pane and a bottom pane), centred at y = 951/2 = 475.5, 40pt thick. Same
    // "two separate screens" rule as the landscape folded pose, just along the other axis.
    label: 'Inner (portrait, folded)', platform: 'iOS', group: 'iPhone Duo', orientation: 'portrait',
    width: 669, height: 951, chrome: 'under-display',
    safeAreaTop: 82, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0,
    cornerRadii: [66, 66, 66, 66],
    foldRegion: { axis: 'horizontal', center: 475.5, thickness: 40 },
  },
};

export type SafeAreaInsets = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

/**
 * The iPhone Duo's hinge angle, kept outside React's normal redraw cycle. The hinge moves on every
 * animation frame; if the angle lived in the frame context, every part of the prototype that reads
 * the frame (safe areas, platform) would be redrawn 60 times a second while the phone folds.
 * Instead, only the few things that follow the angle (the 3D model, the hinge slider) listen here.
 */
export type HingeStore = {
  get: () => number;
  subscribe: (listener: () => void) => () => void;
};

/**
 * Shell-internal: gets the 3D Duo's pictures of the screen ready before the phone folds or turns:
 * the screen as it is now and, if given, as `destination` lays it out. `hint` marks a request made
 * just because a button is being pointed at; it is dropped if the phone is busy moving.
 */
export type FoldPreparer = (destination?: FramePreset, hint?: boolean) => Promise<void>;

type FrameContextValue = {
  preset: FramePreset;
  setPreset: (p: FramePreset) => void;
  // iPhone Duo: how many quarter turns anticlockwise the phone has been turned (0–3). Setting it
  // also switches the Duo to the layout for that orientation.
  duoTurns: number;
  setDuoTurns: (turns: number) => void;
  spec: FrameSpec;
  insets: SafeAreaInsets;
  // iPhone Duo hinge angle in degrees (0 = closed, 180 = flat). Only meaningful on Duo presets.
  // Read it with useHingeAngle(). Setting it also switches the Duo to the matching pose
  // (closed / half-open / open).
  hinge: HingeStore;
  setHingeAngle: (angle: number) => void;
  // Shell-internal: briefly lay the screen out for another pose (to photograph it for the 3D
  // model) without changing the pose itself. `spec` and `insets` follow it; `preset` does not.
  setRenderPreset: (preset: FramePreset | null) => void;
  // Shell-internal: the phone frame puts its fold preparer here; the Duo controls call it before
  // they start moving the hinge.
  foldPreparer: { current: FoldPreparer | null };
};

const FrameContext = createContext<FrameContextValue | null>(null);

export const FrameProvider: React.FC<{ children: React.ReactNode; initialPreset?: FramePreset }> = ({
  children,
  initialPreset = 'medium',
}) => {
  const [preset, setPresetState] = useState<FramePreset>(initialPreset);
  // The Duo's inner screen uses one layout upright and upside-down, so the layout alone doesn't say
  // how far the phone has been turned; that is kept here.
  const [duoTurns, setDuoTurnsState] = useState(() => duoStateOf(initialPreset)?.turns ?? 0);
  const duoTurnsRef = useRef(duoTurns);
  // Choosing a layout outright (the device menu, say) turns the phone to that layout's orientation.
  const setPreset = useCallback((next: FramePreset) => {
    const turns = duoStateOf(next)?.turns ?? 0;
    duoTurnsRef.current = turns;
    setDuoTurnsState(turns);
    setPresetState(next);
  }, []);
  const setDuoTurns = useCallback((turns: number) => {
    const next = duoTurnsOf(turns);
    duoTurnsRef.current = next;
    setDuoTurnsState(next);
    setPresetState((current) => {
      const state = duoStateOf(current);
      return state ? duoPresetFor(state.pose, next) : current;
    });
  }, []);
  const hingeAngleRef = useRef(0);
  const hingeListeners = useRef(new Set<() => void>());
  const hinge = useMemo<HingeStore>(
    () => ({
      get: () => hingeAngleRef.current,
      subscribe: (listener) => {
        hingeListeners.current.add(listener);
        return () => {
          hingeListeners.current.delete(listener);
        };
      },
    }),
    [],
  );
  const setHingeAngle = useCallback((angle: number) => {
    if (angle !== hingeAngleRef.current) {
      hingeAngleRef.current = angle;
      hingeListeners.current.forEach((listener) => listener());
    }
    // Only changes anything (and so only redraws the prototype) when the pose itself changes.
    setPresetState((current) =>
      duoStateOf(current) ? duoPresetFor(duoPoseForAngle(angle), duoTurnsRef.current) : current,
    );
  }, []);
  const [renderPreset, setRenderPreset] = useState<FramePreset | null>(null);
  const foldPreparer = useRef<FoldPreparer | null>(null);
  const value = useMemo<FrameContextValue>(() => {
    const spec = FRAME_PRESETS[renderPreset ?? preset];
    return {
      preset,
      setPreset,
      duoTurns,
      setDuoTurns,
      spec,
      insets: {
        top: spec.safeAreaTop,
        bottom: spec.safeAreaBottom,
        left: spec.safeAreaLeft ?? 0,
        right: spec.safeAreaRight ?? 0,
      },
      hinge,
      setHingeAngle,
      setRenderPreset,
      foldPreparer,
    };
  }, [preset, setPreset, duoTurns, setDuoTurns, renderPreset, hinge, setHingeAngle]);
  return <FrameContext.Provider value={value}>{children}</FrameContext.Provider>;
};

const DEFAULT_INSETS: SafeAreaInsets = {
  top: FRAME_PRESETS.medium.safeAreaTop,
  bottom: FRAME_PRESETS.medium.safeAreaBottom,
  left: 0,
  right: 0,
};

export const useFrame = (): FrameContextValue | null => useContext(FrameContext);

/** Which platform's conventions the selected device follows: 'iOS' for iPhones and the iPhone
 *  Duo, 'Android' for Android phones. ('iOS' when there is no phone frame around the content.) */
export const usePlatform = (): FramePlatform => useContext(FrameContext)?.spec.platform ?? 'iOS';

export const useSafeArea = (): SafeAreaInsets => {
  const ctx = useContext(FrameContext);
  return ctx ? ctx.insets : DEFAULT_INSETS;
};

const NO_HINGE: HingeStore = { get: () => 0, subscribe: () => () => undefined };

/**
 * The iPhone Duo's live hinge angle in degrees (0 = shut, 180 = flat open). It changes on every
 * frame while the phone folds, so only use it where something really follows the hinge.
 */
export const useHingeAngle = (): number => {
  const hinge = useContext(FrameContext)?.hinge ?? NO_HINGE;
  return useSyncExternalStore(hinge.subscribe, hinge.get);
};
