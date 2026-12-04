import React, { useEffect, useRef } from 'react';
import type { DuoScene } from './duoScene';

// The part-folded iPhone Duo is a 3D picture of the screen: a browser can't bend the real, live
// screen. So the real screen stays laid out (invisibly) underneath, and this layer passes what you
// do on the folded phone through to it: it works out which point of the screen is under the
// pointer and replays the click, drag, hover or scroll there. The shell then re-photographs the
// screen, so what you see keeps up with what you did.

type Props = {
  /** The 3D phone (it knows which point of the screen is under the pointer). */
  scene: DuoScene | null;
  /** The real screen, laid out but hidden. */
  getScreen: () => HTMLElement | null;
  /** Whether the phone is at rest part-folded. If not, input is simply swallowed. */
  live: boolean;
  /** Called whenever something was passed through (the screen may have changed). */
  onActivity: () => void;
};

const FOCUSABLE = 'input, textarea, select, button, a[href], [tabindex], [contenteditable="true"]';

type Spot = { target: Element; x: number; y: number };

export const FoldTouchSurface: React.FC<Props> = ({ scene, getScreen, live, onActivity }) => {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const hovered = useRef<Element | null>(null);
  const pressed = useRef<Element | null>(null);
  const last = useRef({ x: 0, y: 0 });
  const latest = useRef({ scene, getScreen, live, onActivity });
  latest.current = { scene, getScreen, live, onActivity };

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    /** The element of the real screen under a point of the folded phone, and where on the page. */
    const spotAt = (event: MouseEvent): Spot | null => {
      const { scene: phone, getScreen: screenOf, live: isLive } = latest.current;
      const screen = screenOf();
      if (!isLive || !phone || !screen) return null;
      const canvas = phone.canvas.getBoundingClientRect();
      if (canvas.width === 0 || canvas.height === 0) return null;
      const point = phone.innerScreenPointAt(
        (event.clientX - canvas.left) / canvas.width,
        (event.clientY - canvas.top) / canvas.height,
      );
      if (!point) return null;
      const box = screen.getBoundingClientRect();
      const x = box.left + point.x * box.width;
      const y = box.top + point.y * box.height;
      const target = document.elementsFromPoint(x, y).find((element) => screen.contains(element));
      return target ? { target, x, y } : null;
    };

    const shared = (event: MouseEvent, x: number, y: number): MouseEventInit => ({
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: x,
      clientY: y,
      button: event.button,
      buttons: event.buttons,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      metaKey: event.metaKey,
    });
    /** Replays a pointer event (and the matching mouse event) on the real screen. */
    const replay = (
      target: Element,
      pointerType: string,
      mouseType: string | null,
      event: PointerEvent,
      x: number,
      y: number,
      relatedTarget: Element | null = null,
    ) => {
      const init = { ...shared(event, x, y), relatedTarget };
      target.dispatchEvent(
        new PointerEvent(pointerType, {
          ...init,
          pointerId: event.pointerId,
          pointerType: event.pointerType,
          isPrimary: event.isPrimary,
          pressure: event.pressure,
        }),
      );
      if (mouseType) target.dispatchEvent(new MouseEvent(mouseType, init));
    };

    const hover = (next: Element | null, event: PointerEvent, x: number, y: number) => {
      const previous = hovered.current;
      if (previous === next) return;
      hovered.current = next;
      if (previous?.isConnected) replay(previous, 'pointerout', 'mouseout', event, x, y, next);
      if (next) replay(next, 'pointerover', 'mouseover', event, x, y, previous);
      surface.style.cursor = next ? getComputedStyle(next).cursor : '';
    };

    const onDown = (event: PointerEvent) => {
      event.preventDefault();
      const spot = spotAt(event);
      if (!spot) return;
      surface.setPointerCapture(event.pointerId);
      last.current = { x: spot.x, y: spot.y };
      hover(spot.target, event, spot.x, spot.y);
      pressed.current = spot.target;
      replay(spot.target, 'pointerdown', 'mousedown', event, spot.x, spot.y);
      // Pressing a field or button also gives it the keyboard, as a real press would.
      const focusable = spot.target.closest<HTMLElement>(FOCUSABLE);
      if (focusable) focusable.focus({ preventScroll: true });
      else if (document.activeElement instanceof HTMLElement && latest.current.getScreen()?.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      latest.current.onActivity();
    };

    const onMove = (event: PointerEvent) => {
      const spot = spotAt(event);
      if (spot) last.current = { x: spot.x, y: spot.y };
      const { x, y } = last.current;
      hover(spot?.target ?? null, event, x, y);
      // A drag that leaves the screen still reaches whatever was pressed.
      const target = spot?.target ?? (pressed.current?.isConnected ? pressed.current : null);
      if (!target) return;
      replay(target, 'pointermove', 'mousemove', event, x, y);
      if (pressed.current) latest.current.onActivity();
    };

    const onUp = (event: PointerEvent) => {
      const spot = spotAt(event);
      const { x, y } = spot ? { x: spot.x, y: spot.y } : last.current;
      const down = pressed.current?.isConnected ? pressed.current : null;
      pressed.current = null;
      const target = spot?.target ?? down;
      if (!target) return;
      replay(target, 'pointerup', 'mouseup', event, x, y);
      // A click lands on whatever holds both the press and the release.
      if (spot && down) {
        const clicked = down.contains(spot.target) ? down : spot.target.contains(down) ? spot.target : null;
        clicked?.dispatchEvent(new MouseEvent('click', { ...shared(event, x, y), detail: 1 }));
      }
      latest.current.onActivity();
    };

    const onLeave = (event: PointerEvent) => {
      if (pressed.current) return;
      hover(null, event, last.current.x, last.current.y);
    };

    const onCancel = (event: PointerEvent) => {
      const down = pressed.current;
      pressed.current = null;
      if (down?.isConnected) replay(down, 'pointercancel', null, event, last.current.x, last.current.y);
      hover(null, event, last.current.x, last.current.y);
    };

    const onWheel = (event: WheelEvent) => {
      const spot = spotAt(event);
      if (!spot) return;
      // Keep the page itself still: this scroll belongs to the phone's screen.
      event.preventDefault();
      const passed = new WheelEvent('wheel', {
        ...shared(event, spot.x, spot.y),
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
      });
      if (!spot.target.dispatchEvent(passed)) return;
      // Scroll the nearest part of the screen that can still scroll that way.
      const screen = latest.current.getScreen();
      for (let element: Element | null = spot.target; element && screen?.contains(element); element = element.parentElement) {
        const style = getComputedStyle(element);
        const canY = /auto|scroll/.test(style.overflowY) && element.scrollHeight > element.clientHeight;
        const canX = /auto|scroll/.test(style.overflowX) && element.scrollWidth > element.clientWidth;
        if (!canY && !canX) continue;
        const before = { top: element.scrollTop, left: element.scrollLeft };
        element.scrollBy({ top: canY ? event.deltaY : 0, left: canX ? event.deltaX : 0 });
        if (element.scrollTop !== before.top || element.scrollLeft !== before.left) break;
      }
      latest.current.onActivity();
    };

    surface.addEventListener('pointerdown', onDown);
    surface.addEventListener('pointermove', onMove);
    surface.addEventListener('pointerup', onUp);
    surface.addEventListener('pointerleave', onLeave);
    surface.addEventListener('pointercancel', onCancel);
    surface.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      surface.removeEventListener('pointerdown', onDown);
      surface.removeEventListener('pointermove', onMove);
      surface.removeEventListener('pointerup', onUp);
      surface.removeEventListener('pointerleave', onLeave);
      surface.removeEventListener('pointercancel', onCancel);
      surface.removeEventListener('wheel', onWheel);
    };
  }, []);

  return (
    <div
      ref={surfaceRef}
      aria-hidden
      // Above the (invisible) real screen, so the pointer always meets this layer first.
      style={{ position: 'absolute', inset: 0, zIndex: 1, touchAction: 'none' }}
    />
  );
};
