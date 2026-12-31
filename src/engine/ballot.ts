import { resolveVote, type TieRule, type Vote, type VoteResolution, type VoteRule } from './voting';

export interface BallotSlice {
  votes: Vote[];
  votingVoterIds: string[];
  currentVoterIndex: number;
  revoteCandidateIds: string[] | null;
  isRevote: boolean;
}

export interface BallotRules {
  rule: VoteRule;
  tieRule: TieRule;
  allowSelfVote?: boolean;
}

export function isTargetAllowed(
  targetId: string,
  voterId: string,
  aliveIds: readonly string[],
  revoteCandidateIds: string[] | null,
  allowSelfVote = false,
): boolean {
  if (targetId === 'skip') return true;
  if (!aliveIds.includes(targetId)) return false;
  if (!allowSelfVote && targetId === voterId) return false;
  if (revoteCandidateIds && !revoteCandidateIds.includes(targetId)) return false;
  return true;
}

export type CastVoteResult =
  | {
      ok: true;
      votes: Vote[];
      currentVoterIndex: number;
      finished: boolean;
      resolution?: VoteResolution;
    }
  | { ok: false; reason: string };

export function applyCastVote(
  slice: BallotSlice,
  voterId: string,
  targetId: string,
  aliveIds: readonly string[],
  rules: BallotRules,
): CastVoteResult {
  if (slice.currentVoterIndex >= slice.votingVoterIds.length) {
    return { ok: false, reason: 'All votes have already been cast.' };
  }
  const expectedVoter = slice.votingVoterIds[slice.currentVoterIndex];
  if (voterId !== expectedVoter) {
    return { ok: false, reason: 'It is not this player’s turn to vote.' };
  }
  if (!isTargetAllowed(targetId, voterId, aliveIds, slice.revoteCandidateIds, rules.allowSelfVote)) {
    return { ok: false, reason: 'Invalid vote target.' };
  }

  const votes = [...slice.votes, { voterId, targetId }];
  const currentVoterIndex = slice.currentVoterIndex + 1;
  const finished = currentVoterIndex >= slice.votingVoterIds.length;
  const resolution = finished
    ? resolveVote(votes, slice.votingVoterIds, {
        rule: rules.rule,
        tieRule: rules.tieRule,
        isRevote: slice.isRevote,
      })
    : undefined;

  return { ok: true, votes, currentVoterIndex, finished, resolution };
}

export type SubmitVotesResult =
  | { ok: true; votes: Vote[]; resolution: VoteResolution }
  | { ok: false; reason: string };

/**
 * Submit the remaining ballots in bulk (Open Vote mode). Unsubmitted remaining voters
 * are treated as abstentions only if explicitly given a vote; every remaining voter must be included.
 */
export function applySubmitVotes(
  slice: BallotSlice,
  incoming: Vote[],
  aliveIds: readonly string[],
  rules: BallotRules,
): SubmitVotesResult {
  const remainingVoters = slice.votingVoterIds.slice(slice.currentVoterIndex);
  if (incoming.length !== remainingVoters.length) {
    return { ok: false, reason: 'Every remaining voter must cast a vote (or choose Skip).' };
  }
  const seenVoters = new Set<string>();
  for (const v of incoming) {
    if (seenVoters.has(v.voterId)) return { ok: false, reason: 'Duplicate voter in submission.' };
    seenVoters.add(v.voterId);
    if (!remainingVoters.includes(v.voterId)) {
      return { ok: false, reason: 'Voter is not eligible in this ballot.' };
    }
    if (!isTargetAllowed(v.targetId, v.voterId, aliveIds, slice.revoteCandidateIds, rules.allowSelfVote)) {
      return { ok: false, reason: `Invalid target for voter ${v.voterId}.` };
    }
  }
  const votes = [...slice.votes, ...incoming];
  const resolution = resolveVote(votes, slice.votingVoterIds, {
    rule: rules.rule,
    tieRule: rules.tieRule,
    isRevote: slice.isRevote,
  });
  return { ok: true, votes, resolution };
}

/**
 * Returns all completed ballots for the current voting round (first ballot plus any revote),
 * falling back to `votes` for sessions persisted before `ballotHistory` existed.
 */
export function collectBallots(state: { votes: Vote[]; ballotHistory?: Vote[][] }): Vote[][] {
  if (state.ballotHistory && state.ballotHistory.length > 0) return state.ballotHistory;
  return state.votes.length > 0 ? [state.votes] : [];
}
