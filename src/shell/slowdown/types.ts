import { Spacing } from '../../design-system/tokens';

// 'requesting': the browser is asking what to share (first take). 'starting': the share from an
// earlier take is being reused, so nothing is asked and the recording begins at once (the bar
// already shows Stop).
export type SlowdownMode = 'ready' | 'requesting' | 'starting' | 'locating' | 'capturing' | 'finalizing' | 'reviewing';

export type SlowdownTake = {
  id: string;
  name: string;
  url: string;
  duration: number;
  width: number;
  height: number;
};

export const MAX_TAKES = 5;
export const MAX_CAPTURE_SECONDS = 30;
export const CAPTURE_FRAME_RATE = 60;
/** One recorded frame, in seconds — the step used by the frame-by-frame buttons and arrow keys. */
export const FRAME_STEP = 1 / CAPTURE_FRAME_RATE;
export const PLAYBACK_SPEEDS = [1, 0.5, 0.25, 0.1] as const;
/** How tall the Slowdown bar is (its buttons' height). The shell keeps this much room for it under the Duo panel. */
export const SLOWDOWN_BAR_HEIGHT = Spacing.L;
