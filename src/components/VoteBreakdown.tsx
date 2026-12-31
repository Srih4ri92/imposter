import { useState } from 'react';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import type { VoteRevealMode } from '../engine/types';
import type { Vote } from '../engine/voting';
import { Button } from './ui';

export interface VoteBreakdownPlayer {
  id: string;
  name: string;
  avatar?: string;
}

interface VoteBreakdownProps {
  /** Completed ballots for the vote being inspected (first ballot + any revote). */
  ballots: Vote[][];
  players: VoteBreakdownPlayer[];
  accent: string;
  /** Defaults to 'tap' when omitted (e.g. older saved sessions). */
  mode?: VoteRevealMode;
  compact?: boolean;
}

/**
 * Shows per-voter choices ("who voted for whom") after voting has finished.
 * Never mount this while phase === 'voting' — callers only render it on vote-result,
 * elimination/eject reveal, and post-round history screens.
 */
export function VoteBreakdown({ ballots, players, accent, mode = 'tap', compact = false }: VoteBreakdownProps) {
  const [open, setOpen] = useState(mode === 'auto');
  if (mode === 'hidden') return null;

  const nonEmptyBallots = ballots.filter((b) => b.length > 0);
  if (nonEmptyBallots.length === 0) return null;

  const playerMap = new Map(players.map((p) => [p.id, p]));

  return (
    <div
      className={`rounded-2xl surface-elevated space-y-3 text-left ${compact ? 'p-2.5 mt-2' : 'p-3.5'}`}
      data-testid="vote-breakdown"
    >
      <Button
        variant="secondary"
        size="sm"
        fullWidth
        accent={accent}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        data-testid="vote-breakdown-toggle"
      >
        {open ? <EyeOff size={16} /> : <Eye size={16} />}
        {open ? 'Hide Who Voted for Whom' : 'Reveal Who Voted for Whom'}
      </Button>

      {open && (
        <div className="space-y-3" data-testid="vote-breakdown-list">
          {nonEmptyBallots.map((ballot, bIdx) => (
            <div key={bIdx} className="space-y-1.5">
              {nonEmptyBallots.length > 1 && (
                <p className="text-[11px] font-bold uppercase tracking-wider text-dim">
                  {bIdx === 0 ? 'Initial Vote' : 'Revote'}
                </p>
              )}
              <ul className="space-y-1.5">
                {ballot.map((v, vIdx) => {
                  const voter = playerMap.get(v.voterId);
                  const target = v.targetId === 'skip' ? undefined : playerMap.get(v.targetId);
                  const voterLabel = `${voter?.avatar ? `${voter.avatar} ` : ''}${voter?.name ?? 'Unknown'}`;
                  const targetLabel =
                    v.targetId === 'skip'
                      ? '⏭️ Skip Vote'
                      : `${target?.avatar ? `${target.avatar} ` : ''}${target?.name ?? 'Unknown'}`;
                  return (
                    <li
                      key={`${v.voterId}-${vIdx}`}
                      className={`flex items-center justify-between gap-2 rounded-xl bg-elevated px-3 ${compact ? 'py-1.5 text-xs' : 'py-2 text-sm'}`}
                      data-testid="vote-breakdown-row"
                      data-voter-id={v.voterId}
                      data-target-id={v.targetId}
                      aria-label={
                        v.targetId === 'skip'
                          ? `${voter?.name ?? 'Unknown'} voted to Skip`
                          : `${voter?.name ?? 'Unknown'} voted for ${target?.name ?? 'Unknown'}`
                      }
                    >
                      <span className="font-semibold text-main truncate">{voterLabel}</span>
                      <ArrowRight size={14} className="shrink-0 text-dim" aria-hidden="true" />
                      <span
                        className="font-semibold truncate px-2 py-0.5 rounded-lg"
                        style={
                          v.targetId === 'skip'
                            ? { backgroundColor: '#FBBF2422', color: '#FBBF24' }
                            : { backgroundColor: `${accent}22`, color: accent }
                        }
                      >
                        {targetLabel}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
