import { useCallback, useEffect, useRef, useState } from 'react';
import { playSound } from '../utils/sound';
import { vibrate } from '../utils/haptics';

export interface UseWallClockTimerOptions {
  onTimeUp?: () => void;
  playAlerts?: boolean;
  intervalMs?: number;
}

export function useWallClockTimer(initialSeconds: number, options: UseWallClockTimerOptions = {}) {
  const [remainingSeconds, setRemainingSeconds] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const remainingMsRef = useRef(initialSeconds * 1000);
  const endAtRef = useRef<number | null>(null);

  const onTimeUpRef = useRef(options.onTimeUp);
  onTimeUpRef.current = options.onTimeUp;
  const playAlerts = options.playAlerts ?? true;
  const intervalMs = options.intervalMs ?? 200;

  const tick = useCallback(() => {
    if (endAtRef.current === null) return;
    const now = Date.now();
    const msLeft = Math.max(0, endAtRef.current - now);
    remainingMsRef.current = msLeft;
    const secs = Math.ceil(msLeft / 1000);
    setRemainingSeconds((prev) => {
      if (playAlerts && secs !== prev && secs <= 10 && secs > 0) {
        playSound('tick');
      }
      return secs;
    });
    if (msLeft <= 0) {
      endAtRef.current = null;
      setIsRunning(false);
      if (playAlerts) {
        playSound('timeup');
        vibrate([120, 60, 120]);
      }
      onTimeUpRef.current?.();
    }
  }, [playAlerts]);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [isRunning, intervalMs, tick]);

  const start = useCallback(() => {
    if (remainingMsRef.current <= 0) {
      remainingMsRef.current = initialSeconds * 1000;
    }
    endAtRef.current = Date.now() + remainingMsRef.current;
    setIsRunning(true);
  }, [initialSeconds]);

  const pause = useCallback(() => {
    if (endAtRef.current !== null) {
      remainingMsRef.current = Math.max(0, endAtRef.current - Date.now());
      endAtRef.current = null;
    }
    setRemainingSeconds(Math.ceil(remainingMsRef.current / 1000));
    setIsRunning(false);
  }, []);

  const addSeconds = useCallback(
    (deltaSeconds: number) => {
      const deltaMs = deltaSeconds * 1000;
      if (endAtRef.current !== null) {
        endAtRef.current += deltaMs;
        const msLeft = Math.max(0, endAtRef.current - Date.now());
        remainingMsRef.current = msLeft;
        setRemainingSeconds(Math.ceil(msLeft / 1000));
        if (msLeft === 0) {
          endAtRef.current = null;
          setIsRunning(false);
          onTimeUpRef.current?.();
        }
      } else {
        remainingMsRef.current = Math.max(0, remainingMsRef.current + deltaMs);
        setRemainingSeconds(Math.ceil(remainingMsRef.current / 1000));
      }
    },
    [],
  );

  const reset = useCallback(
    (seconds: number = initialSeconds) => {
      endAtRef.current = null;
      remainingMsRef.current = Math.max(0, seconds) * 1000;
      setRemainingSeconds(Math.max(0, seconds));
      setIsRunning(false);
    },
    [initialSeconds],
  );

  return { remainingSeconds, isRunning, start, pause, addSeconds, reset };
}
