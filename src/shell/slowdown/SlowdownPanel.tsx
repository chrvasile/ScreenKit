import React, { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ICON_HOVER_VARIANT, LineIcon } from '../../design-system/components';
import {
  fontWeights,
  framerFromDef,
  MotionSpring,
  MotionTransitions,
  Spacing,
  typographyLineHeightMap,
  typographySizeMap,
} from '../../design-system/tokens';
import { ControlTooltip } from '../ControlTooltip';
import { shellControl, shellFontFamily, shellControlElevation, shellControlHover, shellControlHoverOnPage, useShellRadius } from '../shellTheme';
import { ScrubSlider } from './ScrubSlider';
import type { SlowdownController } from './useSlowdown';
import type { SlowdownPlaybackController } from './useSlowdownPlayback';
import { PLAYBACK_SPEEDS, SLOWDOWN_BAR_HEIGHT } from './types';

/*
 * Slowdown as a small row of toolbar-style controls whose main button morphs between states:
 *   ready      → [● Record] [✕]
 *   recording  → [■ Stop 1.2s] [✕]
 *   reviewing  → [▶ timeline  time] [¼×] [●] [✕]
 * Like the rest of the shell chrome it is built from tokens, not design-system components, so it
 * keeps working whatever design system is plugged in. Frame-by-frame stepping lives on the keyboard
 * (← → one frame, Shift for 0.1s, Space play/pause) to keep the pill small.
 */

export function formatMotionTime(seconds: number): string {
  // One decimal is plenty to read along with; the frame-by-frame keys still move in 1/60s steps.
  return `${Math.max(0, seconds).toFixed(1)}s`;
}

// Same size, shape and fill as the toolbar above the phone, so the two read as one family.
const CONTROL_SIZE = SLOWDOWN_BAR_HEIGHT;
// Corners come from the shared toolbar setting (shellTheme: useShellRadius), so every bar stays in sync.
const BLOCK: CSSProperties = {
  height: CONTROL_SIZE,
  ...shellControl,
  ...shellControlElevation,
};
const TIMELINE_WIDTH = Spacing.XXL * 3;
// Fits the longest readout ("30.0s"); the text sits right-aligned so the block's padding looks even.
const TIME_READOUT_WIDTH = Spacing.XL;
// Widest a floating notice gets before it wraps onto another line: 320pt keeps the longest
// message (recording cancelled) to two lines.
const NOTICE_WIDTH = Spacing.XXL * 5;
const SLIDER_WIDTH =TIMELINE_WIDTH - Spacing.XXS;
// [▶][slider  time] — the play button fills the block's left end, so only the right needs padding.
const PLAYER_WIDTH = CONTROL_SIZE + Spacing.XXXS + SLIDER_WIDTH + Spacing.XXS + TIME_READOUT_WIDTH + Spacing.XS;
const SPEED_LABELS: Record<(typeof PLAYBACK_SPEEDS)[number], string> = { 1: '1×', 0.5: '½×', 0.25: '¼×', 0.1: '⅒×' };
const SPRING = MotionSpring.default;
const FADE = framerFromDef(MotionTransitions.fade.fast);
const POP = framerFromDef(MotionTransitions.scaleIn.fast);
// Things that appear/disappear inside the pill pop in from slightly smaller.
const POP_FROM = 0.7;

const labelText = (color: string): CSSProperties => ({
  fontFamily: shellFontFamily,
  fontSize: `${typographySizeMap.M.label}px`,
  lineHeight: `${typographyLineHeightMap.M.label}px`,
  fontWeight: fontWeights.Medium,
  color,
  whiteSpace: 'nowrap',
});

// Transport icons come from the design system's icon set (Tabler outline).
// The record dot is the one solid icon (Tabler filled): a record button reads as a red dot, not a
// ring. It takes its colour (red, or grey while disabled) from the wrapper around it.
const RecordGlyph = () => <LineIcon name="player-record-filled" size="S" color="currentColor" />;
const StopGlyph = () => <LineIcon name="player-stop" size="S" color="currentColor" />;
const PlayGlyph = () => <LineIcon name="player-play" size="S" color="currentColor" />;
const PauseGlyph = () => <LineIcon name="player-pause" size="S" color="currentColor" />;

/**
 * Hover/keyboard-focus state for a control's tooltip — the same ControlTooltip the toolbar uses, so
 * the delay, warm hand-off between neighbours and look all match. Opens above (the bar sits at the
 * bottom of the page, like the iPhone Duo bar).
 */
function useControlTooltip() {
  const id = useId();
  const [open, setOpen] = useState(false);
  return {
    id,
    open,
    hide: () => setOpen(false),
    // Put on the relative wrapper, so disabled buttons (which swallow mouse events) still get one.
    wrapperProps: {
      onMouseEnter: () => setOpen(true),
      onMouseLeave: () => setOpen(false),
      // Keyboard focus only — not the focus Slowdown sets itself when it opens.
      onFocus: (event: React.FocusEvent) => setOpen((event.target as HTMLElement).matches(':focus-visible')),
      onBlur: () => setOpen(false),
    },
  };
}

/** A toolbar-style button. Pops in/out when it appears or disappears, and shows a tooltip on hover. */
const PillButton = React.forwardRef<HTMLButtonElement, {
  label: string;
  /** Tooltip text; defaults to the label. */
  tooltip?: string;
  onPress: () => void;
  isDisabled?: boolean;
  tone?: 'plain' | 'quiet' | 'stop';
  wide?: boolean;
  children: ReactNode;
}>(({ label, tooltip, onPress, isDisabled, tone = 'plain', wide, children }, ref) => {
  const tip = useControlTooltip();
  const radius = useShellRadius();
  const background = tone === 'stop' ? 'var(--bg-negativeMid)' : shellControl.backgroundColor;
  const color = isDisabled ? 'var(--content-disabled)'
    : tone === 'stop' ? 'var(--content-primaryInverse)'
    : 'var(--content-primary)';
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, scale: POP_FROM }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: POP_FROM }}
      transition={{ layout: SPRING, opacity: FADE, scale: POP }}
      className="relative inline-flex shrink-0"
      {...tip.wrapperProps}
    >
      <motion.button
        ref={ref}
        type="button"
        aria-label={label}
        aria-describedby={tip.open ? tip.id : undefined}
        disabled={isDisabled}
        onClick={() => { tip.hide(); onPress(); }}
        // The red Stop button keeps its colour on hover; its icon still animates.
        variants={{ [ICON_HOVER_VARIANT]: tone === 'stop' ? {} : { backgroundColor: shellControlHoverOnPage } }}
        whileHover={isDisabled ? undefined : ICON_HOVER_VARIANT}
        whileTap={isDisabled ? undefined : { scale: 0.97 }}
        transition={{ scale: SPRING, backgroundColor: FADE }}
        className="inline-flex shrink-0 items-center justify-center"
        style={{
          ...labelText(color),
          backgroundColor: background,
          ...shellControlElevation,
          height: CONTROL_SIZE,
          minWidth: CONTROL_SIZE,
          gap: Spacing.XXXS,
          padding: wide ? `0 ${Spacing.XS}px` : 0,
          borderRadius: radius,
          border: 'none',
          cursor: isDisabled ? 'default' : 'pointer',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {children}
      </motion.button>
      {tip.open && <ControlTooltip id={tip.id} placement="above">{tooltip ?? label}</ControlTooltip>}
    </motion.div>
  );
});
PillButton.displayName = 'PillButton';

export function SlowdownPanel({ slowdown, playback, panelRef }: {
  slowdown: SlowdownController;
  playback: SlowdownPlaybackController;
  panelRef: RefObject<HTMLDivElement | null>;
}) {
  const { mode, selectedTake } = slowdown;
  const firstButton = useRef<HTMLButtonElement>(null);
  const timelineTip = useControlTooltip();
  const radius = useShellRadius();
  const playTip = useControlTooltip();
  useEffect(() => { firstButton.current?.focus(); }, []);

  const busy = mode === 'requesting' || mode === 'starting' || mode === 'locating' || mode === 'capturing' || mode === 'finalizing';
  const review = mode === 'reviewing' && Boolean(selectedTake);
  const playable = review && !playback.loading && !playback.error;
  const duration = playback.duration;
  const cursor = Math.min(playback.time, duration);
  const notice = slowdown.unavailable ?? (review ? playback.error : null) ?? (!busy && !review ? slowdown.message : null);

  const recordLabel = mode === 'requesting' ? (slowdown.nativeCrop ? 'Pick “this tab”' : 'Pick this window')
    : mode === 'locating' ? 'Finding phone…'
    : mode === 'finalizing' ? 'Saving…'
    : 'Record';
  const recordHint = 'Tap to record the screen';

  const cycleSpeed = () => {
    const index = PLAYBACK_SPEEDS.findIndex((speed) => speed === playback.speed);
    playback.setSpeed(PLAYBACK_SPEEDS[(index + 1) % PLAYBACK_SPEEDS.length] ?? 1);
  };

  // Keyboard shortcuts while reviewing a take (the prototype itself is frozen then, so nothing clashes).
  useEffect(() => {
    if (!playable) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const direction = event.key === 'ArrowLeft' ? -1 : 1;
        if (event.shiftKey) playback.seek(playback.time + direction * 0.1);
        else playback.step(direction);
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        playback.seek(event.key === 'Home' ? 0 : playback.duration);
      } else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        playback.togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playable, playback]);

  return (
    <motion.div
      ref={panelRef}
      layout
      role="group"
      aria-label="Slowdown"
      transition={{ layout: SPRING }}
      className="relative inline-flex items-center"
      style={{ gap: Spacing.XXS, pointerEvents: 'auto' }}
    >
      {/* The main button morphs: Record → Stop, then gives way to the player (play + timeline). */}
      <AnimatePresence initial={false} mode="popLayout">
        {/* A new take on a share that is already running starts at once, so it shows Stop from the tap. */}
        {review ? null : mode === 'capturing' || mode === 'starting' ? (
          <PillButton key="stop" ref={firstButton} label="Stop recording" tone="stop" wide onPress={slowdown.stop}>
            <StopGlyph />
            {`Stop ${slowdown.elapsed.toFixed(1)}s`}
          </PillButton>
        ) : (
          <PillButton
            key="record"
            ref={firstButton}
            label={recordHint}
            wide
            isDisabled={busy || Boolean(slowdown.unavailable)}
            onPress={() => void slowdown.start()}
          >
            <span style={{ display: 'inline-flex', color: busy || slowdown.unavailable ? 'var(--content-disabled)' : 'var(--content-negative)' }}>
              <RecordGlyph />
            </span>
            {recordLabel}
          </PillButton>
        )}
      </AnimatePresence>

      {/* A problem, or why Slowdown can't run here, floats above the bar, centred on it, so the
          buttons below keep their place. */}
      <div
        className="pointer-events-none absolute flex justify-center"
        style={{
          bottom: `calc(100% + ${Spacing.XS}px)`,
          left: '50%',
          width: NOTICE_WIDTH,
          marginLeft: -NOTICE_WIDTH / 2,
        }}
      >
        <AnimatePresence initial={false}>
          {notice && (
            <motion.span
              key="notice"
              role="status"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ opacity: FADE }}
              className="inline-flex items-center"
              style={{
                ...BLOCK,
                borderRadius: radius,
                ...labelText('var(--content-secondary)'),
                height: 'auto',
                minHeight: CONTROL_SIZE,
                whiteSpace: 'normal',
                textAlign: 'center',
                padding: `${Spacing.XXXS}px ${Spacing.XS}px`,
              }}
            >
              {notice}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Timeline slides open once there's a take to review. */}
      <AnimatePresence initial={false}>
        {review && !notice && (
          // The player: play/pause, timeline and time in one block. The outer layer animates the width
          // and holds the tooltips (which must not be clipped); the inner block clips its contents
          // while it slides open.
          <motion.div
            key="timeline"
            className="relative shrink-0"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: PLAYER_WIDTH, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ width: SPRING, opacity: FADE }}
          >
          <div
            className="flex items-center"
            style={{ ...BLOCK, borderRadius: radius, width: '100%', overflow: 'hidden', paddingRight: Spacing.XS, boxSizing: 'border-box' }}
          >
            <span className="inline-flex shrink-0" {...playTip.wrapperProps}>
              <motion.button
                ref={firstButton}
                type="button"
                aria-label={playback.playing ? 'Pause (Space)' : 'Play (Space)'}
                aria-describedby={playTip.open ? playTip.id : undefined}
                disabled={!playable}
                onClick={() => { playTip.hide(); playback.togglePlay(); }}
                variants={{ [ICON_HOVER_VARIANT]: { backgroundColor: shellControlHover } }}
                whileHover={playable ? ICON_HOVER_VARIANT : undefined}
                whileTap={playable ? { scale: 0.97 } : undefined}
                transition={{ scale: SPRING, backgroundColor: FADE }}
                className="inline-flex items-center justify-center"
                style={{
                  width: CONTROL_SIZE,
                  height: CONTROL_SIZE,
                  borderRadius: radius,
                  ...shellControl,
                  color: playable ? 'var(--content-primary)' : 'var(--content-disabled)',
                  border: 'none',
                  cursor: playable ? 'pointer' : 'default',
                }}
              >
                {playback.playing ? <PauseGlyph /> : <PlayGlyph />}
              </motion.button>
            </span>
            <div className="flex items-center" style={{ gap: Spacing.XXS, marginLeft: Spacing.XXXS }} {...timelineTip.wrapperProps}>
            <ScrubSlider
              value={cursor}
              max={duration}
              width={SLIDER_WIDTH}
              disabled={!playable}
              onChange={playback.seek}
              onScrubStart={() => { if (playback.playing) playback.togglePlay(); }}
              ariaLabel="Timeline"
              ariaValueText={`${formatMotionTime(cursor)} of ${formatMotionTime(duration)}`}
              ariaDescribedBy={timelineTip.open ? timelineTip.id : undefined}
            />
            <span
              aria-hidden="true"
              style={{ ...labelText('var(--content-secondary)'), fontVariantNumeric: 'tabular-nums', width: TIME_READOUT_WIDTH, flexShrink: 0, textAlign: 'right' }}
            >
              {formatMotionTime(cursor)}
            </span>
            </div>
          </div>
          {/* Tooltip anchors over the play button and the timeline, outside the clipping block. */}
          <div aria-hidden={!playTip.open} className="pointer-events-none absolute inset-y-0 left-0" style={{ width: CONTROL_SIZE }}>
            {playTip.open && (
              <ControlTooltip id={playTip.id} placement="above">{playback.playing ? 'Pause (Space)' : 'Play (Space)'}</ControlTooltip>
            )}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0" style={{ left: CONTROL_SIZE }}>
            {timelineTip.open && (
              <ControlTooltip id={timelineTip.id} placement="above">Drag to scrub · ← → one frame</ControlTooltip>
            )}
          </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false} mode="popLayout">
        {review && !playback.error && (
          <PillButton key="speed" label={`Playback speed ${playback.speed}× (click to change)`} tooltip="Playback speed" wide onPress={cycleSpeed}>
            {SPEED_LABELS[playback.speed as keyof typeof SPEED_LABELS] ?? `${playback.speed}×`}
          </PillButton>
        )}
        {/* Record again straight from review — the new take replaces this one and reuses the share. */}
        {review && (
          <PillButton key="record-again" label="Record a new take (replaces this one)" tooltip="Record a new take" onPress={() => void slowdown.start()}>
            <span style={{ display: 'inline-flex', color: 'var(--content-negative)' }}><RecordGlyph /></span>
          </PillButton>
        )}
        <PillButton key="close" label="Close Slowdown" tone="quiet" onPress={slowdown.close}>
          <LineIcon name="cross" size="S" color="currentColor" />
        </PillButton>
      </AnimatePresence>
    </motion.div>
  );
}
