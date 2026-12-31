// Randomness helpers: cryptographic by default, deterministic with a seed for tests/E2E.

export function cryptoRandom(): number {
  try {
    const cryptoObj = globalThis.crypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      const arr = new Uint32Array(1);
      cryptoObj.getRandomValues(arr);
      return arr[0] / 0x100000000;
    }
  } catch {
    // fall through
  }
  return Math.random();
}

function hashSeed(seed: string | number): number {
  const str = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function createSeededRng(seed: string | number): () => number {
  let a = hashSeed(seed);
  return function mulberry32() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed?: string | number): () => number {
  if (seed === undefined || seed === null || seed === '') return cryptoRandom;
  return createSeededRng(seed);
}

export function shuffle<T>(items: readonly T[], rng: () => number = cryptoRandom): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickRandom<T>(items: readonly T[], rng: () => number = cryptoRandom): T {
  if (items.length === 0) throw new Error('Cannot pick from an empty array');
  return items[Math.floor(rng() * items.length)];
}
