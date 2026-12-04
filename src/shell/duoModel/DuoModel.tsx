import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { DuoScene } from './duoScene';
import type { TurnFrame, TurnStyle } from './duoScene';
import type { ScreenKind } from './duoLayout';
import type { HingeStore } from '../FrameProvider';

type Props = {
  /** Canvas size, in the stage's (unscaled) points. */
  width: number;
  height: number;
  /** How many points one model unit covers on the open inner screen. */
  pixelsPerUnit: number;
  /** Extra resolution for a stage that is scaled up or down on the page. */
  pixelRatio: number;
  /**
   * The hinge angle (degrees: 180 = flat open, 0 = shut). The model follows it directly, frame by
   * frame, without the rest of the page being redrawn.
   */
  hinge: HingeStore;
  /** How many quarter turns anticlockwise the phone has been turned (0–3). */
  turns: number;
  /** The page zoom the phone is shown at. */
  stageScale: number;
  /**
   * How a change of `turns` is shown: a smooth turn with photographs on the displays ('pictures'),
   * a smooth turn under the live screen ('live'), or at once (false).
   */
  turnAnimated: TurnStyle | false;
  /** Called at every moment of a 'live' turn, in step with the model being drawn. */
  onTurnFrame: (frame: TurnFrame) => void;
  /** Called when a smooth turn has finished. */
  onTurnEnd: () => void;
  /** True once the hinge has come to rest part-folded: the picture then lies sharp on the glass. */
  settled: boolean;
  /** Snapshots of the real screens, as currently seen (null = display off). */
  screens: Record<ScreenKind, { image: HTMLCanvasElement; rotated: boolean } | null>;
  /** Called once the model has loaded (true) or could not be loaded (false). */
  onReady: (scene: DuoScene | null) => void;
};

/** Apple's iPhone Duo model on a transparent canvas. Draws nothing until the model has loaded. */
const DuoModel: React.FC<Props> = ({
  width,
  height,
  pixelsPerUnit,
  pixelRatio,
  hinge,
  turns,
  stageScale,
  turnAnimated,
  onTurnFrame,
  onTurnEnd,
  settled,
  screens,
  onReady,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DuoScene | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onTurnEndRef = useRef(onTurnEnd);
  onTurnEndRef.current = onTurnEnd;
  const onTurnFrameRef = useRef(onTurnFrame);
  onTurnFrameRef.current = onTurnFrame;
  const view = useRef({ turns, stageScale, turnAnimated });
  view.current = { turns, stageScale, turnAnimated };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let scene: DuoScene;
    try {
      scene = new DuoScene();
    } catch (error) {
      console.warn('3D is not available in this browser; showing the flat iPhone Duo instead.', error);
      onReadyRef.current(null);
      return;
    }
    sceneRef.current = scene;
    scene.setView(view.current.turns, view.current.stageScale, false);
    scene.onTurnEnd = () => onTurnEndRef.current();
    scene.onTurnFrame = (frame) => onTurnFrameRef.current(frame);
    scene.canvas.style.width = '100%';
    scene.canvas.style.height = '100%';
    scene.canvas.style.display = 'block';
    host.appendChild(scene.canvas);
    scene
      .load()
      .then(() => onReadyRef.current(scene))
      .catch((error: unknown) => {
        console.warn(
          "Apple's iPhone Duo model could not be loaded, so the flat iPhone Duo is shown instead. " +
            'It downloads by itself when the template starts (npm run dev); check your connection and restart.',
          error,
        );
        onReadyRef.current(null);
      });
    return () => {
      sceneRef.current = null;
      scene.canvas.remove();
      scene.dispose();
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setSize(width, height, pixelsPerUnit, pixelRatio);
  }, [width, height, pixelsPerUnit, pixelRatio]);

  useEffect(() => {
    const follow = () => sceneRef.current?.setAngle(hinge.get());
    follow();
    return hinge.subscribe(follow);
  }, [hinge]);

  // Before the page is next drawn: turning the phone changes the page's layout and zoom in the
  // same moment, and the model has to be in step with it.
  useLayoutEffect(() => {
    sceneRef.current?.setView(turns, stageScale, view.current.turnAnimated);
  }, [turns, stageScale]);

  useEffect(() => {
    sceneRef.current?.setSettled(settled);
  }, [settled]);

  const { inner, outer } = screens;
  useEffect(() => {
    sceneRef.current?.setScreen('inner', inner?.image ?? null, inner?.rotated ?? false);
  }, [inner]);
  useEffect(() => {
    sceneRef.current?.setScreen('outer', outer?.image ?? null, outer?.rotated ?? false);
  }, [outer]);

  return <div ref={hostRef} aria-hidden className="pointer-events-none" style={{ width, height }} />;
};

export default DuoModel;
