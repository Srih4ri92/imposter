export interface Vote {
  voterId: string;
  targetId: string; // playerId or 'skip'
}

export type VoteRule = 'plurality' | 'majority';
export type TieRule = 'revote' | 'none';

export type VoteResolution =
  | { type: 'eliminate'; targetId: string }
  | { type: 'skip' }
  | { type: 'revote'; candidateIds: string[] }
  | { type: 'none'; reason: 'tie' | 'no-majority' };

export function tallyVotes(votes: readonly Vote[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const v of votes) {
    counts[v.targetId] = (counts[v.targetId] || 0) + 1;
  }
  return counts;
}

export interface ResolveVoteOptions {
  rule?: VoteRule;
  tieRule?: TieRule;
  isRevote?: boolean;
}

/**
 * Pure vote resolution:
 * - 'skip' competes as an option.
 * - Plurality: unique highest target is eliminated (or skip if skip leads).
 * - Majority: unique player leader must have > half of eligible voters, else 'no-majority'.
 * - Ties trigger a revote among tied players (never including skip as a candidate, though skip is votable on revote)
 *   unless tieRule === 'none' or this ballot is already a revote.
 */
export function resolveVote(
  votes: readonly Vote[],
  eligibleVoterIds: readonly string[],
  options: ResolveVoteOptions = {},
): VoteResolution {
  const rule = options.rule ?? 'plurality';
  const tieRule = options.tieRule ?? 'revote';
  const isRevote = options.isRevote ?? false;

  const counts = tallyVotes(votes);
  const targets = new Set<string>(votes.map((v) => v.targetId));
  // Always allow skip to be part of tie comparison if it received votes
  if (!targets.size) {
    // Nobody voted at all (defensive)
    return { type: 'none', reason: 'no-majority' };
  }

  let maxCount = -1;
  for (const count of Object.values(counts)) {
    if (count > maxCount) maxCount = count;
  }

  const leaders = [...targets].filter((t) => (counts[t] || 0) === maxCount);

  if (leaders.length > 1) {
    if (tieRule === 'revote' && !isRevote) {
      const candidateIds = leaders.filter((t) => t !== 'skip');
      if (candidateIds.length > 0) {
        return { type: 'revote', candidateIds };
      }
    }
    return { type: 'none', reason: 'tie' };
  }

  const leader = leaders[0];
  if (leader === 'skip') {
    return { type: 'skip' };
  }

  if (rule === 'majority' && maxCount <= eligibleVoterIds.length / 2) {
    return { type: 'none', reason: 'no-majority' };
  }

  return { type: 'eliminate', targetId: leader };
}
