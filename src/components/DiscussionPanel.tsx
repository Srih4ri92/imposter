import { Vote } from 'lucide-react';
import { Button, Card } from './ui';
import { TimerRing } from './TimerRing';
import { ScoreboardPanel } from './ScoreboardPanel';
import type { SessionData } from '../store/useSessionStore';

export function DiscussionPanel({
  seconds,
  accent,
  onStartVoting,
  title = 'Discussion Time!',
  subtitle = 'Debate the clues out loud. Who sounded suspicious?',
  session,
}: {
  seconds: number;
  accent: string;
  onStartVoting: () => void;
  title?: string;
  subtitle?: string;
  session?: SessionData | null;
}) {
  return (
    <div className="space-y-4">
      <Card accent={accent} className="text-center space-y-4" data-testid="discussion-panel">
        <span
          className="text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full inline-block"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          Open Debate
        </span>
        <h2 className="font-display text-3xl font-bold text-main">{title}</h2>
        <p className="text-sm text-dim">{subtitle}</p>
        <TimerRing seconds={seconds} accent={accent} />
        <Button fullWidth size="xl" accent={accent} onClick={onStartVoting} data-testid="start-voting-button">
          <Vote size={22} /> Start Voting
        </Button>
      </Card>
      {session && session.completedRounds > 0 && <ScoreboardPanel session={session} />}
    </div>
  );
}
