import { describe, expect, it } from 'vitest';
import { BUILT_IN_PACKS } from '../../data/packs';
import {
  BUILT_IN_PAIRS,
  filterPairs,
  getWordPool,
  pickNextPair,
  pickNextWord,
  wordKey,
} from '../../data/pairs';
import { normalizeWord } from '../../engine/wordMatch';
import type { WordPack, WordPair } from '../../engine/types';

function makePack(id: string, words: string[], name = `${id} Pack`): WordPack {
  return {
    id,
    name,
    icon: '📦',
    accent: '#A855F7',
    description: `${name} description`,
    isCustom: false,
    words,
  };
}

function makePair(id: string, difficulty: WordPair['difficulty']): WordPair {
  return {
    id,
    category: 'Test Category',
    difficulty,
    civilianWord: `Civilian ${id}`,
    undercoverWord: `Undercover ${id}`,
  };
}

describe('BUILT_IN_PACKS integrity', () => {
  it('has 8 built-in packs with 60 words each, isCustom false, unique ids, and 480 unique pool keys', () => {
    expect(BUILT_IN_PACKS).toHaveLength(8);
    const ids = new Set<string>();
    for (const pack of BUILT_IN_PACKS) {
      expect(pack.isCustom).toBe(false);
      expect(pack.words).toHaveLength(60);
      expect(pack.id.length).toBeGreaterThan(0);
      expect(pack.name.length).toBeGreaterThan(0);
      expect(typeof pack.icon).toBe('string');
      expect(typeof pack.accent).toBe('string');
      ids.add(pack.id);
    }
    expect(ids.size).toBe(8);

    const pool = getWordPool(BUILT_IN_PACKS);
    expect(pool).toHaveLength(480);
    expect(new Set(pool.map((e) => e.key)).size).toBe(480);
  });
});

describe('BUILT_IN_PAIRS integrity', () => {
  it('has 252 unique pairs with easy, medium, and tricky difficulties all present in non-zero counts', () => {
    expect(BUILT_IN_PAIRS).toHaveLength(252);
    const ids = new Set<string>();
    const counts: Record<WordPair['difficulty'], number> = { easy: 0, medium: 0, tricky: 0 };
    for (const pair of BUILT_IN_PAIRS) {
      expect(['easy', 'medium', 'tricky']).toContain(pair.difficulty);
      counts[pair.difficulty] += 1;
      expect(pair.category.length).toBeGreaterThan(0);
      expect(pair.civilianWord.length).toBeGreaterThan(0);
      expect(pair.undercoverWord.length).toBeGreaterThan(0);
      expect(pair.civilianWord).not.toBe(pair.undercoverWord);
      ids.add(pair.id);
    }
    expect(ids.size).toBe(252);
    expect(counts.easy).toBeGreaterThan(0);
    expect(counts.medium).toBeGreaterThan(0);
    expect(counts.tricky).toBeGreaterThan(0);
    expect(counts.easy + counts.medium + counts.tricky).toBe(252);
  });
});

describe('wordKey', () => {
  it('formats keys as `${packId}::${normalizeWord(word)}` keeping packId verbatim and normalizing word', () => {
    expect(wordKey('food', 'Pizza')).toBe('food::pizza');
    expect(wordKey('CustomPack', '  Crème  Brûlée! ')).toBe('CustomPack::creme brulee');
    expect(wordKey('places', 'New-York / City')).toBe(
      `places::${normalizeWord('New-York / City')}`,
    );
    expect(wordKey('places', 'New-York / City')).toBe('places::new york city');
  });

  it('produces different keys for the same normalized word in different packs, and identical keys for formatting variants in one pack', () => {
    expect(wordKey('pack-a', 'Apple')).not.toBe(wordKey('pack-b', 'apple'));
    expect(wordKey('pack-a', 'Ice Cream')).toBe(wordKey('pack-a', '  ice-cream! '));
  });
});

describe('getWordPool', () => {
  it('flattens packs in order preserving original word text and pack metadata', () => {
    const packs = [
      makePack('a', ['Apple', 'Ice Cream'], 'Pack A'),
      makePack('b', ['Banana'], 'Pack B'),
    ];
    const pool = getWordPool(packs);
    expect(pool).toEqual([
      { packId: 'a', packName: 'Pack A', word: 'Apple', key: 'a::apple' },
      { packId: 'a', packName: 'Pack A', word: 'Ice Cream', key: 'a::ice cream' },
      { packId: 'b', packName: 'Pack B', word: 'Banana', key: 'b::banana' },
    ]);
    // original words are not mutated
    expect(packs[0].words).toEqual(['Apple', 'Ice Cream']);
  });

  it('dedupes normalized duplicates within a pack (keeping first raw word) but keeps same word across different packs', () => {
    const packs = [
      makePack('a', ['Ice Cream', 'ice-cream', 'ICE  CREAM!'], 'Pack A'),
      makePack('b', ['ice cream'], 'Pack B'),
    ];
    const pool = getWordPool(packs);
    expect(pool).toHaveLength(2);
    expect(pool[0]).toEqual({ packId: 'a', packName: 'Pack A', word: 'Ice Cream', key: 'a::ice cream' });
    expect(pool[1]).toEqual({ packId: 'b', packName: 'Pack B', word: 'ice cream', key: 'b::ice cream' });
  });

  it('returns [] for empty packs and skips packs with no words', () => {
    expect(getWordPool([])).toEqual([]);
    expect(getWordPool([makePack('empty', []), makePack('full', ['Sun'], 'Full Pack')])).toEqual([
      { packId: 'full', packName: 'Full Pack', word: 'Sun', key: 'full::sun' },
    ]);
  });
});

describe('pickNextWord', () => {
  const packs = [
    makePack('p1', ['Alpha', 'Beta', 'Gamma', 'Delta'], 'Pack One'),
    makePack('p2', ['Epsilon', 'Zeta', 'Eta'], 'Pack Two'),
  ];
  const pool = getWordPool(packs);
  const poolKeys = pool.map((e) => e.key);

  it('returns the exact { word, packId, packName, key, recycled } selection shape matching a pool entry', () => {
    const sel = pickNextWord(packs, [], 'shape-seed');
    expect(Object.keys(sel).sort()).toEqual(['key', 'packId', 'packName', 'recycled', 'word']);
    expect(sel.recycled).toBe(false);
    expect(pool).toContainEqual({
      packId: sel.packId,
      packName: sel.packName,
      word: sel.word,
      key: sel.key,
    });
  });

  it('never repeats unused words until the whole pool is exhausted, then recycles from the full pool', () => {
    const usedKeys: string[] = [];
    const drawn = new Set<string>();
    for (let i = 0; i < pool.length; i++) {
      const sel = pickNextWord(packs, usedKeys, 'exhaustion-seed');
      expect(sel.recycled).toBe(false);
      expect(usedKeys).not.toContain(sel.key);
      expect(poolKeys).toContain(sel.key);
      usedKeys.push(sel.key);
      drawn.add(sel.key);
    }
    expect(drawn.size).toBe(pool.length);

    // Every pool key is now used -> must recycle from full pool
    for (const seed of ['r1', 'r2', 42, 99]) {
      const sel = pickNextWord(packs, usedKeys, seed);
      expect(sel.recycled).toBe(true);
      expect(poolKeys).toContain(sel.key);
    }
  });

  it('recycles across all selected packs rather than per pack (recycles only when every pack has no fresh words)', () => {
    const pack1Keys = getWordPool([packs[0]]).map((e) => e.key);
    const pack2Keys = getWordPool([packs[1]]).map((e) => e.key);

    // Pack 1 fully used, pack 2 still has fresh words -> only pack 2 words are fresh
    const sel = pickNextWord(packs, pack1Keys, 'partial-seed');
    expect(sel.recycled).toBe(false);
    expect(pack2Keys).toContain(sel.key);

    // Both packs used -> recycled
    const recycledSel = pickNextWord(packs, [...pack1Keys, ...pack2Keys], 'partial-seed');
    expect(recycledSel.recycled).toBe(true);
    expect(poolKeys).toContain(recycledSel.key);
  });

  it('ignores unknown keys in usedKeys for freshness and returns the single remaining fresh word deterministically', () => {
    const lastFreshKey = poolKeys[poolKeys.length - 1];
    const almostAllUsed = [...poolKeys.slice(0, -1), 'unknown-pack::not-in-pool'];
    const sel = pickNextWord(packs, almostAllUsed, 'any-seed');
    expect(sel.recycled).toBe(false);
    expect(sel.key).toBe(lastFreshKey);
  });

  it('is deterministic for same seed and same usedKeys (including seed 0 and empty string seed, and usedKeys order)', () => {
    const used = poolKeys.slice(0, 3);
    for (const seed of ['deterministic', 0, '', 12345]) {
      const first = pickNextWord(packs, used, seed);
      const second = pickNextWord(packs, used, seed);
      expect(first).toEqual(second);

      // Reordered usedKeys with identical membership & length yields same fresh list and salt
      const reversed = pickNextWord(packs, [...used].reverse(), seed);
      expect(reversed).toEqual(first);
    }
  });

  it('gives variety across different seeds without repeating fresh words, always picking pool members', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const sel = pickNextWord(packs, [], `variety-seed-${i}`);
      expect(sel.recycled).toBe(false);
      expect(poolKeys).toContain(sel.key);
      seen.add(sel.key);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('supports unseeded picks (crypto random fallback) returning valid fresh/recycled selections', () => {
    const fresh = pickNextWord(packs, []);
    expect(fresh.recycled).toBe(false);
    expect(poolKeys).toContain(fresh.key);

    const recycled = pickNextWord(packs, poolKeys);
    expect(recycled.recycled).toBe(true);
    expect(poolKeys).toContain(recycled.key);
  });

  it('throws an error on empty packs or when all packs have empty words, but works if at least one pack has words', () => {
    expect(() => pickNextWord([], [], 's')).toThrow(
      'No words available in the selected packs. Select at least one pack with words.',
    );
    expect(() => pickNextWord([makePack('e1', []), makePack('e2', [])], [], 's')).toThrow(
      'No words available in the selected packs. Select at least one pack with words.',
    );

    const mixed = pickNextWord([makePack('e1', []), makePack('ok', ['OnlyWord'], 'OK Pack')], [], 's');
    expect(mixed).toEqual({
      packId: 'ok',
      packName: 'OK Pack',
      word: 'OnlyWord',
      key: 'ok::onlyword',
      recycled: false,
    });
  });
});

describe('filterPairs', () => {
  it('returns all pairs (same array reference) when difficulty is all', () => {
    expect(filterPairs(BUILT_IN_PAIRS, 'all')).toBe(BUILT_IN_PAIRS);
    const custom = [makePair('1', 'easy'), makePair('2', 'tricky')];
    expect(filterPairs(custom, 'all')).toBe(custom);
  });

  it.each(['easy', 'medium', 'tricky'] as const)(
    'filters pairs by difficulty %s when matches exist',
    (difficulty) => {
      const result = filterPairs(BUILT_IN_PAIRS, difficulty);
      const expected = BUILT_IN_PAIRS.filter((p) => p.difficulty === difficulty);
      expect(result).toHaveLength(expected.length);
      expect(result.length).toBeGreaterThan(0);
      expect(result).toEqual(expected);
      for (const pair of result) {
        expect(pair.difficulty).toBe(difficulty);
      }
    },
  );

  it('falls back to the input pairs (NOT []) when the requested difficulty has no matches', () => {
    const onlyEasy = [makePair('e1', 'easy'), makePair('e2', 'easy')];
    const filtered = filterPairs(onlyEasy, 'tricky');
    expect(filtered).toBe(onlyEasy);
    expect(filtered).toHaveLength(2);

    // Only returns an empty array if the input itself is empty
    expect(filterPairs([], 'easy')).toEqual([]);
  });
});

describe('pickNextPair', () => {
  it('returns { pair, recycled } and respects difficulty no-repeat via pair.id until exhausted then recycles within difficulty', () => {
    const easyPairs = BUILT_IN_PAIRS.filter((p) => p.difficulty === 'easy');
    expect(easyPairs.length).toBeGreaterThan(0);

    const usedIds: string[] = [];
    const drawnIds = new Set<string>();
    for (let i = 0; i < easyPairs.length; i++) {
      const sel = pickNextPair(BUILT_IN_PAIRS, usedIds, 'easy', 'pair-draw-seed');
      expect(Object.keys(sel).sort()).toEqual(['pair', 'recycled']);
      expect(sel.recycled).toBe(false);
      expect(sel.pair.difficulty).toBe('easy');
      expect(usedIds).not.toContain(sel.pair.id);
      usedIds.push(sel.pair.id);
      drawnIds.add(sel.pair.id);
    }
    expect(drawnIds.size).toBe(easyPairs.length);

    // All easy used -> recycles among easy only (even though medium/tricky remain unused!)
    const recycledSel = pickNextPair(BUILT_IN_PAIRS, usedIds, 'easy', 'pair-draw-seed');
    expect(recycledSel.recycled).toBe(true);
    expect(recycledSel.pair.difficulty).toBe('easy');
    expect(easyPairs.some((p) => p.id === recycledSel.pair.id)).toBe(true);
  });

  it('ignores usedPairIds from other difficulties when deciding freshness', () => {
    const easyPairs = BUILT_IN_PAIRS.filter((p) => p.difficulty === 'easy');
    const nonEasyIds = BUILT_IN_PAIRS.filter((p) => p.difficulty !== 'easy').map((p) => p.id);

    // With non-easy ids used, easy is completely fresh
    const first = pickNextPair(BUILT_IN_PAIRS, nonEasyIds, 'easy', 'non-easy-used');
    expect(first.recycled).toBe(false);
    expect(first.pair.difficulty).toBe('easy');

    // Leaving only one unused easy pair picks that exact pair deterministically
    const lastEasy = easyPairs[easyPairs.length - 1];
    const allButLast = [...nonEasyIds, ...easyPairs.slice(0, -1).map((p) => p.id)];
    const onlyOneLeft = pickNextPair(BUILT_IN_PAIRS, allButLast, 'easy', 'non-easy-used');
    expect(onlyOneLeft.recycled).toBe(false);
    expect(onlyOneLeft.pair.id).toBe(lastEasy.id);
  });

  it('defaults difficulty to all when omitted and never repeats pair ids until the full pool is exhausted', () => {
    const usedIds: string[] = [];
    for (let i = 0; i < BUILT_IN_PAIRS.length; i++) {
      const sel = pickNextPair(BUILT_IN_PAIRS, usedIds, undefined, 'default-all-seed');
      expect(sel.recycled).toBe(false);
      expect(usedIds).not.toContain(sel.pair.id);
      usedIds.push(sel.pair.id);
    }
    const recycled = pickNextPair(BUILT_IN_PAIRS, usedIds, undefined, 'default-all-seed');
    expect(recycled.recycled).toBe(true);
    expect(BUILT_IN_PAIRS.some((p) => p.id === recycled.pair.id)).toBe(true);
  });

  it('uses filterPairs fallback when no pairs match difficulty: picks from fallback pool and recycles against it', () => {
    const onlyEasy = [makePair('e1', 'easy'), makePair('e2', 'easy')];

    const fresh = pickNextPair(onlyEasy, [], 'tricky', 'fallback-seed');
    expect(fresh.recycled).toBe(false);
    expect(onlyEasy.some((p) => p.id === fresh.pair.id)).toBe(true);

    // One fallback pair used -> still fresh from fallback pool
    const partial = pickNextPair(onlyEasy, ['e1'], 'tricky', 'fallback-seed');
    expect(partial.recycled).toBe(false);
    expect(partial.pair.id).toBe('e2');

    // All fallback pairs used -> recycled from fallback pool
    const recycled = pickNextPair(onlyEasy, ['e1', 'e2'], 'tricky', 'fallback-seed');
    expect(recycled.recycled).toBe(true);
    expect(onlyEasy.some((p) => p.id === recycled.pair.id)).toBe(true);
  });

  it('is deterministic for same seed + usedPairIds (string, 0, empty-string seeds and usedPairIds order)', () => {
    const used = [BUILT_IN_PAIRS[0].id, BUILT_IN_PAIRS[1].id];
    for (const seed of ['pair-det', 0, '', 777]) {
      const a = pickNextPair(BUILT_IN_PAIRS, used, 'all', seed);
      const b = pickNextPair(BUILT_IN_PAIRS, used, 'all', seed);
      const reordered = pickNextPair(BUILT_IN_PAIRS, [...used].reverse(), 'all', seed);
      expect(a).toEqual(b);
      expect(reordered).toEqual(a);
    }
  });

  it('gives variety across different seeds and supports unseeded picks, always returning eligible pairs', () => {
    const mediumPairs = BUILT_IN_PAIRS.filter((p) => p.difficulty === 'medium');
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const sel = pickNextPair(BUILT_IN_PAIRS, [], 'medium', `pair-variety-${i}`);
      expect(sel.recycled).toBe(false);
      expect(sel.pair.difficulty).toBe('medium');
      seen.add(sel.pair.id);
    }
    expect(seen.size).toBeGreaterThan(1);

    const unseeded = pickNextPair(BUILT_IN_PAIRS, [], 'medium');
    expect(unseeded.recycled).toBe(false);
    expect(mediumPairs.some((p) => p.id === unseeded.pair.id)).toBe(true);
  });

  it('throws on an empty pairs list (and never throws on a non-empty list because filterPairs falls back)', () => {
    expect(() => pickNextPair([], [], 'all')).toThrow('No Undercover pairs available.');
    expect(() => pickNextPair([], [], 'easy', 'seed')).toThrow('No Undercover pairs available.');

    const onlyEasy = [makePair('e1', 'easy')];
    expect(() => pickNextPair(onlyEasy, ['e1'], 'tricky', 'seed')).not.toThrow();
  });
});
