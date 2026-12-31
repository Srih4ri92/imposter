// Validates all built-in Secret Word packs and Undercover pairs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PACKS_DIR = path.join(ROOT, 'src', 'data', 'packs');
const PAIRS_FILE = path.join(ROOT, 'src', 'data', 'pairs', 'undercover-pairs.json');

const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

let errors = 0;
const fail = (msg) => {
  errors++;
  console.error(`❌ ${msg}`);
};

// --- Validate Word Packs ---
const packFiles = fs.readdirSync(PACKS_DIR).filter((f) => f.endsWith('.json')).sort();
const seenPackIds = new Set();

if (packFiles.length < 8) fail(`Expected at least 8 built-in packs, found ${packFiles.length}`);

let totalWords = 0;
for (const file of packFiles) {
  const data = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, file), 'utf8'));
  for (const key of ['id', 'name', 'icon', 'accent']) {
    if (typeof data[key] !== 'string' || !data[key].trim()) fail(`${file}: missing/invalid "${key}"`);
  }
  if (seenPackIds.has(data.id)) fail(`${file}: duplicate pack id "${data.id}"`);
  seenPackIds.add(data.id);

  if (!Array.isArray(data.words) || data.words.length < 60) {
    fail(`${file}: expected at least 60 words, got ${data.words?.length}`);
    continue;
  }
  const seen = new Set();
  for (const w of data.words) {
    if (typeof w !== 'string' || !w.trim()) {
      fail(`${file}: found empty/non-string word`);
      continue;
    }
    const n = norm(w);
    if (seen.has(n)) fail(`${file}: duplicate word "${w}"`);
    seen.add(n);
  }
  totalWords += seen.size;
}

// --- Validate Undercover Pairs ---
const pairsData = JSON.parse(fs.readFileSync(PAIRS_FILE, 'utf8'));
const pairs = Array.isArray(pairsData) ? pairsData : pairsData.pairs;
if (!Array.isArray(pairs)) {
  fail('undercover-pairs.json must be an array or { pairs: [...] }');
} else {
  if (pairs.length < 200) fail(`Expected at least 200 undercover pairs, found ${pairs.length}`);
  const seenIds = new Set();
  const seenCombos = new Set();
  for (const p of pairs) {
    for (const key of ['id', 'category', 'civilianWord', 'undercoverWord']) {
      if (typeof p[key] !== 'string' || !p[key].trim()) fail(`Pair ${p.id}: missing/invalid "${key}"`);
    }
    if (!['easy', 'medium', 'tricky'].includes(p.difficulty)) {
      fail(`Pair ${p.id}: invalid difficulty "${p.difficulty}"`);
    }
    if (seenIds.has(p.id)) fail(`Duplicate pair id "${p.id}"`);
    seenIds.add(p.id);

    const cw = norm(p.civilianWord || '');
    const uw = norm(p.undercoverWord || '');
    if (cw && cw === uw) fail(`Pair ${p.id}: civilianWord and undercoverWord are identical ("${p.civilianWord}")`);
    const combo = [cw, uw].sort().join('|');
    if (seenCombos.has(combo)) fail(`Pair ${p.id}: duplicate word combination (${p.civilianWord} / ${p.undercoverWord})`);
    seenCombos.add(combo);
  }
}

if (errors > 0) {
  console.error(`\nPack validation failed with ${errors} error(s).`);
  process.exit(1);
}

console.log(`✅ Pack validation passed: ${packFiles.length} packs (${totalWords} unique words) and ${pairs.length} undercover pairs.`);
