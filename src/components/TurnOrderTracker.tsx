import { ArrowRight, MessageCircle } from 'lucide-react';
import type { SessionPlayer } from '../engine/types';
import { Button, Card } from './ui';

interface TurnOrderTrackerProps {
  players: SessionPlayer[];
  turnOrder: string[];
  currentSpeakerIndex: number;
  onNextSpeaker: () => void;
  onSkipToDiscussion: () => void;
  accent: string;
  roundLabel: string;
  actionHint: string;
}

export function TurnOrderTracker({
  players,
  turnOrder,
  currentSpeakerIndex,
  onNextSpeaker,
  onSkipToDiscussion,
  accent,
  roundLabel,
  actionHint,
}: TurnOrderTrackerProps) {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const currentId = turnOrder[currentSpeakerIndex];
  const currentPlayer = currentId ? playerMap.get(currentId) : undefined;
  const isLast = currentSpeakerIndex >= turnOrder.length - 1;

  return (
    <div className="space-y-4">
      <Card accent={accent} className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full inline-block" style={{ backgroundColor: `${accent}22`, color: accent }}>
          {roundLabel}
        </span>
        {currentPlayer && (
          <div className="py-2">
            <div className="text-5xl mb-2">{currentPlayer.avatar}</div>
            <h2 className="font-display text-3xl font-bold text-main">{currentPlayer.name}</h2>
            <p className="text-dim text-sm mt-1">{actionHint}</p>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
          <Button fullWidth size="lg" accent={accent} onClick={onNextSpeaker}>
            {isLast ? <MessageCircle size={20} /> : <ArrowRight size={20} />}
            {isLast ? 'Finish — Go to Discussion' : 'Next Speaker'}
          </Button>
          <Button variant="secondary" onClick={onSkipToDiscussion}>
            Skip to Vote
          </Button>
        </div>
      </Card>

      <Card>
        <h3 className="font-display font-semibold text-sm text-dim uppercase tracking-wider mb-3">Speaking Order</h3>
        <div className="flex flex-wrap gap-2">
          {turnOrder.map((id, idx) => {
            const p = playerMap.get(id);
            if (!p) return null;
            const isCurrent = idx === currentSpeakerIndex;
            const isDone = idx < currentSpeakerIndex;
            return (
              <div
                key={`${id}-${idx}`}
                className={`px-3 py-2 rounded-2xl flex items-center gap-1.5 text-sm font-semibold border transition ${
                  isCurrent ? 'scale-105' : isDone ? 'opacity-50' : ''
                }`}
                style={{
                  backgroundColor: isCurrent ? `${accent}28` : 'var(--elevated)',
                  borderColor: isCurrent ? accent : 'var(--border)',
                  color: isCurrent ? accent : 'var(--text)',
                }}
              >
                <span>{p.avatar}</span>
                <span>{p.name}</span>
                {isDone && <span className="text-xs">✓</span>}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
