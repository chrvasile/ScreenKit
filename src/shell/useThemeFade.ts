import { useEffect } from 'react';
import { colorRoles } from '../design-system/tokens';
import { cssTransition, MotionTransitions } from '../design-system/tokens';
import { shellColors } from './shellTheme';

// "Dim screen" swaps every `--bg-* / --content-* / --border-*` colour variable on the page at once.
// Plain CSS variables can't be animated, so the swap would be instant. Registering each one as a
// real <color> lets the browser interpolate it, and a transition on the root element then glides the
// whole page (toolbar, menus, the area around the phone) between light and dim — while everything
// stays live, so the toggle's knob still slides as you press it.
//
// The phone screen is unaffected: it pins its own light values directly on its element, and the
// transition lives only on the root, so nothing inside the screen animates.

const COLOR_VARS: { name: string; initial: string }[] = [
  ...Object.entries(colorRoles.background).map(([k, v]) => ({ name: `--bg-${k}`, initial: v })),
  ...Object.entries(colorRoles.content).map(([k, v]) => ({ name: `--content-${k}`, initial: v })),
  ...Object.entries(colorRoles.border).map(([k, v]) => ({ name: `--border-${k}`, initial: v })),
  // The tool's own colours (see shellTheme.ts) fade along with everything else.
  ...Object.entries(shellColors.light).map(([k, v]) => ({ name: `--shell-${k}`, initial: v })),
];

let registered = false;
const registerColorVars = () => {
  if (registered || typeof CSS === 'undefined' || !('registerProperty' in CSS)) return;
  registered = true;
  for (const { name, initial } of COLOR_VARS) {
    try {
      CSS.registerProperty({ name, syntax: '<color>', inherits: true, initialValue: initial });
    } catch {
      // Already registered (e.g. after a hot reload) — nothing to do.
    }
  }
};

export const useThemeFade = (): void => {
  useEffect(() => {
    registerColorVars();
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      root.style.transition = reduce.matches
        ? ''
        : COLOR_VARS.map(({ name }) => `${name} ${cssTransition(MotionTransitions.fade.slow)}`).join(', ');
    };
    apply();
    reduce.addEventListener('change', apply);
    return () => {
      reduce.removeEventListener('change', apply);
      root.style.transition = '';
    };
  }, []);
};
