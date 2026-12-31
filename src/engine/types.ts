import type { VoteResolution } from './voting';

export type GameMode = 'secret-word' | 'undercover' | 'space-sabotage';

export type PlayerRole = 'civilian' | 'imposter' | 'undercover' | 'crewmate';

export type HintLevel = 'none' | 'category' | 'category-first-letter';
export type VotingMode = 'secret' | 'open';
export type VoteRevealMode = 'hidden' | 'tap' | 'auto';
export type TieRule = 'revote' | 'none';
export type VoteRule = 'plurality' | 'majority';
export type WrongVoteRule = 'final-guess' | 'imposter-wins';

export interface RosterPlayer {
  id: string;
  name: string;
  avatar: string;
  color: string;
}

export interface SessionPlayer extends RosterPlayer {
  role: PlayerRole;
  isAlive: boolean;
  assignedWord?: string;
  partnerIds: string[];
  tasksCompleted: number;
  emergencyUsed: boolean;
  eliminatedRound?: number;
}

export interface RoundOutcome {
  winner: 'civilians' | 'imposters' | 'undercover' | 'crewmates';
  reasonCode: string;
  reason: string;
}

export interface SecretWordConfig {
  imposterCount: number;
  hintLevel: HintLevel;
  impostersKnowEachOther: boolean;
  wrongVoteRule: WrongVoteRule;
  discussionSeconds: number;
  voteRule: VoteRule;
  tieRule: TieRule;
  confirmEjects: boolean;
  votingMode: VotingMode;
  voteReveal: VoteRevealMode;
}

export type SecretWordPhase =
  | 'reveal'
  | 'clues'
  | 'discussion'
  | 'voting'
  | 'vote-result'
  | 'elimination-reveal'
  | 'final-guess'
  | 'round-over';

export interface SecretWordRoundState {
  mode: 'secret-word';
  roundId: string;
  roundNumber: number;
  phase: SecretWordPhase;
  secretWord: string;
  packId: string;
  packName: string;
  categoryHint: string;
  config: SecretWordConfig;
  players: SessionPlayer[];
  imposterIds: string[];
  revealIndex: number;
  turnOrder: string[];
  currentSpeakerIndex: number;
  clueRoundNumber: number;
  votes: import('./voting').Vote[];
  ballotHistory?: import('./voting').Vote[][];
  lastVotes: import('./voting').Vote[];
  votingVoterIds: string[];
  currentVoterIndex: number;
  revoteCandidateIds: string[] | null;
  isRevote: boolean;
  lastVoteResolution: VoteResolution | null;
  lastEliminatedId: string | null;
  finalGuesserId: string | null;
  finalGuessText: string;
  outcome: RoundOutcome | null;
}

export interface UndercoverConfig {
  undercoverCount: number;
  difficultyFilter: 'all' | 'easy' | 'medium' | 'tricky';
  lastGuessEnabled: boolean;
  discussionSeconds: number;
  voteRule: VoteRule;
  tieRule: TieRule;
  votingMode: VotingMode;
  voteReveal: VoteRevealMode;
}

export type UndercoverPhase =
  | 'reveal'
  | 'describe'
  | 'discussion'
  | 'voting'
  | 'vote-result'
  | 'elimination-reveal'
  | 'last-guess'
  | 'round-over';

export interface UndercoverRoundState {
  mode: 'undercover';
  roundId: string;
  roundNumber: number;
  phase: UndercoverPhase;
  civilianWord: string;
  undercoverWord: string;
  pairId: string;
  pairCategory: string;
  config: UndercoverConfig;
  players: SessionPlayer[];
  undercoverIds: string[];
  revealIndex: number;
  turnOrder: string[];
  currentSpeakerIndex: number;
  describeRoundNumber: number;
  votes: import('./voting').Vote[];
  ballotHistory?: import('./voting').Vote[][];
  lastVotes: import('./voting').Vote[];
  votingVoterIds: string[];
  currentVoterIndex: number;
  revoteCandidateIds: string[] | null;
  isRevote: boolean;
  lastVoteResolution: VoteResolution | null;
  lastEliminatedId: string | null;
  finalGuesserId: string | null;
  finalGuessText: string;
  outcome: RoundOutcome | null;
}

export type SabotageKind = 'reactor' | 'lights-out' | 'comms-scramble';

export interface SabotageCrisis {
  type: SabotageKind;
  endsAt?: number;
}

export interface SabotageConfig {
  imposterCount: number;
  impostersKnowEachOther: boolean;
  tasksPerTurn: number;
  confirmEjects: boolean;
  voteRule: VoteRule;
  tieRule: TieRule;
  discussionSeconds: number;
  killCooldownPhases: number;
  sabotageCooldownPhases: number;
  reactorSeconds: number;
  votingMode: VotingMode;
  voteReveal: VoteRevealMode;
}

export type SabotagePhase =
  | 'reveal'
  | 'action-shield'
  | 'action-turn'
  | 'minigame'
  | 'report'
  | 'discussion'
  | 'voting'
  | 'vote-result'
  | 'eject-result'
  | 'round-over';

export interface SabotageRoundState {
  mode: 'space-sabotage';
  roundId: string;
  roundNumber: number; // action phase round number (starts at 1)
  phase: SabotagePhase;
  config: SabotageConfig;
  players: SessionPlayer[];
  imposterIds: string[];
  revealIndex: number;
  actionQueue: string[];
  currentActorId: string | null;
  tasksThisTurn: number;
  isFakeTask: boolean;
  totalTaskGoal: number;
  taskProgressUnits: number;
  killUsedThisPhase: boolean;
  lastKillRound: number;
  lastSabotageRound: number;
  activeSabotage: SabotageCrisis | null;
  votes: import('./voting').Vote[];
  ballotHistory?: import('./voting').Vote[][];
  votingVoterIds: string[];
  currentVoterIndex: number;
  revoteCandidateIds: string[] | null;
  isRevote: boolean;
  lastVoteResolution: VoteResolution | null;
  lastEjectedId: string | null;
  outcome: RoundOutcome | null;
}

export type RoundState = SecretWordRoundState | UndercoverRoundState | SabotageRoundState;

export interface WordPack {
  id: string;
  name: string;
  icon: string;
  accent: string;
  description?: string;
  isCustom: boolean;
  words: string[];
}

export interface WordPair {
  id: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'tricky';
  civilianWord: string;
  undercoverWord: string;
}
