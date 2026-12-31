import { useEffect, useMemo, useRef } from 'react';
import { MINIGAME_LIST } from '../data/sabotageTasks';
import { WireConnect } from './WireConnect';
import { PatternSequence } from './PatternSequence';
import { HoldAndRelease } from './HoldAndRelease';
import { QuickSort } from './QuickSort';
import { SymbolMatch } from './SymbolMatch';
import { Card } from '../components/ui';

interface MiniGameHostProps {
  taskNumber: number; // 1-based current task in this turn
  totalTasks: number;
  actorName: string;
  isFakeTask: boolean;
  onComplete: () => void;
}

const GAMES = [WireConnect, PatternSequence, HoldAndRelease, QuickSort, SymbolMatch];

export function MiniGameHost({ taskNumber, totalTasks, actorName, isFakeTask, onComplete }: MiniGameHostProps) {
  // Choose a mini-game deterministically per taskNumber so remounts stay consistent
  const gameIdx = useMemo(() => (taskNumber - 1 + actorName.length) % GAMES.length, [taskNumber, actorName]);
  const GameComponent = GAMES[gameIdx];
  const meta = MINIGAME_LIST[gameIdx];

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Anti-stuck safety: never trap a player for more than 45s on a single mini-game
  useEffect(() => {
    const id = setTimeout(() => onCompleteRef.current(), 45_000);
    return () => clearTimeout(id);
  }, [taskNumber, actorName]);

  return (
    <Card accent={isFakeTask ? '#FB923C' : '#34D399'} className="space-y-4" data-testid="minigame-host">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#34D399]/20 text-[#34D399]">
          Task {taskNumber} of {totalTasks}
        </span>
        <span className="text-xs text-dim font-semibold">Only {actorName} plays</span>
      </div>
      <div className="text-center">
        <h3 className="font-display text-xl font-bold text-main">
          {meta.icon} {meta.name}
        </h3>
        <p className="text-xs sm:text-sm text-dim mt-1">{meta.instructions}</p>
      </div>
      <GameComponent onComplete={onComplete} />
    </Card>
  );
}
