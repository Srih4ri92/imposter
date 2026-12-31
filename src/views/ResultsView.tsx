import { useEffect, useState } from 'react';
import { ArrowRight, Home, Trophy, Users } from 'lucide-react';
import { MODES_CONTENT } from '../data/modesContent';
import type { RosterPlayer } from '../engine/types';
import { useSessionStore } from '../store/useSessionStore';
import { usePacksStore, getActivePacks, getActivePairs } from '../store/usePacksStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { fireCelebration } from '../utils/confetti';
import { ScoreboardPanel } from '../components/ScoreboardPanel';
import { PlayerRosterEditor } from '../components/PlayerRosterEditor';
import { VoteBreakdown } from '../components/VoteBreakdown';
import { Badge, Button, Card, Modal } from '../components/ui';
import { minPlayersForMode, maxPlayersForMode } from '../engine/roster';

export function ResultsView({
  onPlayAgain,
  onEndToPodium,
  onHome,
}: {
  onPlayAgain: () => void;
  onEndToPodium: () => void;
  onHome: () => void;
}) {
  const session = useSessionStore((s) => s.session);
  const nextRound = useSessionStore((s) => s.nextRound);
  const clearSession = useSessionStore((s) => s.clearSession);
  const customPacks = usePacksStore((s) => s.customPacks);
  const disabledPackIds = usePacksStore((s) => s.disabledPackIds);
  const customPairs = usePacksStore((s) => s.customPairs);
  const disabledPairCategories = usePacksStore((s) => s.disabledPairCategories);
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);

  const [editOpen, setEditOpen] = useState(false);
  const [draftRoster, setDraftRoster] = useState<RosterPlayer[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fireCelebration(reduceMotion);
  }, [reduceMotion]);

  if (!session || session.round.phase !== 'round-over') return null;
  const round = session.round;
  const content = MODES_CONTENT[session.mode];
  const isCrewSideWin =
    round.outcome?.winner === 'civilians' || round.outcome?.winner === 'crewmates';
  const bannerColor = isCrewSideWin ? '#34D399' : '#FB7185';
  const winnerTitle =
    round.mode === 'secret-word'
      ? round.outcome?.winner === 'civilians'
        ? 'Civilians Win!'
        : 'Imposters Win!'
      : round.mode === 'undercover'
        ? round.outcome?.winner === 'civilians'
          ? 'Civilians Win!'
          : 'Undercover Wins!'
        : round.outcome?.winner === 'crewmates'
          ? 'Crewmates Win!'
          : 'Imposters Win!';

  const handleNextRound = (roster?: RosterPlayer[]) => {
    setError(null);
    const packs = getActivePacks(customPacks, disabledPackIds);
    const pairs = getActivePairs(customPairs, disabledPairCategories);
    const res = nextRound(packs, pairs, roster);
    if (res.ok) {
      setEditOpen(false);
      onPlayAgain();
    } else {
      setError(res.error ?? 'Could not start the next round.');
    }
  };

  const lastEliminated =
    round.mode === 'secret-word' || round.mode === 'undercover'
      ? round.players.find((p) => p.id === round.lastEliminatedId)
      : undefined;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5" data-testid="results-view">
      <Card accent={bannerColor} className="text-center space-y-4 py-8">
        <div className="text-6xl">{isCrewSideWin ? '🏆' : '🔥'}</div>
        <div>
          <Badge color={bannerColor}>Round {session.completedRounds} Complete</Badge>
          <h1 className="font-display text-4xl sm:text-5xl font-bold mt-3" style={{ color: bannerColor }}>
            {winnerTitle}
          </h1>
          <p className="text-main text-base sm:text-lg mt-2 font-medium">{round.outcome?.reason}</p>
        </div>

        <div className="surface-elevated rounded-2xl p-4 text-left space-y-2 text-sm">
          {round.mode === 'secret-word' && (
            <>
              <div className="flex justify-between gap-2">
                <span className="text-dim">Secret Word</span>
                <span className="font-bold text-main">{round.secretWord}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-dim">Imposter{round.imposterIds.length > 1 ? 's' : ''}</span>
                <span className="font-bold text-[#FB7185]">
                  {round.players
                    .filter((p) => round.imposterIds.includes(p.id))
                    .map((p) => `${p.avatar} ${p.name}`)
                    .join(', ')}
                </span>
              </div>
              {round.finalGuessText && (
                <div className="flex justify-between gap-2">
                  <span className="text-dim">Final Guess</span>
                  <span className="font-semibold text-main">“{round.finalGuessText}”</span>
                </div>
              )}
            </>
          )}
          {round.mode === 'undercover' && (
            <>
              <div className="flex justify-between gap-2">
                <span className="text-dim">Civilian Word</span>
                <span className="font-bold text-main">{round.civilianWord}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-dim">Undercover Word</span>
                <span className="font-bold text-[#22D3EE]">{round.undercoverWord}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-dim">Undercover Agent{round.undercoverIds.length > 1 ? 's' : ''}</span>
                <span className="font-bold text-[#FB7185]">
                  {round.players
                    .filter((p) => round.undercoverIds.includes(p.id))
                    .map((p) => `${p.avatar} ${p.name}`)
                    .join(', ')}
                </span>
              </div>
            </>
          )}
          {round.mode === 'space-sabotage' && (
            <>
              <div className="flex justify-between gap-2">
                <span className="text-dim">Imposter{round.imposterIds.length > 1 ? 's' : ''}</span>
                <span className="font-bold text-[#FB7185]">
                  {round.players
                    .filter((p) => round.imposterIds.includes(p.id))
                    .map((p) => `${p.avatar} ${p.name}`)
                    .join(', ')}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-dim">Task Bar</span>
                <span className="font-semibold text-main">
                  {Math.round((round.taskProgressUnits / round.totalTaskGoal) * 100)}%
                </span>
              </div>
            </>
          )}
          {lastEliminated && (
            <div className="flex justify-between gap-2">
              <span className="text-dim">Last Voted Out</span>
              <span className="font-semibold text-main">
                {lastEliminated.avatar} {lastEliminated.name}
              </span>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="font-display font-bold text-lg text-main mb-3">Points Earned This Round</h2>
        <ul className="space-y-2">
          {round.players.map((p) => {
            const pts = session.lastRoundPoints[p.id] ?? 0;
            return (
              <li key={p.id} className="flex items-center justify-between surface-elevated rounded-2xl px-3 py-2">
                <span className="font-semibold text-main text-sm">
                  {p.avatar} {p.name}
                </span>
                <span className={`font-display font-bold ${pts > 0 ? 'text-[#34D399]' : 'text-dim'}`}>
                  {pts > 0 ? `+${pts}` : '0'} pts
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <ScoreboardPanel session={session} />

      {session.history.length > 0 && (
        <Card>
          <h3 className="font-display font-bold text-sm text-dim uppercase tracking-wider mb-2">Round History</h3>
          <ul className="space-y-2 text-xs">
            {session.history.map((h) => (
              <li key={h.roundId} className="surface-elevated rounded-xl p-2.5">
                <div className="flex justify-between font-semibold text-main">
                  <span>Round {h.roundNumber} · {h.winnerLabel}</span>
                </div>
                <p className="text-dim mt-0.5">{h.summary}</p>
                <VoteBreakdown
                  ballots={h.ballots ?? []}
                  players={h.players ?? session.players}
                  accent={content.accent}
                  mode={round.config.voteReveal}
                  compact
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {error && (
        <p role="alert" className="text-sm font-semibold text-[#FB7185] text-center">
          {error}
        </p>
      )}

      <div className="space-y-2.5 pb-4">
        <Button fullWidth size="xl" accent={content.accent} onClick={() => handleNextRound()} data-testid="next-round-button">
          Next Round <ArrowRight size={22} />
        </Button>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Button
            variant="secondary"
            onClick={() => {
              setDraftRoster(
                session.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color })),
              );
              setEditOpen(true);
            }}
          >
            <Users size={18} /> Edit Players
          </Button>
          <Button variant="secondary" onClick={onEndToPodium} data-testid="end-to-podium-button">
            <Trophy size={18} /> Final Podium
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              clearSession();
              onHome();
            }}
          >
            <Home size={18} /> Home
          </Button>
        </div>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Players for Next Round">
        <div className="space-y-4">
          <PlayerRosterEditor
            players={draftRoster}
            onChange={setDraftRoster}
            minPlayers={minPlayersForMode(session.mode)}
            maxPlayers={maxPlayersForMode(session.mode)}
            accent={content.accent}
          />
          <Button fullWidth size="lg" accent={content.accent} onClick={() => handleNextRound(draftRoster)}>
            Save & Start Next Round
          </Button>
        </div>
      </Modal>
    </div>
  );
}
