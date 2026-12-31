import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BUILT_IN_PACKS } from '../data/packs';
import { BUILT_IN_PAIRS } from '../data/pairs';
import type { WordPack, WordPair } from '../engine/types';
import { normalizeWord } from '../engine/wordMatch';

const ACCENT_CHOICES = ['#A855F7', '#22D3EE', '#F472B6', '#34D399', '#FB923C', '#60A5FA'];
const ICON_CHOICES = ['⭐', '🎉', '🧠', '🔥', '🌈', '🎲'];

export function sanitizeWords(raw: string | string[]): string[] {
  const list = Array.isArray(raw) ? raw : raw.split(/[\n,;]+/);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().replace(/\s+/g, ' ');
    if (!cleaned) continue;
    const key = normalizeWord(cleaned);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

export interface MutationResult {
  ok: boolean;
  error?: string;
  id?: string;
}

interface PacksStore {
  customPacks: WordPack[];
  customPairs: WordPair[];
  disabledPackIds: string[];
  disabledPairCategories: string[];

  togglePack: (packId: string) => void;
  setPackActive: (packId: string, active: boolean) => void;
  setAllBuiltInPacksActive: (active: boolean) => void;

  togglePairCategory: (category: string) => void;
  setAllPairCategoriesActive: (categories: string[], active: boolean) => void;

  addCustomPack: (name: string, words: string | string[]) => MutationResult;
  updateCustomPack: (id: string, name: string, words: string | string[]) => MutationResult;
  deleteCustomPack: (id: string) => void;

  addCustomPair: (
    civilianWord: string,
    undercoverWord: string,
    difficulty?: WordPair['difficulty'],
  ) => MutationResult;
  deleteCustomPair: (id: string) => void;

  exportCustomData: () => string;
  importCustomData: (jsonText: string) => { ok: boolean; error?: string; packsAdded: number; pairsAdded: number };
}

export function getAllPacks(customPacks: WordPack[]): WordPack[] {
  return [...BUILT_IN_PACKS, ...customPacks];
}

export function getActivePacks(customPacks: WordPack[], disabledPackIds: string[]): WordPack[] {
  const disabled = new Set(disabledPackIds);
  return getAllPacks(customPacks).filter((p) => !disabled.has(p.id));
}

export function getAllPairs(customPairs: WordPair[]): WordPair[] {
  return [...BUILT_IN_PAIRS, ...customPairs];
}

export function getPairCategories(customPairs: WordPair[]): string[] {
  const cats = new Set<string>();
  for (const p of getAllPairs(customPairs)) cats.add(p.category);
  return [...cats];
}

export function getActivePairs(customPairs: WordPair[], disabledPairCategories: string[]): WordPair[] {
  const disabled = new Set(disabledPairCategories);
  return getAllPairs(customPairs).filter((p) => !disabled.has(p.category));
}

export const usePacksStore = create<PacksStore>()(
  persist(
    (set, get) => ({
      customPacks: [],
      customPairs: [],
      disabledPackIds: [],
      disabledPairCategories: [],

      togglePack: (packId) =>
        set((s) => ({
          disabledPackIds: s.disabledPackIds.includes(packId)
            ? s.disabledPackIds.filter((id) => id !== packId)
            : [...s.disabledPackIds, packId],
        })),

      setPackActive: (packId, active) =>
        set((s) => {
          const has = s.disabledPackIds.includes(packId);
          if (active && has) return { disabledPackIds: s.disabledPackIds.filter((id) => id !== packId) };
          if (!active && !has) return { disabledPackIds: [...s.disabledPackIds, packId] };
          return {};
        }),

      setAllBuiltInPacksActive: (active) =>
        set((s) => {
          const builtInIds = new Set(BUILT_IN_PACKS.map((p) => p.id));
          const rest = s.disabledPackIds.filter((id) => !builtInIds.has(id));
          return { disabledPackIds: active ? rest : [...rest, ...BUILT_IN_PACKS.map((p) => p.id)] };
        }),

      togglePairCategory: (category) =>
        set((s) => ({
          disabledPairCategories: s.disabledPairCategories.includes(category)
            ? s.disabledPairCategories.filter((c) => c !== category)
            : [...s.disabledPairCategories, category],
        })),

      setAllPairCategoriesActive: (categories, active) =>
        set((s) => {
          const setCats = new Set(categories);
          const rest = s.disabledPairCategories.filter((c) => !setCats.has(c));
          return { disabledPairCategories: active ? rest : [...rest, ...categories] };
        }),

      addCustomPack: (name, words) => {
        const cleanName = name.trim().replace(/\s+/g, ' ');
        const cleanWords = sanitizeWords(words);
        if (!cleanName) return { ok: false, error: 'Please enter a pack name.' };
        if (cleanWords.length === 0) return { ok: false, error: 'Please add at least 1 unique word.' };

        const index = get().customPacks.length;
        const pack: WordPack = {
          id: `custom-pack-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          name: cleanName,
          icon: ICON_CHOICES[index % ICON_CHOICES.length],
          accent: ACCENT_CHOICES[index % ACCENT_CHOICES.length],
          description: 'Custom word pack',
          isCustom: true,
          words: cleanWords,
        };
        set((s) => ({ customPacks: [...s.customPacks, pack] }));
        return { ok: true, id: pack.id };
      },

      updateCustomPack: (id, name, words) => {
        const cleanName = name.trim().replace(/\s+/g, ' ');
        const cleanWords = sanitizeWords(words);
        if (!cleanName) return { ok: false, error: 'Please enter a pack name.' };
        if (cleanWords.length === 0) return { ok: false, error: 'Please add at least 1 unique word.' };
        if (!get().customPacks.some((p) => p.id === id)) return { ok: false, error: 'Pack not found.' };
        set((s) => ({
          customPacks: s.customPacks.map((p) =>
            p.id === id ? { ...p, name: cleanName, words: cleanWords } : p,
          ),
        }));
        return { ok: true, id };
      },

      deleteCustomPack: (id) =>
        set((s) => ({
          customPacks: s.customPacks.filter((p) => p.id !== id),
          disabledPackIds: s.disabledPackIds.filter((pid) => pid !== id),
        })),

      addCustomPair: (civilianWord, undercoverWord, difficulty = 'medium') => {
        const cw = civilianWord.trim().replace(/\s+/g, ' ');
        const uw = undercoverWord.trim().replace(/\s+/g, ' ');
        if (!cw || !uw) return { ok: false, error: 'Both words are required.' };
        if (normalizeWord(cw) === normalizeWord(uw)) {
          return { ok: false, error: 'Civilian Word and Undercover Word must be different.' };
        }
        const combo = [normalizeWord(cw), normalizeWord(uw)].sort().join('|');
        const duplicate = get().customPairs.some(
          (p) =>
            [normalizeWord(p.civilianWord), normalizeWord(p.undercoverWord)].sort().join('|') === combo,
        );
        if (duplicate) return { ok: false, error: 'That pair is already in your custom pairs.' };

        const pair: WordPair = {
          id: `custom-pair-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          category: 'Custom',
          difficulty,
          civilianWord: cw,
          undercoverWord: uw,
        };
        set((s) => ({ customPairs: [...s.customPairs, pair] }));
        return { ok: true, id: pair.id };
      },

      deleteCustomPair: (id) =>
        set((s) => ({ customPairs: s.customPairs.filter((p) => p.id !== id) })),

      exportCustomData: () => {
        const { customPacks, customPairs } = get();
        return JSON.stringify(
          {
            version: 1,
            packs: customPacks.map((p) => ({ name: p.name, words: p.words })),
            pairs: customPairs.map((p) => ({
              civilianWord: p.civilianWord,
              undercoverWord: p.undercoverWord,
              difficulty: p.difficulty,
            })),
          },
          null,
          2,
        );
      },

      importCustomData: (jsonText) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(jsonText);
        } catch {
          return { ok: false, error: 'Invalid JSON file. Please paste valid JSON.', packsAdded: 0, pairsAdded: 0 };
        }

        let rawPacks: unknown[] = [];
        let rawPairs: unknown[] = [];

        if (Array.isArray(parsed)) {
          rawPacks = parsed;
        } else if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          if (obj.packs !== undefined && !Array.isArray(obj.packs)) {
            return { ok: false, error: '"packs" must be an array.', packsAdded: 0, pairsAdded: 0 };
          }
          if (obj.pairs !== undefined && !Array.isArray(obj.pairs)) {
            return { ok: false, error: '"pairs" must be an array.', packsAdded: 0, pairsAdded: 0 };
          }
          rawPacks = (obj.packs as unknown[]) || [];
          rawPairs = (obj.pairs as unknown[]) || [];
        } else {
          return { ok: false, error: 'Expected a JSON object with "packs" and/or "pairs".', packsAdded: 0, pairsAdded: 0 };
        }

        // Validate EVERYTHING first so import is atomic
        const validatedPacks: { name: string; words: string[] }[] = [];
        for (const item of rawPacks) {
          if (!item || typeof item !== 'object') {
            return { ok: false, error: 'Each pack must be an object with "name" and "words".', packsAdded: 0, pairsAdded: 0 };
          }
          const rec = item as Record<string, unknown>;
          if (typeof rec.name !== 'string' || !rec.name.trim() || !Array.isArray(rec.words)) {
            return { ok: false, error: 'Each pack needs a non-empty "name" and a "words" array.', packsAdded: 0, pairsAdded: 0 };
          }
          if (!rec.words.every((w) => typeof w === 'string')) {
            return { ok: false, error: `Pack "${rec.name}" contains non-text words.`, packsAdded: 0, pairsAdded: 0 };
          }
          const words = sanitizeWords(rec.words as string[]);
          if (words.length === 0) {
            return { ok: false, error: `Pack "${rec.name}" has no valid words.`, packsAdded: 0, pairsAdded: 0 };
          }
          validatedPacks.push({ name: rec.name.trim(), words });
        }

        const validatedPairs: { civilianWord: string; undercoverWord: string; difficulty: WordPair['difficulty'] }[] = [];
        for (const item of rawPairs) {
          if (!item || typeof item !== 'object') {
            return { ok: false, error: 'Each pair must be an object.', packsAdded: 0, pairsAdded: 0 };
          }
          const rec = item as Record<string, unknown>;
          if (typeof rec.civilianWord !== 'string' || typeof rec.undercoverWord !== 'string') {
            return { ok: false, error: 'Each pair needs "civilianWord" and "undercoverWord" strings.', packsAdded: 0, pairsAdded: 0 };
          }
          const cw = rec.civilianWord.trim();
          const uw = rec.undercoverWord.trim();
          if (!cw || !uw || normalizeWord(cw) === normalizeWord(uw)) {
            return { ok: false, error: `Invalid pair ("${cw}" / "${uw}"): words must be non-empty and different.`, packsAdded: 0, pairsAdded: 0 };
          }
          const diff = rec.difficulty === 'easy' || rec.difficulty === 'tricky' ? rec.difficulty : 'medium';
          validatedPairs.push({ civilianWord: cw, undercoverWord: uw, difficulty: diff });
        }

        if (validatedPacks.length === 0 && validatedPairs.length === 0) {
          return { ok: false, error: 'No packs or pairs found to import.', packsAdded: 0, pairsAdded: 0 };
        }

        // Apply atomically via individual store actions
        for (const p of validatedPacks) get().addCustomPack(p.name, p.words);
        let pairsAddedCount = 0;
        for (const p of validatedPairs) {
          const res = get().addCustomPair(p.civilianWord, p.undercoverWord, p.difficulty);
          if (res.ok) pairsAddedCount++;
        }
        return {
          ok: true,
          packsAdded: validatedPacks.length,
          pairsAdded: pairsAddedCount,
        };
      },
    }),
    {
      name: 'imposter.packs.v1',
      version: 1,
    },
  ),
);
