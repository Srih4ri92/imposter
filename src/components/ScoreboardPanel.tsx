import { Trophy } from 'lucide-react';
import type { SessionData } from '../store/useSessionStore';
import { Card } from './ui';

export function ScoreboardPanel({ session, title = 'Session Scoreboard' }: { session: SessionData; title?: string }) {
  const sorted = [...session.players]
    .map((p) => ({
      ...p,
      points: session.scores[p.id] ?? 0,
      delta: session.round.phase === 'round-over' ? (session.lastRoundPoints[p.id] ?? 0) : 0,
    }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

  return (
    <Card data-testid="scoreboard-panel">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display font-bold text-base sm:text-lg text-main flex items-center gap-2">
          <Trophy size={18} className="text-[#FBBF24]" /> {title}
        </h3>
        <span className="text-xs text-dim font-semibold">{session.completedRounds} round{session.completedRounds === 1 ? '' : 's'} done</span>
      </div>
      <ul className="space-y-2">
        {sorted.map((p, idx) => (
          <li key={p.id} className="flex items-center justify-between surface-elevated rounded-2xl px-3 py-2">
            <div className="flex items-center gap-2.5">
              <span className="w-6 text-center font-display font-bold text-sm text-dim">{idx + 1}</span>
              <span className="text-xl">{p.avatar}</span>
              <span className="font-semibold text-main text-sm">{p.name}</span>
            </div>
            <div className="flex items-center gap-2">
              {session.round.phase === 'round-over' && p.delta > 0 && (
                <span className="text-xs font-bold text-[#34D399]">+{p.delta}</span>
              )}
              <span className="font-display font-bold text-lg text-main">{p.points}</span>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
