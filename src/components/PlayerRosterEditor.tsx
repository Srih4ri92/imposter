import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { RosterPlayer } from '../engine/types';
import { AVATAR_COLORS, AVATAR_EMOJIS, createRosterPlayer } from '../engine/roster';
import { Button, Card, inputClass } from './ui';

interface PlayerRosterEditorProps {
  players: RosterPlayer[];
  onChange: (next: RosterPlayer[]) => void;
  minPlayers: number;
  maxPlayers: number;
  accent: string;
}

export function PlayerRosterEditor({
  players,
  onChange,
  minPlayers,
  maxPlayers,
  accent,
}: PlayerRosterEditorProps) {
  const [newName, setNewName] = useState('');

  const addPlayer = () => {
    const trimmed = newName.trim();
    if (!trimmed || players.length >= maxPlayers) return;
    onChange([...players, createRosterPlayer(trimmed, players.length)]);
    setNewName('');
  };

  const updatePlayer = (id: string, patch: Partial<RosterPlayer>) => {
    onChange(players.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-bold text-lg text-main">Players ({players.length})</h3>
        <span className="text-xs text-dim">{minPlayers}–{maxPlayers} required</span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addPlayer();
        }}
        className="flex gap-2"
      >
        <input
          aria-label="New player name"
          placeholder="Type a name and press Add…"
          value={newName}
          maxLength={24}
          onChange={(e) => setNewName(e.target.value)}
          className={inputClass}
        />
        <Button
          type="submit"
          accent={accent}
          disabled={!newName.trim() || players.length >= maxPlayers}
          aria-label="Add player"
        >
          <Plus size={20} /> Add
        </Button>
      </form>

      {players.length < minPlayers && (
        <p className="text-xs font-semibold text-[#FBBF24]">Add at least {minPlayers} players to start.</p>
      )}

      <ul className="space-y-2.5" data-testid="roster-list">
        {players.map((p, idx) => (
          <li key={p.id} className="flex items-center gap-2 surface-elevated rounded-2xl px-2.5 py-2">
            <button
              type="button"
              aria-label={`Change avatar for player ${idx + 1}`}
              title="Tap to change avatar"
              onClick={() => {
                const i = AVATAR_EMOJIS.indexOf(p.avatar);
                const nextEmoji = AVATAR_EMOJIS[(i + 1) % AVATAR_EMOJIS.length];
                const nextColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];
                updatePlayer(p.id, { avatar: nextEmoji, color: nextColor });
              }}
              className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-2xl cursor-pointer"
              style={{ backgroundColor: `${p.color}22`, border: `2px solid ${p.color}` }}
            >
              {p.avatar}
            </button>
            <input
              aria-label={`Player ${idx + 1} name`}
              value={p.name}
              maxLength={24}
              onChange={(e) => updatePlayer(p.id, { name: e.target.value })}
              className="flex-1 min-w-0 bg-transparent font-semibold text-main text-base focus:outline-none px-1 py-2 border-b border-transparent focus:border-[#A855F7]"
            />
            <button
              type="button"
              aria-label={`Remove player ${idx + 1}`}
              onClick={() => onChange(players.filter((pl) => pl.id !== p.id))}
              className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-[#FB7185] hover:bg-[#FB7185]/10 cursor-pointer"
            >
              <Trash2 size={17} />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
