import { useEffect } from 'react';
import type { RefObject } from 'react';

/*
 * Drag to scroll, the way a finger scrolls a phone.
 *
 * On a computer the phone is used with a mouse, and a mouse drag doesn't scroll a web page. This
 * makes a press-and-drag anywhere on the phone's screen scroll whatever part of the screen can
 * scroll in that direction (a list, a carousel), carry on with a flick after you let go, and settle
 * on the nearest card in carousels that snap. A drag never also counts as a tap.
 *
 * Works with real mouse input and with the input the part-folded iPhone Duo passes through to the
 * screen (those events are replayed on the screen and bubble up to the window).
 *
 * Opt out for an element that handles dragging itself (a map, a slider, a sheet) by giving it, or
 * a parent, the `data-no-drag-scroll` attribute. Text fields keep their normal behaviour.
 *
 * As on a phone, pressing and dragging on the screen never selects text (nor does a double click):
 * selection is switched off from the moment of the press until it is let go, whether or not the
 * drag ends up scrolling anything.
 */

const OPT_OUT = '[data-no-drag-scroll], input, textarea, select, [contenteditable="true"]';
// How far (screen points) the pointer must travel before a press becomes a drag rather than a tap.
const DRAG_THRESHOLD = 6;
// iOS-like flick: the speed you let go at fades by this factor every millisecond.
const DECELERATION = 0.998;
// Below this speed (points per millisecond) the flick stops.
const MIN_SPEED = 0.02;
// Only the last few moments of the drag count towards the flick speed.
const VELOCITY_WINDOW_MS = 80;
// How long a snapping carousel takes to settle on a card.
const SNAP_SETTLE_MS = 380;

type Axis = 'x' | 'y';
type Sample = { t: number; x: number; y: number };

const canScroll = (element: Element, axis: Axis): boolean => {
  const style = getComputedStyle(element);
  return axis === 'y'
    ? /auto|scroll/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1
    : /auto|scroll/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 1;
};

const scrollableAncestor = (from: Element, root: Element, axis: Axis): HTMLElement | null => {
  for (let element: Element | null = from; element && root.contains(element); element = element.parentElement) {
    if (element instanceof HTMLElement && canScroll(element, axis)) return element;
  }
  return null;
};

// The page may draw the phone scaled; convert page pixels to the screen's own points.
const scaleOf = (element: HTMLElement): number => {
  const box = element.getBoundingClientRect();
  return element.offsetWidth > 0 ? box.width / element.offsetWidth : 1;
};

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** The scroll positions a snapping container can come to rest at, along one axis. */
const snapPoints = (container: HTMLElement, axis: Axis): number[] => {
  const style = getComputedStyle(container);
  const padding = parseFloat(axis === 'x' ? style.scrollPaddingLeft : style.scrollPaddingTop) || 0;
  const max = axis === 'x' ? container.scrollWidth - container.clientWidth : container.scrollHeight - container.clientHeight;
  const containerBox = container.getBoundingClientRect();
  const scale = scaleOf(container);
  const points: number[] = [];
  for (const child of Array.from(container.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (getComputedStyle(child).scrollSnapAlign === 'none') continue;
    const box = child.getBoundingClientRect();
    const offset =
      axis === 'x'
        ? (box.left - containerBox.left) / scale + container.scrollLeft
        : (box.top - containerBox.top) / scale + container.scrollTop;
    points.push(Math.min(Math.max(offset - padding, 0), max));
  }
  points.push(max);
  return points;
};

export function useDragToScroll(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    // The screen is looked up on each press, so it keeps working if the phone's screen is rebuilt
    // (switching devices, folding the Duo).
    let root: HTMLElement = document.body;

    let press: {
      pointerId: number;
      start: { x: number; y: number };
      origin: Element;
      axis: Axis | null;
      target: HTMLElement | null;
      scale: number;
      samples: Sample[];
      base: number;
      // The container's own inline snap setting (restored afterwards) and whether it snaps at all.
      savedSnap: string;
      snaps: boolean;
    } | null = null;
    let animation = 0;
    let suppressClick = false;
    // The screen whose text selection is switched off for the current press, if any.
    let unselectable: HTMLElement | null = null;

    const preventSelection = (screen: HTMLElement) => {
      screen.style.userSelect = 'none';
      screen.style.setProperty('-webkit-user-select', 'none');
      window.getSelection()?.removeAllRanges();
      unselectable = screen;
    };
    const allowSelection = () => {
      if (!unselectable) return;
      unselectable.style.userSelect = '';
      unselectable.style.removeProperty('-webkit-user-select');
      unselectable = null;
    };

    const stopAnimation = () => {
      if (animation) cancelAnimationFrame(animation);
      animation = 0;
    };

    const setPosition = (element: HTMLElement, axis: Axis, value: number) => {
      if (axis === 'x') element.scrollLeft = value;
      else element.scrollTop = value;
    };
    const positionOf = (element: HTMLElement, axis: Axis) => (axis === 'x' ? element.scrollLeft : element.scrollTop);

    const glideTo = (element: HTMLElement, axis: Axis, to: number, done: () => void) => {
      const from = positionOf(element, axis);
      const startTime = performance.now();
      const step = (now: number) => {
        const t = Math.min((now - startTime) / SNAP_SETTLE_MS, 1);
        setPosition(element, axis, from + (to - from) * easeOut(t));
        if (t < 1) animation = requestAnimationFrame(step);
        else {
          animation = 0;
          done();
        }
      };
      animation = requestAnimationFrame(step);
    };

    const flick = (element: HTMLElement, axis: Axis, speed: number) => {
      let velocity = speed;
      let last = performance.now();
      const step = (now: number) => {
        const dt = now - last;
        last = now;
        const before = positionOf(element, axis);
        setPosition(element, axis, before - velocity * dt);
        velocity *= DECELERATION ** dt;
        const stuck = positionOf(element, axis) === before;
        if (Math.abs(velocity) > MIN_SPEED && !stuck) animation = requestAnimationFrame(step);
        else animation = 0;
      };
      animation = requestAnimationFrame(step);
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      const screen = rootRef.current;
      const origin = event.target;
      if (!screen || !(origin instanceof Element) || !screen.contains(origin) || origin.closest(OPT_OUT)) return;
      root = screen;
      stopAnimation();
      // Before the browser acts on the press, so it can't start a selection.
      preventSelection(screen);
      press = {
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        origin,
        axis: null,
        target: null,
        scale: scaleOf(root),
        samples: [{ t: performance.now(), x: event.clientX, y: event.clientY }],
        base: 0,
        savedSnap: '',
        snaps: false,
      };
    };

    const onMove = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.pointerId) return;
      const dx = (event.clientX - press.start.x) / press.scale;
      const dy = (event.clientY - press.start.y) / press.scale;

      if (!press.axis) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        const axis: Axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        const target = scrollableAncestor(press.origin, root, axis);
        if (!target) {
          press = null;
          return;
        }
        press.axis = axis;
        press.target = target;
        press.savedSnap = target.style.scrollSnapType;
        const snapType = getComputedStyle(target).scrollSnapType;
        press.snaps = snapType !== '' && snapType !== 'none';
        // Snapping would fight the drag; it comes back once the carousel has settled.
        target.style.scrollSnapType = 'none';
        root.style.cursor = 'grabbing';
        // Restart from here so the content doesn't jump by the threshold distance.
        press.start = { x: event.clientX, y: event.clientY };
        press.samples = [];
        press.base = positionOf(target, axis);
      }

      const { axis, target } = press;
      if (!target) return;
      const { base } = press;
      const delta = axis === 'x' ? (event.clientX - press.start.x) / press.scale : (event.clientY - press.start.y) / press.scale;
      setPosition(target, axis, base - delta);
      const now = performance.now();
      press.samples.push({ t: now, x: event.clientX, y: event.clientY });
      press.samples = press.samples.filter((sample) => now - sample.t <= VELOCITY_WINDOW_MS);
    };

    const onUp = (event: PointerEvent) => {
      // Let go: text can be selected again (also when the press never became a scroll).
      allowSelection();
      if (!press || event.pointerId !== press.pointerId) return;
      const { axis, target, samples, savedSnap, snaps, scale } = press;
      press = null;
      root.style.cursor = '';
      if (!axis || !target) return;

      // It was a drag, so the click that follows isn't a tap.
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 0);

      const first = samples[0];
      const last = samples[samples.length - 1];
      const elapsed = first && last ? last.t - first.t : 0;
      const speed =
        first && last && elapsed > 0 ? ((axis === 'x' ? last.x - first.x : last.y - first.y) / scale) / elapsed : 0;

      const restoreSnap = () => {
        target.style.scrollSnapType = savedSnap;
      };
      if (snaps) {
        // Settle on the card the flick was heading for.
        const projected = positionOf(target, axis) - speed / Math.log(1 / DECELERATION);
        const points = snapPoints(target, axis);
        const nearest = points.reduce((best, point) => (Math.abs(point - projected) < Math.abs(best - projected) ? point : best), positionOf(target, axis));
        glideTo(target, axis, nearest, restoreSnap);
      } else {
        restoreSnap();
        if (Math.abs(speed) > MIN_SPEED) flick(target, axis, speed);
      }
    };

    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClick || !(event.target instanceof Node) || !rootRef.current?.contains(event.target)) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };

    const onDragStart = (event: DragEvent) => {
      // Stop the browser dragging a picture or link out of the phone.
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) event.preventDefault();
    };

    const onWheel = () => stopAnimation();

    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('dragstart', onDragStart);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      stopAnimation();
      allowSelection();
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('wheel', onWheel);
    };
  }, [rootRef]);
}
