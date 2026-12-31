export interface MiniGameMeta {
  id: string;
  name: string;
  instructions: string;
  icon: string;
  durationHint: string;
}

export const MINIGAME_LIST: MiniGameMeta[] = [
  {
    id: 'wires',
    name: 'Wire Connect',
    instructions: 'Tap a wire on the left, then tap its matching color socket on the right.',
    icon: '🔌',
    durationHint: '~10s',
  },
  {
    id: 'sequence',
    name: 'Pattern Sequence',
    instructions: 'Watch the tiles flash in order, then tap them in the same order.',
    icon: '✨',
    durationHint: '~15s',
  },
  {
    id: 'hold',
    name: 'Hold & Release',
    instructions: 'Press and hold the reactor button. Release when the bar is inside the green zone!',
    icon: '🔋',
    durationHint: '~8s',
  },
  {
    id: 'sort',
    name: 'Quick Sort',
    instructions: 'Tap the numbers in ascending order (smallest to largest).',
    icon: '🔢',
    durationHint: '~12s',
  },
  {
    id: 'match',
    name: 'Symbol Match',
    instructions: 'Tap every tile on the grid that matches the target symbol.',
    icon: '🎯',
    durationHint: '~12s',
  },
];

export interface SabotageMeta {
  kind: 'reactor' | 'lights-out' | 'comms-scramble';
  name: string;
  description: string;
  icon: string;
}

export const SABOTAGE_LIST: SabotageMeta[] = [
  {
    kind: 'reactor',
    name: 'Reactor Meltdown',
    description: 'Starts a countdown. A Crewmate must spend a turn fixing it before time runs out!',
    icon: '☢️',
  },
  {
    kind: 'lights-out',
    name: 'Lights Out',
    description: 'Halves discussion time and hides live vote counts until voting ends. Clears after the vote.',
    icon: '🔦',
  },
  {
    kind: 'comms-scramble',
    name: 'Comms Scramble',
    description: 'Scrambles the Crew Task Bar display so nobody knows exact progress. Clears after the vote.',
    icon: '📡',
  },
];
