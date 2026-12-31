import type { RosterPlayer } from './types';

export const AVATAR_EMOJIS = [
  '🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐵',
  '🐨', '🐷', '🐧', '🐢', '🦖', '🐝', '🦋', '🐳',
];

export const AVATAR_COLORS = [
  '#A855F7', '#22D3EE', '#F472B6', '#34D399', '#FB923C', '#FBBF24', '#60A5FA', '#FB7185',
];

export function minPlayersForMode(mode: 'secret-word' | 'undercover' | 'space-sabotage'): number {
  if (mode === 'secret-word') return 3;
  if (mode === 'undercover') return 4;
  return 4;
}

export function maxPlayersForMode(mode: 'secret-word' | 'undercover' | 'space-sabotage'): number {
  return mode === 'space-sabotage' ? 12 : 16;
}

export function getMaxImposters(mode: 'secret-word' | 'undercover' | 'space-sabotage', playerCount: number): number {
  if (mode === 'secret-word') {
    return Math.max(1, Math.min(3, Math.floor((playerCount - 1) / 2)));
  }
  if (mode === 'undercover') {
    return playerCount >= 5 ? 2 : 1;
  }
  return playerCount >= 7 ? 2 : 1;
}

export function clampImposterCount(
  mode: 'secret-word' | 'undercover' | 'space-sabotage',
  requested: number,
  playerCount: number,
): number {
  const max = getMaxImposters(mode, playerCount);
  return Math.max(1, Math.min(max, Math.round(requested) || 1));
}

export function createRosterPlayer(name: string, index = 0): RosterPlayer {
  const trimmed = name.trim();
  return {
    id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}-${index}`,
    name: trimmed || `Player ${index + 1}`,
    avatar: AVATAR_EMOJIS[index % AVATAR_EMOJIS.length],
    color: AVATAR_COLORS[index % AVATAR_COLORS.length],
  };
}

export function buildTurnOrder(players: { id: string; isAlive: boolean }[], cursor: number): string[] {
  const aliveIds = players.filter((p) => p.isAlive).map((p) => p.id);
  if (aliveIds.length === 0) return [];
  const offset = ((cursor % aliveIds.length) + aliveIds.length) % aliveIds.length;
  return [...aliveIds.slice(offset), ...aliveIds.slice(0, offset)];
}
