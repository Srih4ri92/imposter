import { ArrowRight } from 'lucide-react';
import type { SessionPlayer, VoteRevealMode } from '../engine/types';
import { tallyVotes, type Vote, type VoteResolution } from '../engine/voting';
import { Button, Card } from './ui';
import { VoteBreakdown } from './VoteBreakdown';

interface VoteResultPanelProps {
  players: SessionPlayer[];
  resolution: VoteResolution;
  votes: Vote[];
  accent: string;
  onContinue: () => void;
  continueLabel?: string;
  voteReveal?: VoteRevealMode;
  ballots?: Vote[][];
}

export function VoteResultPanel({
  players,
  resolution,
  votes,
  accent,
  onContinue,
  continueLabel = 'Continue',
  voteReveal = 'tap',
  ballots,
}: VoteResultPanelProps) {
  const counts = tallyVotes(votes);
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const sortedTargets = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const maxVotes = Math.max(1, ...sortedTargets.map(([, c]) => c));

  let headline = '';
  let subtext = '';

  if (resolution.type === 'eliminate') {
    const p = playerMap.get(resolution.targetId);
    headline = `🎯 ${p?.name ?? 'Player'} received the most votes!`;
    subtext = 'Moving to the elimination result…';
  } else if (resolution.type === 'skip') {
    headline = '⏭️ The group voted to Skip!';
    subtext = 'Nobody is eliminated this round.';
  } else if (resolution.type === 'revote') {
    const names = resolution.candidateIds.map((id) => playerMap.get(id)?.name ?? 'Player').join(' vs ');
    headline = `⚖️ It's a tie: ${names}!`;
    subtext = 'One revote between the tied players only (Skip is still allowed).';
  } else {
    headline = resolution.reason === 'tie' ? '⚖️ Still tied — no elimination!' : 'No majority reached — no elimination.';
    subtext = 'The game moves on to a fresh round of clues/descriptions.';
  }

  return (
    <Card accent={accent} className="space-y-5" data-testid="vote-result-panel">
      <div className="text-center space-y-1">
        <h2 className="font-display text-2xl font-bold text-main">{headline}</h2>
        <p className="text-sm text-dim">{subtext}</p>
      </div>

      <div className="space-y-2.5">
        {sortedTargets.length === 0 && <p className="text-center text-dim text-sm">No votes recorded.</p>}
        {sortedTargets.map(([targetId, count]) => {
          const label = targetId === 'skip' ? '⏭️ Skip' : `${playerMap.get(targetId)?.avatar ?? ''} ${playerMap.get(targetId)?.name ?? 'Unknown'}`;
          const pct = Math.round((count / maxVotes) * 100);
          return (
            <div key={targetId} className="space-y-1">
              <div className="flex justify-between text-sm font-semibold text-main">
                <span>{label}</span>
                <span>{count} vote{count === 1 ? '' : 's'}</span>
              </div>
              <div className="h-3 rounded-full bg-elevated overflow-hidden surface-elevated !border-0">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: targetId === 'skip' ? '#FBBF24' : accent,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <VoteBreakdown
        ballots={ballots && ballots.length > 0 ? ballots : [votes]}
        players={players}
        accent={accent}
        mode={voteReveal}
      />

      <Button fullWidth size="lg" accent={accent} onClick={onContinue}>
        {continueLabel} <ArrowRight size={20} />
      </Button>
    </Card>
  );
}
