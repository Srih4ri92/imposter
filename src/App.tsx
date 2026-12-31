import { useEffect, useState } from 'react';
import { BookOpen, Home, Trophy } from 'lucide-react';
import { MODES_CONTENT } from './data/modesContent';
import type { GameMode } from './engine/types';
import { useSessionStore } from './store/useSessionStore';
import { applySettingsSideEffects, useSettingsStore } from './store/useSettingsStore';
import { useWakeLock } from './hooks/useWakeLock';
import { Button, Modal } from './components/ui';
import { RulesModal } from './components/RulesModal';
import { ScoreboardPanel } from './components/ScoreboardPanel';
import { HomeView } from './views/HomeView';
import { SetupView } from './views/SetupView';
import { SecretWordPlayView } from './views/SecretWordPlayView';
import { UndercoverPlayView } from './views/UndercoverPlayView';
import { SabotagePlayView } from './views/SabotagePlayView';
import { ResultsView } from './views/ResultsView';
import { PodiumView } from './views/PodiumView';
import { PacksManagerView } from './views/PacksManagerView';
import { SettingsView } from './views/SettingsView';

type Screen =
  | { name: 'home' }
  | { name: 'setup'; mode: GameMode }
  | { name: 'play' }
  | { name: 'podium' }
  | { name: 'packs'; backTo: 'home' | 'setup'; setupMode?: GameMode }
  | { name: 'settings' };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const session = useSessionStore((s) => s.session);
  const keepScreenAwake = useSettingsStore((s) => s.keepScreenAwake);

  useEffect(() => {
    applySettingsSideEffects(useSettingsStore.getState());
    if (import.meta.env.PROD) {
      import('virtual:pwa-register')
        .then((mod) => mod.registerSW({ immediate: true }))
        .catch(() => {});
    }
  }, []);

  useWakeLock(keepScreenAwake && (screen.name === 'play' || session !== null));

  const isInGame =
    screen.name === 'play' && session !== null;

  let body: React.ReactNode = null;

  if (screen.name === 'home') {
    body = (
      <HomeView
        onSelectMode={(mode) => setScreen({ name: 'setup', mode })}
        onOpenPacks={() => setScreen({ name: 'packs', backTo: 'home' })}
        onOpenSettings={() => setScreen({ name: 'settings' })}
        onResumeSession={() => setScreen({ name: 'play' })}
      />
    );
  } else if (screen.name === 'setup') {
    body = (
      <SetupView
        mode={screen.mode}
        onBack={() => setScreen({ name: 'home' })}
        onStarted={() => setScreen({ name: 'play' })}
        onOpenPacks={() => setScreen({ name: 'packs', backTo: 'setup', setupMode: screen.mode })}
      />
    );
  } else if (screen.name === 'packs') {
    const backTarget = screen.backTo;
    const setupMode = screen.setupMode;
    body = (
      <PacksManagerView
        onBack={() =>
          setScreen(
            backTarget === 'setup' && setupMode
              ? { name: 'setup', mode: setupMode }
              : { name: 'home' },
          )
        }
      />
    );
  } else if (screen.name === 'settings') {
    body = <SettingsView onBack={() => setScreen({ name: 'home' })} />;
  } else if (screen.name === 'podium') {
    body = (
      <PodiumView
        onHome={() => setScreen({ name: 'home' })}
        onRematch={() => {
          if (session) setScreen({ name: 'setup', mode: session.mode });
          else setScreen({ name: 'home' });
        }}
      />
    );
  } else if (isInGame && session) {
    if (session.round.phase === 'round-over') {
      body = (
        <ResultsView
          onPlayAgain={() => setScreen({ name: 'play' })}
          onEndToPodium={() => setScreen({ name: 'podium' })}
          onHome={() => setScreen({ name: 'home' })}
        />
      );
    } else {
      body =
        session.round.mode === 'secret-word' ? (
          <SecretWordPlayView round={session.round} />
        ) : session.round.mode === 'undercover' ? (
          <UndercoverPlayView round={session.round} />
        ) : (
          <SabotagePlayView round={session.round} />
        );
    }
  }

  const activeMode: GameMode | null =
    screen.name === 'setup'
      ? screen.mode
      : session
        ? session.mode
        : null;
  const content = activeMode ? MODES_CONTENT[activeMode] : null;

  return (
    <div className="app-shell">
      {isInGame && content && (
        <header className="sticky top-0 z-30 surface border-b border-theme backdrop-blur px-4 py-2.5">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setScreen({ name: 'home' })}
              className="flex items-center gap-2 text-left cursor-pointer min-w-0"
              aria-label="Back to home (game autosaves)"
            >
              <span className="text-2xl">{content.icon}</span>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-main truncate">{content.name}</p>
                <p className="text-[11px] text-dim">Autosaved · Tap for menu</p>
              </div>
            </button>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="elevated" onClick={() => setRulesOpen(true)}>
                <BookOpen size={15} /> <span className="hidden sm:inline">Rules</span>
              </Button>
              {session && session.completedRounds > 0 && (
                <Button
                  size="sm"
                  variant="elevated"
                  onClick={() => setScoreboardOpen(true)}
                  data-testid="open-scoreboard-button"
                >
                  <Trophy size={15} /> <span className="hidden sm:inline">Scores</span>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setScreen({ name: 'home' })}
                aria-label="Go Home"
              >
                <Home size={18} />
              </Button>
            </div>
          </div>
        </header>
      )}

      <main className={isInGame ? 'max-w-3xl mx-auto px-4 py-5' : ''}>{body}</main>

      <Modal open={scoreboardOpen} onClose={() => setScoreboardOpen(false)} title="Session Scoreboard">
        {session && <ScoreboardPanel session={session} />}
        <div className="mt-4 space-y-2">
          {session && session.completedRounds > 0 && (
            <Button
              fullWidth
              accent="#FBBF24"
              onClick={() => {
                setScoreboardOpen(false);
                setScreen({ name: 'podium' });
              }}
            >
              <Trophy size={18} /> End Session & Show Podium
            </Button>
          )}
          {session && (
            <Button
              fullWidth
              variant="danger"
              onClick={() => {
                useSessionStore.getState().clearSession();
                setScoreboardOpen(false);
                setScreen({ name: 'home' });
              }}
            >
              End & Discard Session
            </Button>
          )}
        </div>
      </Modal>

      <RulesModal
        mode={activeMode ? MODES_CONTENT[activeMode] : null}
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
      />
    </div>
  );
}
