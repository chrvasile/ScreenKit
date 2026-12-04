import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AndroidMotionTransitions, AndroidPressedOpacity, Radii, Spacing, framerFromDef } from '../../tokens';
import type { RippleProps } from './types';

// Android touch feedback (Material Design 3): a soft highlight that spreads from the point you
// touch and fades when you let go. This is the Android counterpart of the iOS press-to-shrink.
//
// Put <Ripple /> INSIDE the pressable element, which must have `position: relative`:
//   <button style={{ position: 'relative' }}> Label <Ripple /> </button>
// It fills that element, follows its rounded corners, and listens to presses on it by itself.

type Wave = { id: number; x: number; y: number; radius: number };

export const Ripple: React.FC<RippleProps> = ({ color = 'currentColor', isDisabled = false }) => {
  const layerRef = useRef<HTMLSpanElement>(null);
  const nextId = useRef(0);
  const [waves, setWaves] = useState<Wave[]>([]);

  useEffect(() => {
    const host = layerRef.current?.parentElement;
    if (!host || isDisabled) return undefined;

    const start = (event: PointerEvent) => {
      const box = host.getBoundingClientRect();
      // The phone can be drawn scaled on the page; work in the element's own, unscaled points.
      const scale = host.offsetWidth > 0 ? box.width / host.offsetWidth : 1;
      const x = (event.clientX - box.left) / scale;
      const y = (event.clientY - box.top) / scale;
      // Big enough to reach the farthest corner from the touch point.
      const radius = Math.hypot(Math.max(x, host.offsetWidth - x), Math.max(y, host.offsetHeight - y));
      nextId.current += 1;
      setWaves((current) => [...current, { id: nextId.current, x, y, radius }]);
    };
    const end = () => setWaves([]);

    host.addEventListener('pointerdown', start);
    host.addEventListener('pointerup', end);
    host.addEventListener('pointerleave', end);
    host.addEventListener('pointercancel', end);
    return () => {
      host.removeEventListener('pointerdown', start);
      host.removeEventListener('pointerup', end);
      host.removeEventListener('pointerleave', end);
      host.removeEventListener('pointercancel', end);
    };
  }, [isDisabled]);

  return (
    <span
      ref={layerRef}
      aria-hidden
      style={{
        position: 'absolute',
        inset: Spacing.ZERO,
        overflow: 'hidden',
        borderRadius: 'inherit',
        pointerEvents: 'none',
      }}
    >
      <AnimatePresence>
        {waves.map((wave) => (
          <motion.span
            key={wave.id}
            initial={{ scale: 0, opacity: AndroidPressedOpacity }}
            animate={{ scale: 1, transition: framerFromDef(AndroidMotionTransitions.scaleIn.normal) }}
            exit={{ opacity: 0, transition: framerFromDef(AndroidMotionTransitions.fade.fast) }}
            style={{
              position: 'absolute',
              left: wave.x - wave.radius,
              top: wave.y - wave.radius,
              width: wave.radius * 2,
              height: wave.radius * 2,
              borderRadius: Radii.PILL,
              background: color,
            }}
          />
        ))}
      </AnimatePresence>
    </span>
  );
};

export type { RippleProps };
