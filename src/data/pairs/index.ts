import rawPairs from './undercover-pairs.json';
import { createSeededRng, pickRandom } from '../../engine/rng';
import { normalizeWord } from '../../engine/wordMatch';
import type { WordPack, WordPair } from '../../engine/types';

export const BUILT_IN_PAIRS: WordPair[] = rawPairs.map((p) => ({
  id: p.id,
  category: p.category,
  difficulty: p.difficulty as WordPair['difficulty'],
  civilianWord: p.civilianWord,
  undercoverWord: p.undercoverWord,
}));

export interface WordSelection {
  packId: string;
  packName: string;
  word: string;
  key: string;
  recycled: boolean;
}

export function wordKey(packId: string, word: string): string {
  return `${packId}::${normalizeWord(word)}`;
}

export function getWordPool(packs: WordPack[]): { packId: string; packName: string; word: string; key: string }[] {
  const pool: { packId: string; packName: string; word: string; key: string }[] = [];
  const seen = new Set<string>();
  for (const pack of packs) {
    for (const w of pack.words) {
      const key = wordKey(pack.id, w);
      if (!seen.has(key)) {
        seen.add(key);
        pool.push({ packId: pack.id, packName: pack.name, word: w, key });
      }
    }
  }
  return pool;
}

/**
 * Picks an unused word from the given packs; recycles only when every word in those packs has been used.
 * Throws if packs is empty or all selected packs have no words.
 */
export function pickNextWord(
  packs: WordPack[],
  usedKeys: readonly string[],
  seed?: string | number,
): WordSelection {
  const pool = getWordPool(packs);
  if (pool.length === 0) {
    throw new Error('No words available in the selected packs. Select at least one pack with words.');
  }
  const usedSet = new Set(usedKeys);
  const fresh = pool.filter((entry) => !usedSet.has(entry.key));
  const candidates = fresh.length > 0 ? fresh : pool;
  const chosen = pickRandom(candidates, seed !== undefined ? makeRngWithCounter(seed, usedKeys.length) : undefined);
  return {
    packId: chosen.packId,
    packName: chosen.packName,
    word: chosen.word,
    key: chosen.key,
    recycled: fresh.length === 0,
  };
}

export function filterPairs(
  pairs: WordPair[],
  difficulty: 'all' | 'easy' | 'medium' | 'tricky',
): WordPair[] {
  if (difficulty === 'all') return pairs;
  const filtered = pairs.filter((p) => p.difficulty === difficulty);
  return filtered.length > 0 ? filtered : pairs;
}

export function pickNextPair(
  pairs: WordPair[],
  usedPairIds: readonly string[],
  difficulty: 'all' | 'easy' | 'medium' | 'tricky' = 'all',
  seed?: string | number,
): { pair: WordPair; recycled: boolean } {
  const eligible = filterPairs(pairs, difficulty);
  if (eligible.length === 0) throw new Error('No Undercover pairs available.');
  const usedSet = new Set(usedPairIds);
  const fresh = eligible.filter((p) => !usedSet.has(p.id));
  const candidates = fresh.length > 0 ? fresh : eligible;
  const rng = seed !== undefined ? makeRngWithCounter(seed, usedPairIds.length) : undefined;
  return { pair: pickRandom(candidates, rng), recycled: fresh.length === 0 };
}

function makeRngWithCounter(seed: string | number, salt: number): () => number {
  return createSeededRng(`${seed}:${salt}`);
}
