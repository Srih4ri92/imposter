import confetti from 'canvas-confetti';

export function fireCelebration(reduceMotion = false): void {
  if (reduceMotion) return;
  try {
    void confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#A855F7', '#22D3EE', '#FB923C', '#34D399', '#FBBF24'],
    });
  } catch {
    // ignore in environments without canvas
  }
}
