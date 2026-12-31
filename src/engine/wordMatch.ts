export function normalizeWord(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export type GuessMatchKind = 'exact' | 'close' | 'wrong';

export function evaluateGuess(guess: string, target: string): GuessMatchKind {
  const g = normalizeWord(guess);
  const t = normalizeWord(target);
  if (!g) return 'wrong';
  if (g === t) return 'exact';
  // Common plural-only mismatch
  if (`${g}s` === t || `${t}s` === g || `${g}es` === t || `${t}es` === g) {
    return 'close';
  }
  const dist = levenshteinDistance(g, t);
  const threshold = t.length <= 4 ? 1 : t.length <= 8 ? 1 : 2;
  if (dist <= threshold) return 'close';
  return 'wrong';
}
