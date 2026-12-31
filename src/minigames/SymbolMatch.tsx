import { useMemo, useState } from 'react';
import type { MiniGameProps } from './WireConnect';

const TARGET = '⭐';
const SYMBOLS = ['🌙', '☀️', '☁️', '⭐'];

export function SymbolMatch({ onComplete }: MiniGameProps) {
  const cells = useMemo(() => {
    // 16 cells with exactly 5 stars at fixed shuffled positions
    const layout = [
      '🌙', '⭐', '☀️', '☁️',
      '☁️', '☀️', '⭐', '🌙',
      '⭐', '☁️', '🌙', '⭐',
      '☀️', '⭐', '☁️', '☀️',
    ];
    void SYMBOLS;
    return layout;
  }, []);

  const totalTargets = cells.filter((c) => c === TARGET).length;
  const [found, setFound] = useState<number[]>([]);

  const handleTap = (idx: number) => {
    if (cells[idx] !== TARGET || found.includes(idx)) return;
    const next = [...found, idx];
    setFound(next);
    if (next.length === totalTargets) {
      setTimeout(onComplete, 250);
    }
  };

  return (
    <div className="space-y-4 text-center" data-testid="minigame-match">
      <div className="surface-elevated rounded-2xl py-3 px-4 inline-flex items-center gap-3 mx-auto">
        <span className="text-sm text-dim font-semibold">Find all:</span>
        <span className="text-3xl">{TARGET}</span>
        <span className="font-display font-bold text-lg text-main">{found.length}/{totalTargets}</span>
      </div>
      <div className="grid grid-cols-4 gap-2.5 max-w-xs mx-auto">
        {cells.map((sym, idx) => {
          const isFound = found.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={isFound}
              aria-label={`Cell ${idx + 1} ${sym}`}
              onClick={() => handleTap(idx)}
              className={`aspect-square rounded-2xl text-3xl flex items-center justify-center transition cursor-pointer ${isFound ? 'ring-2 ring-[#34D399] bg-[#34D399]/20' : 'surface-elevated active:scale-95'}`}
            >
              {sym}
            </button>
          );
        })}
      </div>
    </div>
  );
}
