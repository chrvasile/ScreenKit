import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  captureErrorMessage,
  captureUnavailableReason,
  exposeCaptureHandle,
  isLiveShare,
  startMotionCapture,
  supportsNativeCrop,
} from './capture';
import type { CaptureSession } from './capture';
import { MAX_TAKES } from './types';
import type { SlowdownMode, SlowdownTake } from './types';

/** Recording state for Slowdown: the open/closed panel, the takes, and the current recording. */
export function useSlowdown(target: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SlowdownMode>('ready');
  const [takes, setTakes] = useState<SlowdownTake[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [nativeCrop, setNativeCrop] = useState(false);
  const captureHandle = useRef(crypto.randomUUID?.() ?? `slowdown-${Date.now()}-${Math.random()}`);
  const session = useRef<CaptureSession | null>(null);
  // The screen share from the first take, kept so later takes don't ask the browser again.
  const share = useRef<MediaStream | null>(null);
  // True once a take on this share began without having to look for the phone (Chrome sharing
  // this tab): the next take can then begin at once.
  const quickRestart = useRef(false);
  const releaseShare = useCallback(() => {
    share.current?.getTracks().forEach((track) => track.stop());
    share.current = null;
    quickRestart.current = false;
  }, []);
  const controller = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const mounted = useRef(false);
  const isOpen = useRef(false);
  const urls = useRef(new Set<string>());
  const takeNumber = useRef(0);

  useEffect(() => {
    mounted.current = true;
    const reason = captureUnavailableReason();
    setUnavailable(reason);
    if (!reason && supportsNativeCrop()) {
      try {
        exposeCaptureHandle(captureHandle.current);
        setNativeCrop(true);
      } catch {
        // Falls back to the marker crop.
      }
    }
    const ownedUrls = urls.current;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      session.current?.discard();
      share.current?.getTracks().forEach((track) => track.stop());
      share.current = null;
      ownedUrls.forEach((url) => URL.revokeObjectURL(url));
      ownedUrls.clear();
    };
  }, []);

  const returnToPrototype = useCallback(() => {
    setSelectedId(null);
    setMode('ready');
  }, []);
  const show = useCallback(() => { isOpen.current = true; setOpen(true); }, []);
  const stop = () => {
    if (session.current) {
      setMode('finalizing');
      session.current.stop();
    } else if (mode === 'starting') {
      // Stop pressed in the instant before the recorder is running: there is nothing to keep.
      controller.current?.abort();
    }
  };
  const close = () => {
    isOpen.current = false;
    setOpen(false);
    setSelectedId(null);
    if (session.current) {
      setMode('finalizing');
      session.current.stop();
    } else if (controller.current) {
      // The browser's share picker can't be closed from code. Stay "busy" until it settles; any
      // stream that arrives late is stopped straight away.
      controller.current.abort();
    } else setMode('ready');
    // Closing Slowdown ends the screen share (and the browser's "sharing" indicator) and throws the
    // recording away — there's no separate discard button.
    releaseShare();
    urls.current.forEach((url) => URL.revokeObjectURL(url));
    urls.current.clear();
    setTakes([]);
  };
  const start = async () => {
    if (busy.current || unavailable || takes.length >= MAX_TAKES || !target.current) return;
    busy.current = true;
    const abort = new AbortController();
    controller.current = abort;
    session.current = null;
    setSelectedId(null);
    setMessage(null);
    setElapsed(0);
    // Only a take that has to ask the browser says so. A later take reuses the share: it begins at
    // once, or (where the phone has to be found in the shared picture again) says it is looking.
    let located = false;
    setMode(!isLiveShare(share.current) ? 'requesting' : quickRestart.current ? 'starting' : 'locating');
    try {
      session.current = await startMotionCapture({
        target: target.current,
        handle: captureHandle.current,
        signal: abort.signal,
        reuse: share.current,
        onSource: (source) => {
          // A share that arrives after Slowdown was closed is not kept.
          if (source && !isOpen.current) { source.getTracks().forEach((track) => track.stop()); return; }
          share.current = source;
          if (!source) quickRestart.current = false;
        },
        onLocating: () => { located = true; if (mounted.current) setMode('locating'); },
        onStarted: () => { quickRestart.current = !located; if (mounted.current) setMode('capturing'); },
        onElapsed: (seconds) => {
          if (mounted.current) setElapsed((previous) => Math.floor(previous * 10) === Math.floor(seconds * 10) ? previous : seconds);
        },
        onComplete: (capture, notice) => {
          session.current = null;
          controller.current = null;
          busy.current = false;
          if (!mounted.current) return;
          if (notice) setMessage(notice);
          // Slowdown was closed while this take was finishing: it's discarded along with the rest.
          if (!isOpen.current) {
            setMode('ready');
            return;
          }
          if (!capture) {
            setMode('ready');
            if (!abort.signal.aborted && !notice) setMessage('Nothing usable was recorded. Please try again.');
            return;
          }
          const url = URL.createObjectURL(capture.blob);
          urls.current.add(url);
          const take: SlowdownTake = {
            id: crypto.randomUUID?.() ?? `take-${Date.now()}`,
            name: `Take ${++takeNumber.current}`,
            url,
            duration: capture.duration,
            width: capture.width,
            height: capture.height,
          };
          // The pill shows one take at a time: a new recording replaces the previous one.
          urls.current.forEach((old) => { if (old !== url) URL.revokeObjectURL(old); });
          urls.current.clear();
          urls.current.add(url);
          setTakes([take]);
          setSelectedId(isOpen.current ? take.id : null);
          setMode(isOpen.current ? 'reviewing' : 'ready');
        },
      });
      // The panel can be closed between the recorder starting and this promise resolving.
      if (abort.signal.aborted) session.current.discard();
    } catch (error) {
      session.current = null;
      controller.current = null;
      busy.current = false;
      if (mounted.current) {
        setMode('ready');
        if (!abort.signal.aborted) setMessage(captureErrorMessage(error));
      }
    }
  };
  const select = (id: string) => {
    if (busy.current) return;
    setSelectedId(id);
    setMode('reviewing');
    setMessage(null);
  };
  const rename = (id: string, name: string) => {
    const cleaned = name.trim().slice(0, 40);
    if (cleaned) setTakes((previous) => previous.map((take) => take.id === id ? { ...take, name: cleaned } : take));
  };
  const remove = (id: string) => {
    if (busy.current) return;
    const take = takes.find((item) => item.id === id);
    if (!take) return;
    URL.revokeObjectURL(take.url);
    urls.current.delete(take.url);
    const remaining = takes.filter((item) => item.id !== id);
    setTakes(remaining);
    if (selectedId === id) {
      const next = remaining.at(-1);
      setSelectedId(next?.id ?? null);
      setMode(next ? 'reviewing' : 'ready');
    }
  };

  return {
    open, mode, takes, elapsed, message, unavailable, nativeCrop,
    selectedTake: takes.find((take) => take.id === selectedId) ?? null,
    show, close, start, stop, select, rename, remove, returnToPrototype,
  };
}

export type SlowdownController = ReturnType<typeof useSlowdown>;
