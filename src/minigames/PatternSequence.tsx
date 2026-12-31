import { useMemo, useState } from 'react';
import type { MiniGameProps } from './WireConnect';

const PADS = [
  { name: 'Red', emoji: '🔴', hex: '#FB7185' },
  { name: 'Blue', emoji: '🔵', hex: '#60A5FA' },
  { name: 'Green', emoji: '🟢', hex: '#34D399' },
  { name: 'Purple', emoji: '🟣', hex: '#C084FC' },
];

export function PatternSequence({ onComplete }: MiniGameProps) {
  // Generate a 5-step sequence of pad indices
  const sequence = useMemo(() => {
    const seq = [0, 2, 1, 3, 1];
    return seq;
  }, []);

  const [progress, setProgress] = useState(0);
  const [mistake, setMistake] = useState(false);

  const handleTap = (padIdx: number) => {
    if (padIdx === sequence[progress]) {
      setMistake(false);
      const next = progress + 1;
      setProgress(next);
      if (next >= sequence.length) {
        setTimeout(onComplete, 250);
      }
    } else {
      setMistake(true);
      setProgress(0);
    }
  };

  return (
    <div className="space-y-5 text-center" data-testid="minigame-sequence">
      <div className="surface-elevated rounded-2xl p-3">
        <p className="text-xs uppercase tracking-wider text-dim font-bold mb-2">Repeat this pattern ({progress}/{sequence.length})</p>
        <div className="flex items-center justify-center gap-2 text-3xl">
          {sequence.map((padIdx, i) => (
            <span
              key={i}
              className={i < progress ? 'opacity-100 scale-110 transition' : i === progress ? 'scale-125 transition' : 'opacity-45 transition'}
            >
              {PADS[padIdx].emoji}
            </span>
          ))}
        </div>
      </div>

      {mistake && <p className="text-sm font-semibold text-[#FB7185]">Oops — wrong pad! Try the sequence from the start.</p>}

      <div className="grid grid-cols-2 gap-3">
        {PADS.map((pad, i) => (
          <button
            key={pad.name}
            type="button"
            aria-label={`Pad ${pad.name}`}
            onClick={() => handleTap(i)}
            className="h-24 rounded-3xl font-display text-lg font-bold flex flex-col items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
            style={{
              backgroundColor: `${pad.hex}28`,
              border: `3px solid ${pad.hex}`,
              color: pad.hex,
            }}
          >
            <span className="text-3xl">{pad.emoji}</span>
            <span>{pad.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
