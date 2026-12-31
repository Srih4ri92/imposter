import { describe, expect, it } from 'vitest';
import {
  buildTurnOrder,
  clampImposterCount,
  createRosterPlayer,
  getMaxImposters,
  maxPlayersForMode,
  minPlayersForMode,
} from '../../engine/roster';

describe('roster helpers', () => {
  it('enforces mode player ranges', () => {
    expect(minPlayersForMode('secret-word')).toBe(3);
    expect(minPlayersForMode('undercover')).toBe(4);
    expect(minPlayersForMode('space-sabotage')).toBe(4);
    expect(maxPlayersForMode('secret-word')).toBe(16);
    expect(maxPlayersForMode('undercover')).toBe(16);
    expect(maxPlayersForMode('space-sabotage')).toBe(12);
  });

  it('clamps imposter/undercover counts per mode and player count', () => {
    expect(getMaxImposters('secret-word', 3)).toBe(1);
    expect(getMaxImposters('secret-word', 5)).toBe(2);
    expect(getMaxImposters('secret-word', 9)).toBe(3);
    expect(clampImposterCount('secret-word', 5, 6)).toBe(2);
    expect(clampImposterCount('secret-word', 0, 6)).toBe(1);

    expect(getMaxImposters('undercover', 4)).toBe(1);
    expect(getMaxImposters('undercover', 5)).toBe(2);
    expect(clampImposterCount('undercover', 2, 4)).toBe(1);

    expect(getMaxImposters('space-sabotage', 6)).toBe(1);
    expect(getMaxImposters('space-sabotage', 7)).toBe(2);
    expect(clampImposterCount('space-sabotage', 4, 12)).toBe(2);
  });

  it('buildTurnOrder rotates starting cursor and excludes eliminated players', () => {
    const players = [
      { id: 'a', isAlive: true },
      { id: 'b', isAlive: false },
      { id: 'c', isAlive: true },
      { id: 'd', isAlive: true },
    ];
    expect(buildTurnOrder(players, 0)).toEqual(['a', 'c', 'd']);
    expect(buildTurnOrder(players, 1)).toEqual(['c', 'd', 'a']);
    expect(buildTurnOrder(players, 3)).toEqual(['a', 'c', 'd']);
    expect(buildTurnOrder(players, -1)).toEqual(['d', 'a', 'c']);
    expect(buildTurnOrder([], 0)).toEqual([]);
  });

  it('createRosterPlayer trims name and provides avatar/color', () => {
    const p = createRosterPlayer('  Maya  ', 0);
    expect(p.name).toBe('Maya');
    expect(p.avatar).toBeTruthy();
    expect(p.color).toMatch(/^#/);
    expect(p.id).toBeTruthy();
  });
});
