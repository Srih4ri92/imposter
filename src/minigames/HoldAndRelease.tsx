import { useEffect, useRef, useState } from 'react';
import type { MiniGameProps } from './WireConnect';
import { Button } from '../components/ui';

const TARGET_MIN = 50;
const TARGET_MAX = 80;

export function HoldAndRelease({ onComplete }: MiniGameProps) {
  const [charge, setCharge] = useState(0);
  const [status, setStatus] = useState<'idle' | 'overheated' | 'too-low' | 'done'>('idle');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chargeRef = useRef(0);
  chargeRef.current = charge;

  const stopTimer = () => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => () => stopTimer(), []);

  const evaluateRelease = () => {
    stopTimer();
    const val = chargeRef.current;
    if (val >= TARGET_MIN && val <= TARGET_MAX) {
      setStatus('done');
      setTimeout(onComplete, 250);
    } else if (val >= 100) {
      setStatus('overheated');
      setCharge(0);
    } else {
      setStatus('too-low');
    }
  };

  const startCharge = () => {
    if (status === 'done') return;
    stopTimer();
    intervalRef.current = setInterval(() => {
      setCharge((prev) => {
        const next = Math.min(100, prev + 2);
        if (next >= 100) {
          stopTimer();
          setStatus('overheated');
        }
        return next;
      });
    }, 40);
  };

  const inZone = charge >= TARGET_MIN && charge <= TARGET_MAX;

  return (
    <div className="space-y-5 text-center" data-testid="minigame-hold">
      <p className="text-sm text-dim">
        Target zone: <strong className="text-[#34D399]">50% – 80%</strong>. Hold the button or tap Pulse to charge, then release!
      </p>

      <div className="surface-elevated rounded-2xl p-4 space-y-3">
        <div className="relative h-8 rounded-full bg-[var(--bg)] overflow-hidden border border-theme">
          <div
            className="absolute inset-y-0 bg-[#34D399]/30 border-x-2 border-[#34D399]"
            style={{ left: `${TARGET_MIN}%`, width: `${TARGET_MAX - TARGET_MIN}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-75"
            style={{
              width: `${charge}%`,
              backgroundColor: inZone ? '#34D399' : charge > TARGET_MAX ? '#FB7185' : '#A855F7',
            }}
          />
        </div>
        <div className="font-display text-2xl font-bold text-main">{charge}%</div>
        {status === 'overheated' && <p className="text-sm font-semibold text-[#FB7185]">Overheated! Power reset — try again.</p>}
        {status === 'too-low' && <p className="text-sm font-semibold text-[#FBBF24]">Not charged enough — aim for the green zone!</p>}
        {status === 'done' && <p className="text-sm font-semibold text-[#34D399]">Power core stabilized! ✓</p>}
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
        <button
          type="button"
          aria-label="Hold to charge power"
          onPointerDown={startCharge}
          onPointerUp={evaluateRelease}
          onPointerLeave={() => {
            if (intervalRef.current !== null) evaluateRelease();
          }}
          className="flex-1 min-h-[64px] rounded-2xl font-display font-bold text-lg text-white bg-[#A855F7] active:scale-95 transition select-none touch-none cursor-pointer"
        >
          ⚡ Hold to Charge
        </button>
        <Button
          variant="elevated"
          size="lg"
          onClick={() => {
            if (status === 'done') return;
            setCharge((c) => Math.min(100, c + 20));
            setStatus('idle');
          }}
        >
          +20% Pulse
        </Button>
        <Button variant="outline" accent="#34D399" size="lg" onClick={evaluateRelease}>
          Lock Charge
        </Button>
      </div>
    </div>
  );
}
