import { BookOpen, Play, Users, Clock } from 'lucide-react';
import type { ModeContent } from '../data/modesContent';
import { Badge, Button, Card } from './ui';

export function ModeCard({
  mode,
  onPlay,
  onHowToPlay,
}: {
  mode: ModeContent;
  onPlay: () => void;
  onHowToPlay: () => void;
}) {
  return (
    <Card
      accent={mode.accent}
      data-testid={`mode-card-${mode.id}`}
      className={`relative overflow-hidden bg-gradient-to-br ${mode.gradient} flex flex-col justify-between gap-4 p-5 sm:p-6`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center text-4xl shadow-lg shrink-0"
            style={{ backgroundColor: `${mode.accent}22`, border: `2px solid ${mode.accent}55` }}
          >
            {mode.icon}
          </div>
          <Badge color={mode.accent}>{mode.vibeTag}</Badge>
        </div>

        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-main">{mode.name}</h2>
          <p className="text-sm font-medium mt-0.5" style={{ color: mode.accentSecondary }}>
            {mode.tagline}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs text-dim">
          <span className="inline-flex items-center gap-1"><Users size={13} /> {mode.playerRange}</span>
          <span className="inline-flex items-center gap-1"><Clock size={13} /> {mode.durationLabel}</span>
        </div>

        <p className="text-sm sm:text-base text-main/90 leading-relaxed">{mode.description}</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
        <Button fullWidth size="lg" accent={mode.accent} onClick={onPlay} data-testid={`play-${mode.id}`}>
          <Play size={20} /> Play
        </Button>
        <Button fullWidth size="lg" variant="secondary" onClick={onHowToPlay} data-testid={`rules-${mode.id}`}>
          <BookOpen size={18} /> How to Play
        </Button>
      </div>
    </Card>
  );
}
