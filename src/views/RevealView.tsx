import { MODES_CONTENT } from '../data/modesContent';
import type { RoundState } from '../engine/types';
import { useSessionStore } from '../store/useSessionStore';
import { HoldToRevealCard } from '../components/HoldToRevealCard';
import { Button, Card } from '../components/ui';

export function RevealView({ round }: { round: RoundState }) {
  const dispatch = useSessionStore((s) => s.dispatchRound);
  const content = MODES_CONTENT[round.mode];
  const total = round.players.length;
  const player = round.players[round.revealIndex];

  if (!player) {
    const label =
      round.mode === 'secret-word'
        ? 'Start Clue Round'
        : round.mode === 'undercover'
          ? 'Start Describing'
          : 'Begin Secret Action Phase';
    const actionType =
      round.mode === 'secret-word' ? 'START_CLUES' : round.mode === 'undercover' ? 'START_DESCRIBE' : 'BEGIN_ACTION_PHASE';

    return (
      <Card accent={content.accent} className="text-center space-y-6 py-8" data-testid="all-revealed-screen">
        <div className="text-6xl">🎭</div>
        <div className="space-y-2">
          <h2 className="font-display text-3xl font-bold text-main">Everyone Has Their Secret!</h2>
          <p className="text-dim text-sm max-w-md mx-auto">
            {round.mode === 'space-sabotage'
              ? 'Pass the device face-down between private turns. On your turn, hold to enter and make your secret move.'
              : 'Keep your word (or role) to yourself. Next up, listen for clues that sound a little too vague…'}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {round.players.map((p) => (
            <span key={p.id} className="surface-elevated rounded-full px-3 py-1.5 text-xs font-semibold text-main">
              {p.avatar} {p.name}
            </span>
          ))}
        </div>
        <Button
          fullWidth
          size="xl"
          accent={content.accent}
          onClick={() => dispatch({ type: actionType } as never)}
          data-testid="begin-play-button"
        >
          {label}
        </Button>
      </Card>
    );
  }

  const partnerNames = player.partnerIds
    .map((id) => round.players.find((p) => p.id === id)?.name)
    .filter(Boolean)
    .join(', ');

  const isLast = round.revealIndex === total - 1;
  const nextLabel = isLast ? 'Got it — Hide & Finish Reveals' : 'Got it — Hide & Pass';

  return (
    <div className="space-y-3">
      <div className="text-center text-xs font-semibold text-dim">
        Role Reveal {round.revealIndex + 1} of {total}
      </div>
      <HoldToRevealCard
        key={player.id}
        player={player}
        accent={content.accent}
        nextButtonLabel={nextLabel}
        onNext={() => dispatch({ type: 'ADVANCE_REVEAL' })}
      >
        {round.mode === 'secret-word' && (
          player.role === 'imposter' ? (
            <div className="text-center space-y-3 py-4" data-testid="imposter-card">
              <div className="text-6xl">🕵️</div>
              <h3 className="font-display text-4xl font-bold text-[#FB7185]">YOU ARE THE IMPOSTER!</h3>
              <p className="text-dim text-sm">You do NOT know the secret word. Listen to clues and blend in!</p>
              {round.config.hintLevel !== 'none' && (
                <div className="surface-elevated rounded-2xl p-3 text-sm">
                  <span className="text-dim">Hint: </span>
                  <span className="font-bold text-main">
                    Category: {round.categoryHint}
                    {round.config.hintLevel === 'category-first-letter' &&
                      ` · Starts with “${round.secretWord.charAt(0).toUpperCase()}”`}
                  </span>
                </div>
              )}
              {round.config.impostersKnowEachOther && partnerNames && (
                <p className="text-sm font-semibold text-[#FBBF24]">Fellow Imposters: {partnerNames}</p>
              )}
            </div>
          ) : (
            <div className="text-center space-y-3 py-4" data-testid="civilian-word-card">
              <p className="text-xs uppercase tracking-widest text-dim font-bold">Your Secret Word</p>
              <h3 className="font-display text-4xl sm:text-5xl font-bold break-words" style={{ color: content.accent }}>
                {player.assignedWord}
              </h3>
              <p className="text-xs text-dim">Category: {round.packName}</p>
              <p className="text-sm text-dim">Prepare a clever one-word clue — not too obvious, not too vague!</p>
            </div>
          )
        )}

        {round.mode === 'undercover' && (
          <div className="text-center space-y-3 py-4" data-testid="undercover-word-card">
            <p className="text-xs uppercase tracking-widest text-dim font-bold">Your Word</p>
            <h3 className="font-display text-4xl sm:text-5xl font-bold break-words" style={{ color: content.accent }}>
              {player.assignedWord}
            </h3>
            <p className="text-sm text-dim">
              Is this the same word everyone else has, or a sneaky look-alike? Listen to clues to find out!
            </p>
          </div>
        )}

        {round.mode === 'space-sabotage' && (
          player.role === 'imposter' ? (
            <div className="text-center space-y-3 py-3" data-testid="sabotage-imposter-card">
              <div className="text-6xl">🔪</div>
              <h3 className="font-display text-3xl sm:text-4xl font-bold text-[#FB7185]">YOU ARE THE IMPOSTER</h3>
              <p className="text-sm text-dim">
                On your private turns: Fake Tasks, secretly Eliminate a Crewmate (max 1 per phase), or trigger Ship Sabotage.
              </p>
              {round.config.impostersKnowEachOther && partnerNames && (
                <p className="text-sm font-semibold text-[#FBBF24]">Fellow Imposter: {partnerNames}</p>
              )}
            </div>
          ) : (
            <div className="text-center space-y-3 py-3" data-testid="crewmate-card">
              <div className="text-6xl">🧑‍🚀</div>
              <h3 className="font-display text-3xl sm:text-4xl font-bold text-[#34D399]">YOU ARE A CREWMATE</h3>
              <p className="text-sm text-dim">
                Complete {round.config.tasksPerTurn} mini-game tasks on each of your turns to fill the Task Bar — or fix active Sabotages!
              </p>
            </div>
          )
        )}
      </HoldToRevealCard>
    </div>
  );
}
