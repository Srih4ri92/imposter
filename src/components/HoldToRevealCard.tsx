import React, { useEffect, useState } from 'react';
import { EyeOff } from 'lucide-react';
import type { SessionPlayer } from '../engine/types';
import { usePrivacyGuard } from '../hooks/usePrivacyGuard';
import { useSettingsStore } from '../store/useSettingsStore';
import { playSound } from '../utils/sound';
import { vibrate } from '../utils/haptics';
import { HoldButton } from './HoldButton';
import { Button, Card } from './ui';

interface HoldToRevealCardProps {
  player: SessionPlayer;
  subtitle?: string;
  onNext: () => void;
  nextButtonLabel?: string;
  accent?: string;
  children: React.ReactNode; // secret content rendered ONLY when unlocked
}

export function HoldToRevealCard({
  player,
  subtitle = 'Everyone else look away!',
  onNext,
  nextButtonLabel = 'Got it — Hide & Pass',
  accent = '#A855F7',
  children,
}: HoldToRevealCardProps) {
  const [unlocked, setUnlocked] = useState(false);
  const holdSeconds = useSettingsStore((s) => s.holdSeconds);

  useEffect(() => {
    setUnlocked(false);
  }, [player.id]);

  usePrivacyGuard(
    () => {
      setUnlocked(false);
    },
    unlocked,
  );

  if (!unlocked) {
    return (
      <Card accent={accent} className="text-center space-y-5 py-7 px-5" data-testid="pass-shield">
        <div
          className="w-24 h-24 mx-auto rounded-full flex items-center justify-center text-5xl shadow-lg"
          style={{ backgroundColor: `${player.color}25`, border: `3px solid ${player.color}` }}
        >
          {player.avatar}
        </div>
        <div>
          <p className="text-sm uppercase tracking-widest text-dim font-semibold">Pass the device to</p>
          <h2 className="font-display text-4xl font-bold text-main mt-1">{player.name}</h2>
          <p className="text-dim text-sm mt-2">{subtitle}</p>
        </div>
        <div className="pt-2">
          <HoldButton
            label="Press & hold to reveal"
            holdingLabel="Revealing… keep holding"
            holdMs={holdSeconds * 1000}
            accent={accent}
            resetKey={player.id}
            onComplete={() => {
              playSound('reveal');
              vibrate(50);
              setUnlocked(true);
            }}
          />
          <p className="text-xs text-dim mt-3 flex items-center justify-center gap-1.5">
            <EyeOff size={14} /> Screen hides instantly if you switch apps or lock your phone.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card accent={accent} className="space-y-5 py-6 px-5" data-testid="secret-reveal-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{player.avatar}</span>
          <span className="font-display font-bold text-lg text-main">{player.name}</span>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: `${accent}22`, color: accent }}>
          PRIVATE
        </span>
      </div>

      <div className="py-2">{children}</div>

      <Button
        fullWidth
        size="lg"
        accent={accent}
        onClick={() => {
          setUnlocked(false);
          onNext();
        }}
      >
        <EyeOff size={20} /> {nextButtonLabel}
      </Button>
    </Card>
  );
}
