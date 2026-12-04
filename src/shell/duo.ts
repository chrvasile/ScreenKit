import type { FramePreset } from './FrameProvider';
import { MotionDuration } from '../design-system/tokens';

// iPhone Duo pose model, mirroring Xcode's Device Hub controls.
//   pose:  closed (outer screen) | half-open (inner screen, fold active) | open (inner, flat)
//   turns: how many quarter turns anticlockwise the phone has been turned (0–3).
//          0 = held as a book (outer portrait / inner landscape), 1 = a quarter turn (outer
//          landscape / inner portrait), 2 = upside-down, 3 = three quarter turns.
//          The open phone works all four ways. The shut phone, like every iPhone, will not show its
//          screen upside-down: there it keeps the sideways layout of the quarter turn before.
// Hinge angle thresholds follow Xcode's Device Hub. iOS treats the phone as flat from ~165°. From
// flat down to about 30% of the hinge's travel (54°) the phone folds in your hands, both halves
// coming towards the middle with the inner screen still showing; below that it flips over to the
// shut phone and its outer screen. Letting go of the hinge below 54° shuts the phone, and above
// ~165° lays it flat.
export type DuoPose = 'closed' | 'half-open' | 'open';

export const DUO_FLAT_FROM = 165;
export const DUO_INNER_FROM = 54;
/**
 * The flip from the folding view to the shut phone plays between DUO_INNER_FROM and this angle. It
 * uses the whole remaining travel, so closing keeps the same pace instead of snapping over.
 */
export const DUO_SHUT_BY = 0;
export const DUO_DEFAULT_HALF_OPEN_ANGLE = 120;
export const DUO_MAX_ANGLE = 180;

/**
 * The curve of a pose move (fold, unfold) and of a turn. The design system's ease-in-out is
 * front-loaded (quick start, long tail), which would rush the turn-over when opening and linger
 * on it when closing. This curve is the same both ways round.
 */
export const DUO_POSE_EASE: readonly [number, number, number, number] = [0.45, 0, 0.55, 1];
/** How long the phone takes to turn a quarter turn. */
export const DUO_TURN_MS = MotionDuration.slower;

// The layout each pose uses at each quarter turn (as measured in Xcode's iPhone Duo simulator). The
// inner screen has no visible camera, so its upside-down layouts are the same as its upright ones.
// The outer screen's camera corner moves, and upside-down it keeps the layout of one turn earlier.
const DUO_PRESETS: Record<DuoPose, readonly [FramePreset, FramePreset, FramePreset, FramePreset]> = {
  closed: ['duo-outer', 'duo-outer-landscape', 'duo-outer-landscape', 'duo-outer-landscape-flipped'],
  'half-open': [
    'duo-inner-landscape-folded',
    'duo-inner-portrait-folded',
    'duo-inner-landscape-folded',
    'duo-inner-portrait-folded',
  ],
  open: ['duo-inner-landscape', 'duo-inner-portrait', 'duo-inner-landscape', 'duo-inner-portrait'],
};

export const isDuoPreset = (preset: FramePreset): boolean => preset.startsWith('duo-');

/** Quarter turns brought into 0–3. */
export const duoTurnsOf = (turns: number): number => ((Math.round(turns) % 4) + 4) % 4;

export const duoPresetFor = (pose: DuoPose, turns: number): FramePreset =>
  DUO_PRESETS[pose][duoTurnsOf(turns)] ?? DUO_PRESETS[pose][0];

/**
 * The pose a layout belongs to. `rotated` says whether the layout is the sideways one (the one a
 * quarter turn gives); `turns` is the first number of turns that uses this layout (the phone's
 * actual turns are in the frame: useFrame().duoTurns).
 */
export const duoStateOf = (preset: FramePreset): { pose: DuoPose; rotated: boolean; turns: number } | null => {
  for (const pose of Object.keys(DUO_PRESETS) as DuoPose[]) {
    const turns = DUO_PRESETS[pose].indexOf(preset);
    if (turns >= 0) return { pose, rotated: turns % 2 === 1, turns };
  }
  return null;
};

export const duoPoseForAngle = (angle: number): DuoPose =>
  angle >= DUO_FLAT_FROM ? 'open' : angle >= DUO_INNER_FROM ? 'half-open' : 'closed';

/** The hinge angle a pose button moves the phone to. */
export const duoAngleForPose = (pose: DuoPose, current: number): number => {
  if (pose === 'closed') return 0;
  if (pose === 'open') return DUO_MAX_ANGLE;
  // Keep the current angle if it's already a half-open angle.
  return duoPoseForAngle(current) === 'half-open' ? current : DUO_DEFAULT_HALF_OPEN_ANGLE;
};
