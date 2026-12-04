import { Spacing } from '../../design-system/tokens';
import { CAPTURE_FRAME_RATE, MAX_CAPTURE_SECONDS } from './types';

/*
 * Records the phone screen as a video so it can be replayed slowly.
 *
 * Browsers only let a page record itself through screen sharing (`getDisplayMedia`). The share
 * always contains MORE than the phone (the whole tab, window or screen), so the recording must be
 * cropped down to the phone. There are two ways to find it:
 *
 * 1. Native crop (Chrome, Edge): when the person shares this tab, Region Capture (`cropTo`) crops
 *    the stream to the phone screen exactly. Capture Handle proves the shared tab is this one.
 * 2. Marker crop (Firefox, Safari, or Chrome when a window/screen is shared): two small coloured
 *    squares flash on the phone for a moment; we find them in the shared video and work out where
 *    the phone sits from them. After that we crop every frame ourselves on a canvas.
 */

// Region Capture and Capture Handle are Chromium APIs not yet in lib.dom.
type CropTargetApi = { fromElement(element: HTMLElement): Promise<object> };
type CaptureTrack = MediaStreamTrack & {
  cropTo?(target: object): Promise<void>;
  getCaptureHandle?(): { handle: string; origin?: string } | null;
};
type CaptureDevices = MediaDevices & {
  setCaptureHandleConfig?(config: { handle: string; exposeOrigin: boolean; permittedOrigins: string[] }): void;
};
type CaptureWindow = Window & { CropTarget?: CropTargetApi };

export type CapturedMotion = {
  blob: Blob;
  duration: number;
  width: number;
  height: number;
};
export type CaptureSession = { stop(message?: string): void; discard(): void };
type Crop = { sx: number; sy: number; sw: number; sh: number };
type Rect = { x0: number; y0: number; x1: number; y1: number };

// WebM for Chrome / Edge / Firefox, MP4 for Safari.
const MIME_TYPES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4;codecs=avc1',
  'video/mp4',
];
const supportedMime = () =>
  typeof MediaRecorder === 'undefined' ? undefined : MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));

// Calibration markers. These are technical signals the code looks for in the video, not design
// decisions, so they are deliberately pure, saturated colours that no design-system token uses.
// No design system match found for marker colours — using raw value.
const MARKER_A = { css: 'rgb(255, 0, 255)', test: (r: number, g: number, b: number) => r > 190 && g < 90 && b > 190 };
const MARKER_B = { css: 'rgb(0, 255, 255)', test: (r: number, g: number, b: number) => r < 90 && g > 190 && b > 190 };
const MARKER_TIMEOUT_MS = 4000;
const MARKER_SCAN_GAP_MS = 80;
// Time for the last marker frames to leave the video pipeline before recording begins.
const MARKER_CLEAR_MS = 300;

/** True while a screen share from an earlier take is still running, so it can be recorded again without asking. */
export function isLiveShare(share: MediaStream | null | undefined): share is MediaStream {
  return Boolean(share?.getVideoTracks().some((track) => track.readyState === 'live'));
}

/** True where the exact, flash-free crop is available (desktop Chrome and Edge). */
export function supportsNativeCrop(): boolean {
  return Boolean(
    (navigator.mediaDevices as CaptureDevices | undefined)?.setCaptureHandleConfig &&
      (window as CaptureWindow).CropTarget,
  );
}

export function captureUnavailableReason(): string | null {
  if (!window.isSecureContext) return 'Slowdown needs HTTPS or localhost.';
  if (!navigator.mediaDevices?.getDisplayMedia) {
    return 'This browser can’t share its screen, which Slowdown needs. Use a desktop browser: Chrome, Edge, Firefox or Safari.';
  }
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
    return 'This browser can’t record video. Update it, or use Chrome, Edge, Firefox or Safari.';
  }
  if (!supportedMime()) return 'This browser can’t record in a supported video format.';
  return null;
}

export function exposeCaptureHandle(handle: string): void {
  (navigator.mediaDevices as CaptureDevices | undefined)?.setCaptureHandleConfig?.({
    handle,
    exposeOrigin: true,
    permittedOrigins: [window.location.origin],
  });
}

export function captureErrorMessage(error: unknown): string {
  if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')) {
    return 'Recording was cancelled or permission was denied. Press Record to try again.';
  }
  return error instanceof Error ? error.message : 'Unable to record. Please try again.';
}

const cancelled = () => new DOMException('Capture cancelled', 'AbortError');
const sameRect = (a: DOMRect, b: DOMRect, tolerance: number) =>
  Math.abs(a.x - b.x) < tolerance &&
  Math.abs(a.y - b.y) < tolerance &&
  Math.abs(a.width - b.width) < tolerance &&
  Math.abs(a.height - b.height) < tolerance;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    const abort = () => { window.clearTimeout(timer); reject(cancelled()); };
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });
}

function waitForVideo(video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
      window.clearTimeout(timeout);
    };
    const onReady = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error('The shared screen could not be read. Please try again.')); };
    const onAbort = () => { cleanup(); reject(cancelled()); };
    const timeout = window.setTimeout(onError, 10000);
    video.addEventListener('loadeddata', onReady, { once: true });
    video.addEventListener('error', onError, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    else if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) onReady();
  });
}

// The phone counts as settled once it has held still this long (checked on timers rather than
// animation frames, so a slow or busy machine doesn't make it look like it never settles).
const SETTLE_MS = 150;
const SETTLE_CHECK_MS = 30;
const SETTLE_TIMEOUT_MS = 5000;

// After Chrome crops a shared tab to the phone, the first frames can arrive at one size and later
// ones at another (usually sharper/bigger). Wait for the size to stop changing before sizing the
// recording; if it never settles, carry on anyway — every frame is scaled to fit regardless.
const VIDEO_SETTLE_MS = 300;
const VIDEO_SETTLE_TIMEOUT_MS = 2000;

// What a shared tab is already cropped to, and the frame size that crop settled at. A later take of
// the same phone at the same size reuses both, so it starts at once instead of settling again.
type SettledCrop = { target: HTMLElement; width: number; height: number; videoWidth: number; videoHeight: number };
const settledCrops = new WeakMap<MediaStreamTrack, SettledCrop>();

function waitForStableVideoSize(video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let previous = `${video.videoWidth}x${video.videoHeight}`;
    let stableSince = performance.now();
    const startedAt = stableSince;
    let timer = 0;
    const cleanup = () => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => { cleanup(); reject(cancelled()); };
    const tick = () => {
      const now = performance.now();
      const next = `${video.videoWidth}x${video.videoHeight}`;
      if (next !== previous) stableSince = now;
      previous = next;
      if (now - stableSince >= VIDEO_SETTLE_MS || now - startedAt > VIDEO_SETTLE_TIMEOUT_MS) {
        cleanup();
        resolve();
        return;
      }
      timer = window.setTimeout(tick, SETTLE_CHECK_MS);
    };
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    else timer = window.setTimeout(tick, SETTLE_CHECK_MS);
  });
}

function waitForStableViewport(target: HTMLElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let previous = target.getBoundingClientRect();
    let stableSince = performance.now();
    const startedAt = stableSince;
    let timer = 0;
    const cleanup = () => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => { cleanup(); reject(cancelled()); };
    const tick = () => {
      const now = performance.now();
      const next = target.getBoundingClientRect();
      if (!sameRect(next, previous, 0.1)) stableSince = now;
      previous = next;
      if (now - stableSince >= SETTLE_MS) { cleanup(); resolve(); return; }
      if (now - startedAt > SETTLE_TIMEOUT_MS) {
        cleanup();
        reject(new Error('The phone is still moving. Try again once it has settled.'));
        return;
      }
      timer = window.setTimeout(tick, SETTLE_CHECK_MS);
    };
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    else timer = window.setTimeout(tick, SETTLE_CHECK_MS);
  });
}

/** Finds the bounding box of each marker colour in one video frame, or null if either is missing. */
function findMarkers(data: Uint8ClampedArray, width: number, height: number): { a: Rect; b: Rect } | null {
  const a: Rect = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  const b: Rect = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  let countA = 0;
  let countB = 0;
  for (let y = 0; y < height; y++) {
    let i = y * width * 4;
    for (let x = 0; x < width; x++, i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const bl = data[i + 2] ?? 0;
      if (MARKER_A.test(r, g, bl)) {
        countA++;
        if (x < a.x0) a.x0 = x;
        if (x > a.x1) a.x1 = x;
        if (y < a.y0) a.y0 = y;
        if (y > a.y1) a.y1 = y;
      } else if (MARKER_B.test(r, g, bl)) {
        countB++;
        if (x < b.x0) b.x0 = x;
        if (x > b.x1) b.x1 = x;
        if (y < b.y0) b.y0 = y;
        if (y > b.y1) b.y1 = y;
      }
    }
  }
  // Each marker must be a solid, roughly square patch of similar size; anything else is noise or
  // another element of the same colour somewhere on the shared screen.
  const ok = (rect: Rect, count: number) => {
    const w = rect.x1 - rect.x0 + 1;
    const h = rect.y1 - rect.y0 + 1;
    return count >= 36 && w >= 6 && h >= 6 && Math.abs(w - h) <= Math.max(3, w * 0.2) && count >= w * h * 0.7;
  };
  if (!ok(a, countA) || !ok(b, countB)) return null;
  const wa = a.x1 - a.x0 + 1;
  const wb = b.x1 - b.x0 + 1;
  if (Math.abs(wa - wb) > Math.max(3, wa * 0.2)) return null;
  // Marker B must be below-right of marker A.
  if (b.x0 <= a.x1 || b.y0 <= a.y1) return null;
  return { a, b };
}

/**
 * Flashes two markers inside the phone screen, finds them in the shared video, and returns where
 * the phone screen sits in the video (in video pixels).
 */
async function locateWithMarkers(video: HTMLVideoElement, target: HTMLElement, signal: AbortSignal): Promise<Crop> {
  // Squares sit in from the corners, clear of the screen's rounded corners (a square placed at
  // 30% of the corner radius from both edges is never clipped by it).
  const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
  const size = Spacing.M;
  const inset = Math.ceil(radius * 0.3) + Spacing.XXS;
  const make = (css: string, corner: 'tl' | 'br') => {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('data-slowdown-marker', corner);
    Object.assign(el.style, {
      position: 'absolute',
      width: `${size}px`,
      height: `${size}px`,
      background: css,
      zIndex: '2147483647',
      pointerEvents: 'none',
      ...(corner === 'tl' ? { left: `${inset}px`, top: `${inset}px` } : { right: `${inset}px`, bottom: `${inset}px` }),
    });
    target.appendChild(el);
    return el;
  };
  const markerA = make(MARKER_A.css, 'tl');
  const markerB = make(MARKER_B.css, 'br');
  const scratch = document.createElement('canvas');
  const context = scratch.getContext('2d', { willReadFrequently: true });
  try {
    if (!context) throw new Error('Unable to prepare the recording.');
    const deadline = performance.now() + MARKER_TIMEOUT_MS;
    while (performance.now() < deadline) {
      await wait(MARKER_SCAN_GAP_MS, signal);
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) continue;
      if (scratch.width !== vw || scratch.height !== vh) {
        scratch.width = vw;
        scratch.height = vh;
      }
      context.drawImage(video, 0, 0, vw, vh);
      const found = findMarkers(context.getImageData(0, 0, vw, vh).data, vw, vh);
      if (!found) continue;
      const t = target.getBoundingClientRect();
      const ra = markerA.getBoundingClientRect();
      const rb = markerB.getBoundingClientRect();
      // Pixels in the video per point on the page, measured across the two markers.
      const scaleX = (found.b.x1 + 1 - found.a.x0) / (rb.right - ra.left);
      const scaleY = (found.b.y1 + 1 - found.a.y0) / (rb.bottom - ra.top);
      if (!(scaleX > 0) || !(scaleY > 0) || Math.abs(scaleX - scaleY) > Math.max(scaleX, scaleY) * 0.05) continue;
      const sx = Math.max(0, found.a.x0 - (ra.left - t.left) * scaleX);
      const sy = Math.max(0, found.a.y0 - (ra.top - t.top) * scaleY);
      const sw = Math.min(vw - sx, t.width * scaleX);
      const sh = Math.min(vh - sy, t.height * scaleY);
      return { sx, sy, sw, sh };
    }
    throw new Error(
      'Couldn’t find the phone in what you shared. Share this browser window (or this tab), keep it ' +
        'visible and unobstructed, then try again.',
    );
  } finally {
    markerA.remove();
    markerB.remove();
  }
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

export async function startMotionCapture(options: {
  target: HTMLElement;
  handle: string;
  signal: AbortSignal;
  onLocating: () => void;
  onStarted: () => void;
  onElapsed: (seconds: number) => void;
  onComplete: (capture: CapturedMotion | null, message?: string) => void;
  /** A share kept from an earlier take. Reused (no browser prompt) while it is still live. */
  reuse?: MediaStream | null;
  /** Hands the share to the caller so it can be reused for the next take. null = don't reuse it. */
  onSource?: (source: MediaStream | null) => void;
}): Promise<CaptureSession> {
  const { target, handle, signal, onLocating, onStarted, onElapsed, onComplete, reuse, onSource } = options;
  const unavailable = captureUnavailableReason();
  if (unavailable) throw new Error(unavailable);
  const mimeType = supportedMime()!;

  // Safari and Firefox only allow screen sharing straight from a click, so this must be the very
  // first thing awaited. Hints steer Chrome towards "this tab"; other browsers ignore them.
  const constraints: DisplayMediaStreamOptions & {
    preferCurrentTab: boolean;
    selfBrowserSurface: string;
    surfaceSwitching: string;
  } = {
    video: { displaySurface: 'browser', frameRate: CAPTURE_FRAME_RATE },
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
    surfaceSwitching: 'exclude',
  };
  // The browser asks what to share on every getDisplayMedia call (a privacy rule pages can't
  // skip), so the share from the first take is kept and reused while Slowdown stays open.
  const reusable = isLiveShare(reuse) ? reuse : null;
  const source = reusable ?? await navigator.mediaDevices.getDisplayMedia(constraints);
  // Kept for the next take unless something below decides the share is no good.
  let keepSource = true;
  onSource?.(source);
  const sourceVideo = document.createElement('video');
  sourceVideo.muted = true;
  sourceVideo.playsInline = true;
  let output: MediaStream | null = null;
  let animationFrame = 0;
  let deadline = 0;
  let recorder: MediaRecorder | null = null;
  let stopped = false;
  let discarded = false;
  let message: string | undefined;
  let sourceTrack: CaptureTrack | undefined;
  let startedAt = 0;
  let elapsedAtStop = 0;
  const chunks: Blob[] = [];

  const cleanup = () => {
    cancelAnimationFrame(animationFrame);
    window.clearTimeout(deadline);
    signal.removeEventListener('abort', onAbort);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    sourceTrack?.removeEventListener('ended', onSourceEnded);
    if (!keepSource || sourceTrack?.readyState !== 'live') {
      source.getTracks().forEach((track) => track.stop());
      onSource?.(null);
    }
    output?.getTracks().forEach((track) => track.stop());
    sourceVideo.pause();
    sourceVideo.srcObject = null;
  };
  const stop = (reason?: string) => {
    if (stopped) return;
    stopped = true;
    elapsedAtStop = (performance.now() - startedAt) / 1000;
    message = reason;
    cancelAnimationFrame(animationFrame);
    window.clearTimeout(deadline);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else cleanup();
  };
  const onAbort = () => { discarded = true; stop(); };
  const onResize = () => stop('Recording stopped because the window changed size.');
  const onSourceEnded = () => stop('Screen sharing ended. What was recorded has been kept.');
  const onVisibilityChange = () => {
    if (document.hidden) stop('Recording stopped when you left the prototype tab.');
  };

  try {
    if (signal.aborted) throw cancelled();
    sourceTrack = source.getVideoTracks()[0] as CaptureTrack | undefined;
    if (!sourceTrack) throw new Error('Nothing was shared. Press Record to try again.');

    // Native crop only when the shared surface is provably this tab.
    const identity = sourceTrack.getCaptureHandle?.();
    const nativeCrop =
      supportsNativeCrop() &&
      Boolean(sourceTrack.cropTo) &&
      identity?.handle === handle &&
      identity.origin === window.location.origin;
    // A take that follows another one of the same phone, at the same size, is already cropped and
    // settled: nothing to wait for, so it starts straight away.
    const size = target.getBoundingClientRect();
    const known = nativeCrop ? settledCrops.get(sourceTrack) : undefined;
    const settled =
      known && known.target === target && Math.abs(known.width - size.width) < 1 && Math.abs(known.height - size.height) < 1
        ? known
        : null;
    if (nativeCrop && !settled) {
      const cropTarget = await (window as CaptureWindow).CropTarget!.fromElement(target);
      if (signal.aborted) throw cancelled();
      await sourceTrack.cropTo!(cropTarget);
    }
    if (signal.aborted) throw cancelled();
    sourceVideo.srcObject = source;
    await Promise.all([waitForVideo(sourceVideo, signal), sourceVideo.play()]);
    if (!settled) await waitForStableViewport(target, signal);
    if (signal.aborted) throw cancelled();
    if (!sourceVideo.videoWidth || !sourceVideo.videoHeight || sourceTrack.readyState === 'ended') {
      throw new Error('The recording is empty. Please try again.');
    }

    let crop: Crop;
    if (settled) {
      crop = { sx: 0, sy: 0, sw: settled.videoWidth, sh: settled.videoHeight };
    } else if (nativeCrop) {
      await waitForStableVideoSize(sourceVideo, signal);
      crop = { sx: 0, sy: 0, sw: sourceVideo.videoWidth, sh: sourceVideo.videoHeight };
    } else {
      onLocating();
      crop = await locateWithMarkers(sourceVideo, target, signal);
      await wait(MARKER_CLEAR_MS, signal);
    }
    const calibratedVideo = { w: sourceVideo.videoWidth, h: sourceVideo.videoHeight };

    const bounds = target.getBoundingClientRect();
    if (nativeCrop) {
      settledCrops.set(sourceTrack, { target, width: bounds.width, height: bounds.height, videoWidth: crop.sw, videoHeight: crop.sh });
    }
    const canvas = document.createElement('canvas');
    // Keep the shared screen's own resolution. Upscaling can't add detail that wasn't captured,
    // and video encoders want even sizes.
    canvas.width = even(crop.sw);
    canvas.height = even(crop.sh);
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Unable to create a recording.');
    // Natively cropped frames are already exactly the phone, so always draw the whole current frame
    // (scaled to fit) — if Chrome changes the frame size mid-recording, nothing gets cut off or
    // zoomed in. Marker-cropped frames cut out the phone's rectangle.
    const drawFrame = () => {
      if (nativeCrop) {
        context.drawImage(sourceVideo, 0, 0, sourceVideo.videoWidth, sourceVideo.videoHeight, 0, 0, canvas.width, canvas.height);
      } else {
        context.drawImage(sourceVideo, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
      }
    };
    drawFrame();
    output = canvas.captureStream(CAPTURE_FRAME_RATE);
    recorder = new MediaRecorder(output, { mimeType, videoBitsPerSecond: 8000000 });
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => {
      discarded = true;
      stop('The browser couldn’t finish this recording. Please try again.');
    };
    recorder.onstop = () => {
      const duration = elapsedAtStop || (performance.now() - startedAt) / 1000;
      cleanup();
      const blob = new Blob(chunks, { type: recorder?.mimeType || mimeType });
      onComplete(discarded || !blob.size ? null : {
        blob, duration, width: canvas.width, height: canvas.height,
      }, message);
    };
    const draw = () => {
      if (stopped) return;
      if (!target.isConnected || !sameRect(target.getBoundingClientRect(), bounds, 1)) {
        stop('Recording stopped because the phone moved or changed size.');
        return;
      }
      if (!nativeCrop && (sourceVideo.videoWidth !== calibratedVideo.w || sourceVideo.videoHeight !== calibratedVideo.h)) {
        stop('Recording stopped because the shared window changed size.');
        return;
      }
      try {
        drawFrame();
      } catch {
        stop('Screen sharing ended. What was recorded has been kept.');
        return;
      }
      onElapsed((performance.now() - startedAt) / 1000);
      animationFrame = requestAnimationFrame(draw);
    };
    const session: CaptureSession = {
      stop,
      discard: () => { discarded = true; stop(); },
    };
    recorder.start(250);
    startedAt = performance.now();
    sourceTrack.addEventListener('ended', onSourceEnded, { once: true });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    signal.addEventListener('abort', onAbort, { once: true });
    deadline = window.setTimeout(() => session.stop(`Stopped at the ${MAX_CAPTURE_SECONDS}-second limit.`), MAX_CAPTURE_SECONDS * 1000);
    onStarted();
    animationFrame = requestAnimationFrame(draw);
    return session;
  } catch (error) {
    // Setup failed (wrong window shared, phone not found…): drop the share so the next try asks again.
    keepSource = false;
    cleanup();
    throw error;
  }
}
