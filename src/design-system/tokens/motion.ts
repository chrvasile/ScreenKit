/**
 * Motion tokens — STARTER SET.
 *
 * Every animation in the template reads its timing from here, so changing a value changes the
 * feel everywhere. Replace or extend these with your own motion system.
 */

/** Durations in milliseconds. */
export const MotionDuration = {
  instant: 0,
  fast: 150,
  normal: 250,
  slow: 400,
  slower: 600,
} as const;

export type DurationToken = keyof typeof MotionDuration;

export type BezierTuple = readonly [number, number, number, number];

/** Cubic-bezier control points [x1, y1, x2, y2], usable in Framer Motion and CSS. */
export const MotionEasing = {
  linear: [0, 0, 1, 1],
  standard: [0.2, 0, 0, 1],
  easeIn: [0.4, 0, 1, 1],
  easeOut: [0, 0, 0.2, 1],
  easeInOut: [0.4, 0, 0.2, 1],
} as const satisfies Record<string, BezierTuple>;

export type EasingToken = keyof typeof MotionEasing;

/** iOS-like springs for Framer Motion (`transition={MotionSpring.default}`). */
export const MotionSpring = {
  default: { type: 'spring', stiffness: 400, damping: 36, mass: 1 },
  gentle: { type: 'spring', stiffness: 260, damping: 30, mass: 1 },
  bouncy: { type: 'spring', stiffness: 500, damping: 24, mass: 1 },
} as const;

export const msToSeconds = (ms: number): number => ms / 1000;

export type TransitionDef = { durationMs: number; ease: BezierTuple };

/** Convert a transition definition to a Framer Motion `transition` object. */
export const framerFromDef = (def: TransitionDef): { duration: number; ease: BezierTuple } => ({
  duration: msToSeconds(def.durationMs),
  ease: def.ease,
});

/** CSS `transition` timing string, e.g. `opacity ${cssTransition(MotionTransitions.fade.normal)}`. */
export const cssTransition = (def: TransitionDef): string =>
  `${def.durationMs}ms cubic-bezier(${def.ease.join(',')})`;

const group = (ease: BezierTuple) => ({
  fast: { durationMs: MotionDuration.fast, ease },
  normal: { durationMs: MotionDuration.normal, ease },
  slow: { durationMs: MotionDuration.slow, ease },
});

/**
 * Semantic transitions: pick the group by WHAT is happening, then a speed.
 *   scaleIn / scaleOut — popovers, menus, tooltips appearing / disappearing. Both ease OUT
 *                        (fast start, gentle settle): an ease-in exit starts slowly, delaying the
 *                        very moment the user is watching, so closing would feel sluggish.
 *   fade               — simple opacity changes
 *   move               — elements changing position on screen
 *   push               — screen pushed in from the right (navigation)
 *   modal              — sheet / modal sliding up from the bottom
 */
export const MotionTransitions = {
  scaleIn: group(MotionEasing.easeOut),
  scaleOut: group(MotionEasing.easeOut),
  fade: group(MotionEasing.standard),
  move: group(MotionEasing.easeInOut),
  push: group(MotionEasing.standard),
  modal: group(MotionEasing.standard),
} as const;

// ---------------------------------------------------------------------------------------------
// Android (Material Design 3)
//
// Everything above is the iOS feel and is used on iPhones and the iPhone Duo. The tokens below are
// the Android feel, used when the selected device is an Android phone. Values are Material Design
// 3's own motion tokens, as published in Google's material-components-android library.
// ---------------------------------------------------------------------------------------------

/** Material Design 3 durations in milliseconds (short4 / medium2 / long1). */
export const AndroidMotionDuration = {
  fast: 200,
  normal: 300,
  slow: 450,
} as const;

/** Material Design 3 easings. */
export const AndroidMotionEasing = {
  /** Things moving or changing on screen. (Material's "emphasized" curve is two curves joined
   *  together, which CSS and Framer Motion can't express; this is Material's own fallback.) */
  emphasized: [0.2, 0, 0, 1],
  /** Things ENTERING the screen: fast start, long gentle settle. */
  emphasizedDecelerate: [0.1, 0.7, 0.1, 1],
  /** Things LEAVING the screen: slow start, fast exit. */
  emphasizedAccelerate: [0.3, 0, 0.8, 0.2],
  standard: [0.2, 0, 0, 1],
} as const satisfies Record<string, BezierTuple>;

const androidGroup = (ease: BezierTuple) => ({
  fast: { durationMs: AndroidMotionDuration.fast, ease },
  normal: { durationMs: AndroidMotionDuration.normal, ease },
  slow: { durationMs: AndroidMotionDuration.slow, ease },
});

/**
 * The Android counterpart of `MotionTransitions`: same groups, same speeds, Material timing.
 *   scaleIn / scaleOut — menus, dialogs, ripples appearing / disappearing
 *   fade               — simple opacity changes
 *   move               — elements changing position on screen
 *   push               — moving forward / back between screens. Material's "shared axis": the new
 *                        screen slides in a SHORT distance (`AndroidSharedAxisDistance`) while
 *                        fading in, and the old one fades out. Use `.slow`, Material's default.
 *   modal              — bottom sheet / full-screen dialog arriving from the bottom. To dismiss,
 *                        use `AndroidMotionEasing.emphasizedAccelerate` with
 *                        `AndroidMotionDuration.fast`: leaving is quicker than arriving.
 */
export const AndroidMotionTransitions = {
  scaleIn: androidGroup(AndroidMotionEasing.emphasizedDecelerate),
  scaleOut: androidGroup(AndroidMotionEasing.emphasizedAccelerate),
  fade: androidGroup(AndroidMotionEasing.standard),
  move: androidGroup(AndroidMotionEasing.emphasized),
  push: androidGroup(AndroidMotionEasing.emphasized),
  modal: androidGroup(AndroidMotionEasing.emphasizedDecelerate),
} as const;

/** How far (points) a screen travels in an Android forward / back transition. */
export const AndroidSharedAxisDistance = 30;

/** Android touch feedback: the opacity of the ripple that spreads from the touch point. */
export const AndroidPressedOpacity = 0.1;

export type MotionPlatform = 'iOS' | 'Android';
export type TransitionGroup = keyof typeof MotionTransitions;
export type TransitionSpeed = 'fast' | 'normal' | 'slow';

/**
 * The transition set for a platform, so one piece of code feels right on every device:
 *   const platform = usePlatform();            // from src/shell
 *   transition={framerFromDef(transitionsFor(platform).modal.normal)}
 */
export const transitionsFor = (
  platform: MotionPlatform,
): Record<TransitionGroup, Record<TransitionSpeed, TransitionDef>> =>
  platform === 'Android' ? AndroidMotionTransitions : MotionTransitions;

export const motion = {
  duration: MotionDuration,
  easing: MotionEasing,
  spring: MotionSpring,
  transitions: MotionTransitions,
} as const;
