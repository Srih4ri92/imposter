import { useEffect, useRef, useState } from 'react';
import { getContrastText } from './ui';

interface HoldButtonProps {
  label: string;
  holdingLabel?: string;
  holdMs?: number;
  accent?: string;
  onComplete: () => void;
  resetKey?: unknown;
  disabled?: boolean;
  className?: string;
}

export function HoldButton({
  label,
  holdingLabel = 'Keep holding…',
  holdMs = 700,
  accent = '#A855F7',
  onComplete,
  resetKey,
  disabled = false,
  className = '',
}: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const cancel = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  };

  useEffect(() => {
    cancel();
  }, [resetKey]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') cancel();
    };
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', onVis);
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const begin = () => {
    if (disabled || holding) return;
    setHolding(true);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onCompleteRef.current();
    }, holdMs);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      data-testid="hold-button"
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button !== undefined && e.button !== 0) return;
        begin();
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          cancel();
        }
      }}
      className={`relative overflow-hidden w-full min-h-[68px] rounded-3xl font-display text-lg font-bold select-none touch-none cursor-pointer transition-transform active:scale-[0.98] disabled:opacity-40 ${className}`}
      style={{
        backgroundColor: holding ? accent : `${accent}22`,
        color: holding ? getContrastText(accent) : accent,
        border: `2px solid ${accent}`,
        boxShadow: `0 0 30px -8px ${accent}66`,
      }}
    >
      <span
        className="absolute inset-y-0 left-0 pointer-events-none"
        style={{
          width: holding ? '100%' : '0%',
          backgroundColor: holding ? 'rgba(255,255,255,0.16)' : accent,
          opacity: holding ? 1 : 0.18,
          transition: holding ? `width ${holdMs}ms linear` : 'none',
        }}
      />
      <span className="relative z-10 px-4">{holding ? holdingLabel : label}</span>
    </button>
  );
}
