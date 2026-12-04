import React, { useEffect, useState } from 'react';
import {
  BorderWidth,
  MotionDuration,
  MotionTransitions,
  cssTransition,
  Spacing,
  fontWeights,
  typographyLineHeightMap,
  typographySizeMap,
} from '../design-system/tokens';
import { shellFontFamily } from './shellTheme';

// The tooltip for the shell's control bars. Place it inside a `position: relative` wrapper around
// the control; it centres itself on that wrapper. The toolbar at the top of the page opens its
// tooltips below, the iPhone Duo bar at the bottom opens them above, so neither leaves the page.

// How long the pointer rests on a control before its tooltip shows, so passing over doesn't flash it.
const TOOLTIP_DELAY_MS = 750;
// Once a tooltip has shown, moving straight to a neighbouring control shows its tooltip at once (no
// wait, no fade), as on macOS and iOS. "Straight" = within this long of the last one hiding.
const TOOLTIP_WARM_MS = MotionDuration.slow;
let tooltipsShowing = 0;
let lastTooltipHiddenAt = -Infinity;
const tooltipsWarm = () => tooltipsShowing > 0 || performance.now() - lastTooltipHiddenAt < TOOLTIP_WARM_MS;
const TOOLTIP_TEXT_SIZE = typographySizeMap.M.label ?? Spacing.XS;
const TOOLTIP_TEXT_LINE_HEIGHT = typographyLineHeightMap.M.label ?? Spacing.S;

export const ControlTooltip: React.FC<{
  id?: string;
  placement?: 'above' | 'below';
  /** Extra distance (points) from the control, e.g. to clear a panel that opens beside it. */
  offset?: number;
  children: React.ReactNode;
}> = ({ id, placement = 'below', offset = 0, children }) => {
  // Decided once, when the tooltip appears.
  const [instant] = useState(tooltipsWarm);
  const [shown, setShown] = useState(instant);
  useEffect(() => {
    if (shown) return;
    const timer = window.setTimeout(() => setShown(true), TOOLTIP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);
  useEffect(() => {
    if (!shown) return;
    tooltipsShowing += 1;
    return () => {
      tooltipsShowing -= 1;
      lastTooltipHiddenAt = performance.now();
    };
  }, [shown]);
  return (
  <div
    id={id}
    role="tooltip"
    className="absolute left-1/2 z-50 rounded-TOOLTIP bg-primaryInverse px-XS py-XXS"
    style={{
      [placement === 'below' ? 'top' : 'bottom']: `calc(100% + ${Spacing.XXS + offset}px)`,
      width: 'max-content',
      maxWidth: Spacing.XXL * 5,
      transform: 'translateX(-50%)',
      border: `${BorderWidth.S}px solid var(--border-selectedInverse)`,
      color: 'var(--content-primaryInverse)',
      pointerEvents: 'none',
      opacity: shown ? 1 : 0,
      transition: instant ? undefined : `opacity ${cssTransition(MotionTransitions.fade.fast)}`,
    }}
  >
    <span
      style={{
        display: 'block',
        fontFamily: shellFontFamily,
        fontSize: `${TOOLTIP_TEXT_SIZE}px`,
        fontWeight: fontWeights.Medium,
        lineHeight: `${TOOLTIP_TEXT_LINE_HEIGHT}px`,
        textAlign: 'left',
        whiteSpace: 'normal',
      }}
    >
      {children}
    </span>
  </div>
  );
};
