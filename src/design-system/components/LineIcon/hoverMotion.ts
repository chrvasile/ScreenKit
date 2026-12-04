import type { TargetAndTransition } from 'framer-motion';
import { MotionDuration, MotionEasing, MotionSpring, msToSeconds } from '../../tokens';
import type { LineIconName } from './types';

/*
 * Hover animations for icons. Each entry describes how the icon's parts (its paths, in drawing order)
 * move while the control around the icon is hovered: the nearest button, link, menu item, or any
 * element marked with `data-icon-hover`. Icons with no entry stay still. They're skipped for people
 * who have "Reduce motion" turned on.
 *
 * Distances are in the icon's own 24x24 drawing units, so they scale with the icon size.
 */

/** The elements whose hover plays an icon's animation (the nearest one around the icon). */
export const ICON_HOVER_HOST = 'button, a[href], [role="menuitem"], [data-icon-hover]';

/** Name of the hover state. Shell buttons also use it for their own hover styles. */
export const ICON_HOVER_VARIANT = 'hover';

type PartMotion = (part: number, parts: number) => TargetAndTransition | undefined;

const NUDGE = 3; // drawing units
const CORNER_PINCH = 1.5;
const POP_SCALE = 1.3;
const WIDEN_SCALE = 1.4;
const SQUEEZE_SCALE = 0.75;
const STAGGER = msToSeconds(MotionDuration.fast) / 2;

const quick = { duration: msToSeconds(MotionDuration.slow), ease: MotionEasing.standard };
const lively = { duration: msToSeconds(MotionDuration.slower), ease: MotionEasing.easeInOut };

/**
 * Where every part returns to when the pointer leaves. LineIcon plays the return with the same
 * transition as the hover (minus any stagger delay), so a held pose eases back the way it went.
 */
export const ICON_REST: TargetAndTransition = { x: 0, y: 0, scale: 1, rotate: 0, transition: quick };

const whole = (target: TargetAndTransition): PartMotion => () => target;
const onlyPart = (index: number, target: TargetAndTransition): PartMotion => (part) => (part === index ? target : undefined);

// Tabler's "capture" (our "screenshot") draws its corners top-left, bottom-left, top-right,
// bottom-right, then the lens. Each corner slides in towards the middle.
// Left-to-right position of each part of Tabler's "keyframes" icon (drawing order: diamond,
// right-most outline, middle outline).
const KEYFRAMES_ORDER: readonly number[] = [0, 2, 1];
const KEYFRAME_STEP = 2; // drawing units

const CORNER_DIRECTIONS: readonly (readonly [number, number])[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export const iconHoverMotion: Partial<Record<LineIconName, PartMotion>> = {
  // Device picker: a small nudge down, hinting that a menu opens below.
  'chevron-down': whole({ y: [0, NUDGE, 0], transition: quick }),
  // Screenshot: the corners close in, like a camera focusing.
  screenshot: (part) => {
    const direction = CORNER_DIRECTIONS[part];
    if (!direction) return undefined;
    return { x: [0, direction[0] * CORNER_PINCH, 0], y: [0, direction[1] * CORNER_PINCH, 0], transition: quick };
  },
  // More options: the dots hop one after another, like a wave.
  'more-horizontal': (part) => ({ y: [0, -NUDGE, 0], transition: { ...quick, delay: part * STAGGER } }),
  // Slowdown (keyframes): the diamond and its two trailing outlines step forward one after another,
  // left to right, like frames playing in sequence. Tabler draws the diamond, then the right-most
  // outline, then the middle one.
  keyframes: (part) => {
    const order = KEYFRAMES_ORDER[part];
    if (order === undefined) return undefined;
    return { x: [0, KEYFRAME_STEP, 0], transition: { ...quick, delay: order * STAGGER } };
  },
  // Design System: the last tile pops.
  grid: onlyPart(3, { scale: [1, POP_SCALE, 1], transition: quick }),
  // Dim screen: the moon wobbles.
  moon: whole({ rotate: [0, -25, 10, 0], transition: lively }),
  // Show safe zone: the pupil widens (Tabler's eye draws the pupil first).
  visible: onlyPart(0, { scale: [1, WIDEN_SCALE, 1], transition: quick }),
  // Duo rotate: a springy quarter turn anticlockwise, like the arrow. It holds while hovered and
  // springs back the same way when the pointer leaves.
  rotate: whole({ rotate: -90, transition: MotionSpring.bouncy }),
  // Slowdown player.
  'player-play': whole({ x: [0, NUDGE * 0.8, 0], transition: quick }),
  'player-pause': whole({ scale: [1, SQUEEZE_SCALE, 1], transition: quick }),
  'player-stop': whole({ scale: [1, SQUEEZE_SCALE, 1], transition: quick }),
  // Close: shrinks a little.
  cross: whole({ scale: [1, SQUEEZE_SCALE, 1], transition: quick }),
};
