import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../App';
import { BUILT_IN_PACKS } from '../../data/packs';
import { BUILT_IN_PAIRS } from '../../data/pairs';
import { createRosterPlayer } from '../../engine/roster';
import { usePacksStore } from '../../store/usePacksStore';
import { useSessionStore } from '../../store/useSessionStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { PacksManagerView } from '../../views/PacksManagerView';
import { SettingsView } from '../../views/SettingsView';

function goToPairsTab() {
  const tabs = screen.getByRole('group', { name: 'Pack manager tab' });
  fireEvent.click(within(tabs).getByRole('button', { name: '🎭 Undercover Pairs' }));
}

function goToWordsTab() {
  const tabs = screen.getByRole('group', { name: 'Pack manager tab' });
  fireEvent.click(within(tabs).getByRole('button', { name: '📚 Secret Word Packs' }));
}

function readStoredState(storageKey: string): { state: Record<string, unknown> } {
  const raw = window.localStorage.getItem(storageKey);
  expect(raw).not.toBeNull();
  return JSON.parse(raw as string) as { state: Record<string, unknown> };
}

describe('PacksManagerView — custom pack CRUD', () => {
  beforeEach(() => {
    expect(usePacksStore.getState().customPacks).toEqual([]);
    expect(usePacksStore.getState().customPairs).toEqual([]);
  });

  it('validates, creates (with multi-delimiter dedupe), toggles, edits, and deletes a custom pack', () => {
    const onBack = vi.fn();
    render(<PacksManagerView onBack={onBack} />);

    fireEvent.click(screen.getByTestId('new-pack-button'));
    const dialog = screen.getByRole('dialog', { name: 'Create Custom Pack' });

    fireEvent.click(within(dialog).getByTestId('save-pack-button'));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Please enter a pack name.');

    fireEvent.change(within(dialog).getByLabelText('Pack name'), { target: { value: 'Snack Pack' } });
    fireEvent.click(within(dialog).getByTestId('save-pack-button'));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Please add at least 1 unique word.');

    fireEvent.change(within(dialog).getByLabelText('Pack words'), {
      target: { value: 'Pizza\nTacos, Sushi\npizza' },
    });
    fireEvent.click(within(dialog).getByTestId('save-pack-button'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const list = screen.getByTestId('custom-packs-list');
    const toggleButton = within(list).getByRole('button', { name: 'Toggle pack Snack Pack' });
    expect(toggleButton).toHaveTextContent('3 words · Active');
    const created = usePacksStore.getState().customPacks;
    expect(created).toHaveLength(1);
    expect(created[0].words).toEqual(['Pizza', 'Tacos', 'Sushi']);
    expect(created[0].isCustom).toBe(true);

    fireEvent.click(toggleButton);
    expect(within(list).getByRole('button', { name: 'Toggle pack Snack Pack' })).toHaveTextContent(
      '3 words · Disabled',
    );
    expect(usePacksStore.getState().disabledPackIds).toEqual([created[0].id]);

    fireEvent.click(within(list).getByRole('button', { name: 'Toggle pack Snack Pack' }));
    expect(within(list).getByRole('button', { name: 'Toggle pack Snack Pack' })).toHaveTextContent(
      '3 words · Active',
    );
    expect(usePacksStore.getState().disabledPackIds).toEqual([]);

    fireEvent.click(within(list).getByRole('button', { name: 'Edit pack Snack Pack' }));
    const editDialog = screen.getByRole('dialog', { name: 'Edit Custom Pack' });
    expect(within(editDialog).getByLabelText('Pack name')).toHaveValue('Snack Pack');
    expect(within(editDialog).getByLabelText('Pack words')).toHaveValue('Pizza\nTacos\nSushi');

    fireEvent.change(within(editDialog).getByLabelText('Pack name'), { target: { value: 'Party Snacks' } });
    fireEvent.change(within(editDialog).getByLabelText('Pack words'), {
      target: { value: 'Pizza\nTacos\nSushi\nBurgers' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save Changes' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Toggle pack Party Snacks' })).toHaveTextContent('4 words · Active');
    expect(usePacksStore.getState().customPacks[0].words).toEqual(['Pizza', 'Tacos', 'Sushi', 'Burgers']);

    fireEvent.click(screen.getByRole('button', { name: 'Delete pack Party Snacks' }));
    expect(screen.queryByTestId('custom-packs-list')).not.toBeInTheDocument();
    expect(usePacksStore.getState().customPacks).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('toggles built-in packs and All / None without affecting custom packs', () => {
    usePacksStore.getState().addCustomPack('Inside Jokes', 'Gizmo\nMochi');
    render(<PacksManagerView onBack={vi.fn()} />);

    const firstBuiltInName = BUILT_IN_PACKS[0].name;
    const firstBuiltInButton = screen.getByRole('button', { name: new RegExp(firstBuiltInName) });
    expect(firstBuiltInButton).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(firstBuiltInButton);
    expect(firstBuiltInButton).toHaveAttribute('aria-pressed', 'false');
    expect(usePacksStore.getState().disabledPackIds).toEqual([BUILT_IN_PACKS[0].id]);

    fireEvent.click(screen.getByRole('button', { name: 'None' }));
    for (const pack of BUILT_IN_PACKS) {
      expect(screen.getByRole('button', { name: new RegExp(pack.name) })).toHaveAttribute('aria-pressed', 'false');
    }
    expect(usePacksStore.getState().disabledPackIds).toEqual(BUILT_IN_PACKS.map((p) => p.id));
    expect(screen.getByRole('button', { name: 'Toggle pack Inside Jokes' })).toHaveTextContent('2 words · Active');

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    for (const pack of BUILT_IN_PACKS) {
      expect(screen.getByRole('button', { name: new RegExp(pack.name) })).toHaveAttribute('aria-pressed', 'true');
    }
    expect(usePacksStore.getState().disabledPackIds).toEqual([]);
  });
});

describe('PacksManagerView — custom pairs and categories', () => {
  it('validates pairs, adds a tricky custom pair, persists it, toggles its category chip, and deletes it', () => {
    render(<PacksManagerView onBack={vi.fn()} />);
    goToPairsTab();

    const difficulty = screen.getByRole('group', { name: 'Custom pair difficulty' });
    const civInput = screen.getByLabelText('Civilian Word');
    const ucInput = screen.getByLabelText('Undercover Word');

    fireEvent.click(screen.getByTestId('add-pair-button'));
    expect(screen.getByRole('alert')).toHaveTextContent('Both words are required.');

    fireEvent.change(civInput, { target: { value: 'Coffee' } });
    fireEvent.change(ucInput, { target: { value: 'coffee' } });
    fireEvent.click(screen.getByTestId('add-pair-button'));
    expect(screen.getByRole('alert')).toHaveTextContent('Civilian Word and Undercover Word must be different.');

    fireEvent.change(civInput, { target: { value: 'Coffee' } });
    fireEvent.change(ucInput, { target: { value: 'Tea' } });
    fireEvent.click(within(difficulty).getByRole('button', { name: 'Tricky' }));
    fireEvent.click(screen.getByTestId('add-pair-button'));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(civInput).toHaveValue('');
    expect(ucInput).toHaveValue('');

    const pairsList = screen.getByTestId('custom-pairs-list');
    expect(within(pairsList).getByText('Coffee')).toBeInTheDocument();
    expect(within(pairsList).getByText('Tea')).toBeInTheDocument();
    expect(within(pairsList).getByText('tricky')).toBeInTheDocument();
    expect(usePacksStore.getState().customPairs).toHaveLength(1);
    expect(usePacksStore.getState().customPairs[0]).toMatchObject({
      category: 'Custom',
      difficulty: 'tricky',
      civilianWord: 'Coffee',
      undercoverWord: 'Tea',
    });
    expect(readStoredState('imposter.packs.v1').state.customPairs).toHaveLength(1);

    const customChip = screen.getByRole('button', { name: 'Custom ✓' });
    expect(customChip).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(customChip);
    expect(usePacksStore.getState().disabledPairCategories).toEqual(['Custom']);
    expect(screen.getByRole('button', { name: 'Custom' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
    expect(usePacksStore.getState().disabledPairCategories).toEqual([]);

    fireEvent.change(civInput, { target: { value: 'Tea' } });
    fireEvent.change(ucInput, { target: { value: 'Coffee' } });
    fireEvent.click(screen.getByTestId('add-pair-button'));
    expect(screen.getByRole('alert')).toHaveTextContent('That pair is already in your custom pairs.');

    fireEvent.click(screen.getByRole('button', { name: 'Delete pair Coffee Tea' }));
    expect(screen.queryByTestId('custom-pairs-list')).not.toBeInTheDocument();
    expect(usePacksStore.getState().customPairs).toEqual([]);
  });
});

describe('PacksManagerView — JSON export', () => {
  it('previews export JSON, copies it to clipboard, and triggers a download', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const createObjectURL = vi.fn(() => 'blob:mock');
    const revokeObjectURL = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectURL });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    try {
      usePacksStore.getState().addCustomPack('Road Trip', ['Traffic', 'Playlist']);
      usePacksStore.getState().addCustomPair('Coffee', 'Tea', 'tricky');
      render(<PacksManagerView onBack={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: /Preview Export JSON/ }));
      const exported = screen.getByLabelText('Exported JSON');
      const parsed = JSON.parse((exported as HTMLTextAreaElement).value) as {
        version: number;
        packs: { name: string; words: string[] }[];
        pairs: { civilianWord: string; undercoverWord: string; difficulty: string }[];
      };
      expect(parsed).toEqual({
        version: 1,
        packs: [{ name: 'Road Trip', words: ['Traffic', 'Playlist'] }],
        pairs: [{ civilianWord: 'Coffee', undercoverWord: 'Tea', difficulty: 'tricky' }],
      });

      fireEvent.click(screen.getByRole('button', { name: /Copy JSON/ }));
      expect(await screen.findByText('Copied to clipboard!')).toBeInTheDocument();
      expect(writeText).toHaveBeenCalledWith((exported as HTMLTextAreaElement).value);

      fireEvent.click(screen.getByRole('button', { name: /Export \/ Download JSON/ }));
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(anchorClick).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');
    } finally {
      anchorClick.mockRestore();
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
      else delete (URL as unknown as Record<string, unknown>).createObjectURL;
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      else delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
      else delete (navigator as unknown as Record<string, unknown>).clipboard;
    }
  });
});

describe('PacksManagerView — JSON import', () => {
  it('shows an alert for invalid JSON syntax and leaves the store unchanged', () => {
    render(<PacksManagerView onBack={vi.fn()} />);
    const importInput = screen.getByLabelText('Import JSON');
    fireEvent.change(importInput, { target: { value: '{not valid json' } });
    fireEvent.click(screen.getByTestId('import-json-button'));

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid JSON file. Please paste valid JSON.');
    expect(importInput).toHaveValue('{not valid json');
    expect(usePacksStore.getState().customPacks).toEqual([]);
    expect(usePacksStore.getState().customPairs).toEqual([]);
  });

  it('rejects a structurally invalid payload atomically (valid pack + invalid pair)', () => {
    render(<PacksManagerView onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Import JSON'), {
      target: {
        value: JSON.stringify({
          packs: [{ name: 'Should Not Appear', words: ['Alpha', 'Beta'] }],
          pairs: [{ civilianWord: 'Coffee', undercoverWord: 'Coffee' }],
        }),
      },
    });
    fireEvent.click(screen.getByTestId('import-json-button'));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Invalid pair ("Coffee" / "Coffee"): words must be non-empty and different.',
    );
    expect(screen.queryByRole('button', { name: 'Toggle pack Should Not Appear' })).not.toBeInTheDocument();
    expect(usePacksStore.getState().customPacks).toEqual([]);
    expect(usePacksStore.getState().customPairs).toEqual([]);
  });

  it('imports a valid pack and pair, clears the textarea, renders them, and persists across rehydration', async () => {
    render(<PacksManagerView onBack={vi.fn()} />);
    const importInput = screen.getByLabelText('Import JSON');
    fireEvent.change(importInput, {
      target: {
        value: JSON.stringify({
          packs: [{ name: 'Road Trip', words: ['Traffic', 'Snacks'] }],
          pairs: [{ civilianWord: 'Coffee', undercoverWord: 'Tea', difficulty: 'tricky' }],
        }),
      },
    });
    fireEvent.click(screen.getByTestId('import-json-button'));

    expect(screen.getByRole('status')).toHaveTextContent('Imported 1 pack and 1 pair!');
    expect(importInput).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Toggle pack Road Trip' })).toHaveTextContent('2 words · Active');

    goToPairsTab();
    expect(screen.getByTestId('custom-pairs-list')).toHaveTextContent('Coffee');
    expect(screen.getByTestId('custom-pairs-list')).toHaveTextContent('Tea');
    expect(screen.getByTestId('custom-pairs-list')).toHaveTextContent('tricky');

    await act(async () => {
      await usePacksStore.persist.rehydrate();
    });
    expect(usePacksStore.getState().customPacks).toHaveLength(1);
    expect(usePacksStore.getState().customPacks[0].name).toBe('Road Trip');
    expect(usePacksStore.getState().customPairs).toHaveLength(1);
    expect(usePacksStore.getState().customPairs[0].difficulty).toBe('tricky');
  });

  it('accepts a bare array of packs, coerces unknown pair difficulty to medium, and skips duplicate pairs', () => {
    usePacksStore.getState().addCustomPair('Coffee', 'Tea');
    render(<PacksManagerView onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Import JSON'), {
      target: {
        value: JSON.stringify([
          { name: 'Imported Array Pack', words: ['One', 'Two'] },
          { name: 'Second Pack', words: ['Three'] },
        ]),
      },
    });
    fireEvent.click(screen.getByTestId('import-json-button'));
    expect(screen.getByRole('status')).toHaveTextContent('Imported 2 packs and 0 pairs!');
    expect(usePacksStore.getState().customPacks.map((p) => p.name)).toEqual([
      'Imported Array Pack',
      'Second Pack',
    ]);

    fireEvent.change(screen.getByLabelText('Import JSON'), {
      target: {
        value: JSON.stringify({
          pairs: [
            { civilianWord: 'Milk', undercoverWord: 'Juice', difficulty: 'hard' },
            { civilianWord: 'tea', undercoverWord: 'coffee' },
          ],
        }),
      },
    });
    fireEvent.click(screen.getByTestId('import-json-button'));
    expect(screen.getByRole('status')).toHaveTextContent('Imported 0 packs and 1 pair!');
    expect(usePacksStore.getState().customPairs).toHaveLength(2);
    expect(usePacksStore.getState().customPairs[1]).toMatchObject({
      civilianWord: 'Milk',
      undercoverWord: 'Juice',
      difficulty: 'medium',
    });

    goToWordsTab();
    expect(screen.getByRole('button', { name: 'Toggle pack Imported Array Pack' })).toBeInTheDocument();
  });
});

describe('SettingsView — appearance and controls', () => {
  it('switches theme and hold duration and updates the document theme', () => {
    render(<SettingsView onBack={vi.fn()} />);

    const themeGroup = screen.getByRole('group', { name: 'Theme' });
    const darkButton = within(themeGroup).getByRole('button', { name: '🌙 Party Neon Dark' });
    const lightButton = within(themeGroup).getByRole('button', { name: '☀️ Light' });
    expect(darkButton).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.dataset.theme).toBe('dark');

    fireEvent.click(lightButton);
    expect(lightButton).toHaveAttribute('aria-pressed', 'true');
    expect(darkButton).toHaveAttribute('aria-pressed', 'false');
    expect(useSettingsStore.getState().theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    const holdGroup = screen.getByRole('group', { name: 'Hold to reveal duration' });
    expect(within(holdGroup).getByRole('button', { name: 'Standard (0.7s)' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(holdGroup).getByRole('button', { name: 'Quick (0.4s)' }));
    expect(useSettingsStore.getState().holdSeconds).toBe(0.4);
    fireEvent.click(within(holdGroup).getByRole('button', { name: 'Extra Safe (1s)' }));
    expect(useSettingsStore.getState().holdSeconds).toBe(1);
    expect(within(holdGroup).getByRole('button', { name: 'Extra Safe (1s)' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles all switches and persists settings to localStorage', () => {
    render(<SettingsView onBack={vi.fn()} />);

    const switches = [
      { label: 'Reduce Motion', key: 'reduceMotion', initial: false },
      { label: 'Sound Effects', key: 'soundEnabled', initial: true },
      { label: 'Haptics (Vibration)', key: 'hapticsEnabled', initial: true },
      { label: 'Keep Screen Awake', key: 'keepScreenAwake', initial: true },
    ] as const;

    for (const item of switches) {
      const toggle = screen.getByRole('switch', { name: item.label });
      expect(toggle).toHaveAttribute('aria-checked', String(item.initial));
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', String(!item.initial));
      expect(useSettingsStore.getState()[item.key]).toBe(!item.initial);
    }

    const persisted = readStoredState('imposter.settings.v1').state;
    expect(persisted).toMatchObject({
      reduceMotion: true,
      soundEnabled: false,
      hapticsEnabled: false,
      keepScreenAwake: false,
    });
  });

  it('clears an active saved game session and updates localStorage', () => {
    const start = useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: [0, 1, 2].map((i) => createRosterPlayer(`Player ${i + 1}`, i)),
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
    });
    expect(start.ok).toBe(true);
    expect(useSessionStore.getState().session).not.toBeNull();

    render(<SettingsView onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Clear Saved Game Session/ }));

    expect(useSessionStore.getState().session).toBeNull();
    expect(readStoredState('imposter.session.v1').state.session).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Active game session cleared.');
    expect(screen.queryByRole('button', { name: /Clear Saved Game Session/ })).not.toBeInTheDocument();
  });

  it('deletes all custom packs and pairs from the Data & Storage card', () => {
    usePacksStore.getState().addCustomPack('Inside Jokes', 'Gizmo\nMochi');
    usePacksStore.getState().addCustomPair('Coffee', 'Tea');
    render(<SettingsView onBack={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Delete All Custom Packs & Pairs/ }));

    expect(usePacksStore.getState().customPacks).toEqual([]);
    expect(usePacksStore.getState().customPairs).toEqual([]);
    expect(screen.getByRole('status')).toHaveTextContent('All custom packs and pairs deleted.');
    expect(screen.queryByRole('button', { name: /Delete All Custom Packs & Pairs/ })).not.toBeInTheDocument();
  });

  it('resets settings to defaults', () => {
    useSettingsStore.getState().updateSettings({ theme: 'light', soundEnabled: false, holdSeconds: 1 });
    render(<SettingsView onBack={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Reset Settings to Default/ }));

    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(useSettingsStore.getState().soundEnabled).toBe(true);
    expect(useSettingsStore.getState().holdSeconds).toBe(0.7);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('status')).toHaveTextContent('Settings reset to defaults.');
  });
});

describe('App navigation', () => {
  it('navigates from Home to Word Packs and back', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Word Packs/ }));

    expect(screen.getByTestId('packs-view')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Choose a Game Mode/ })).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId('packs-view')).getByRole('button', { name: /Back/ }));
    expect(screen.queryByTestId('packs-view')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Choose a Game Mode/ })).toBeInTheDocument();
  });

  it('navigates from Home to Settings and back', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Settings/ }));

    expect(screen.getByTestId('settings-view')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Choose a Game Mode/ })).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId('settings-view')).getByRole('button', { name: /Back/ }));
    expect(screen.queryByTestId('settings-view')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Choose a Game Mode/ })).toBeInTheDocument();
  });
});
