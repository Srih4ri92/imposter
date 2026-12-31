import { useEffect } from 'react';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { fireCelebration } from '../utils/confetti';
import { Button, Card } from '../components/ui';

export function PodiumView({ onHome, onRematch }: { onHome: () => void; onRematch: () => void }) {
  const session = useSessionStore((s) => s.session);
  const clearSession = useSessionStore((s) => s.clearSession);
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);

  useEffect(() => {
    fireCelebration(reduceMotion);
  }, [reduceMotion]);

  if (!session) return null;

  const standings = [...session.players]
    .map((p) => ({ ...p, points: session.scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

  const first = standings[0];
  const second = standings[1];
  const third = standings[2];

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6" data-testid="podium-view">
      <div className="text-center space-y-2">
        <Trophy className="mx-auto text-[#FBBF24]" size={48} />
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-main">Final Podium</h1>
        <p className="text-dim">
          After {session.completedRounds} round{session.completedRounds === 1 ? '' : 's'} of deception
        </p>
      </div>

      <div className="flex items-end justify-center gap-3 pt-6">
        {second && (
          <Card accent="#CBD5E1" className="flex-1 text-center py-5 px-2">
            <div className="text-4xl">{second.avatar}</div>
            <div className="font-display font-bold text-main text-sm sm:text-base mt-1 truncate">{second.name}</div>
            <div className="text-xs text-dim">2nd Place</div>
            <div className="font-display text-2xl font-bold text-[#CBD5E1] mt-1">{second.points}</div>
            <div className="text-[10px] text-dim">pts</div>
          </Card>
        )}
        {first && (
          <Card accent="#FBBF24" className="flex-1 text-center py-7 px-2 -mt-4">
            <div className="text-5xl">👑</div>
            <div className="text-4xl mt-1">{first.avatar}</div>
            <div className="font-display font-bold text-main text-base sm:text-lg mt-1 truncate">{first.name}</div>
            <div className="text-xs font-bold text-[#FBBF24]">Champion</div>
            <div className="font-display text-3xl font-bold text-[#FBBF24] mt-1">{first.points}</div>
            <div className="text-[10px] text-dim">pts</div>
          </Card>
        )}
        {third && (
          <Card accent="#FB923C" className="flex-1 text-center py-4 px-2">
            <div className="text-3xl">{third.avatar}</div>
            <div className="font-display font-bold text-main text-sm mt-1 truncate">{third.name}</div>
            <div className="text-xs text-dim">3rd Place</div>
            <div className="font-display text-xl font-bold text-[#FB923C] mt-1">{third.points}</div>
            <div className="text-[10px] text-dim">pts</div>
          </Card>
        )}
      </div>

      <Card>
        <h2 className="font-display font-bold text-lg text-main mb-3">Final Standings</h2>
        <ul className="space-y-2">
          {standings.map((p, i) => (
            <li key={p.id} className="flex items-center justify-between surface-elevated rounded-2xl px-3 py-2.5">
              <span className="font-semibold text-main">
                #{i + 1} {p.avatar} {p.name}
              </span>
              <span className="font-display font-bold text-lg text-main">{p.points} pts</span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="flex flex-col sm:flex-row gap-3">
        <Button fullWidth size="lg" accent="#A855F7" onClick={onRematch}>
          <RotateCcw size={20} /> Play Again
        </Button>
        <Button
          fullWidth
          size="lg"
          variant="secondary"
          onClick={() => {
            clearSession();
            onHome();
          }}
        >
          <Home size={20} /> Back to Home
        </Button>
      </div>
    </div>
  );
}
