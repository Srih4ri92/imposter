import { useMemo, useState } from 'react';

export interface MiniGameProps {
  onComplete: () => void;
}

const WIRE_COLORS = [
  { name: 'Red', hex: '#FB7185' },
  { name: 'Blue', hex: '#60A5FA' },
  { name: 'Green', hex: '#34D399' },
  { name: 'Yellow', hex: '#FBBF24' },
];

export function WireConnect({ onComplete }: MiniGameProps) {
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<string[]>([]);

  const rightOrder = useMemo(() => {
    // Deterministic fixed permutation [2, 0, 3, 1] so layout is scrambled without random re-mounts
    const perm = [2, 0, 3, 1];
    return perm.map((idx) => WIRE_COLORS[idx]);
  }, []);

  const handleRight = (colorName: string) => {
    if (matched.includes(colorName)) return;
    if (selectedLeft !== null && WIRE_COLORS[selectedLeft].name === colorName) {
      const next = [...matched, colorName];
      setMatched(next);
      setSelectedLeft(null);
      if (next.length === WIRE_COLORS.length) {
        setTimeout(onComplete, 250);
      }
    } else {
      setSelectedLeft(null);
    }
  };

  return (
    <div className="space-y-4" data-testid="minigame-wires">
      <div className="flex justify-between items-center text-sm font-semibold text-dim">
        <span>Matched {matched.length} / 4</span>
        <span>{selectedLeft !== null ? `Selected: ${WIRE_COLORS[selectedLeft].name}` : 'Tap a wire on the left'}</span>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-3">
          {WIRE_COLORS.map((c, i) => {
            const isDone = matched.includes(c.name);
            const isSel = selectedLeft === i;
            return (
              <button
                key={c.name}
                type="button"
                disabled={isDone}
                aria-label={`Wire ${c.name}`}
                onClick={() => setSelectedLeft(i)}
                className={`w-full h-14 rounded-2xl border-4 font-bold transition cursor-pointer ${isDone ? 'opacity-35' : ''}`}
                style={{
                  backgroundColor: `${c.hex}25`,
                  borderColor: isSel ? '#FFFFFF' : c.hex,
                  color: c.hex,
                }}
              >
                {c.name} Wire {isDone ? '✓' : ''}
              </button>
            );
          })}
        </div>
        <div className="space-y-3">
          {rightOrder.map((c) => {
            const isDone = matched.includes(c.name);
            return (
              <button
                key={c.name}
                type="button"
                disabled={isDone}
                aria-label={`Socket ${c.name}`}
                onClick={() => handleRight(c.name)}
                className={`w-full h-14 rounded-2xl font-bold transition cursor-pointer ${isDone ? 'opacity-35' : ''}`}
                style={{
                  backgroundColor: isDone ? c.hex : c.hex,
                  color: '#0B0E1A',
                  boxShadow: `0 0 18px -4px ${c.hex}`,
                }}
              >
                ⚡ {c.name} {isDone ? '✓' : ''}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
