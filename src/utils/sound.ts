// Synthesized Web Audio sound effects: zero external audio files, works 100% offline.

type SoundName = 'tap' | 'reveal' | 'tick' | 'timeup' | 'win' | 'alert' | 'vote';

let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean) {
  soundEnabled = enabled;
}

export function unlockAudio(): void {
  if (!soundEnabled) return;
  try {
    const Ctor = globalThis.AudioContext || (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {
    // Audio unsupported; fail silently
  }
}

function tone(freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', gainValue = 0.12) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const now = audioCtx.currentTime + startOffset;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSound(name: SoundName): void {
  if (!soundEnabled) return;
  try {
    unlockAudio();
    if (!audioCtx) return;
    switch (name) {
      case 'tap':
        tone(520, 0, 0.06, 'triangle', 0.08);
        break;
      case 'reveal':
        tone(330, 0, 0.12, 'sine', 0.1);
        tone(495, 0.08, 0.14, 'sine', 0.12);
        tone(660, 0.16, 0.2, 'sine', 0.12);
        break;
      case 'tick':
        tone(880, 0, 0.05, 'square', 0.05);
        break;
      case 'timeup':
        tone(660, 0, 0.18, 'sawtooth', 0.1);
        tone(440, 0.18, 0.35, 'sawtooth', 0.1);
        break;
      case 'alert':
        tone(740, 0, 0.15, 'square', 0.08);
        tone(554, 0.16, 0.15, 'square', 0.08);
        tone(740, 0.32, 0.15, 'square', 0.08);
        break;
      case 'vote':
        tone(440, 0, 0.08, 'triangle', 0.1);
        tone(587, 0.07, 0.1, 'triangle', 0.1);
        break;
      case 'win':
        tone(523.25, 0, 0.15, 'triangle', 0.12);
        tone(659.25, 0.12, 0.15, 'triangle', 0.12);
        tone(783.99, 0.24, 0.15, 'triangle', 0.12);
        tone(1046.5, 0.36, 0.4, 'triangle', 0.14);
        break;
    }
  } catch {
    // never throw from sound effects
  }
}
