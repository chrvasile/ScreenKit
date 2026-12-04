import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { FRAME_STEP } from './types';
import type { SlowdownTake } from './types';

/** Plays back a recorded take: scrubbing, speed, loop and frame-by-frame stepping. */
export function useSlowdownPlayback(videoRef: RefObject<HTMLVideoElement | null>, take: SlowdownTake | null) {
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const speedRef = useRef(speed);
  const loopRef = useRef(loop);
  speedRef.current = speed;
  loopRef.current = loop;
  const takeId = take?.id;
  const recordedDuration = take?.duration ?? 0;

  useEffect(() => {
    setTime(0);
    setDuration(recordedDuration);
    setPlaying(false);
    setError(null);
    setLoading(Boolean(takeId));
    pendingSeek.current = null;
    const video = videoRef.current;
    if (!video || !takeId) return;
    let frame = 0;
    let probingDuration = false;
    let disposed = false;
    let timeout = 0;
    video.playbackRate = speedRef.current;
    video.loop = loopRef.current;
    const fail = () => {
      window.clearTimeout(timeout);
      video.pause();
      setLoading(false);
      setError('This take couldn’t be played. Delete it, or go back to the live prototype and record another.');
    };
    const updateDuration = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) setDuration(video.duration);
    };
    const loaded = () => {
      updateDuration();
      if (!Number.isFinite(video.duration)) {
        // Chromium's MediaRecorder WebM blobs may omit duration/index metadata.
        // Seeking beyond the end makes the decoder resolve the real duration.
        // Normalize once before exposing the timeline.
        probingDuration = true;
        video.currentTime = Number.MAX_SAFE_INTEGER;
      } else {
        setLoading(false);
        window.clearTimeout(timeout);
      }
    };
    const seeked = () => {
      if (probingDuration) {
        probingDuration = false;
        updateDuration();
        video.currentTime = 0;
        return;
      }
      if (pendingSeek.current !== null) {
        const requested = pendingSeek.current;
        pendingSeek.current = null;
        if (Math.abs(video.currentTime - requested) > 0.001) {
          video.currentTime = requested;
          return;
        }
      }
      window.clearTimeout(timeout);
      setLoading(false);
      setTime(video.currentTime);
    };
    const tick = () => {
      if (!video.seeking) setTime(video.currentTime);
      if (!video.paused && !disposed) frame = requestAnimationFrame(tick);
    };
    const onPlay = () => { setPlaying(true); cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); };
    const onPause = () => { setPlaying(false); cancelAnimationFrame(frame); };
    const onEnded = () => { setPlaying(false); setTime(video.currentTime); };
    const timeUpdate = () => { if (!video.seeking && pendingSeek.current === null && !probingDuration) setTime(video.currentTime); };
    video.addEventListener('loadedmetadata', loaded);
    video.addEventListener('durationchange', updateDuration);
    video.addEventListener('seeked', seeked);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    video.addEventListener('timeupdate', timeUpdate);
    video.addEventListener('error', fail);
    timeout = window.setTimeout(fail, 10000);
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) loaded();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
      video.removeEventListener('loadedmetadata', loaded);
      video.removeEventListener('durationchange', updateDuration);
      video.removeEventListener('seeked', seeked);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('timeupdate', timeUpdate);
      video.removeEventListener('error', fail);
      video.pause();
    };
  }, [takeId, recordedDuration, videoRef]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      videoRef.current.loop = loop;
    }
  }, [speed, loop, videoRef]);

  const seek = useCallback((requested: number) => {
    const video = videoRef.current;
    if (!video || loading || error) return;
    video.pause();
    const next = Math.max(0, Math.min(duration, requested));
    setTime(next);
    if (video.seeking) pendingSeek.current = next;
    else video.currentTime = next;
  }, [duration, error, loading, videoRef]);
  const play = () => {
    const video = videoRef.current;
    if (!video || loading || error) return;
    if (video.ended || video.currentTime >= duration) video.currentTime = 0;
    void video.play().catch(() => {
      if (videoRef.current === video) setError('Playback couldn’t start. Go back to the live prototype or pick another take.');
    });
  };
  const togglePlay = () => {
    const video = videoRef.current;
    if (video?.paused) play();
    else video?.pause();
  };
  const replay = () => {
    const video = videoRef.current;
    if (!video || loading || error) return;
    pendingSeek.current = null;
    video.currentTime = 0;
    play();
  };

  /** Moves one recorded frame backwards (-1) or forwards (1), pausing first. */
  const step = (direction: -1 | 1) => seek(time + direction * FRAME_STEP);

  return { time, duration, playing, loading, error, speed, loop, setSpeed, setLoop, seek, step, togglePlay, replay };
}

export type SlowdownPlaybackController = ReturnType<typeof useSlowdownPlayback>;
