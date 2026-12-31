import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Flame,
  Megaphone,
  Skull,
  Wrench,
  Zap,
} from 'lucide-react';
import { MODES_CONTENT } from '../data/modesContent';
import { SABOTAGE_LIST } from '../data/sabotageTasks';
import type { SabotageRoundState } from '../engine/types';
import { useSessionStore } from '../store/useSessionStore';
import { usePrivacyGuard } from '../hooks/usePrivacyGuard';
import { RevealView } from './RevealView';
import { HoldButton } from '../components/HoldButton';
import { Button, Card } from '../components/ui';
import { TaskBar } from '../components/TaskBar';
import { formatTimer } from '../components/TimerRing';
import { DiscussionPanel } from '../components/DiscussionPanel';
import { BallotScreen } from '../components/BallotScreen';
import { VoteResultPanel } from '../components/VoteResultPanel';
import { VoteBreakdown } from '../components/VoteBreakdown';
import { collectBallots } from '../engine/ballot';
import { MiniGameHost } from '../minigames/MiniGameHost';

function ReactorBanner({ endsAt }: { endsAt: number }) {
  const dispatch = useSessionStore((s) => s.dispatchRound);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      dispatch({ type: 'CHECK_TIMERS', nowMs: t });
    }, 500);
    return () => clearInterval(id);
  }, [dispatch]);

  const secsLeft = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return (
    <div
      className="rounded-2xl p-4 border-2 border-[#FB7185] bg-[#FB7185]/15 flex items-center justify-between gap-3 animate-pulse"
      data-testid="reactor-banner"
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="text-[#FB7185] shrink-0" size={26} />
        <div>
          <p className="font-display font-bold text-[#FB7185] text-sm sm:text-base">☢️ REACTOR MELTDOWN!</p>
          <p className="text-xs text-main/80">A Crewmate must spend a turn fixing it!</p>
        </div>
      </div>
      <span className="font-display text-3xl font-bold text-[#FB7185]" data-testid="reactor-seconds">
        {formatTimer(secsLeft)}
      </span>
    </div>
  );
}

function CrisisStatusCard({ round }: { round: SabotageRoundState }) {
  const scrambled = round.activeSabotage?.type === 'comms-scramble';
  return (
    <div className="space-y-2.5">
      <TaskBar completed={round.taskProgressUnits} goal={round.totalTaskGoal} scrambled={scrambled} />
      {round.activeSabotage?.type === 'reactor' && round.activeSabotage.endsAt !== undefined && (
        <ReactorBanner endsAt={round.activeSabotage.endsAt} />
      )}
      {round.activeSabotage?.type === 'lights-out' && (
        <div className="rounded-2xl px-4 py-3 bg-[#FBBF24]/15 border border-[#FBBF24]/40 text-xs font-semibold text-[#FBBF24]">
          🔦 Lights Out: discussion time is halved. Clears after the next vote.
        </div>
      )}
      {round.activeSabotage?.type === 'comms-scramble' && (
        <div className="rounded-2xl px-4 py-3 bg-[#FBBF24]/15 border border-[#FBBF24]/40 text-xs font-semibold text-[#FBBF24]">
          📡 Comms Scramble: exact Task Bar % is hidden. Clears after the next vote.
        </div>
      )}
    </div>
  );
}

function PrivateTurnMenu({ round }: { round: SabotageRoundState }) {
  const dispatch = useSessionStore((s) => s.dispatchRound);
  const actor = round.players.find((p) => p.id === round.currentActorId);
  const [menuUnlocked, setMenuUnlocked] = useState(true);

  usePrivacyGuard(
    () => {
      setMenuUnlocked(false);
    },
    menuUnlocked,
  );

  if (!actor) return null;

  if (!menuUnlocked) {
    return (
      <Card accent="#FB923C" className="text-center space-y-4 py-8" data-testid="action-privacy-shield">
        <div className="text-5xl">🙈</div>
        <h2 className="font-display text-2xl font-bold text-main">Turn Hidden for Privacy</h2>
        <p className="text-sm text-dim">App focus changed — only {actor.name} should re-open this turn.</p>
        <HoldButton label="Hold to re-open my secret turn" accent="#FB923C" onComplete={() => setMenuUnlocked(true)} />
      </Card>
    );
  }

  const killOnCooldown =
    round.killUsedThisPhase || round.roundNumber - round.lastKillRound <= round.config.killCooldownPhases;
  const sabotageOnCooldown =
    round.activeSabotage !== null ||
    round.roundNumber - round.lastSabotageRound <= round.config.sabotageCooldownPhases;

  const aliveCrew = round.players.filter((p) => p.isAlive && p.role === 'crewmate');

  const crisisFixLabel =
    round.activeSabotage?.type === 'reactor'
      ? 'Fix Reactor Meltdown'
      : round.activeSabotage?.type === 'lights-out'
        ? 'Restore Ship Lights'
        : 'Reboot Comms Array';

  return (
    <div className="space-y-4" data-testid="private-action-turn">
      <Card accent={actor.role === 'imposter' ? '#FB7185' : '#34D399'} className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-4xl">{actor.avatar}</span>
            <div>
              <h2 className="font-display text-2xl font-bold text-main">{actor.name}'s Turn</h2>
              <span
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: actor.role === 'imposter' ? '#FB7185' : '#34D399' }}
              >
                {actor.role === 'imposter' ? '🔪 Imposter — Secret Menu' : '🧑‍🚀 Crewmate — Action Menu'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMenuUnlocked(false)}
            className="text-xs font-semibold text-dim underline cursor-pointer px-2 py-1"
          >
            Hide
          </button>
        </div>

        {actor.role === 'crewmate' ? (
          <div className="space-y-2.5">
            {round.activeSabotage && (
              <Button
                fullWidth
                size="lg"
                accent="#34D399"
                onClick={() => dispatch({ type: 'FIX_SABOTAGE' })}
                data-testid="fix-sabotage-button"
              >
                <Wrench size={20} /> {crisisFixLabel} (uses whole turn)
              </Button>
            )}
            <Button
              fullWidth
              size="lg"
              accent="#22D3EE"
              onClick={() => dispatch({ type: 'CHOOSE_TASKS' })}
              data-testid="choose-tasks-button"
            >
              <CheckCircle2 size={20} /> Do Tasks ({round.config.tasksPerTurn} mini-games)
            </Button>
            <Button
              fullWidth
              variant="elevated"
              disabled={actor.emergencyUsed}
              onClick={() => dispatch({ type: 'CALL_EMERGENCY_MEETING' })}
              data-testid="emergency-meeting-button"
            >
              <Megaphone size={18} /> {actor.emergencyUsed ? 'Emergency Meeting Used' : 'Call Emergency Meeting (1/game)'}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-dim">Imposter Move — choose one</h3>
              <Button
                fullWidth
                size="lg"
                variant="secondary"
                onClick={() => dispatch({ type: 'CHOOSE_FAKE_TASK' })}
                data-testid="fake-task-button"
              >
                🎭 Fake Task (look busy, +0 progress)
              </Button>
            </div>

            <div className="space-y-2 surface-elevated rounded-2xl p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-main text-sm flex items-center gap-1.5">
                  <Skull size={16} className="text-[#FB7185]" /> Eliminate a Crewmate
                </span>
                <span className="text-[11px] text-dim">
                  {killOnCooldown ? 'Unavailable this phase' : '1 kill per phase'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {aliveCrew.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={killOnCooldown}
                    onClick={() => dispatch({ type: 'ELIMINATE_TARGET', targetId: c.id })}
                    className="px-3 py-2.5 rounded-xl bg-[#FB7185]/15 border border-[#FB7185]/40 text-[#FB7185] text-sm font-bold disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    data-testid={`eliminate-${c.id}`}
                  >
                    Eliminate {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 surface-elevated rounded-2xl p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-main text-sm flex items-center gap-1.5">
                  <Zap size={16} className="text-[#FB923C]" /> Sabotage Ship
                </span>
                <span className="text-[11px] text-dim">{sabotageOnCooldown ? 'On cooldown' : 'Available'}</span>
              </div>
              <div className="space-y-2">
                {SABOTAGE_LIST.map((s) => (
                  <button
                    key={s.kind}
                    type="button"
                    disabled={sabotageOnCooldown}
                    onClick={() =>
                      dispatch({ type: 'TRIGGER_SABOTAGE', kind: s.kind, nowMs: Date.now() })
                    }
                    className="w-full text-left p-3 rounded-xl bg-[#FB923C]/10 border border-[#FB923C]/35 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    data-testid={`sabotage-${s.kind}`}
                  >
                    <span className="font-semibold text-main text-sm">
                      {s.icon} {s.name}
                    </span>
                    <p className="text-xs text-dim mt-0.5">{s.description}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <Button fullWidth variant="ghost" onClick={() => dispatch({ type: 'END_TURN_EARLY' })}>
          End Turn Early <ArrowRight size={16} />
        </Button>
      </Card>
    </div>
  );
}

export function SabotagePlayView({ round }: { round: SabotageRoundState }) {
  const dispatch = useSessionStore((s) => s.dispatchRound);
  const setVotingMode = useSessionStore((s) => s.setVotingMode);
  const session = useSessionStore((s) => s.session);
  const accent = MODES_CONTENT['space-sabotage'].accent;

  if (round.phase === 'reveal') return <RevealView round={round} />;

  if (round.phase === 'action-shield') {
    const nextId = round.actionQueue[0];
    const nextPlayer = round.players.find((p) => p.id === nextId);
    const aliveLeft = round.players.filter((p) => p.isAlive).length;
    return (
      <div className="space-y-4" data-testid="action-shield-view">
        <CrisisStatusCard round={round} />
        <Card accent={accent} className="text-center space-y-5 py-7" data-testid="pass-turn-shield">
          <div className="text-xs font-bold uppercase tracking-widest text-dim">
            Action Phase {round.roundNumber} · {round.actionQueue.length} of {aliveLeft} turns left
          </div>
          {nextPlayer && (
            <>
              <div
                className="w-24 h-24 mx-auto rounded-full flex items-center justify-center text-5xl"
                style={{ backgroundColor: `${nextPlayer.color}25`, border: `3px solid ${nextPlayer.color}` }}
              >
                {nextPlayer.avatar}
              </div>
              <div>
                <p className="text-sm text-dim">Pass the device face-down to</p>
                <h2 className="font-display text-4xl font-bold text-main mt-1">{nextPlayer.name}</h2>
                <p className="text-xs text-dim mt-2">Nobody else peek at the secret menu!</p>
              </div>
            </>
          )}
          <HoldButton
            label="I am here — hold to start secret turn"
            holdMs={500}
            accent={accent}
            resetKey={nextId}
            onComplete={() => dispatch({ type: 'START_PRIVATE_TURN' })}
          />
        </Card>
        <div className="flex flex-wrap gap-2 justify-center">
          {round.actionQueue.map((id) => {
            const p = round.players.find((pl) => pl.id === id);
            return p ? (
              <span key={id} className="surface-elevated rounded-full px-3 py-1 text-xs font-semibold text-dim">
                {p.avatar} {p.name}
              </span>
            ) : null;
          })}
        </div>
      </div>
    );
  }

  if (round.phase === 'action-turn') {
    return (
      <div className="space-y-3">
        <CrisisStatusCard round={round} />
        <PrivateTurnMenu round={round} />
      </div>
    );
  }

  if (round.phase === 'minigame') {
    const actor = round.players.find((p) => p.id === round.currentActorId);
    return (
      <div className="space-y-4">
        {round.activeSabotage?.type === 'reactor' && round.activeSabotage.endsAt !== undefined && (
          <ReactorBanner endsAt={round.activeSabotage.endsAt} />
        )}
        <MiniGameHost
          key={`${round.currentActorId}-${round.tasksThisTurn}`}
          taskNumber={round.tasksThisTurn + 1}
          totalTasks={round.config.tasksPerTurn}
          actorName={actor?.name ?? 'Player'}
          isFakeTask={round.isFakeTask}
          onComplete={() => dispatch({ type: 'TASK_COMPLETED' })}
        />
        <Button
          fullWidth
          variant="ghost"
          onClick={() => dispatch({ type: 'TASK_COMPLETED' })}
          data-testid="quick-complete-task"
        >
          ✓ Mark Task Complete (skip mini-game)
        </Button>
      </div>
    );
  }

  if (round.phase === 'report') {
    const reportedIds = round.players
      .filter((p) => !p.isAlive && p.eliminatedRound === round.roundNumber)
      .map((p) => p.id);
    const reported = reportedIds
      .map((id) => round.players.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    return (
      <div className="space-y-4">
        <CrisisStatusCard round={round} />
        <Card accent={reported.length > 0 ? '#FB7185' : accent} className="text-center space-y-5 py-7" data-testid="report-screen">
          <div className="text-6xl">{reported.length > 0 ? '🚨' : '🛸'}</div>
          <h2 className="font-display text-3xl font-bold text-main">
            {reported.length > 0
              ? `${reported.length} ${reported.length === 1 ? 'Body' : 'Bodies'} Reported!`
              : 'Meeting Called — No New Bodies'}
          </h2>
          {reported.length > 0 ? (
            <div className="space-y-2 max-w-sm mx-auto">
              {reported.map((p) => (
                <div key={p.id} className="surface-elevated rounded-2xl px-4 py-3 font-semibold text-main">
                  {p.avatar} {p.name} <span className="text-xs text-dim">(Ghost)</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-dim">Everyone still alive! Time to discuss suspicious behavior.</p>
          )}
          <p className="text-xs text-dim">Ghosts can talk and watch, but cannot vote or take action turns.</p>
          <Button fullWidth size="lg" accent={accent} onClick={() => dispatch({ type: 'START_DISCUSSION' })} data-testid="start-sabotage-discussion">
            <Flame size={20} /> Start Discussion
          </Button>
        </Card>
      </div>
    );
  }

  if (round.phase === 'discussion') {
    const seconds =
      round.activeSabotage?.type === 'lights-out'
        ? Math.max(10, Math.ceil(round.config.discussionSeconds / 2))
        : round.config.discussionSeconds;
    return (
      <div className="space-y-4">
        <CrisisStatusCard round={round} />
        <DiscussionPanel
          seconds={seconds}
          accent={accent}
          subtitle={
            round.activeSabotage?.type === 'lights-out'
              ? '🔦 Lights are out — discussion timer is HALF length! Who was acting sus?'
              : 'Who faked tasks? Who was near the sabotage? Make your case!'
          }
          onStartVoting={() => dispatch({ type: 'START_VOTING' })}
          session={session}
        />
      </div>
    );
  }

  if (round.phase === 'voting') {
    const aliveIds = round.players.filter((p) => p.isAlive).map((p) => p.id);
    return (
      <div className="space-y-4">
        <CrisisStatusCard round={round} />
        <BallotScreen
          players={round.players}
          aliveIds={aliveIds}
          votingVoterIds={round.votingVoterIds}
          currentVoterIndex={round.currentVoterIndex}
          revoteCandidateIds={round.revoteCandidateIds}
          isRevote={round.isRevote}
          votingMode={round.config.votingMode}
          accent={accent}
          lightsOut={round.activeSabotage?.type === 'lights-out'}
          onCastVote={(voterId, targetId) => dispatch({ type: 'CAST_VOTE', voterId, targetId })}
          onSubmitVotes={(votes) => dispatch({ type: 'SUBMIT_VOTES', votes })}
          onChangeVotingMode={setVotingMode}
        />
      </div>
    );
  }

  if (round.phase === 'vote-result' && round.lastVoteResolution) {
    return (
      <div className="space-y-4">
        <CrisisStatusCard round={round} />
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
              ? 'Eject Player'
              : round.lastVoteResolution.type === 'revote'
                ? 'Start Revote'
                : 'Next Action Phase'
          }
        />
      </div>
    );
  }

  if (round.phase === 'eject-result') {
    const ejected = round.players.find((p) => p.id === round.lastEjectedId);
    return (
      <div className="space-y-4">
        <CrisisStatusCard round={round} />
        <Card accent="#FB923C" className="text-center space-y-5 py-8" data-testid="eject-result-screen">
          <div className="text-6xl">🚀</div>
          <h2 className="font-display text-3xl font-bold text-main">{ejected?.name} was ejected.</h2>
          {round.config.confirmEjects ? (
            <p className="font-display text-2xl font-bold" style={{ color: ejected?.role === 'imposter' ? '#FB7185' : '#34D399' }}>
              {ejected?.role === 'imposter' ? 'They were an IMPOSTER!' : 'They were a CREWMATE.'}
            </p>
          ) : (
            <p className="text-sm text-dim">Confirm Ejects is OFF — their role remains a mystery. ✨</p>
          )}
          <Button fullWidth size="lg" accent={accent} onClick={() => dispatch({ type: 'CONTINUE_AFTER_EJECTION' })} data-testid="continue-after-ejection">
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

  return null;
}
