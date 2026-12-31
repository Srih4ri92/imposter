import { useState } from 'react';
import { BookOpen, Package, Settings, RotateCcw, Play, Trophy, WifiOff } from 'lucide-react';
import { MODE_LIST, MODES_CONTENT } from '../data/modesContent';
import type { GameMode } from '../engine/types';
import { useSessionStore } from '../store/useSessionStore';
import { ModeCard } from '../components/ModeCard';
import { RulesModal } from '../components/RulesModal';
import { Badge, Button, Card } from '../components/ui';

export function HomeView({
  onSelectMode,
  onOpenPacks,
  onOpenSettings,
  onResumeSession,
}: {
  onSelectMode: (mode: GameMode) => void;
  onOpenPacks: () => void;
  onOpenSettings: () => void;
  onResumeSession: () => void;
}) {
  const [rulesMode, setRulesMode] = useState<GameMode | null>(null);
  const session = useSessionStore((s) => s.session);
  const clearSession = useSessionStore((s) => s.clearSession);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:py-10 space-y-8">
      <header className="text-center space-y-3">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-[#A855F7]/20 border-2 border-[#A855F7]/50 text-5xl shadow-xl">
          🕵️
        </div>
        <h1 className="font-display text-4xl sm:text-6xl font-bold text-main tracking-tight">
          Imposter <span className="text-[#A855F7]">Party</span>
        </h1>
        <p className="text-dim text-base sm:text-lg max-w-xl mx-auto">
          Pass-and-play social deduction on one device. No accounts, no internet needed — just friends and suspicious clues.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Badge color="#34D399">
            <WifiOff size={12} /> 100% Offline Ready
          </Badge>
          <Badge color="#A855F7">3 Game Modes</Badge>
          <Badge color="#22D3EE">1 Shared Screen</Badge>
        </div>
      </header>

      {session && (
        <Card accent="#34D399" className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4" data-testid="resume-card">
          <div className="flex items-center gap-3">
            <div className="text-4xl">{MODES_CONTENT[session.mode].icon}</div>
            <div>
              <h2 className="font-display font-bold text-lg text-main">
                {session.round.phase === 'round-over' ? 'Round Results Ready' : 'Game In Progress'} · {MODES_CONTENT[session.mode].name}
              </h2>
              <p className="text-sm text-dim">
                {session.players.length} players · {session.completedRounds} round{session.completedRounds === 1 ? '' : 's'} completed · Progress saved automatically
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <Button accent="#34D399" onClick={onResumeSession}>
              <Play size={18} /> {session.round.phase === 'round-over' ? 'View Results' : 'Resume Game'}
            </Button>
            {session.completedRounds > 0 && (
              <Button variant="secondary" onClick={onResumeSession}>
                <Trophy size={16} /> Scoreboard
              </Button>
            )}
            <Button
              variant="danger"
              onClick={() => {
                if (window.confirm('End the saved game session? Completed scores for this session will be cleared.')) {
                  clearSession();
                }
              }}
            >
              Discard
            </Button>
          </div>
        </Card>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-main">Choose a Game Mode</h2>
          <span className="text-xs text-dim">Tap “How to Play” for full rules</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {MODE_LIST.map((mode) => (
            <ModeCard
              key={mode.id}
              mode={mode}
              onPlay={() => onSelectMode(mode.id)}
              onHowToPlay={() => setRulesMode(mode.id)}
            />
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Button variant="secondary" size="lg" onClick={onOpenPacks}>
          <Package size={20} /> Word Packs
        </Button>
        <Button variant="secondary" size="lg" onClick={onOpenSettings}>
          <Settings size={20} /> Settings
        </Button>
        <Button
          variant="secondary"
          size="lg"
          onClick={() => setRulesMode('secret-word')}
        >
          <BookOpen size={20} /> Rules & Scoring
        </Button>
      </section>

      <footer className="text-center text-xs text-dim pt-2 flex items-center justify-center gap-2">
        <RotateCcw size={12} /> Scores, custom words & in-progress games stay on this device.
      </footer>

      <RulesModal
        mode={rulesMode ? MODES_CONTENT[rulesMode] : null}
        open={rulesMode !== null}
        onClose={() => setRulesMode(null)}
      />
    </div>
  );
}
