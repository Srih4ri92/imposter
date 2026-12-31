import { ArrowRight } from 'lucide-react';
import { MODES_CONTENT } from '../data/modesContent';
import type { SecretWordRoundState } from '../engine/types';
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

export function SecretWordPlayView({ round }: { round: SecretWordRoundState }) {
  const dispatch = useSessionStore((s) => s.dispatchRound);
  const setVotingMode = useSessionStore((s) => s.setVotingMode);
  const session = useSessionStore((s) => s.session);
  const accent = MODES_CONTENT['secret-word'].accent;

  if (round.phase === 'reveal') return <RevealView round={round} />;

  if (round.phase === 'clues') {
    return (
      <TurnOrderTracker
        players={round.players}
        turnOrder={round.turnOrder}
        currentSpeakerIndex={round.currentSpeakerIndex}
        onNextSpeaker={() => dispatch({ type: 'NEXT_SPEAKER' })}
        onSkipToDiscussion={() => dispatch({ type: 'GO_TO_DISCUSSION' })}
        accent={accent}
        roundLabel={`Clue Round ${round.clueRoundNumber}`}
        actionHint="Say ONE clue word about the secret word out loud!"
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
            ? 'Reveal Eliminated Player'
            : round.lastVoteResolution.type === 'revote'
              ? 'Start Revote'
              : 'Next Clue Round'
        }
      />
    );
  }

  if (round.phase === 'elimination-reveal') {
    const eliminated = round.players.find((p) => p.id === round.lastEliminatedId);
    return (
      <div className="space-y-4">
      <Card accent={eliminated?.role === 'imposter' ? '#34D399' : '#FB7185'} className="text-center space-y-5 py-8" data-testid="elimination-reveal">
        <div className="text-6xl">{eliminated?.avatar ?? '🎭'}</div>
        <h2 className="font-display text-3xl font-bold text-main">
          {eliminated?.name} is out!
        </h2>
        {round.config.confirmEjects ? (
          eliminated?.role === 'imposter' ? (
            <div className="space-y-2">
              <p className="font-display text-2xl font-bold text-[#34D399]">They WERE the Imposter! 🎉</p>
              <p className="text-sm text-dim">Great catch, detectives… but one last test remains.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-display text-2xl font-bold text-[#FB7185]">They were a CIVILIAN 😱</p>
              <p className="text-sm text-dim">Wrong target! The secret word was not safe with them gone.</p>
            </div>
          )
        ) : (
          <p className="text-dim text-sm">Their role stays secret. Discuss what that means for the remaining clues!</p>
        )}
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

  if (round.phase === 'final-guess') {
    const guesser =
      round.config.confirmEjects && round.finalGuesserId
        ? round.players.find((p) => p.id === round.finalGuesserId)?.name
        : null;
    return (
      <FinalGuessPanel
        secretWord={round.secretWord}
        guesserName={guesser}
        accent={accent}
        title="The Imposter Gets One Last Chance!"
        subtitle="If the Imposter guesses the secret word right now, the Imposters steal the win! Otherwise, Civilians win."
        onSubmit={(guess, isCorrect) => dispatch({ type: 'SUBMIT_FINAL_GUESS', guess, isCorrect })}
      />
    );
  }

  return null;
}
