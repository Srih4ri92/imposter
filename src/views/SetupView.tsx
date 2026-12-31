import { useMemo, useState } from 'react';
import { ArrowLeft, Play, Package } from 'lucide-react';
import { MODES_CONTENT } from '../data/modesContent';
import { getMaxImposters, maxPlayersForMode, minPlayersForMode } from '../engine/roster';
import type {
  GameMode,
  HintLevel,
  RosterPlayer,
  TieRule,
  VoteRevealMode,
  VoteRule,
  VotingMode,
  WrongVoteRule,
} from '../engine/types';
import { usePacksStore, getActivePacks, getPairCategories, getActivePairs } from '../store/usePacksStore';
import { useSessionStore } from '../store/useSessionStore';
import { PlayerRosterEditor } from '../components/PlayerRosterEditor';
import { Badge, Button, Card, SegmentedControl, Stepper, Toggle } from '../components/ui';
import { BUILT_IN_PACKS } from '../data/packs';

export function SetupView({
  mode,
  onBack,
  onStarted,
  onOpenPacks,
  seed,
}: {
  mode: GameMode;
  onBack: () => void;
  onStarted: () => void;
  onOpenPacks: () => void;
  seed?: string | number;
}) {
  const content = MODES_CONTENT[mode];
  const savedRoster = useSessionStore((s) => s.savedRoster);
  const startSession = useSessionStore((s) => s.startSession);

  const customPacks = usePacksStore((s) => s.customPacks);
  const disabledPackIds = usePacksStore((s) => s.disabledPackIds);
  const togglePack = usePacksStore((s) => s.togglePack);
  const setAllBuiltInPacksActive = usePacksStore((s) => s.setAllBuiltInPacksActive);
  const customPairs = usePacksStore((s) => s.customPairs);
  const disabledPairCategories = usePacksStore((s) => s.disabledPairCategories);
  const togglePairCategory = usePacksStore((s) => s.togglePairCategory);
  const setAllPairCategoriesActive = usePacksStore((s) => s.setAllPairCategoriesActive);

  const [roster, setRoster] = useState<RosterPlayer[]>(savedRoster);
  const [imposterCount, setImposterCount] = useState(1);
  const [hintLevel, setHintLevel] = useState<HintLevel>('category');
  const [impostersKnowEachOther, setImpostersKnowEachOther] = useState(mode === 'space-sabotage');
  const [wrongVoteRule, setWrongVoteRule] = useState<WrongVoteRule>('final-guess');
  const [votingMode, setVotingMode] = useState<VotingMode>('secret');
  const [voteReveal, setVoteReveal] = useState<VoteRevealMode>('tap');
  const [discussionSeconds, setDiscussionSeconds] = useState(mode === 'space-sabotage' ? 120 : 90);
  const [voteRule, setVoteRule] = useState<VoteRule>('plurality');
  const [tieRule, setTieRule] = useState<TieRule>('revote');
  const [confirmEjects, setConfirmEjects] = useState(mode === 'secret-word');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'easy' | 'medium' | 'tricky'>('all');
  const [lastGuessEnabled, setLastGuessEnabled] = useState(true);
  const [tasksPerTurn, setTasksPerTurn] = useState(2);
  const [error, setError] = useState<string | null>(null);

  const minPlayers = minPlayersForMode(mode);
  const maxPlayers = maxPlayersForMode(mode);
  const maxImposters = getMaxImposters(mode, roster.length);
  const effectiveImposterCount = Math.min(imposterCount, maxImposters);

  const activePacks = useMemo(
    () => getActivePacks(customPacks, disabledPackIds),
    [customPacks, disabledPackIds],
  );
  const activePackWordsCount = useMemo(
    () => activePacks.reduce((acc, p) => acc + p.words.length, 0),
    [activePacks],
  );
  const allPairCategories = useMemo(() => getPairCategories(customPairs), [customPairs]);
  const activePairs = useMemo(
    () => getActivePairs(customPairs, disabledPairCategories),
    [customPairs, disabledPairCategories],
  );
  const eligiblePairCount = useMemo(
    () =>
      activePairs.filter((p) => difficultyFilter === 'all' || p.difficulty === difficultyFilter).length,
    [activePairs, difficultyFilter],
  );

  const handleStart = () => {
    setError(null);
    const timerVal = discussionSeconds === 0 ? 90 : discussionSeconds;
    const res = startSession({
      mode,
      roster,
      packs: activePacks,
      pairs: activePairs,
      pairDifficulty: difficultyFilter,
      seed,
      secretWordConfig: {
        imposterCount: effectiveImposterCount,
        hintLevel,
        impostersKnowEachOther,
        wrongVoteRule,
        discussionSeconds: timerVal,
        voteRule,
        tieRule,
        confirmEjects,
        votingMode,
        voteReveal,
      },
      undercoverConfig: {
        undercoverCount: effectiveImposterCount,
        difficultyFilter,
        lastGuessEnabled,
        discussionSeconds: timerVal,
        voteRule,
        tieRule,
        votingMode,
        voteReveal,
      },
      sabotageConfig: {
        imposterCount: effectiveImposterCount,
        impostersKnowEachOther,
        tasksPerTurn,
        confirmEjects,
        discussionSeconds: timerVal,
        voteRule,
        tieRule,
        votingMode,
        voteReveal,
      },
    });

    if (res.ok) {
      onStarted();
    } else {
      setError(res.error ?? 'Could not start game.');
    }
  };

  const handleRosterChange = (next: RosterPlayer[]) => {
    setRoster(next);
    const newMax = getMaxImposters(mode, next.length);
    if (imposterCount > newMax) setImposterCount(newMax);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft size={20} /> Back
        </Button>
        <Button variant="ghost" size="sm" onClick={onOpenPacks}>
          <Package size={16} /> Manage Packs
        </Button>
      </div>

      <Card accent={content.accent} className="flex items-center gap-4">
        <div className="text-5xl">{content.icon}</div>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-main">{content.name}</h1>
          <p className="text-sm text-dim">{content.tagline}</p>
        </div>
      </Card>

      <PlayerRosterEditor
        players={roster}
        onChange={handleRosterChange}
        minPlayers={minPlayers}
        maxPlayers={maxPlayers}
        accent={content.accent}
      />

      <Card className="space-y-3">
        <h3 className="font-display font-bold text-lg text-main">Roles & Imposters</h3>
        <Stepper
          label={mode === 'undercover' ? 'Undercover Agents' : mode === 'space-sabotage' ? 'Imposters on Ship' : 'Imposter Count'}
          hint={`Max ${maxImposters} for ${roster.length} players`}
          value={effectiveImposterCount}
          min={1}
          max={Math.max(1, maxImposters)}
          onChange={setImposterCount}
        />

        {mode === 'secret-word' && (
          <>
            <div className="pt-2">
              <p className="text-sm font-semibold text-main mb-1.5">Imposter Hint</p>
              <SegmentedControl<HintLevel>
                ariaLabel="Imposter Hint"
                value={hintLevel}
                onChange={setHintLevel}
                options={[
                  { value: 'none', label: 'No Hint' },
                  { value: 'category', label: 'Category' },
                  { value: 'category-first-letter', label: 'Category + 1st Letter' },
                ]}
              />
            </div>
            <div className="pt-2">
              <p className="text-sm font-semibold text-main mb-1.5">If a Civilian is wrongly voted out</p>
              <SegmentedControl<WrongVoteRule>
                ariaLabel="Wrong Vote Rule"
                value={wrongVoteRule}
                onChange={setWrongVoteRule}
                options={[
                  { value: 'final-guess', label: 'Imposter Final Guess' },
                  { value: 'imposter-wins', label: 'Hardcore: Imposter Wins' },
                ]}
              />
            </div>
          </>
        )}

        {mode === 'undercover' && (
          <Toggle
            label="Undercover Last Guess"
            description="If the last Undercover is eliminated, they get one guess at the Civilian Word to steal the win."
            checked={lastGuessEnabled}
            onChange={setLastGuessEnabled}
          />
        )}

        {mode === 'space-sabotage' && (
          <Stepper
            label="Mini-game Tasks per Turn"
            hint="Crewmates complete this many mini-games on each task turn"
            value={tasksPerTurn}
            min={1}
            max={3}
            onChange={setTasksPerTurn}
          />
        )}

        <Toggle
          label="Imposters Know Each Other"
          description={
            mode === 'space-sabotage'
              ? 'Imposters see partner names (they can never accidentally target each other).'
              : mode === 'undercover'
                ? 'Note: Undercover players only see their word; partner names are never shown.'
                : 'Reveals fellow Imposter names on the secret role card.'
          }
          checked={impostersKnowEachOther}
          onChange={setImpostersKnowEachOther}
        />
        {mode === 'undercover' && impostersKnowEachOther && (
          <p className="text-xs text-dim -mt-1">In Undercover, players never see whether they are the Undercover — words only.</p>
        )}
      </Card>

      {mode === 'secret-word' && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-lg text-main">Word Packs</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setAllBuiltInPacksActive(true)}>
                All
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAllBuiltInPacksActive(false)}>
                None
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[...BUILT_IN_PACKS, ...customPacks].map((pack) => {
              const isActive = !disabledPackIds.includes(pack.id);
              return (
                <button
                  key={pack.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => togglePack(pack.id)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    isActive ? 'ring-2' : 'opacity-55 surface-elevated'
                  }`}
                  style={{
                    backgroundColor: isActive ? `${pack.accent}1F` : 'var(--elevated)',
                    borderColor: isActive ? pack.accent : 'var(--border)',
                  }}
                >
                  <div className="text-2xl">{pack.icon}</div>
                  <div className="font-semibold text-main text-xs sm:text-sm mt-1 leading-tight">{pack.name}</div>
                  <div className="text-[11px] text-dim mt-0.5">{pack.words.length} words</div>
                </button>
              );
            })}
          </div>
          {activePacks.length === 0 && (
            <p role="alert" className="text-xs font-semibold text-[#FB7185]">
              Select at least one active word pack.
            </p>
          )}
          <p className="text-xs text-dim">{activePackWordsCount} words in rotation · Custom packs can be added in Word Packs.</p>
        </Card>
      )}

      {mode === 'undercover' && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-lg text-main">Word Pair Categories</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setAllPairCategoriesActive(allPairCategories, true)}>
                All
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAllPairCategoriesActive(allPairCategories, false)}>
                None
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {allPairCategories.map((cat) => {
              const isActive = !disabledPairCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => togglePairCategory(cat)}
                  className="px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer"
                  style={{
                    backgroundColor: isActive ? `${content.accent}25` : 'var(--elevated)',
                    borderColor: isActive ? content.accent : 'var(--border)',
                    color: isActive ? content.accent : 'var(--muted)',
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
          <div className="pt-1">
            <p className="text-sm font-semibold text-main mb-1.5">Pair Difficulty</p>
            <SegmentedControl
              ariaLabel="Pair Difficulty"
              value={difficultyFilter}
              onChange={setDifficultyFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'easy', label: 'Easy' },
                { value: 'medium', label: 'Medium' },
                { value: 'tricky', label: 'Tricky' },
              ]}
            />
          </div>
          {eligiblePairCount === 0 ? (
            <p role="alert" className="text-xs font-semibold text-[#FB7185]">
              No pairs match your selected categories/difficulty.
            </p>
          ) : (
            <p className="text-xs text-dim">{eligiblePairCount} word pairs in rotation · No repeats until pool runs out.</p>
          )}
        </Card>
      )}

      <Card className="space-y-3">
        <h3 className="font-display font-bold text-lg text-main">Timers & Voting</h3>
        <div>
          <p className="text-sm font-semibold text-main mb-1.5">Discussion Timer</p>
          <SegmentedControl<string>
            ariaLabel="Discussion Timer"
            value={String(discussionSeconds)}
            onChange={(v) => setDiscussionSeconds(Number(v))}
            options={[
              { value: '45', label: '45s' },
              { value: '60', label: '60s' },
              { value: '90', label: '90s' },
              { value: '120', label: '2 min' },
            ]}
          />
        </div>
        <div>
          <p className="text-sm font-semibold text-main mb-1.5">Voting Style</p>
          <SegmentedControl<VotingMode>
            ariaLabel="Voting Style"
            value={votingMode}
            onChange={setVotingMode}
            options={[
              { value: 'secret', label: 'Secret Ballot' },
              { value: 'open', label: 'Open Group Vote' },
            ]}
          />
        </div>
        <div>
          <p className="text-sm font-semibold text-main mb-1.5">Who Voted for Whom</p>
          <SegmentedControl<VoteRevealMode>
            ariaLabel="Vote Reveal"
            value={voteReveal}
            onChange={setVoteReveal}
            options={[
              { value: 'hidden', label: 'Keep Secret' },
              { value: 'tap', label: 'Tap to Reveal' },
              { value: 'auto', label: 'Auto-Show' },
            ]}
          />
          <p className="text-xs text-dim mt-1.5">
            Controls whether each voter&apos;s choice can be seen after voting ends. Never shown while ballots are still being cast.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <p className="text-sm font-semibold text-main mb-1.5">Vote Threshold</p>
            <SegmentedControl<VoteRule>
              ariaLabel="Vote Threshold"
              value={voteRule}
              onChange={setVoteRule}
              options={[
                { value: 'plurality', label: 'Most Votes' },
                { value: 'majority', label: 'Strict Majority' },
              ]}
            />
          </div>
          <div>
            <p className="text-sm font-semibold text-main mb-1.5">Tie Rule</p>
            <SegmentedControl<TieRule>
              ariaLabel="Tie Rule"
              value={tieRule}
              onChange={setTieRule}
              options={[
                { value: 'revote', label: 'Revote Once' },
                { value: 'none', label: 'No Elimination' },
              ]}
            />
          </div>
        </div>
        {mode !== 'undercover' && (
          <Toggle
            label={mode === 'space-sabotage' ? 'Confirm Ejects (reveal role on ejection)' : 'Reveal role when voted out'}
            description={
              mode === 'space-sabotage'
                ? 'OFF keeps ejected roles secret like classic social deduction. ON announces Imposter or Crewmate.'
                : 'Shows whether the voted-out player was the Imposter before continuing.'
            }
            checked={confirmEjects}
            onChange={setConfirmEjects}
          />
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <Badge color={content.accent}>Timer {discussionSeconds}s</Badge>
          <Badge>Voting: {votingMode === 'secret' ? 'Secret Ballot' : 'Open'}</Badge>
        </div>
      </Card>

      {error && (
        <div role="alert" className="rounded-2xl p-4 bg-[#FB7185]/15 border border-[#FB7185]/40 text-[#FB7185] font-semibold text-sm">
          {error}
        </div>
      )}

      <div className="sticky bottom-3 z-20 pt-1">
        <Button fullWidth size="xl" accent={content.accent} onClick={handleStart} data-testid="start-game-button">
          <Play size={24} /> Start Game
        </Button>
      </div>
    </div>
  );
}
