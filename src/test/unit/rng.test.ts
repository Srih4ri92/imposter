import { describe, expect, it } from 'vitest';
import { createSeededRng, makeRng, pickRandom, shuffle } from '../../engine/rng';

describe('RNG utilities', () => {
  it('produces deterministic sequences for the same seed', () => {
    const a = createSeededRng('party-seed');
    const b = createSeededRng('party-seed');
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    expect(seqA).toEqual(seqB);
    for (const n of seqA) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it('produces different sequences for different seeds', () => {
    const a = Array.from({ length: 10 }, createSeededRng('alpha'));
    const b = Array.from({ length: 10 }, createSeededRng('beta'));
    expect(a).not.toEqual(b);
  });

  it('makeRng falls back to crypto RNG when seed is omitted or empty', () => {
    const rng = makeRng();
    for (let i = 0; i < 20; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(typeof makeRng('')()).toBe('number');
  });

  it('shuffle returns a permutation without mutating the input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const copy = [...input];
    const out = shuffle(input, createSeededRng(42));
    expect(input).toEqual(copy);
    expect([...out].sort((x, y) => x - y)).toEqual(input);
    expect(shuffle(input, createSeededRng(42))).toEqual(out);
  });

  it('pickRandom chooses elements within bounds and throws on empty arrays', () => {
    const items = ['a', 'b', 'c'];
    for (let i = 0; i < 30; i++) {
      expect(items).toContain(pickRandom(items));
    }
    expect(pickRandom(items, () => 0)).toBe('a');
    expect(pickRandom(items, () => 0.999)).toBe('c');
    expect(() => pickRandom([])).toThrow('Cannot pick from an empty array');
  });
});
