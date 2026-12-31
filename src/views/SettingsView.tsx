import { useState } from 'react';
import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSessionStore } from '../store/useSessionStore';
import { usePacksStore } from '../store/usePacksStore';
import { Button, Card, SegmentedControl, Toggle } from '../components/ui';

export function SettingsView({ onBack }: { onBack: () => void }) {
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const keepScreenAwake = useSettingsStore((s) => s.keepScreenAwake);
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);
  const theme = useSettingsStore((s) => s.theme);
  const holdSeconds = useSettingsStore((s) => s.holdSeconds);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const resetSettings = useSettingsStore((s) => s.resetSettings);

  const clearSession = useSessionStore((s) => s.clearSession);
  const session = useSessionStore((s) => s.session);
  const customPacks = usePacksStore((s) => s.customPacks);
  const deleteCustomPack = usePacksStore((s) => s.deleteCustomPack);
  const customPairs = usePacksStore((s) => s.customPairs);
  const deleteCustomPair = usePacksStore((s) => s.deleteCustomPair);

  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-5" data-testid="settings-view">
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeft size={20} /> Back
      </Button>

      <h1 className="font-display text-3xl sm:text-4xl font-bold text-main">Settings</h1>

      <Card className="space-y-4">
        <h2 className="font-display font-bold text-lg text-main">Appearance</h2>
        <SegmentedControl
          ariaLabel="Theme"
          value={theme}
          onChange={(v) => updateSettings({ theme: v })}
          options={[
            { value: 'dark', label: '🌙 Party Neon Dark' },
            { value: 'light', label: '☀️ Light' },
          ]}
        />
        <Toggle
          label="Reduce Motion"
          description="Disable confetti and big animations"
          checked={reduceMotion}
          onChange={(v) => updateSettings({ reduceMotion: v })}
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-display font-bold text-lg text-main">Sound & Feel</h2>
        <Toggle
          label="Sound Effects"
          description="Synthesized offline sound effects for reveals, timers, and wins"
          checked={soundEnabled}
          onChange={(v) => updateSettings({ soundEnabled: v })}
        />
        <Toggle
          label="Haptics (Vibration)"
          description="Gentle vibration feedback on supported phones"
          checked={hapticsEnabled}
          onChange={(v) => updateSettings({ hapticsEnabled: v })}
        />
        <Toggle
          label="Keep Screen Awake"
          description="Prevent the phone from sleeping during a game (where supported)"
          checked={keepScreenAwake}
          onChange={(v) => updateSettings({ keepScreenAwake: v })}
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-display font-bold text-lg text-main">Privacy</h2>
        <p className="text-sm text-dim">How long players must hold the reveal button to prevent accidental peeks.</p>
        <SegmentedControl<number>
          ariaLabel="Hold to reveal duration"
          value={holdSeconds}
          onChange={(v) => updateSettings({ holdSeconds: v })}
          options={[
            { value: 0.4, label: 'Quick (0.4s)' },
            { value: 0.7, label: 'Standard (0.7s)' },
            { value: 1.0, label: 'Extra Safe (1s)' },
          ]}
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-display font-bold text-lg text-main">Data & Storage</h2>
        <p className="text-xs text-dim">Everything is stored only in your browser's local storage. Nothing leaves your device.</p>
        {session && (
          <Button
            fullWidth
            variant="danger"
            onClick={() => {
              clearSession();
              setNotice('Active game session cleared.');
            }}
          >
            <Trash2 size={18} /> Clear Saved Game Session
          </Button>
        )}
        {(customPacks.length > 0 || customPairs.length > 0) && (
          <Button
            fullWidth
            variant="secondary"
            onClick={() => {
              customPacks.forEach((p) => deleteCustomPack(p.id));
              customPairs.forEach((p) => deleteCustomPair(p.id));
              setNotice('All custom packs and pairs deleted.');
            }}
          >
            <Trash2 size={18} /> Delete All Custom Packs & Pairs
          </Button>
        )}
        <Button
          fullWidth
          variant="ghost"
          onClick={() => {
            resetSettings();
            setNotice('Settings reset to defaults.');
          }}
        >
          <RotateCcw size={18} /> Reset Settings to Default
        </Button>
        {notice && (
          <p role="status" className="text-sm font-semibold text-[#34D399] text-center">
            {notice}
          </p>
        )}
      </Card>
    </div>
  );
}
