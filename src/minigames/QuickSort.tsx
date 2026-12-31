import { useMemo, useState } from 'react';
import type { MiniGameProps } from './WireConnect';

const NUMBERS = [3, 8, 1, 6, 2, 9];

export function QuickSort({ onComplete }: MiniGameProps) {
  const sorted = useMemo(() => [...NUMBERS].sort((a, b) => a - b), []);
  const [nextIdx, setNextIdx] = useState(0);
  const [wrong, setWrong] = useState(false);

  const handleTap = (n: number) => {
    if (n === sorted[nextIdx]) {
      setWrong(false);
      const next = nextIdx + 1;
      setNextIdx(next);
      if (next >= sorted.length) {
        setTimeout(onComplete, 250);
      }
    } else {
      setWrong(true);
    }
  };

  return (
    <div className="space-y-5 text-center" data-testid="minigame-sort">
      <p className="text-sm text-dim">Tap numbers in ascending order — smallest first!</p>
      <div className="text-sm font-semibold text-main">
        Progress: <span data-testid="sort-progress">{nextIdx}</span> / {sorted.length}
      </div>
      {wrong && <p className="text-sm font-semibold text-[#FB7185]">Too high! Find a smaller number next.</p>}
      <div className="grid grid-cols-3 gap-3">
        {NUMBERS.map((n) => {
          const done = sorted.indexOf(n) < nextIdx;
          return (
            <button
              key={n}
              type="button"
              disabled={done}
              aria-label={`Number ${n}`}
              onClick={() => handleTap(n)}
              className={`h-20 rounded-3xl font-display text-3xl font-bold transition cursor-pointer ${done ? 'opacity-30' : 'active:scale-95'}`}
              style={{
                backgroundColor: done ? 'rgba(52,211,153,0.2)' : 'var(--elevated)',
                border: `2px solid ${done ? '#34D399' : '#A855F7'}`,
                color: 'var(--text)',
              }}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}
