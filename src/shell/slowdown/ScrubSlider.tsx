import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  cssTransition,
  MotionTransitions,
  Radii,
  Shadows,
  Spacing,
} from '../../design-system/tokens';

/*
 * Slowdown's timeline slider, modelled on the shadcn/ui Slider (built here from tokens — no Radix,
 * no shadcn): a thin rounded track, a filled range up to the thumb, and a round thumb with a
 * border, a small shadow and a soft ring on hover / keyboard focus.
 *
 * Pointer input is handled here so the thumb lands exactly under the pointer. A real (invisible)
 * <input type="range"> sits underneath for keyboard focus and screen readers.
 */

const TRACK_HEIGHT = Spacing.XXXS + Spacing.XXXXS; // 6pt, like shadcn's h-1.5
const THUMB_SIZE = Spacing.XS; // 12pt — a touch smaller than shadcn's size-4
const RING_WIDTH = Spacing.XXXS; // 4pt, like shadcn's ring-4
const DISABLED_OPACITY = 0.5;

export function ScrubSlider({
  value,
  max,
  width,
  disabled,
  onChange,
  onScrubStart,
  ariaLabel,
  ariaValueText,
  ariaDescribedBy,
}: {
  value: number;
  max: number;
  width: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Called when the pointer goes down on the slider (e.g. to pause playback while scrubbing). */
  onScrubStart?: () => void;
  ariaLabel: string;
  ariaValueText?: string;
  ariaDescribedBy?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const safeMax = Math.max(max, 0.001);
  const fraction = Math.min(1, Math.max(0, value / safeMax));

  // The thumb's centre travels from half a thumb in from the left to half a thumb in from the right.
  const valueAt = (clientX: number) => {
    const rect = root.current?.getBoundingClientRect();
    if (!rect) return value;
    const travel = rect.width - THUMB_SIZE;
    const position = (clientX - rect.left - THUMB_SIZE / 2) / (travel || 1);
    return Math.min(1, Math.max(0, position)) * safeMax;
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    root.current?.querySelector('input')?.focus({ preventScroll: true });
    setDragging(true);
    onScrubStart?.();
    onChange(valueAt(event.clientX));
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging) onChange(valueAt(event.clientX));
  };
  const endDrag = () => setDragging(false);

  const ringOn = !disabled && (hovered || focused || dragging);
  const thumbLeft = `calc(${fraction} * (100% - ${THUMB_SIZE}px))`;

  return (
    <div
      ref={root}
      className="relative shrink-0"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width,
        height: THUMB_SIZE,
        touchAction: 'none',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? DISABLED_OPACITY : 1,
      }}
    >
      {/* Track + filled range. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0"
        style={{
          top: (THUMB_SIZE - TRACK_HEIGHT) / 2,
          height: TRACK_HEIGHT,
          borderRadius: Radii.PILL,
          backgroundColor: 'var(--bg-skeletonMid)',
          overflow: 'hidden',
        }}
      >
        <div
          className="absolute inset-y-0 left-0"
          style={{
            width: `calc(${THUMB_SIZE / 2}px + ${fraction} * (100% - ${THUMB_SIZE}px))`,
            backgroundColor: 'var(--bg-primaryInverse)',
          }}
        />
      </div>
      {/* Thumb. */}
      <div
        aria-hidden="true"
        className="absolute top-0"
        style={{
          left: thumbLeft,
          width: THUMB_SIZE,
          height: THUMB_SIZE,
          boxSizing: 'border-box',
          borderRadius: Radii.PILL,
          // Solid, the same colour as the play icon next to it.
          backgroundColor: 'var(--content-primary)',
          boxShadow: ringOn ? `${Shadows.S}, 0 0 0 ${RING_WIDTH}px var(--bg-skeletonDark)` : Shadows.S,
          transition: `box-shadow ${cssTransition(MotionTransitions.fade.fast)}`,
        }}
      />
      {/* The real control, for keyboard focus and screen readers. Pointer input is handled above. */}
      <input
        type="range"
        aria-label={ariaLabel}
        aria-valuetext={ariaValueText}
        aria-describedby={ariaDescribedBy}
        min={0}
        max={safeMax}
        step={0.001}
        value={Math.min(value, safeMax)}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        onFocus={(event) => setFocused(event.target.matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
        // Arrow keys etc. are handled by Slowdown's window shortcuts (one frame per press).
        onKeyDown={(event) => {
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) event.preventDefault();
        }}
        className="absolute inset-0"
        style={{ width: '100%', height: '100%', margin: 0, opacity: 0, pointerEvents: 'none' }}
      />
    </div>
  );
}
