import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Spacing } from '../../tokens';
import { baseIcons } from './baseIcons';
import type { BaseIconName, IconDef } from './baseIcons';
import { generatedIconNames, generatedIcons } from './generatedIcons';
import { ICON_HOVER_HOST, ICON_HOVER_VARIANT, ICON_REST, iconHoverMotion } from './hoverMotion';
import type { LineIconName, LineIconProps, LineIconSize } from './types';

const ICON_SIZES: Record<LineIconSize, number> = {
  XS: Spacing.XS,
  S: Spacing.S,
  M: Spacing.S + Spacing.XXXS,
  L: Spacing.M,
  XL: Spacing.L,
};
const ROTATION = { LEFT: -90, RIGHT: 90, FLIP: 180 } as const;
// Default line weight for every icon (Tabler's outline set, drawn on a 24x24 canvas). Change it here
// to restyle all icons at once; a single icon can still pass its own `strokeWidth`.
export const DEFAULT_ICON_STROKE = 1.25;

// Every icon name once. The imported set comes first; a built-in fallback only adds a name the
// imported set doesn't have (one with the same name is drawn by the imported set, see `resolve`).
export const allIconNames: readonly LineIconName[] = [
  ...new Set<LineIconName>([...generatedIconNames, ...(Object.keys(baseIcons) as BaseIconName[])]),
];

// An icon's drawing as a list of its parts (the children of its fragment), in drawing order.
const iconParts = (content: React.ReactNode): React.ReactNode[] =>
  React.isValidElement<{ children?: React.ReactNode }>(content) && content.type === React.Fragment
    ? React.Children.toArray(content.props.children)
    : [content];

// Generated (imported) icons win over a built-in icon with the same name.
const resolve = (name: LineIconName): IconDef =>
  (generatedIcons as Record<string, IconDef>)[name] ?? baseIcons[name as BaseIconName];

export const LineIcon: React.FC<LineIconProps> = ({
  name,
  size = 'M',
  color,
  strokeWidth = DEFAULT_ICON_STROKE,
  className = '',
  rotate,
}) => {
  const px = ICON_SIZES[size];
  const rotation = rotate ? ROTATION[rotate] : 0;
  const entry = resolve(name);
  const reduceMotion = useReducedMotion();
  // Icons with a hover animation have each part (path) wrapped so it can move on its own while the
  // control around the icon is hovered (see hoverMotion.ts). Everything else renders as drawn.
  const hoverMotion = reduceMotion ? undefined : iconHoverMotion[name];
  const svgRef = useRef<SVGSVGElement>(null);
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    const host = hoverMotion ? svgRef.current?.closest<HTMLElement>(ICON_HOVER_HOST) : null;
    if (!host) return;
    const enter = (event: PointerEvent) => { if (event.pointerType !== 'touch') setHovered(true); };
    const leave = () => setHovered(false);
    host.addEventListener('pointerenter', enter);
    host.addEventListener('pointerleave', leave);
    return () => {
      host.removeEventListener('pointerenter', enter);
      host.removeEventListener('pointerleave', leave);
    };
  }, [hoverMotion]);
  if (!entry) return null;
  const parts = hoverMotion ? iconParts(entry.content) : null;
  // Content scaled by `strokeFactor` (from its original viewBox fit) would render strokes at
  // strokeWidth * strokeFactor. Dividing here keeps every icon at the same visual thickness.
  const compensatedStroke = strokeWidth / entry.strokeFactor;
  return (
    <svg
      ref={svgRef}
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={compensatedStroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeMiterlimit={10}
      className={className}
      style={{
        color: color ?? 'var(--content-primary)',
        display: 'inline-block',
        flexShrink: 0,
        ...(rotation ? { transform: `rotate(${rotation}deg)` } : {}),
      }}
      aria-hidden
    >
      {parts && hoverMotion
        ? parts.map((part, index) => {
            const target = hoverMotion(index, parts.length);
            return target ? (
              <motion.g
                key={index}
                initial={false}
                animate={hovered ? ICON_HOVER_VARIANT : 'rest'}
                variants={{
                  [ICON_HOVER_VARIANT]: target,
                  // Return with the hover's own transition (no stagger), so it eases back the way it went.
                  rest: { ...ICON_REST, transition: { ...(target.transition ?? ICON_REST.transition), delay: 0 } },
                }}
                // Framer Motion sets each part's pivot to the centre of that part, measured on the
                // icon's 24x24 canvas, so the canvas must be the reference box (not the part's own box).
                style={{ transformBox: 'view-box' }}
              >
                {part}
              </motion.g>
            ) : (
              <React.Fragment key={index}>{part}</React.Fragment>
            );
          })
        : entry.content}
    </svg>
  );
};

export { ICON_HOVER_VARIANT } from './hoverMotion';
export type { LineIconProps, LineIconName, LineIconSize };
