import type {
  RoundState,
  SabotageRoundState,
  SecretWordRoundState,
  UndercoverRoundState,
} from './types';

export function computeSecretWordScores(round: SecretWordRoundState): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const p of round.players) scores[p.id] = 0;
  if (!round.outcome) return scores;

  const imposterSet = new Set(round.imposterIds);

  if (round.outcome.winner === 'civilians') {
    for (const p of round.players) {
      if (p.role === 'civilian') {
        scores[p.id] = 2;
        // +1 bonus if this civilian voted for an imposter on the decisive ballot
        const votedImposter = round.lastVotes.some(
          (v) => v.voterId === p.id && imposterSet.has(v.targetId),
        );
        if (votedImposter) scores[p.id] += 1;
      }
    }
  } else {
    // Imposters win
    if (round.outcome.reasonCode === 'final-guess-correct' && round.finalGuesserId) {
      for (const id of round.imposterIds) {
        scores[id] = id === round.finalGuesserId ? 4 : 3;
      }
    } else {
      for (const id of round.imposterIds) scores[id] = 3;
    }
  }

  return scores;
}

export function computeUndercoverScores(round: UndercoverRoundState): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const p of round.players) scores[p.id] = 0;
  if (!round.outcome) return scores;

  const ucSet = new Set(round.undercoverIds);

  if (round.outcome.winner === 'civilians') {
    for (const p of round.players) {
      if (p.role === 'civilian' && p.isAlive) {
        scores[p.id] = 2;
        const votedUc = round.lastVotes.some((v) => v.voterId === p.id && ucSet.has(v.targetId));
        if (votedUc) scores[p.id] += 1;
      }
    }
  } else if (round.outcome.reasonCode === 'undercover-last-guess-correct' && round.finalGuesserId) {
    for (const id of round.undercoverIds) {
      scores[id] = id === round.finalGuesserId ? 5 : 4;
    }
  } else {
    for (const id of round.undercoverIds) {
      const p = round.players.find((pl) => pl.id === id);
      if (p?.isAlive || round.outcome.reasonCode === 'undercover-parity') scores[id] = 4;
    }
  }

  return scores;
}

export function computeSabotageScores(round: SabotageRoundState): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const p of round.players) scores[p.id] = 0;
  if (!round.outcome) return scores;

  if (round.outcome.winner === 'crewmates') {
    for (const p of round.players) {
      if (p.role === 'crewmate') {
        scores[p.id] = 2 + (p.tasksCompleted >= 2 ? 1 : 0);
      }
    }
  } else {
    const ratio = round.totalTaskGoal > 0 ? round.taskProgressUnits / round.totalTaskGoal : 0;
    const lowTaskBonus = ratio < 0.5 ? 1 : 0;
    for (const id of round.imposterIds) {
      scores[id] = 3 + lowTaskBonus;
    }
  }

  return scores;
}

export function computeRoundScores(round: RoundState): Record<string, number> {
  switch (round.mode) {
    case 'secret-word':
      return computeSecretWordScores(round);
    case 'undercover':
      return computeUndercoverScores(round);
    case 'space-sabotage':
      return computeSabotageScores(round);
  }
}
