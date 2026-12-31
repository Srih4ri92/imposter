import { CheckCircle2, Lightbulb, Trophy } from 'lucide-react';
import type { ModeContent } from '../data/modesContent';
import { Badge, Modal } from './ui';

export function RulesModal({
  mode,
  open,
  onClose,
}: {
  mode: ModeContent | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!mode) return null;

  return (
    <Modal open={open} onClose={onClose} title={`${mode.icon} ${mode.name} — Rules`} maxWidth="max-w-2xl">
      <div className="space-y-5">
        <p className="text-sm sm:text-base text-dim leading-relaxed">{mode.description}</p>

        <div className="flex flex-wrap gap-2">
          <Badge color={mode.accent}>{mode.playerRange}</Badge>
          <Badge>{mode.durationLabel}</Badge>
          <Badge>{mode.vibeTag}</Badge>
        </div>

        <section className="space-y-2.5">
          <h3 className="font-display text-lg font-bold text-main">How to Play</h3>
          <ol className="space-y-2.5">
            {mode.rules.map((step, idx) => (
              <li key={idx} className="flex gap-3 text-sm text-main/90 leading-relaxed">
                <span
                  className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold mt-0.5"
                  style={{ backgroundColor: `${mode.accent}25`, color: mode.accent }}
                >
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="surface-elevated rounded-2xl p-4 space-y-1.5">
          <h3 className="font-display font-bold text-main">{mode.exampleRound.title}</h3>
          <p className="text-sm text-dim leading-relaxed">{mode.exampleRound.text}</p>
        </section>

        <section className="space-y-2">
          <h3 className="font-display text-lg font-bold text-main flex items-center gap-2">
            <Trophy size={18} style={{ color: mode.accent }} /> Win Conditions
          </h3>
          <ul className="space-y-1.5">
            {mode.winConditions.map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-main/90">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" style={{ color: '#34D399' }} />
                <span>{w}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="font-display text-lg font-bold text-main">Scoring</h3>
          <div className="surface-elevated rounded-2xl overflow-hidden divide-y divide-[var(--border)]">
            {mode.scoringTable.map((row, i) => (
              <div key={i} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                <span className="text-main font-medium">{row.outcome}</span>
                <span className="font-semibold" style={{ color: mode.accent }}>{row.points}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl p-4 space-y-2" style={{ backgroundColor: `${mode.accent}12` }}>
          <h3 className="font-display font-bold text-main flex items-center gap-2 text-sm">
            <Lightbulb size={16} style={{ color: mode.accent }} /> Pro Tips
          </h3>
          <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-dim">
            {mode.tips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
