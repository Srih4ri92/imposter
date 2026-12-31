import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileJson,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { BUILT_IN_PACKS } from '../data/packs';
import { usePacksStore, getPairCategories } from '../store/usePacksStore';
import type { WordPack, WordPair } from '../engine/types';
import { Badge, Button, Card, FieldLabel, Modal, SegmentedControl, inputClass } from '../components/ui';

export function PacksManagerView({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<'words' | 'pairs'>('words');

  const customPacks = usePacksStore((s) => s.customPacks);
  const disabledPackIds = usePacksStore((s) => s.disabledPackIds);
  const togglePack = usePacksStore((s) => s.togglePack);
  const setAllBuiltInPacksActive = usePacksStore((s) => s.setAllBuiltInPacksActive);
  const addCustomPack = usePacksStore((s) => s.addCustomPack);
  const updateCustomPack = usePacksStore((s) => s.updateCustomPack);
  const deleteCustomPack = usePacksStore((s) => s.deleteCustomPack);

  const customPairs = usePacksStore((s) => s.customPairs);
  const disabledPairCategories = usePacksStore((s) => s.disabledPairCategories);
  const togglePairCategory = usePacksStore((s) => s.togglePairCategory);
  const setAllPairCategoriesActive = usePacksStore((s) => s.setAllPairCategoriesActive);
  const addCustomPair = usePacksStore((s) => s.addCustomPair);
  const deleteCustomPair = usePacksStore((s) => s.deleteCustomPair);
  const exportCustomData = usePacksStore((s) => s.exportCustomData);
  const importCustomData = usePacksStore((s) => s.importCustomData);

  const [packModalOpen, setPackModalOpen] = useState(false);
  const [editingPackId, setEditingPackId] = useState<string | null>(null);
  const [packName, setPackName] = useState('');
  const [packWords, setPackWords] = useState('');
  const [packError, setPackError] = useState<string | null>(null);

  const [civWord, setCivWord] = useState('');
  const [ucWord, setUcWord] = useState('');
  const [pairDiff, setPairDiff] = useState<WordPair['difficulty']>('medium');
  const [pairError, setPairError] = useState<string | null>(null);

  const [exportText, setExportText] = useState('');
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);

  const allCategories = useMemo(() => getPairCategories(customPairs), [customPairs]);

  const openNewPack = () => {
    setEditingPackId(null);
    setPackName('');
    setPackWords('');
    setPackError(null);
    setPackModalOpen(true);
  };

  const openEditPack = (pack: WordPack) => {
    setEditingPackId(pack.id);
    setPackName(pack.name);
    setPackWords(pack.words.join('\n'));
    setPackError(null);
    setPackModalOpen(true);
  };

  const savePack = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingPackId
      ? updateCustomPack(editingPackId, packName, packWords)
      : addCustomPack(packName, packWords);
    if (res.ok) {
      setPackModalOpen(false);
    } else {
      setPackError(res.error ?? 'Could not save pack.');
    }
  };

  const handleDownload = () => {
    const json = exportCustomData();
    setExportText(json);
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'imposter-custom-packs.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // In environments without download support, JSON is shown in textarea below
    }
  };

  const handleImport = (e: React.FormEvent) => {
    e.preventDefault();
    const res = importCustomData(importText);
    if (res.ok) {
      setImportFeedback({
        ok: true,
        message: `Imported ${res.packsAdded} pack${res.packsAdded === 1 ? '' : 's'} and ${res.pairsAdded} pair${res.pairsAdded === 1 ? '' : 's'}!`,
      });
      setImportText('');
    } else {
      setImportFeedback({ ok: false, message: res.error ?? 'Import failed.' });
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-5" data-testid="packs-view">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft size={20} /> Back
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const json = exportCustomData();
            setExportText(json);
            setCopyNotice(null);
          }}
        >
          <FileJson size={16} /> Preview Export JSON
        </Button>
      </div>

      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-main">Word Packs & Pairs</h1>
        <p className="text-sm text-dim mt-1">
          Toggle categories, create your own custom packs, and share them with friends via JSON.
        </p>
      </div>

      <SegmentedControl
        ariaLabel="Pack manager tab"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'words', label: '📚 Secret Word Packs' },
          { value: 'pairs', label: '🎭 Undercover Pairs' },
        ]}
      />

      {tab === 'words' && (
        <div className="space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg text-main">Built-in Packs ({BUILT_IN_PACKS.length})</h2>
                <p className="text-xs text-dim">Tap to enable/disable for Secret Word games</p>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => setAllBuiltInPacksActive(true)}>
                  All
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAllBuiltInPacksActive(false)}>
                  None
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {BUILT_IN_PACKS.map((pack) => {
                const active = !disabledPackIds.includes(pack.id);
                return (
                  <button
                    key={pack.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePack(pack.id)}
                    className="p-3 rounded-2xl border text-left transition cursor-pointer"
                    style={{
                      backgroundColor: active ? `${pack.accent}1F` : 'var(--elevated)',
                      borderColor: active ? pack.accent : 'var(--border)',
                      opacity: active ? 1 : 0.5,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{pack.icon}</span>
                      <span className="text-[10px] font-bold" style={{ color: pack.accent }}>
                        {active ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="font-semibold text-main text-sm mt-1">{pack.name}</div>
                    <div className="text-[11px] text-dim">{pack.words.length} words</div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg text-main">Custom Packs ({customPacks.length})</h2>
                <p className="text-xs text-dim">Saved on this device and included when enabled</p>
              </div>
              <Button accent="#A855F7" onClick={openNewPack} data-testid="new-pack-button">
                <Plus size={18} /> New Pack
              </Button>
            </div>

            {customPacks.length === 0 ? (
              <p className="text-sm text-dim text-center py-4 surface-elevated rounded-2xl">
                No custom packs yet. Add inside jokes, your friend group's names, or themed words!
              </p>
            ) : (
              <ul className="space-y-2.5" data-testid="custom-packs-list">
                {customPacks.map((pack) => {
                  const active = !disabledPackIds.includes(pack.id);
                  return (
                    <li key={pack.id} className="surface-elevated rounded-2xl p-3.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => togglePack(pack.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        aria-label={`Toggle pack ${pack.name}`}
                      >
                        <span className="text-3xl">{pack.icon}</span>
                        <div className="min-w-0">
                          <div className="font-bold text-main text-sm sm:text-base truncate">{pack.name}</div>
                          <div className="text-xs text-dim">
                            {pack.words.length} words · {active ? 'Active' : 'Disabled'}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Edit pack ${pack.name}`}
                          onClick={() => openEditPack(pack)}
                          className="w-10 h-10 rounded-xl bg-[#A855F7]/15 text-[#A855F7] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete pack ${pack.name}`}
                          onClick={() => deleteCustomPack(pack.id)}
                          className="w-10 h-10 rounded-xl bg-[#FB7185]/15 text-[#FB7185] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === 'pairs' && (
        <div className="space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg text-main">Pair Categories</h2>
                <p className="text-xs text-dim">Active categories are used in Undercover</p>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => setAllPairCategoriesActive(allCategories, true)}>
                  All
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAllPairCategoriesActive(allCategories, false)}>
                  None
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {allCategories.map((cat) => {
                const active = !disabledPairCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePairCategory(cat)}
                    className="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer transition"
                    style={{
                      backgroundColor: active ? '#22D3EE25' : 'var(--elevated)',
                      borderColor: active ? '#22D3EE' : 'var(--border)',
                      color: active ? '#22D3EE' : 'var(--muted)',
                    }}
                  >
                    {cat} {active ? '✓' : ''}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-display font-bold text-lg text-main">Add Custom Undercover Pair</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = addCustomPair(civWord, ucWord, pairDiff);
                if (res.ok) {
                  setCivWord('');
                  setUcWord('');
                  setPairError(null);
                } else {
                  setPairError(res.error ?? 'Invalid pair.');
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="civ-word-input">Civilian Word</FieldLabel>
                  <input
                    id="civ-word-input"
                    className={inputClass}
                    placeholder="e.g. Coffee"
                    value={civWord}
                    onChange={(e) => setCivWord(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="uc-word-input">Undercover Word</FieldLabel>
                  <input
                    id="uc-word-input"
                    className={inputClass}
                    placeholder="e.g. Tea"
                    value={ucWord}
                    onChange={(e) => setUcWord(e.target.value)}
                  />
                </div>
              </div>
              <SegmentedControl<WordPair['difficulty']>
                ariaLabel="Custom pair difficulty"
                value={pairDiff}
                onChange={setPairDiff}
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'tricky', label: 'Tricky' },
                ]}
              />
              {pairError && (
                <p role="alert" className="text-xs font-semibold text-[#FB7185]">
                  {pairError}
                </p>
              )}
              <Button type="submit" accent="#22D3EE" fullWidth data-testid="add-pair-button">
                <Plus size={18} /> Add Pair
              </Button>
            </form>

            {customPairs.length > 0 && (
              <ul className="space-y-2 pt-2" data-testid="custom-pairs-list">
                {customPairs.map((p) => (
                  <li key={p.id} className="surface-elevated rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="text-sm text-main">
                      <span className="font-bold">{p.civilianWord}</span>
                      <span className="text-dim"> vs </span>
                      <span className="font-bold text-[#22D3EE]">{p.undercoverWord}</span>
                      <div className="mt-0.5">
                        <Badge>{p.difficulty}</Badge>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete pair ${p.civilianWord} ${p.undercoverWord}`}
                      onClick={() => deleteCustomPair(p.id)}
                      className="w-10 h-10 rounded-xl bg-[#FB7185]/15 text-[#FB7185] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <Card className="space-y-4">
        <h2 className="font-display font-bold text-lg text-main">Import & Export (JSON)</h2>
        <p className="text-xs text-dim">
          Format: <code className="font-mono">{'{"packs":[{"name":"My Pack","words":["A","B"]}],"pairs":[{"civilianWord":"Coffee","undercoverWord":"Tea"}]}'}</code>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={handleDownload}>
            <Download size={18} /> Export / Download JSON
          </Button>
          {exportText && (
            <Button
              variant="outline"
              accent="#34D399"
              onClick={() => {
                if (navigator.clipboard?.writeText) {
                  navigator.clipboard
                    .writeText(exportText)
                    .then(() => setCopyNotice('Copied to clipboard!'))
                    .catch(() => setCopyNotice('Select and copy from the box below.'));
                } else {
                  setCopyNotice('Select and copy from the box below.');
                }
              }}
            >
              Copy JSON
            </Button>
          )}
        </div>
        {copyNotice && <p className="text-xs font-semibold text-[#34D399]">{copyNotice}</p>}
        {exportText && (
          <textarea
            aria-label="Exported JSON"
            readOnly
            value={exportText}
            rows={5}
            className={`${inputClass} font-mono text-xs`}
            onFocus={(e) => e.currentTarget.select()}
          />
        )}

        <form onSubmit={handleImport} className="space-y-3 pt-2 border-t border-theme">
          <FieldLabel htmlFor="import-json-input">Paste JSON to import</FieldLabel>
          <textarea
            id="import-json-input"
            aria-label="Import JSON"
            placeholder='{"packs":[{"name":"Road Trip","words":["Traffic","Playlist","Snacks"]}]}'
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            className={`${inputClass} font-mono text-xs`}
          />
          <Button type="submit" accent="#A855F7" disabled={!importText.trim()} data-testid="import-json-button">
            <Upload size={18} /> Import JSON
          </Button>
          {importFeedback && (
            <p
              role={importFeedback.ok ? 'status' : 'alert'}
              className={`text-sm font-semibold ${importFeedback.ok ? 'text-[#34D399]' : 'text-[#FB7185]'}`}
            >
              {importFeedback.message}
            </p>
          )}
        </form>
      </Card>

      <Modal
        open={packModalOpen}
        onClose={() => setPackModalOpen(false)}
        title={editingPackId ? 'Edit Custom Pack' : 'Create Custom Pack'}
      >
        <form onSubmit={savePack} className="space-y-4">
          <div>
            <FieldLabel htmlFor="pack-name-input">Pack Name</FieldLabel>
            <input
              id="pack-name-input"
              aria-label="Pack name"
              className={inputClass}
              placeholder="e.g. Office Inside Jokes"
              value={packName}
              maxLength={40}
              onChange={(e) => setPackName(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="pack-words-input">Words (one per line, or comma-separated)</FieldLabel>
            <textarea
              id="pack-words-input"
              aria-label="Pack words"
              className={`${inputClass} min-h-[150px]`}
              placeholder={'Pizza\nTacos\nSushi\nIce Cream'}
              rows={7}
              value={packWords}
              onChange={(e) => setPackWords(e.target.value)}
            />
            <p className="text-xs text-dim mt-1">Duplicates are automatically removed.</p>
          </div>
          {packError && (
            <p role="alert" className="text-xs font-semibold text-[#FB7185]">
              {packError}
            </p>
          )}
          <Button type="submit" fullWidth size="lg" accent="#A855F7" data-testid="save-pack-button">
            {editingPackId ? 'Save Changes' : 'Create Pack'}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
