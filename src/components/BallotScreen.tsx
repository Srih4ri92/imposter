import { useEffect, useState } from 'react';
import { Vote as VoteIcon, Users, ShieldCheck, EyeOff } from 'lucide-react';
import type { VotingMode } from '../engine/types';
import type { SessionPlayer } from '../engine/types';
import type { Vote } from '../engine/voting';
import { isTargetAllowed } from '../engine/ballot';
import { HoldButton } from './HoldButton';
import { Button, Card, inputClass } from './ui';

interface BallotScreenProps {
  players: SessionPlayer[];
  aliveIds: string[];
  votingVoterIds: string[];
  currentVoterIndex: number;
  revoteCandidateIds: string[] | null;
  isRevote: boolean;
  votingMode: VotingMode;
  accent: string;
  lightsOut?: boolean;
  onCastVote: (voterId: string, targetId: string) => void;
  onSubmitVotes: (votes: Vote[]) => void;
  onChangeVotingMode?: (mode: VotingMode) => void;
}

export function BallotScreen({
  players,
  aliveIds,
  votingVoterIds,
  currentVoterIndex,
  revoteCandidateIds,
  isRevote,
  votingMode,
  accent,
  lightsOut = false,
  onCastVote,
  onSubmitVotes,
  onChangeVotingMode,
}: BallotScreenProps) {
  const [ballotOpen, setBallotOpen] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [openSelections, setOpenSelections] = useState<Record<string, string>>({});

  useEffect(() => {
    setBallotOpen(false);
    setSelectedTarget(null);
  }, [currentVoterIndex, votingVoterIds.join(',')]);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const progressLabel = `Ballot ${Math.min(currentVoterIndex + 1, votingVoterIds.length)} of ${votingVoterIds.length}`;

  const getCandidatesFor = (voterId: string) =>
    players.filter((p) =>
      isTargetAllowed(p.id, voterId, aliveIds, revoteCandidateIds, false),
    );

  if (votingMode === 'open') {
    const remainingVoters = votingVoterIds
      .slice(currentVoterIndex)
      .map((id) => playerMap.get(id))
      .filter((p): p is SessionPlayer => Boolean(p));

    const handleSubmit = () => {
      const votes: Vote[] = remainingVoters.map((v) => ({
        voterId: v.id,
        targetId: openSelections[v.id] ?? 'skip',
      }));
      setOpenSelections({});
      onSubmitVotes(votes);
    };

    return (
      <Card accent={accent} className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-main flex items-center gap-2">
            <Users size={20} style={{ color: accent }} /> Open Group Vote
          </h2>
          {onChangeVotingMode && (
            <Button size="sm" variant="ghost" onClick={() => onChangeVotingMode('secret')}>
              Use Secret Ballot
            </Button>
          )}
        </div>
        {isRevote && (
          <div className="rounded-2xl px-3 py-2 text-sm font-semibold" style={{ backgroundColor: `${accent}20`, color: accent }}>
            Revote round — only tied candidates can be chosen (or Skip).
          </div>
        )}
        {lightsOut && (
          <p className="text-xs text-dim">🔦 Lights Out is active — vote tallies stay hidden until results!</p>
        )}
        <p className="text-sm text-dim">Record each voter's choice. Default is Skip if unchanged.</p>

        <div className="space-y-2.5">
          {remainingVoters.map((v) => {
            const candidates = getCandidatesFor(v.id);
            const currentVal = openSelections[v.id] ?? 'skip';
            return (
              <div key={v.id} className="flex items-center justify-between gap-3 surface-elevated rounded-2xl px-3 py-2">
                <span className="font-semibold text-main text-sm shrink-0">
                  {v.avatar} {v.name}
                </span>
                <select
                  aria-label={`Vote choice for ${v.name}`}
                  className={`${inputClass} !w-auto !min-h-[40px] !py-1.5 !px-3 text-sm`}
                  value={currentVal}
                  onChange={(e) => setOpenSelections((prev) => ({ ...prev, [v.id]: e.target.value }))}
                >
                  <option value="skip">Skip Vote</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.avatar} {c.name}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>

        <Button fullWidth size="lg" accent={accent} onClick={handleSubmit} disabled={remainingVoters.length === 0}>
          <VoteIcon size={20} /> Submit Votes
        </Button>
      </Card>
    );
  }

  // Secret Ballot pass-and-play
  const currentVoterId = votingVoterIds[currentVoterIndex];
  const currentVoter = currentVoterId ? playerMap.get(currentVoterId) : undefined;
  if (!currentVoter) return null;

  const candidates = getCandidatesFor(currentVoter.id);

  if (!ballotOpen) {
    return (
      <div className="space-y-3">
        <Card accent={accent} className="text-center py-7 space-y-4" data-testid="ballot-pass-shield">
          <div
            className="w-20 h-20 mx-auto rounded-full flex items-center justify-center text-4xl"
            style={{ backgroundColor: `${currentVoter.color}25`, border: `3px solid ${currentVoter.color}` }}
          >
            {currentVoter.avatar}
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-dim font-bold">Secret Ballot · {progressLabel}</p>
            <h2 className="font-display text-3xl font-bold text-main mt-1">Pass to {currentVoter.name}</h2>
            <p className="text-sm text-dim mt-1">Previous votes are hidden. Nobody else peek!</p>
          </div>
          <HoldButton
            label="Hold to cast your secret vote"
            holdMs={400}
            accent={accent}
            resetKey={`${currentVoter.id}-${currentVoterIndex}`}
            onComplete={() => setBallotOpen(true)}
          />
        </Card>
        {onChangeVotingMode && (
          <div className="text-center">
            <Button size="sm" variant="ghost" onClick={() => onChangeVotingMode('open')}>
              Switch to Open Group Vote instead
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <Card accent={accent} className="space-y-4" data-testid="secret-ballot-card">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider" style={{ color: accent }}>
            {progressLabel} {isRevote ? '· Revote' : ''}
          </span>
          <h2 className="font-display text-2xl font-bold text-main">
            {currentVoter.avatar} {currentVoter.name}, who do you vote for?
          </h2>
        </div>
        <ShieldCheck size={24} style={{ color: accent }} />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {candidates.map((c) => {
          const active = selectedTarget === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedTarget(c.id)}
              className={`p-3 rounded-2xl border text-left flex items-center gap-2 font-semibold text-main transition cursor-pointer min-h-[56px]`}
              style={{
                backgroundColor: active ? `${accent}30` : 'var(--elevated)',
                borderColor: active ? accent : 'var(--border)',
                boxShadow: active ? `0 0 20px -6px ${accent}88` : undefined,
              }}
            >
              <span className="text-2xl">{c.avatar}</span>
              <span className="truncate">{c.name}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={selectedTarget === 'skip'}
          onClick={() => setSelectedTarget('skip')}
          className={`col-span-2 p-3 rounded-2xl border font-semibold transition cursor-pointer min-h-[52px]`}
          style={{
            backgroundColor: selectedTarget === 'skip' ? 'rgba(251,191,36,0.2)' : 'var(--elevated)',
            borderColor: selectedTarget === 'skip' ? '#FBBF24' : 'var(--border)',
            color: selectedTarget === 'skip' ? '#FBBF24' : 'var(--text)',
          }}
        >
          ⏭️ Skip Vote (No Elimination)
        </button>
      </div>

      <Button
        fullWidth
        size="lg"
        accent={accent}
        disabled={!selectedTarget}
        onClick={() => {
          if (!selectedTarget) return;
          const target = selectedTarget;
          setSelectedTarget(null);
          setBallotOpen(false);
          onCastVote(currentVoter.id, target);
        }}
      >
        <EyeOff size={18} /> Lock In & Hide Vote
      </Button>
    </Card>
  );
}
