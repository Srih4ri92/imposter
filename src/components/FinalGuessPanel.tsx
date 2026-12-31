import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { evaluateGuess } from '../engine/wordMatch';
import { HoldButton } from './HoldButton';
import { Button, Card, FieldLabel, inputClass } from './ui';

export function FinalGuessPanel({
  secretWord,
  guesserName,
  accent,
  title,
  subtitle,
  onSubmit,
}: {
  secretWord: string; // only used for local closeness check, NEVER rendered
  guesserName?: string | null;
  accent: string;
  title: string;
  subtitle: string;
  onSubmit: (guess: string, isCorrect: boolean) => void;
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [guess, setGuess] = useState('');
  const [closePrompt, setClosePrompt] = useState(false);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guess.trim()) return;
    const kind = evaluateGuess(guess, secretWord);
    if (kind === 'close') {
      setClosePrompt(true);
    } else {
      onSubmit(guess, kind === 'exact');
    }
  };

  if (!unlocked) {
    return (
      <Card accent={accent} className="text-center space-y-5 py-8" data-testid="final-guess-shield">
        <div className="text-6xl">🎯</div>
        <h2 className="font-display text-3xl font-bold text-main">{title}</h2>
        <p className="text-sm text-dim max-w-md mx-auto">{subtitle}</p>
        <HoldButton
          label={guesserName ? `Pass to ${guesserName} — hold to enter` : 'Guessing player: hold to enter'}
          accent={accent}
          onComplete={() => setUnlocked(true)}
        />
      </Card>
    );
  }

  return (
    <Card accent={accent} className="space-y-5" data-testid="final-guess-card">
      <div className="text-center space-y-1">
        <div className="text-4xl">🎯</div>
        <h2 className="font-display text-2xl font-bold text-main">
          {guesserName ? `${guesserName}, ` : ''}Final Guess!
        </h2>
        <p className="text-sm text-dim">{subtitle}</p>
      </div>

      {closePrompt ? (
        <div className="space-y-4 text-center py-2" data-testid="close-guess-prompt">
          <Sparkles className="mx-auto" style={{ color: accent }} size={36} />
          <h3 className="font-display text-xl font-bold text-main">“{guess}” is SO close!</h3>
          <p className="text-sm text-dim">
            Game Master decision: is “{guess}” close enough to count as the correct secret word?
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button size="lg" accent="#34D399" onClick={() => onSubmit(guess, true)}>
              Yes — Count as Correct
            </Button>
            <Button size="lg" variant="secondary" onClick={() => onSubmit(guess, false)}>
              No — Wrong Guess
            </Button>
          </div>
          <Button size="sm" variant="ghost" fullWidth onClick={() => setClosePrompt(false)}>
            Edit guess
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmitForm} className="space-y-4">
          <div>
            <FieldLabel htmlFor="final-guess-input">Your one-word guess</FieldLabel>
            <input
              id="final-guess-input"
              aria-label="Final guess input"
              className={inputClass}
              placeholder="Type the secret word…"
              value={guess}
              autoComplete="off"
              autoCorrect="off"
              onChange={(e) => setGuess(e.target.value)}
            />
          </div>
          <Button type="submit" fullWidth size="xl" accent={accent} disabled={!guess.trim()} data-testid="submit-final-guess">
            Lock In Guess
          </Button>
        </form>
      )}
    </Card>
  );
}
