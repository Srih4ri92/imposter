import { Play, Pause, RotateCcw, Plus } from 'lucide-react';
import { useWallClockTimer } from '../hooks/useWallClockTimer';
import { Button } from './ui';

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface TimerRingProps {
  seconds: number;
  accent?: string;
  onTimeUp?: () => void;
  compact?: boolean;
}

export function TimerRing({ seconds, accent = '#A855F7', onTimeUp, compact = false }: TimerRingProps) {
  const { remainingSeconds, isRunning, start, pause, addSeconds, reset } = useWallClockTimer(seconds, {
    onTimeUp,
  });

  const r = compact ? 42 : 58;
  const stroke = compact ? 7 : 9;
  const size = (r + stroke) * 2;
  const circ = 2 * Math.PI * r;
  const ratio = seconds > 0 ? Math.min(1, remainingSeconds / seconds) : 0;
  const dashOffset = circ * (1 - ratio);
  const isLow = remainingSeconds <= 10 && remainingSeconds > 0;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--elevated)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={remainingSeconds === 0 ? '#FB7185' : isLow ? '#FBBF24' : accent}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 0.2s linear' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            data-testid="timer-value"
            className={`font-display font-bold text-main ${compact ? 'text-xl' : 'text-3xl'} ${isLow ? 'text-[#FBBF24]' : ''}`}
          >
            {formatTimer(remainingSeconds)}
          </span>
          <span className="text-[10px] uppercase tracking-wider text-dim font-semibold">
            {remainingSeconds === 0 ? 'Time up!' : isRunning ? 'Running' : 'Paused'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          size="sm"
          variant="elevated"
          onClick={() => (isRunning ? pause() : start())}
          aria-label={isRunning ? 'Pause timer' : 'Start timer'}
        >
          {isRunning ? <Pause size={16} /> : <Play size={16} />}
          {isRunning ? 'Pause' : remainingSeconds === 0 ? 'Restart' : 'Start'}
        </Button>
        <Button size="sm" variant="elevated" onClick={() => addSeconds(30)} aria-label="Add 30 seconds">
          <Plus size={14} /> 30s
        </Button>
        <Button size="sm" variant="ghost" onClick={() => reset(seconds)} aria-label="Reset timer">
          <RotateCcw size={15} /> Reset
        </Button>
      </div>
    </div>
  );
}
