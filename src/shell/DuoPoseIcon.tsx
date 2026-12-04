import React, { useId } from 'react';
import type { DuoPose } from './duo';

// The iPhone Duo's three poses, drawn on a 24×24 canvas. Shared by the pose buttons under the phone
// and the screenshot menu, so the same pose always has the same picture. Device chrome, like the
// other hand-drawn device outlines, so it is drawn here rather than taken from the icon set.

// Where each drawing sits on the canvas, so the screenshot arrow can hang off its bottom-right corner.
type Box = { x0: number; y0: number; x1: number; y1: number };

const CANVAS = 24;

const POSE_BOX: Record<DuoPose, Box> = {
  closed: { x0: 7, y0: 3.5, x1: 17, y1: 20.5 },
  'half-open': { x0: 3, y0: 5.3, x1: 21, y1: 18.5 },
  open: { x0: 3, y0: 5.5, x1: 21, y1: 18.5 },
};

// Closed: the outer screen, shaped like the Duo itself: small corners on the hinge (left) side, big
// ones on the free (right) side, and the round camera in the top-right corner.
const Closed = () => (
  <>
    <path d="M8 3.5H14A3 3 0 0 1 17 6.5V17.5A3 3 0 0 1 14 20.5H8A1 1 0 0 1 7 19.5V4.5A1 1 0 0 1 8 3.5Z" />
    <circle cx="14.2" cy="6.3" r="0.9" fill="currentColor" stroke="none" />
  </>
);
// Half-open: the inner screen bent at the hinge, like an open book.
const HalfOpen = () => (
  <path d="M3 6.5c3-1.2 6-1.2 9 .5 3-1.7 6-1.7 9-.5v11c-3-1.2-6-1.2-9 .5-3-1.7-6-1.7-9-.5z" />
);
// Open: the inner screen flat (wide), with its home bar. The whole drawing turns with the phone
// (`turns` quarter turns anticlockwise), but on the phone the home bar always stays at the bottom,
// whichever way it's held, so it is drawn on the side that the turn brings round to the bottom.
const OPEN_HOME_BAR = ['M10.5 15.5h3', 'M6 10.5v3', 'M10.5 8.5h3', 'M18 10.5v3'] as const;
const Open: React.FC<{ turns?: number }> = ({ turns = 0 }) => (
  <>
    <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
    <path d={OPEN_HOME_BAR[((turns % 4) + 4) % 4]} />
  </>
);

export const DUO_POSE_DRAWINGS: Record<DuoPose, React.FC<{ turns?: number }>> = {
  closed: Closed,
  'half-open': HalfOpen,
  open: Open,
};

// A quarter turn anticlockwise about the canvas centre moves the box like this.
const turnBox = ({ x0, y0, x1, y1 }: Box): Box => ({ x0: y0, y0: CANVAS - x1, x1: y1, y1: CANVAS - x0 });

/**
 * A pose drawn on its own (for menus). `turns` turns the device that many quarter turns
 * anticlockwise, as the Duo is turned. `arrowDown` opens up the drawing's bottom-right corner for a downward arrow — the
 * "whole screen, top to bottom" screenshot — and the arrow always points down, however the
 * device is turned.
 */
export const DuoPoseIcon: React.FC<{
  pose: DuoPose;
  size: number;
  strokeWidth: number;
  turns?: number;
  arrowDown?: boolean;
}> = ({ pose, size, strokeWidth, turns = 0, arrowDown = false }) => {
  // React's ids contain characters a `url(#…)` reference can't use, so keep only the safe ones.
  const maskId = `duo-pose-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const Drawing = DUO_POSE_DRAWINGS[pose];
  const quarter = ((Math.round(turns) % 4) + 4) % 4;
  let box = POSE_BOX[pose];
  for (let i = 0; i < quarter; i += 1) box = turnBox(box);
  // The arrow runs down the drawing's right edge and ends just below its bottom corner.
  const ax = box.x1;
  const ay = box.y1 + 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${CANVAS} ${CANVAS}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ overflow: 'visible' }}
    >
      {arrowDown && (
        <mask id={maskId} maskUnits="userSpaceOnUse" x={-CANVAS} y={-CANVAS} width={CANVAS * 3} height={CANVAS * 3}>
          <rect x={-CANVAS} y={-CANVAS} width={CANVAS * 3} height={CANVAS * 3} fill="white" stroke="none" />
          <circle cx={ax} cy={ay - 2.5} r={5} fill="black" stroke="none" />
        </mask>
      )}
      <g mask={arrowDown ? `url(#${maskId})` : undefined}>
        <g transform={quarter ? `rotate(${-90 * quarter} ${CANVAS / 2} ${CANVAS / 2})` : undefined}>
          <Drawing turns={quarter} />
        </g>
      </g>
      {arrowDown && (
        <>
          <path d={`M${ax} ${ay - 4.5}V${ay}`} />
          <path d={`M${ax - 2.5} ${ay - 2.5}L${ax} ${ay}L${ax + 2.5} ${ay - 2.5}`} />
        </>
      )}
    </svg>
  );
};
