import { beforeEach, describe, expect, it } from 'vitest';
import { BUILT_IN_PACKS } from '../../data/packs';
import { BUILT_IN_PAIRS } from '../../data/pairs';
import {
  getActivePacks,
  getActivePairs,
  getAllPacks,
  getAllPairs,
  getPairCategories,
  sanitizeWords,
  usePacksStore,
} from '../../store/usePacksStore';

const STORAGE_KEY = 'imposter.packs.v1';

function resetPacksStore() {
  usePacksStore.setState({
    customPacks: [],
    customPairs: [],
    disabledPackIds: [],
    disabledPairCategories: [],
  });
}

describe('packsStore', () => {
  beforeEach(() => {
    resetPacksStore();
  });

  it('starts with empty custom/disabled state and helpers reflect built-ins', () => {
    const s = usePacksStore.getState();
    expect(s.customPacks).toEqual([]);
    expect(s.customPairs).toEqual([]);
    expect(s.disabledPackIds).toEqual([]);
    expect(s.disabledPairCategories).toEqual([]);

    expect(getAllPacks([])).toHaveLength(BUILT_IN_PACKS.length);
    expect(getAllPairs([])).toHaveLength(BUILT_IN_PAIRS.length);

    const active = getActivePacks([], []);
    expect(active.map((p) => p.id)).toEqual(BUILT_IN_PACKS.map((p) => p.id));

    const withoutFood = getActivePacks([], ['food']);
    expect(withoutFood.some((p) => p.id === 'food')).toBe(false);
    expect(withoutFood).toHaveLength(BUILT_IN_PACKS.length - 1);

    const categories = getPairCategories([]);
    // Built-in categories present
    expect(categories).toContain('Food');
    expect(categories).toContain('Animals');
    // No Custom until a custom pair exists
    expect(categories).not.toContain('Custom');

    const withCustomCat = getPairCategories([
      {
        id: 'c1',
        category: 'Custom',
        difficulty: 'medium',
        civilianWord: 'A',
        undercoverWord: 'B',
      },
    ]);
    expect(withCustomCat).toContain('Custom');
  });

  it('sanitizeWords trims, splits, collapses whitespace, and dedupes case/accent-insensitively', () => {
    const out = sanitizeWords('  pizza ,  SUSHI\nice   cream ; Café  \npizza\nCAFE ');
    expect(out).toEqual(['pizza', 'SUSHI', 'ice cream', 'Café']);
  });

  it('addCustomPack validates, sanitizes, and returns expected shape', () => {
    const badName = usePacksStore.getState().addCustomPack('   ', 'a,b');
    expect(badName).toEqual({ ok: false, error: 'Please enter a pack name.' });

    const badWords = usePacksStore.getState().addCustomPack('My Pack', ' , , \n ; ');
    expect(badWords).toEqual({ ok: false, error: 'Please add at least 1 unique word.' });

    const ok = usePacksStore.getState().addCustomPack('  Party   Pack  ', '  pizza ,  SUSHI\nice   cream ; Café  \npizza');
    expect(ok.ok).toBe(true);
    expect(ok.error).toBeUndefined();
    expect(typeof ok.id).toBe('string');
    expect(ok.id!.startsWith('custom-pack-')).toBe(true);

    const packs = usePacksStore.getState().customPacks;
    expect(packs).toHaveLength(1);
    const p = packs[0];
    expect(p.id).toBe(ok.id);
    expect(p.name).toBe('Party Pack');
    expect(p.isCustom).toBe(true);
    expect(p.description).toBe('Custom word pack');
    expect(p.words).toEqual(['pizza', 'SUSHI', 'ice cream', 'Café']);
    // icon/accent assigned from choices
    expect(p.icon.length).toBeGreaterThan(0);
    expect(p.accent.startsWith('#')).toBe(true);
  });

  it('updateCustomPack updates and validates, deleteCustomPack removes and cleans disabledPackIds', () => {
    const created = usePacksStore.getState().addCustomPack('Pack A', ['alpha', 'beta']);
    expect(created.ok).toBe(true);
    const id = created.id!;

    const missing = usePacksStore.getState().updateCustomPack('nope', 'Name', ['x']);
    expect(missing).toEqual({ ok: false, error: 'Pack not found.' });

    const bad = usePacksStore.getState().updateCustomPack(id, '', ['x']);
    expect(bad).toEqual({ ok: false, error: 'Please enter a pack name.' });

    const badWords = usePacksStore.getState().updateCustomPack(id, 'Name', []);
    expect(badWords).toEqual({ ok: false, error: 'Please add at least 1 unique word.' });

    const upd = usePacksStore.getState().updateCustomPack(id, '  Renamed  ', 'one, two, one');
    expect(upd).toEqual({ ok: true, id });
    const pack = usePacksStore.getState().customPacks.find((x) => x.id === id)!;
    expect(pack.name).toBe('Renamed');
    expect(pack.words).toEqual(['one', 'two']);

    // disable then delete: disabled id cleaned up
    usePacksStore.getState().setPackActive(id, false);
    expect(usePacksStore.getState().disabledPackIds).toContain(id);
    usePacksStore.getState().deleteCustomPack(id);
    expect(usePacksStore.getState().customPacks).toHaveLength(0);
    expect(usePacksStore.getState().disabledPackIds).not.toContain(id);
  });

  it('togglePack, setPackActive are idempotent; setAllBuiltInPacksActive preserves custom disabled flags', () => {
    // Create a custom pack and disable it to ensure it's preserved
    const custom = usePacksStore.getState().addCustomPack('Custom', ['x', 'y']);
    const customId = custom.id!;
    usePacksStore.getState().setPackActive(customId, false);
    expect(usePacksStore.getState().disabledPackIds).toEqual([customId]);

    // toggle built-in
    usePacksStore.getState().togglePack('food');
    expect(usePacksStore.getState().disabledPackIds).toContain('food');
    usePacksStore.getState().togglePack('food');
    expect(usePacksStore.getState().disabledPackIds).not.toContain('food');

    // setPackActive idempotent
    usePacksStore.getState().setPackActive('movies', false);
    const once = usePacksStore.getState().disabledPackIds.slice();
    usePacksStore.getState().setPackActive('movies', false);
    expect(usePacksStore.getState().disabledPackIds).toEqual(once);
    usePacksStore.getState().setPackActive('movies', true);
    expect(usePacksStore.getState().disabledPackIds).not.toContain('movies');
    usePacksStore.getState().setPackActive('movies', true);
    expect(usePacksStore.getState().disabledPackIds).not.toContain('movies');

    // disable all built-ins
    usePacksStore.getState().setAllBuiltInPacksActive(false);
    const disabledAfterAllOff = usePacksStore.getState().disabledPackIds;
    for (const b of BUILT_IN_PACKS) {
      expect(disabledAfterAllOff).toContain(b.id);
    }
    // custom disabled flag preserved
    expect(disabledAfterAllOff).toContain(customId);
    // no duplicates
    expect(new Set(disabledAfterAllOff).size).toBe(disabledAfterAllOff.length);

    // re-enable all built-ins, keep custom disabled
    usePacksStore.getState().setAllBuiltInPacksActive(true);
    const disabledAfterAllOn = usePacksStore.getState().disabledPackIds;
    for (const b of BUILT_IN_PACKS) {
      expect(disabledAfterAllOn).not.toContain(b.id);
    }
    expect(disabledAfterAllOn).toContain(customId);
  });

  it('addCustomPair validates, dedupes (including reversed/accented), delete and category toggles work', () => {
    const missing = usePacksStore.getState().addCustomPair('  ', 'word');
    expect(missing).toEqual({ ok: false, error: 'Both words are required.' });

    const same = usePacksStore.getState().addCustomPair('Café', 'cafe');
    expect(same).toEqual({ ok: false, error: 'Civilian Word and Undercover Word must be different.' });

    const ok = usePacksStore.getState().addCustomPair('  Tea  ', ' Coffee ', 'easy');
    expect(ok.ok).toBe(true);
    expect(ok.id?.startsWith('custom-pair-')).toBe(true);

    const pair = usePacksStore.getState().customPairs[0];
    expect(pair.civilianWord).toBe('Tea');
    expect(pair.undercoverWord).toBe('Coffee');
    expect(pair.difficulty).toBe('easy');
    expect(pair.category).toBe('Custom');
    expect((pair as unknown as { isCustom?: unknown }).isCustom).toBeUndefined();

    // reversed/normalized duplicate rejected
    const dup = usePacksStore.getState().addCustomPair('coffee', 'tea');
    expect(dup.ok).toBe(false);
    expect(dup.error).toBe('That pair is already in your custom pairs.');
    expect(usePacksStore.getState().customPairs).toHaveLength(1);

    // default difficulty is medium
    const ok2 = usePacksStore.getState().addCustomPair('Cat', 'Dog');
    expect(ok2.ok).toBe(true);
    const pair2 = usePacksStore.getState().customPairs.find((p) => p.id === ok2.id)!;
    expect(pair2.difficulty).toBe('medium');

    // category helpers and active filtering
    expect(getPairCategories(usePacksStore.getState().customPairs)).toContain('Custom');
    expect(getActivePairs(usePacksStore.getState().customPairs, ['Custom']).some((p) => p.category === 'Custom')).toBe(false);
    expect(getActivePairs(usePacksStore.getState().customPairs, []).some((p) => p.category === 'Custom')).toBe(true);

    // togglePairCategory
    usePacksStore.getState().togglePairCategory('Custom');
    expect(usePacksStore.getState().disabledPairCategories).toContain('Custom');
    usePacksStore.getState().togglePairCategory('Custom');
    expect(usePacksStore.getState().disabledPairCategories).not.toContain('Custom');

    // setAllPairCategoriesActive
    usePacksStore.getState().setAllPairCategoriesActive(['Custom', 'Food'], false);
    expect(usePacksStore.getState().disabledPairCategories).toEqual(expect.arrayContaining(['Custom', 'Food']));
    usePacksStore.getState().setAllPairCategoriesActive(['Custom', 'Food'], true);
    expect(usePacksStore.getState().disabledPairCategories).not.toContain('Custom');
    expect(usePacksStore.getState().disabledPairCategories).not.toContain('Food');

    // delete
    usePacksStore.getState().deleteCustomPair(pair.id);
    expect(usePacksStore.getState().customPairs.find((p) => p.id === pair.id)).toBeUndefined();
    expect(usePacksStore.getState().customPairs).toHaveLength(1);
  });

  it('exportCustomData exports expected shape and import round-trips into clean state', () => {
    usePacksStore.getState().addCustomPack('My Pack', ['Alpha', 'Beta']);
    usePacksStore.getState().addCustomPair('Sun', 'Moon', 'tricky');

    const exported = usePacksStore.getState().exportCustomData();
    const parsed = JSON.parse(exported) as {
      version: number;
      packs: Array<{ name: string; words: string[] }>;
      pairs: Array<{ civilianWord: string; undercoverWord: string; difficulty: string }>;
    };

    expect(parsed.version).toBe(1);
    expect(parsed.packs).toEqual([{ name: 'My Pack', words: ['Alpha', 'Beta'] }]);
    expect(parsed.pairs).toEqual([{ civilianWord: 'Sun', undercoverWord: 'Moon', difficulty: 'tricky' }]);
    // should not export internal ids/icons/accents/isCustom
    expect((parsed.packs[0] as Record<string, unknown>).id).toBeUndefined();
    expect((parsed.packs[0] as Record<string, unknown>).isCustom).toBeUndefined();
    expect((parsed.pairs[0] as Record<string, unknown>).id).toBeUndefined();

    // round-trip into clean store
    resetPacksStore();
    const res = usePacksStore.getState().importCustomData(exported);
    expect(res.ok).toBe(true);
    expect(res.packsAdded).toBe(1);
    expect(res.pairsAdded).toBe(1);
    expect(res.error).toBeUndefined();

    const s = usePacksStore.getState();
    expect(s.customPacks).toHaveLength(1);
    expect(s.customPacks[0].name).toBe('My Pack');
    expect(s.customPacks[0].words).toEqual(['Alpha', 'Beta']);
    expect(s.customPacks[0].isCustom).toBe(true);
    expect(s.customPairs).toHaveLength(1);
    expect(s.customPairs[0].civilianWord).toBe('Sun');
    expect(s.customPairs[0].undercoverWord).toBe('Moon');
    expect(s.customPairs[0].difficulty).toBe('tricky');
  });

  it('importCustomData into non-empty store merges packs and dedupes pairs via addCustomPair', () => {
    usePacksStore.getState().addCustomPack('Existing Pack', ['X']);
    usePacksStore.getState().addCustomPair('Sun', 'Moon', 'easy');

    const payload = JSON.stringify({
      packs: [{ name: 'Imported Pack', words: ['Y', 'Z'] }],
      pairs: [
        { civilianWord: 'Moon', undercoverWord: 'Sun', difficulty: 'tricky' }, // duplicate combo (reversed) of existing
        { civilianWord: 'Sky', undercoverWord: 'Sea', difficulty: 'easy' },
      ],
    });
    const res = usePacksStore.getState().importCustomData(payload);
    expect(res.ok).toBe(true);
    expect(res.packsAdded).toBe(1);
    // duplicate pair skipped by addCustomPair; only the new pair counted
    expect(res.pairsAdded).toBe(1);

    const s = usePacksStore.getState();
    expect(s.customPacks).toHaveLength(2);
    expect(s.customPairs).toHaveLength(2);
    expect(s.customPairs.some((p) => p.civilianWord === 'Sky' && p.undercoverWord === 'Sea')).toBe(true);
  });

  it('importCustomData handles bare array, validates, and is atomic (no partial application)', () => {
    // bare array of packs is supported
    resetPacksStore();
    const bare = usePacksStore.getState().importCustomData(
      JSON.stringify([{ name: 'Bare', words: ['A', 'B'] }]),
    );
    expect(bare).toEqual({ ok: true, packsAdded: 1, pairsAdded: 0 });
    expect(usePacksStore.getState().customPacks.map((p) => p.name)).toEqual(['Bare']);

    // invalid JSON
    resetPacksStore();
    const badJson = usePacksStore.getState().importCustomData('{bad');
    expect(badJson.ok).toBe(false);
    expect(badJson.error).toBe('Invalid JSON file. Please paste valid JSON.');
    expect(badJson.packsAdded).toBe(0);
    expect(badJson.pairsAdded).toBe(0);
    expect(usePacksStore.getState().customPacks).toEqual([]);
    expect(usePacksStore.getState().customPairs).toEqual([]);

    // wrong root type
    const badRoot = usePacksStore.getState().importCustomData('123');
    expect(badRoot).toEqual({
      ok: false,
      error: 'Expected a JSON object with "packs" and/or "pairs".',
      packsAdded: 0,
      pairsAdded: 0,
    });
    const badRootObj = usePacksStore.getState().importCustomData('{"foo":1}');
    expect(badRootObj.ok).toBe(false);

    // invalid pack entry (empty words) leaves state unchanged
    const badPack = usePacksStore.getState().importCustomData(
      JSON.stringify({ packs: [{ name: 'Empty', words: ['   ', ''] }] }),
    );
    expect(badPack.ok).toBe(false);
    expect(badPack.error).toContain('no valid words');
    expect(usePacksStore.getState().customPacks).toEqual([]);

    // invalid pair difficulty is tolerated by implementation (falls back to medium) - verify actual behavior
    const diffFallback = usePacksStore.getState().importCustomData(
      JSON.stringify({ pairs: [{ civilianWord: 'A', undercoverWord: 'B', difficulty: 'hard' }] }),
    );
    // Source defaults unknown difficulty to 'medium' rather than rejecting.
    expect(diffFallback.ok).toBe(true);
    expect(diffFallback.pairsAdded).toBe(1);
    expect(usePacksStore.getState().customPairs[0].difficulty).toBe('medium');

    // Atomicity: valid pack followed by invalid pair => no partial application
    resetPacksStore();
    usePacksStore.getState().addCustomPack('Existing', ['keep']);
    const beforePacks = usePacksStore.getState().customPacks.map((p) => ({ name: p.name, words: p.words }));
    const beforePairs = usePacksStore.getState().customPairs.slice();

    const atomic = usePacksStore.getState().importCustomData(
      JSON.stringify({
        packs: [{ name: 'New Pack', words: ['N1'] }],
        pairs: [
          { civilianWord: 'Good', undercoverWord: 'Fine', difficulty: 'easy' },
          { civilianWord: 'Bad', undercoverWord: 'Bad', difficulty: 'easy' }, // invalid: same word
        ],
      }),
    );
    expect(atomic.ok).toBe(false);
    expect(atomic.error).toContain('Invalid pair');
    expect(atomic.packsAdded).toBe(0);
    expect(atomic.pairsAdded).toBe(0);

    // store unchanged (no "New Pack" added, no "Good/Fine" pair added)
    const after = usePacksStore.getState();
    expect(after.customPacks.map((p) => ({ name: p.name, words: p.words }))).toEqual(beforePacks);
    expect(after.customPairs).toEqual(beforePairs);
  });

  it('persists packs store to localStorage under expected key', async () => {
    usePacksStore.getState().addCustomPack('Persisted', ['zeta']);
    usePacksStore.getState().addCustomPair('Left', 'Right', 'easy');
    usePacksStore.getState().togglePack('food');
    usePacksStore.getState().togglePairCategory('Custom');

    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as { state: Record<string, unknown>; version: number };
    expect(parsed.version).toBe(1);
    expect(Array.isArray(parsed.state.customPacks)).toBe(true);
    expect(Array.isArray(parsed.state.customPairs)).toBe(true);
    expect(parsed.state.disabledPackIds).toEqual(['food']);
    expect(parsed.state.disabledPairCategories).toEqual(['Custom']);
    expect((parsed.state.customPacks as Array<{ name: string }>)[0].name).toBe('Persisted');

    // rehydrate restores
    const snapshot = raw!;
    usePacksStore.setState({ customPacks: [], customPairs: [], disabledPackIds: [], disabledPairCategories: [] });
    window.localStorage.setItem(STORAGE_KEY, snapshot);
    await usePacksStore.persist.rehydrate();
    expect(usePacksStore.getState().customPacks[0].name).toBe('Persisted');
    expect(usePacksStore.getState().customPairs[0].civilianWord).toBe('Left');
    expect(usePacksStore.getState().disabledPackIds).toEqual(['food']);
  });
});
