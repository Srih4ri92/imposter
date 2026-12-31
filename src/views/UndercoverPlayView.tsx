import { ArrowRight } from 'lucide-react';
import { MODES_CONTENT } from '../data/modesContent';
import type { UndercoverRoundState } from '../engine/types';
import { collectBallots } from '../engine/ballot';
import { useSessionStore } from '../store/useSessionStore';
import { VoteBreakdown } from '../components/VoteBreakdown';
import { RevealView } from './RevealView';
import { TurnOrderTracker } from '../components/TurnOrderTracker';
import { DiscussionPanel } from '../components/DiscussionPanel';
import { BallotScreen } from '../components/BallotScreen';
import { VoteResultPanel } from '../components/VoteResultPanel';
import { FinalGuessPanel } from '../components/FinalGuessPanel';
import { Button, Card } from '../components/ui';

export function UndercoverPlayView({ round }: { round: UndercoverRoundState }) {
  const dispatch = useSessionStore((s) => s.dispatchRound);
  const setVotingMode = useSessionStore((s) => s.setVotingMode);
  const session = useSessionStore((s) => s.session);
  const accent = MODES_CONTENT.undercover.accent;

  if (round.phase === 'reveal') return <RevealView round={round} />;

  if (round.phase === 'describe') {
    return (
      <TurnOrderTracker
        players={round.players}
        turnOrder={round.turnOrder}
        currentSpeakerIndex={round.currentSpeakerIndex}
        onNextSpeaker={() => dispatch({ type: 'NEXT_SPEAKER' })}
        onSkipToDiscussion={() => dispatch({ type: 'GO_TO_DISCUSSION' })}
        accent={accent}
        roundLabel={`Describe Round ${round.describeRoundNumber}`}
        actionHint="Describe YOUR word out loud — never say the word itself!"
      />
    );
  }

  if (round.phase === 'discussion') {
    return (
      <DiscussionPanel
        seconds={round.config.discussionSeconds}
        accent={accent}
        onStartVoting={() => dispatch({ type: 'START_VOTING' })}
        session={session}
      />
    );
  }

  if (round.phase === 'voting') {
    const aliveIds = round.players.filter((p) => p.isAlive).map((p) => p.id);
    return (
      <BallotScreen
        players={round.players}
        aliveIds={aliveIds}
        votingVoterIds={round.votingVoterIds}
        currentVoterIndex={round.currentVoterIndex}
        revoteCandidateIds={round.revoteCandidateIds}
        isRevote={round.isRevote}
        votingMode={round.config.votingMode}
        accent={accent}
        onCastVote={(voterId, targetId) => dispatch({ type: 'CAST_VOTE', voterId, targetId })}
        onSubmitVotes={(votes) => dispatch({ type: 'SUBMIT_VOTES', votes })}
        onChangeVotingMode={setVotingMode}
      />
    );
  }

  if (round.phase === 'vote-result' && round.lastVoteResolution) {
    return (
      <VoteResultPanel
        players={round.players}
        resolution={round.lastVoteResolution}
        votes={round.votes}
        ballots={collectBallots(round)}
        voteReveal={round.config.voteReveal}
        accent={accent}
        onContinue={() => dispatch({ type: 'RESOLVE_VOTE_RESULT' })}
        continueLabel={
          round.lastVoteResolution.type === 'eliminate'
            ? 'Reveal Their Word'
            : round.lastVoteResolution.type === 'revote'
              ? 'Start Revote'
              : 'Next Describe Round'
        }
      />
    );
  }

  if (round.phase === 'elimination-reveal') {
    const eliminated = round.players.find((p) => p.id === round.lastEliminatedId);
    return (
      <div className="space-y-4">
      <Card accent={accent} className="text-center space-y-5 py-8" data-testid="elimination-reveal">
        <div className="text-6xl">{eliminated?.avatar ?? '🎭'}</div>
        <h2 className="font-display text-3xl font-bold text-main">{eliminated?.name} is voted out</h2>
        <div className="surface-elevated rounded-2xl p-5 space-y-1 max-w-sm mx-auto">
          <p className="text-xs uppercase tracking-widest text-dim font-bold">Their word was…</p>
          <p className="font-display text-3xl font-bold" style={{ color: accent }}>
            {eliminated?.assignedWord}
          </p>
        </div>
        <p className="text-sm text-dim max-w-md mx-auto">
          Does that word match the majority's word? Keep describing carefully — Undercover agents blend in!
        </p>
        <Button fullWidth size="lg" accent={accent} onClick={() => dispatch({ type: 'CONTINUE_AFTER_ELIMINATION' })} data-testid="continue-after-elimination">
          Continue <ArrowRight size={20} />
        </Button>
      </Card>
      <VoteBreakdown
        ballots={collectBallots(round)}
        players={round.players}
        accent={accent}
        mode={round.config.voteReveal}
      />
      </div>
    );
  }

  if (round.phase === 'last-guess') {
    const guesser = round.players.find((p) => p.id === round.finalGuesserId);
    return (
      <FinalGuessPanel
        secretWord={round.civilianWord}
        guesserName={guesser?.name ?? null}
        accent={accent}
        title="Undercover Last Guess!"
        subtitle="The last Undercover agent was caught! One guess at the Civilian Word — get it right to steal the win."
        onSubmit={(guess, isCorrect) => dispatch({ type: 'SUBMIT_LAST_GUESS', guess, isCorrect })}
      />
    );
  }

  return null;
}
