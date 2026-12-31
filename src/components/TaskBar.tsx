export function TaskBar({
  completed,
  goal,
  scrambled = false,
}: {
  completed: number;
  goal: number;
  scrambled?: boolean;
}) {
  const pct = goal > 0 ? Math.min(100, Math.round((completed / goal) * 100)) : 0;
  return (
    <div className="surface rounded-2xl p-3.5 space-y-2" data-testid="task-bar">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
        <span className="text-main">🛠️ Crew Task Bar</span>
        {scrambled ? (
          <span className="text-[#FBBF24]" data-testid="task-bar-scrambled">
            📡 SIGNAL SCRAMBLED
          </span>
        ) : (
          <span className="text-[#34D399]" data-testid="task-bar-percent">
            {pct}%
          </span>
        )}
      </div>
      <div className="h-3.5 rounded-full bg-elevated surface-elevated !border-0 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: scrambled ? '100%' : `${pct}%`,
            background: scrambled
              ? 'repeating-linear-gradient(45deg, #FBBF24, #FBBF24 8px, #B45309 8px, #B45309 16px)'
              : 'linear-gradient(90deg, #22D3EE, #34D399)',
          }}
        />
      </div>
    </div>
  );
}
