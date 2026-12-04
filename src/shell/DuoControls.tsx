import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { cubicBezier, motion, useReducedMotion } from 'framer-motion';
import {
  BorderWidth,
  cssTransition,
  MotionDuration,
  MotionEasing,
  MotionTransitions,
  msToSeconds,
  Spacing,
  framerFromDef,
} from '../design-system/tokens';
import { ICON_HOVER_VARIANT, LineIcon } from '../design-system/components';
import { ControlTooltip } from './ControlTooltip';
import { DUO_POSE_DRAWINGS } from './DuoPoseIcon';
import { shellControl, shellControlElevation, shellControlHover, shellControlHoverClear, shellControlTrack, useShellRadius } from './shellTheme';
import { useFrame, useHingeAngle } from './FrameProvider';
import {
  DUO_FLAT_FROM,
  DUO_INNER_FROM,
  DUO_MAX_ANGLE,
  DUO_POSE_EASE,
  DUO_TURN_MS,
  duoAngleForPose,
  duoPoseForAngle,
  duoPresetFor,
  duoStateOf,
} from './duo';
import type { DuoPose } from './duo';

// Xcode-style iPhone Duo controls, shown under the phone whenever a Duo preset is active:
// three pose buttons (closed / half-open / open), rotate and a hinge slider that runs
// all the way from shut (0°) to flat (180°). Like Xcode, the phone moves to each pose rather than
// jumping, and letting go of the hinge near either end finishes the motion for you. Icons are drawn here (not from the design system) so the shell stays independent of
// whatever design system is plugged in.

// Icon buttons are the same size as the round controls above the phone.
const BUTTON_SIZE = Spacing.L;
const ICON_SIZE = Spacing.M;
// The bar is a rounded rectangle (not a pill), with rounded-square buttons nested inside it.
// Corner radii come from the shared toolbar setting (shellTheme: useShellRadius). Anything inset
// inside another shape takes that shape's radius minus the inset (see insetRadius), so the curves stay
// parallel: the buttons inside the bar, and the hinge slider's thumb inside its track.
const insetRadius = (radius: number, inset: number) => Math.max(0, radius - inset);
// The hinge panel: a tab that slides up out of the bar while a pose button is hovered. It spans
// exactly the three pose buttons (never the rotate button): flush with the bar's right edge, with
// a small inward curve on its left blending it into the top of the bar.
const BAR_PAD = Spacing.XXXS;
const BAR_GAP = Spacing.XXXS;
const POSE_COUNT = 3;
// The pose buttons plus the bar's padding either side of them.
const HINGE_PANEL_WIDTH = BUTTON_SIZE * POSE_COUNT + BAR_GAP * (POSE_COUNT - 1) + BAR_PAD * 2;
const HINGE_TRACK_HEIGHT = Spacing.M;
const HINGE_THUMB_INSET = Spacing.XXXXS;
// How much less rounded the hinge slider is than the toolbar.
const HINGE_TRACK_RADIUS_STEP = Spacing.XXXXS;
const HINGE_THUMB_WIDTH = Spacing.M - Spacing.XXXS;
const HINGE_PANEL_PAD = Spacing.XXS;
const HINGE_PANEL_PAD_BOTTOM = Spacing.XXXS;
const HINGE_TRACK_WIDTH = HINGE_PANEL_WIDTH - HINGE_PANEL_PAD * 2;
const HINGE_PANEL_HEIGHT = HINGE_TRACK_HEIGHT + HINGE_PANEL_PAD + HINGE_PANEL_PAD_BOTTOM;
const HINGE_FILLET = Spacing.XXS;
// The panel lingers this long after the pointer leaves, so you can travel from a button up to it.
const HINGE_PANEL_LINGER_MS = MotionDuration.slow;
// How the phone trails the hinge slider, after the "iPhone Duo Animation" study
// (github.com/akashtdev/iphone-duo-animation): every moment it closes a fixed share of the gap to
// where the slider is, so it lags a fast drag and eases into place after you let go. Higher = tighter.
const HINGE_FOLLOW = 4.5; // share of the remaining gap closed per second (exponential)
// A pose button swings the hinge at an even, eased pace instead (gentle at both ends), so opening
// looks as calm as closing whichever way the phone turns over.
const POSE_MOVE_MS = MotionDuration.slower + MotionDuration.slow;
const poseEase = cubicBezier(...DUO_POSE_EASE);
const FOLLOW_MAX_CATCH_UP = 0.25; // seconds of motion made up after a pause, at most
const FOLLOW_FALLBACK_INTERVAL = 100; // ms before a step runs anyway if no animation frame arrives
const FOLLOW_REST_ANGLE = 0.25; // degrees from the goal that counts as arrived
// The longest the hinge waits for the phone's pictures of the screen before moving anyway (so it
// can never get stuck, in a hidden tab for instance, where pictures can't be finished).
const FOLD_PREPARE_MAX_MS = MotionDuration.slower * 2.5;
/** Resolves when the task does, or after `ms`, whichever comes first. */
const settledWithin = (task: Promise<unknown>, ms: number) =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    const done = () => {
      window.clearTimeout(timer);
      resolve();
    };
    task.then(done, done);
  });

// Hovering a pose button gives its icon a small pop (grows a touch and settles). The button tells its
// icon it's hovered through this; the chosen pose stays still.
const PoseHoverContext = createContext(false);
const POSE_POP_SCALE = 1.06;
const POSE_POP = { duration: msToSeconds(MotionDuration.slow), ease: MotionEasing.standard };

// The icon turns with the phone: `turns` is how many quarter turns anticlockwise the Duo has been
// turned (0–3). The angle keeps counting past a full turn, so going from the fourth position back
// to the first still turns the short way round, in the same direction the phone went.
const Icon: React.FC<{ children: React.ReactNode; turns: number }> = ({ children, turns }) => {
  const hovered = useContext(PoseHoverContext);
  const reduceMotion = useReducedMotion();
  const turn = useRef({ turns, angle: -90 * turns });
  if (turn.current.turns !== turns) {
    const step = (((turns - turn.current.turns) % 4) + 4) % 4;
    // 1 = a quarter anticlockwise, 3 = a quarter clockwise, 2 = half a turn (anticlockwise).
    turn.current = { turns, angle: turn.current.angle - 90 * (step === 3 ? -1 : step) };
  }
  return (
  <svg
    width={ICON_SIZE}
    height={ICON_SIZE}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    style={{ transform: `rotate(${turn.current.angle}deg)`, transition: `transform ${cssTransition(MotionTransitions.move.normal)}` }}
  >
    <motion.g
      initial={false}
      animate={hovered && !reduceMotion ? { scale: [1, POSE_POP_SCALE, 1], transition: POSE_POP } : { scale: 1, transition: POSE_POP }}
      // Framer Motion pivots on the drawing's centre, measured on the 24x24 canvas.
      style={{ transformBox: 'view-box' }}
    >
      {children}
    </motion.g>
  </svg>
  );
};

const POSES: { pose: DuoPose; label: string; icon: React.FC<{ turns?: number }> }[] = [
  { pose: 'closed', label: 'Closed', icon: DUO_POSE_DRAWINGS.closed },
  { pose: 'half-open', label: 'Half open', icon: DUO_POSE_DRAWINGS['half-open'] },
  { pose: 'open', label: 'Open', icon: DUO_POSE_DRAWINGS.open },
];

const PanelButton: React.FC<{
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Told when the pointer or keyboard focus arrives on, or leaves, the button. */
  onHint?: (hinted: boolean) => void;
  /** Extra room (points) to leave under the tooltip, e.g. for the hinge panel. */
  tooltipLift?: number;
  children: React.ReactNode;
}> = ({ label, selected = false, onPress, onHint, tooltipLift = 0, children }) => {
  // The buttons sit inside the bar, inset by its padding, so their corners are smaller by that inset
  // (8pt in a 12pt bar) — the curves stay parallel and the buttons fit the bar's shape.
  const buttonRadius = insetRadius(useShellRadius(), BAR_PAD);
  // Pointer hover only (not keyboard focus), for the icon's pop.
  const [pointerOver, setPointerOver] = useState(false);
  const [hinted, setHinted] = useState(false);
  const hint = (next: boolean) => {
    setHinted(next);
    onHint?.(next);
  };
  return (
    <span className="relative inline-flex">
      <motion.button
        type="button"
        aria-label={label}
        aria-pressed={selected}
        onClick={onPress}
        onMouseEnter={() => { hint(true); setPointerOver(true); }}
        onMouseLeave={() => { hint(false); setPointerOver(false); }}
        onFocus={() => hint(true)}
        onBlur={() => hint(false)}
        variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHover } }}
            whileHover={selected ? undefined : ICON_HOVER_VARIANT}
        whileTap={{ scale: 0.97 }}
        transition={framerFromDef(MotionTransitions.scaleIn.fast)}
        className="inline-flex items-center justify-center"
        style={{
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          borderRadius: buttonRadius,
          border: 'none',
          cursor: 'pointer',
          // The chosen pose is filled in; the rest sit straight on the bar.
          backgroundColor: selected ? 'var(--content-primary)' : shellControlHoverClear,
          color: selected ? 'var(--bg-primary)' : 'var(--content-primary)',
        }}
      >
        <PoseHoverContext.Provider value={pointerOver && !selected}>{children}</PoseHoverContext.Provider>
      </motion.button>
      {/* This bar sits at the bottom of the page, so its tooltips open above. */}
      {hinted && (
        <ControlTooltip placement="above" offset={tooltipLift}>
          {label}
        </ControlTooltip>
      )}
    </span>
  );
};

/** A timed pose-button move: where it began and when. */
type Swing = { from: number; startedAt: number };

export const DuoControls = React.forwardRef<HTMLDivElement>((_, ref) => {
  const barRadius = useShellRadius();
  // The slider is a touch less rounded than the toolbar (10pt when the toolbar is 12pt) so it reads
  // as a soft rectangle rather than a pill; its thumb, inset inside it, is smaller again (8pt).
  const trackRadius = insetRadius(barRadius, HINGE_TRACK_RADIUS_STEP);
  const frame = useFrame();
  const state = frame ? duoStateOf(frame.preset) : null;
  // The hinge trails its goal: dragging (or a pose button) only says where the hinge should go,
  // and the phone eases there (see HINGE_FOLLOW), so it lags a fast drag and settles after release.
  // `preparing` counts the times the phone has been asked to get ready to fold; while the latest
  // one is still under way the hinge waits (see glideTo).
  const spring = useRef({ position: 0, target: 0, timer: 0, frame: 0, last: 0, running: false, preparing: 0, waiting: false, swing: null as Swing | null });
  const setHingeRef = useRef(frame?.setHingeAngle);
  setHingeRef.current = frame?.setHingeAngle;
  const stopSpring = () => {
    const s = spring.current;
    cancelAnimationFrame(s.frame);
    window.clearTimeout(s.timer);
    s.running = false;
    // Anything still getting ready is called off.
    s.preparing += 1;
    s.waiting = false;
  };
  useEffect(() => stopSpring, []);
  const hingeAngle = useHingeAngle();
  // Where the slider is being held (null when it isn't being dragged).
  const [dragTarget, setDragTarget] = useState<number | null>(null);
  // The same, readable the instant the slider is let go (before the next redraw).
  const heldRef = useRef<number | null>(null);
  // The hinge panel shows while a pose button or the panel itself is hovered or focused, and for
  // as long as the hinge is being dragged.
  const [panelWanted, setPanelWanted] = useState(false);
  const lingerRef = useRef(0);
  useEffect(() => () => window.clearTimeout(lingerRef.current), []);
  const wantPanel = (wanted: boolean) => {
    window.clearTimeout(lingerRef.current);
    if (wanted) setPanelWanted(true);
    else lingerRef.current = window.setTimeout(() => setPanelWanted(false), HINGE_PANEL_LINGER_MS);
  };
  // Pointing at a pose button (or the hinge) is a sign the phone is about to fold, so its picture
  // of the screen is taken now, while nothing is moving.
  // (A moment later, so the hinge panel has slid out first.)
  const hintTimerRef = useRef(0);
  // Counts the rotations asked for, so only the latest one is carried out once its picture is ready.
  const rotateTurn = useRef(0);
  // Where the phone has been asked to turn to, until it sets off (null when nothing is pending).
  const rotateGoal = useRef<number | null>(null);
  useEffect(() => () => window.clearTimeout(hintTimerRef.current), []);
  const hintPose = (hinted: boolean) => {
    wantPanel(hinted);
    window.clearTimeout(hintTimerRef.current);
    if (hinted) hintTimerRef.current = window.setTimeout(() => void frame?.foldPreparer.current?.(), MotionDuration.fast);
  };
  // Pointing at Rotate is a sign the phone is about to be turned, and there is only one place it
  // can turn to. So both pictures the turn needs (the screen as it is, and as the next orientation
  // lays it out) are taken now; the phone can then start turning the moment the button is pressed.
  const rotateHintedRef = useRef(false);
  const duoTurns = frame?.duoTurns ?? 0;
  const pose = state?.pose;
  const warmNextTurn = (after: number) => {
    window.clearTimeout(hintTimerRef.current);
    if (!frame || !pose) return;
    const turned = duoPresetFor(pose, duoTurns + 1);
    hintTimerRef.current = window.setTimeout(() => void frame.foldPreparer.current?.(turned, true), after);
  };
  const hintRotate = (hinted: boolean) => {
    rotateHintedRef.current = hinted;
    if (hinted) warmNextTurn(MotionDuration.fast);
    else window.clearTimeout(hintTimerRef.current);
  };
  // Still pointing at Rotate after a turn: the next turn's pictures are taken once this one is over.
  useEffect(() => {
    if (rotateHintedRef.current) warmNextTurn(DUO_TURN_MS + MotionDuration.slow);
    // (Only when the phone has been turned, so it does not depend on anything else.)
  }, [duoTurns]);
  // The invisible slider (keyboard + screen readers) and the track the pointer drags along.
  const sliderRef = useRef<HTMLInputElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  if (!frame || !state) return null;
  const angle = Math.round(hingeAngle);

  const tick = () => {
    const s = spring.current;
    const now = performance.now();
    const elapsed = Math.min((now - s.last) / 1000, FOLLOW_MAX_CATCH_UP);
    s.last = now;
    let arrived: boolean;
    if (s.swing) {
      const progress = Math.min((now - s.swing.startedAt) / POSE_MOVE_MS, 1);
      s.position = s.swing.from + (s.target - s.swing.from) * poseEase(progress);
      arrived = progress >= 1;
      if (arrived) s.swing = null;
    } else {
      s.position += (s.target - s.position) * (1 - Math.exp(-HINGE_FOLLOW * elapsed));
      arrived = Math.abs(s.position - s.target) < FOLLOW_REST_ANGLE;
    }
    if (arrived) s.position = s.target;
    setHingeRef.current?.(s.position);
    if (arrived) s.running = false;
    else schedule();
  };
  // Browsers pause animation frames in a hidden tab (even one already asked for), so every step is
  // asked for both ways and runs on whichever comes first; that keeps the hinge from ever stalling.
  const schedule = () => {
    const s = spring.current;
    const step = () => {
      cancelAnimationFrame(s.frame);
      window.clearTimeout(s.timer);
      tick();
    };
    s.frame = requestAnimationFrame(step);
    s.timer = window.setTimeout(step, FOLLOW_FALLBACK_INTERVAL);
  };

  // Send the hinge to an angle (the pose follows the angle automatically).
  // `swing` makes it a timed, eased pose move; otherwise the hinge trails the target.
  const glideTo = (target: number, swing = false) => {
    const s = spring.current;
    s.target = target;
    // Pick up from wherever the hinge is now (it may have been changed from elsewhere).
    if (!s.running) s.position = hingeAngle;
    s.swing = swing ? { from: s.position, startedAt: performance.now() } : null;
    // Already moving, or about to: it simply heads for the new target.
    if (s.running || s.waiting) return;
    if (target === s.position) return;
    const start = () => {
      s.waiting = false;
      if (s.target === s.position) return;
      s.last = performance.now();
      // A timed move is timed from the moment the phone actually starts moving.
      if (s.swing) s.swing = { from: s.position, startedAt: s.last };
      s.running = true;
      schedule();
    };
    // A folding phone shows pictures of the screen on the 3D model, and taking those pictures is
    // slow enough to make the motion stutter. So they are taken first, and only then does the
    // hinge start to move: always for a pose button (it says which pose to picture), and for a
    // drag when the phone is shut or flat open (it is about to swap the live screen for pictures).
    const prepare = frame.foldPreparer.current;
    const atEnd = s.position <= 0 || s.position >= DUO_MAX_ANGLE;
    if (!prepare || (!swing && !atEnd)) {
      start();
      return;
    }
    // A pose button says where the phone is going; a drag starts by passing through half-open.
    const destination = duoPresetFor(swing ? duoPoseForAngle(target) : 'half-open', frame.duoTurns);
    s.waiting = true;
    const turn = (s.preparing += 1);
    const go = () => {
      if (spring.current.preparing === turn) start();
    };
    void settledWithin(prepare(destination), FOLD_PREPARE_MAX_MS).then(go);
  };

  const choosePose = (pose: DuoPose) => {
    heldRef.current = null;
    setDragTarget(null);
    glideTo(duoAngleForPose(pose, hingeAngle), true);
  };

  // Each press turns the phone another quarter turn anticlockwise (four orientations in all).
  const rotate = () => {
    stopSpring();
    // (Presses made while the phone is still getting ready add up.)
    const turns = (rotateGoal.current ?? frame.duoTurns) + 1;
    rotateGoal.current = turns;
    const turned = duoPresetFor(state.pose, turns);
    const prepare = frame.foldPreparer.current;
    const turn = (rotateTurn.current += 1);
    const go = () => {
      if (rotateTurn.current !== turn) return;
      rotateGoal.current = null;
      frame.setDuoTurns(turns);
    };
    // The turning phone shows pictures of the screen (as it is now, and as the new orientation lays
    // it out), so they are taken first; the phone and its pictures then turn together.
    if (!prepare) go();
    else void settledWithin(prepare(turned), FOLD_PREPARE_MAX_MS).then(go);
  };

  const dragTo = (next: number) => {
    heldRef.current = next;
    setDragTarget(next);
    glideTo(next);
  };

  // Letting go of a drag: a mostly-closed phone shuts, a nearly-flat one lies flat (as in Xcode);
  // anywhere else the phone glides on to where it was let go. `released` is the angle under the
  // pointer at that moment — past either end of the track counts as that end, so flicking out to the
  // left always closes the phone and out to the right always opens it flat.
  const settle = (released: number, snap = true) => {
    // Nothing to do unless the slider was actually being held (letting go can be reported twice).
    if (heldRef.current === null) return;
    heldRef.current = null;
    setDragTarget(null);
    if (snap && released < DUO_INNER_FROM) glideTo(0);
    else if (snap && released >= DUO_FLAT_FROM) glideTo(DUO_MAX_ANGLE);
    else glideTo(released);
  };

  // Mouse/touch dragging is handled here rather than by the browser's slider: when the pointer was
  // let go outside the slider, the browser's slider didn't reliably finish its move, so a quick flick
  // past an end left the phone at an out-of-date angle. Tracking the pointer ourselves, the angle is
  // always the one under the pointer, clamped to the ends of the track.
  const angleAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return hingeAngle;
    const scale = rect.width / HINGE_TRACK_WIDTH || 1;
    const along = (clientX - rect.left) / scale - HINGE_THUMB_INSET - HINGE_THUMB_WIDTH / 2;
    return Math.min(1, Math.max(0, along / thumbTravel)) * DUO_MAX_ANGLE;
  };
  const onTrackPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sliderRef.current?.focus({ preventScroll: true });
    draggingRef.current = true;
    dragTo(angleAt(event.clientX));
  };
  const onTrackPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) dragTo(angleAt(event.clientX));
  };
  const onTrackPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    settle(angleAt(event.clientX));
  };
  const onTrackPointerCancel = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    settle(heldRef.current ?? hingeAngle);
  };


  const panelOpen = panelWanted || dragTarget !== null;
  const hingeValue = dragTarget ?? hingeAngle;
  const thumbTravel = HINGE_TRACK_WIDTH - HINGE_THUMB_WIDTH - HINGE_THUMB_INSET * 2;
  const barColor = shellControl.backgroundColor;
  // An inward curve that blends the panel's side into the top of the bar.
  const fillet = (side: 'left'): React.CSSProperties => ({
    position: 'absolute',
    bottom: 0,
    [side]: -HINGE_FILLET,
    width: HINGE_FILLET,
    height: HINGE_FILLET,
    background: `radial-gradient(circle at ${side === 'left' ? '0 0' : '100% 0'}, transparent ${HINGE_FILLET}px, ${barColor} ${HINGE_FILLET}px)`,
  });

  return (
    // The edge and shadow sit on this wrapper, so they follow the bar and hinge panel as one shape.
    <div ref={ref} className="relative z-30 inline-flex" style={{ pointerEvents: 'auto', ...shellControlElevation }}>
      {/* The hinge panel. It sits behind the bar and slides up out of it. */}
      <motion.div
        aria-hidden={!panelOpen}
        initial={false}
        animate={{ y: panelOpen ? 0 : HINGE_PANEL_HEIGHT, opacity: panelOpen ? 1 : 0 }}
        transition={framerFromDef(panelOpen ? MotionTransitions.scaleIn.fast : MotionTransitions.scaleOut.fast)}
        onMouseEnter={() => wantPanel(true)}
        onMouseLeave={() => wantPanel(false)}
        onFocus={() => wantPanel(true)}
        onBlur={() => wantPanel(false)}
        style={{
          position: 'absolute',
          bottom: '100%',
          right: 0,
          width: HINGE_PANEL_WIDTH,
          height: HINGE_PANEL_HEIGHT,
          paddingTop: HINGE_PANEL_PAD,
          paddingLeft: HINGE_PANEL_PAD,
          paddingRight: HINGE_PANEL_PAD,
          paddingBottom: HINGE_PANEL_PAD_BOTTOM,
          borderTopLeftRadius: barRadius,
          borderTopRightRadius: barRadius,
          backgroundColor: barColor,
          pointerEvents: panelOpen ? 'auto' : 'none',
        }}
      >
        <span aria-hidden style={fillet('left')} />
        {/* The slider: a thick track with a thumb that shows the angle (left = shut, right = flat). */}
        <div
          ref={trackRef}
          onPointerDown={onTrackPointerDown}
          onPointerMove={onTrackPointerMove}
          onPointerUp={onTrackPointerUp}
          onPointerCancel={onTrackPointerCancel}
          style={{
            position: 'relative',
            width: HINGE_TRACK_WIDTH,
            height: HINGE_TRACK_HEIGHT,
            touchAction: 'none',
            cursor: 'pointer',
            borderRadius: trackRadius,
            backgroundColor: shellControlTrack,
          }}
        >
          <span
            aria-hidden
            className="bg-white"
            style={{
              position: 'absolute',
              top: HINGE_THUMB_INSET,
              left: HINGE_THUMB_INSET + (hingeValue / DUO_MAX_ANGLE) * thumbTravel,
              width: HINGE_THUMB_WIDTH,
              height: HINGE_TRACK_HEIGHT - HINGE_THUMB_INSET * 2,
              borderRadius: insetRadius(trackRadius, HINGE_THUMB_INSET),
            }}
          />
          {/* The real (invisible) slider handles the keyboard and screen readers; dragging is
              handled by the track above. */}
          <input
            type="range"
            aria-label="Hinge angle"
            aria-valuetext={`${angle} degrees`}
            min={0}
            max={DUO_MAX_ANGLE}
            step={0.5}
            value={hingeValue}
            tabIndex={panelOpen ? 0 : -1}
            onChange={(e) => {
              // Keyboard (arrow keys etc.): move there and stay — no snapping to the ends, or
              // nudging the hinge open from shut would keep pulling it back closed.
              const next = Number(e.target.value);
              dragTo(next);
              settle(next, false);
            }}
            ref={sliderRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              margin: 0,
              opacity: 0,
              pointerEvents: 'none',
            }}
          />
        </div>
      </motion.div>

      <motion.div
        role="toolbar"
        aria-label="iPhone Duo controls"
        className="relative inline-flex items-center"
        initial={false}
        // The panel's right side runs straight down into the bar, so that corner squares off with it.
        animate={{ borderTopRightRadius: panelOpen ? 0 : barRadius }}
        transition={framerFromDef(panelOpen ? MotionTransitions.scaleIn.fast : MotionTransitions.scaleOut.fast)}
        style={{
          gap: BAR_GAP,
          padding: BAR_PAD,
          borderTopLeftRadius: barRadius,
          borderBottomLeftRadius: barRadius,
          borderBottomRightRadius: barRadius,
          backgroundColor: barColor,
        }}
      >
        <PanelButton label="Rotate the Duo" onPress={rotate} onHint={hintRotate}>
          <LineIcon name="rotate" size="L" color="currentColor" />
        </PanelButton>
        <div
          aria-hidden
          style={{
            width: BorderWidth.S,
            height: ICON_SIZE,
            marginLeft: Spacing.XXXS,
            marginRight: Spacing.XXXS,
            backgroundColor: 'var(--border-default)',
          }}
        />
        {POSES.map(({ pose, label, icon: PoseIcon }) => (
          <PanelButton
            key={pose}
            label={label}
            selected={state.pose === pose}
            onPress={() => choosePose(pose)}
            onHint={hintPose}
            tooltipLift={HINGE_PANEL_HEIGHT + Spacing.XXXS}
          >
            <Icon turns={frame.duoTurns}>
              <PoseIcon turns={frame.duoTurns} />
            </Icon>
          </PanelButton>
        ))}
      </motion.div>
    </div>
  );
});

DuoControls.displayName = 'DuoControls';
