import type { GameMode } from '../engine/types';

export interface ScoringRow {
  outcome: string;
  points: string;
}

export interface ModeContent {
  id: GameMode;
  name: string;
  tagline: string;
  description: string;
  accent: string;
  accentSecondary: string;
  gradient: string;
  icon: string;
  playerRange: string;
  durationLabel: string;
  vibeTag: string;
  rules: string[];
  exampleRound: { title: string; text: string };
  winConditions: string[];
  scoringTable: ScoringRow[];
  tips: string[];
}

export const MODES_CONTENT: Record<GameMode, ModeContent> = {
  'secret-word': {
    id: 'secret-word',
    name: 'Secret Word Imposter',
    tagline: "One of you doesn't know the word. Blend in or get caught.",
    description:
      'Everyone gets the same secret word — except the Imposter(s). Take turns giving a one-word clue, spot who is faking it, and vote them out. If the Imposter gets the final guess, they can steal the win!',
    accent: '#A855F7',
    accentSecondary: '#D8B4FE',
    gradient: 'from-purple-600/25 via-fuchsia-500/10 to-transparent',
    icon: '🕵️',
    playerRange: '3–16 players',
    durationLabel: '~5 min / round',
    vibeTag: 'Party Classic',
    rules: [
      'Add 3–16 players, choose 1–3 Imposters, and select one or more word packs. Optionally give Imposters a hint.',
      'Pass the device around. Each player presses and holds to privately reveal either the Secret Word or “You are the IMPOSTER”.',
      'Clue Round: in the order shown on screen, each player says ONE clue word about the secret word out loud. Do not say the word itself, spell it, or use foreign translations.',
      'Discussion: once everyone has given a clue, start the discussion timer and debate whose clue sounded suspicious.',
      'Vote to eliminate a suspect using Secret Ballot (pass-and-play) or Open Vote. Skip is allowed. Ties trigger one revote among tied players, then no elimination. “Who Voted for Whom” (Setup → Timers & Voting) lets players tap to reveal or auto-show each voter’s choice once voting ends — or keep individual votes secret.',
      'If the last Imposter is caught, they get ONE final guess at the secret word. Guess right → Imposter steals the win! Guess wrong → Civilians win!',
      'If a civilian is voted out with 1 Imposter left, the Imposter gets a final guess (or wins instantly in Hardcore mode). With 2–3 Imposters, keep playing clue rounds to catch them all — unless Imposters equal or outnumber civilians, in which case Imposters immediately win!',
    ],
    exampleRound: {
      title: 'Example: “Pizza” at the table',
      text: 'Secret word is Pizza. Maya (Civilian) says “cheesy”, Leo (Imposter with no word) says “round”, and Priya (Civilian) says “Italy”. Everyone suspects Leo for saying “round” and votes him out. Leo then guesses “Pizza” on his final chance — if he’s right, Leo steals the game!',
    },
    winConditions: [
      'Civilians win when the last Imposter is caught and fails their final word guess.',
      'Imposters win by guessing the secret word on a final guess, by Imposters outnumbering/equaling civilians, or by surviving a wrong vote in Hardcore mode.',
    ],
    scoringTable: [
      { outcome: 'Civilians win', points: '+2 pts to every civilian' },
      { outcome: 'Correct-vote bonus (Secret Ballot)', points: '+1 extra pt if you voted for an Imposter on the decisive ballot' },
      { outcome: 'Imposters win (survival / parity / hardcore)', points: '+3 pts to each Imposter' },
      { outcome: 'Imposter steals win via correct final guess', points: '+4 pts to the guessing Imposter (+3 to fellow Imposters)' },
    ],
    tips: [
      'Give clues specific enough to prove you know the word, but vague enough that an Imposter could not simply repeat your clue.',
      'Turn on “Imposters know each other” for 2–3 Imposters if your group is new to the mode.',
    ],
  },

  undercover: {
    id: 'undercover',
    name: 'Undercover',
    tagline: "Similar words. Different meanings. Trust no one's clue.",
    description:
      'Civilians get Word A (like Coffee) and the Undercover gets a sneaky look-alike (like Tea). Describe your word without saying it and vote players out one by one. Catch the Undercover before they catch on!',
    accent: '#22D3EE',
    accentSecondary: '#A5F3FC',
    gradient: 'from-cyan-500/25 via-sky-500/10 to-transparent',
    icon: '🎭',
    playerRange: '4–16 players',
    durationLabel: '~8 min / round',
    vibeTag: 'Mind Games',
    rules: [
      'Add 4–16 players and choose 1–2 Undercover agents (2 Undercovers require at least 5 players).',
      'Pass the device around. Each player sees ONLY a word — never a role label. Most players have the same word; the Undercover sees a closely related word.',
      'Describe: in turn order, each remaining player gives a short spoken clue about their word without saying the word itself.',
      'Vote to eliminate one player. The eliminated player’s WORD is revealed (not whether they were the Undercover!). Use “Who Voted for Whom” in Setup to control whether individual voter choices can be revealed after voting ends.',
      'If all Undercover agents are eliminated and “Last Guess” is ON, the last eliminated Undercover gets ONE guess at the Civilian Word. Correct → Undercover steals the game! Wrong → Civilians win!',
      'If an Undercover is eliminated but others remain (or a civilian is eliminated), continue describing with the remaining players in a new round.',
      'Parity rule: if remaining Undercovers ever equal or outnumber remaining civilians (for example 1 Undercover vs 1 civilian left), the Undercover wins immediately!',
    ],
    exampleRound: {
      title: 'Example: Coffee vs. Tea',
      text: 'Civilian word is “Coffee”, Undercover word is “Tea”. Leo says “great with milk and sugar”, Maya says “wake-up drink”, Sam (Undercover) says “people drink it hot in the morning”. Nobody is sure! They vote out Maya — her word “Coffee” is revealed, proving she was NOT the Undercover.',
    },
    winConditions: [
      'Civilians win by eliminating all Undercover agents and surviving their final guess (or disabling Last Guess).',
      'Undercover wins by reaching parity with civilians or by guessing the Civilian Word after being caught.',
    ],
    scoringTable: [
      { outcome: 'Civilians win', points: '+2 pts to each surviving civilian' },
      { outcome: 'Correct-vote bonus (Secret Ballot)', points: '+1 extra pt if you voted for the Undercover on the decisive ballot' },
      { outcome: 'Undercover wins by parity', points: '+4 pts to each surviving Undercover' },
      { outcome: 'Undercover steals win with last guess', points: '+5 pts to guessing Undercover (+4 to fellow Undercover)' },
    ],
    tips: [
      'Because you only see a word, listen carefully: if everyone describes “bitter mornings” and your word is “Chamomile”, you might be the Undercover — blend in!',
      'Pick Tricky pairs for experienced groups (Espresso vs Americano, Instagram vs Snapchat).',
    ],
  },

  'space-sabotage': {
    id: 'space-sabotage',
    name: 'Space Sabotage',
    tagline: "Finish tasks or cause chaos. Just don't get caught.",
    description:
      'Inspired by Among Us, built for one shared screen! Crewmates secretly complete mini-game tasks to fill the Task Bar, while Imposters fake tasks, sabotage the ship, and secretly eliminate Crewmates. Discuss and eject them!',
    accent: '#FB923C',
    accentSecondary: '#FDA4AF',
    gradient: 'from-orange-500/25 via-rose-500/10 to-transparent',
    icon: '🚀',
    playerRange: '4–12 players',
    durationLabel: '~10 min / round',
    vibeTag: 'Strategy',
    rules: [
      'Add 4–12 players (recommended 5+) and choose 1–2 Imposters. Everyone privately reveals Crewmate or Imposter (Imposters see each other by default).',
      'Private Action Turns: the device is passed to each living player. Behind a pass shield, press and hold to start your secret turn. Nobody else should watch!',
      'Crewmates: complete quick mini-game tasks to fill the shared Crew Task Bar. If a Sabotage crisis is active, you can spend your whole turn fixing it instead. Once per game you can also press Emergency Meeting.',
      'Imposters: on your turn choose ONE action — Fake Task (play a mini-game that gives no crew progress), Eliminate (secretly eliminate 1 Crewmate, max 1 kill per Action Phase across all Imposters), or Sabotage (Reactor Meltdown, Lights Out, or Comms Scramble).',
      'Sabotages: Reactor Meltdown starts a countdown — a Crewmate must spend a turn fixing it before time runs out or Imposters win! Lights Out hides vote tallies until voting ends and halves discussion time. Comms Scramble hides the Task Bar percentage. Lights Out & Comms Scramble wear off after the next vote.',
      'Report & Meeting: after all living players act (or an Emergency Meeting is called), bodies from this phase are reported. Eliminated players become Ghosts (they can talk and watch, but cannot vote or act).',
      'Discussion & Voting: discuss with a timer, then vote. Dead players cannot vote. Skip is allowed. Ejected players’ roles are only revealed if “Confirm Ejects” is ON. Individual votes can be revealed after voting (tap, auto-show, or keep secret via “Who Voted for Whom” in Setup) without revealing roles.',
      'Win checks happen immediately after every action, task, and ejection.',
    ],
    exampleRound: {
      title: 'Example: Reactor Crisis at 4 players',
      text: 'On the first private turn, Imposter Leo secretly sabotages Reactor Meltdown (60s countdown starts!) instead of killing. On her turn, Crewmate Maya chooses “Fix Sabotage” to save the ship — losing her task progress for that turn. Later, Leo eliminates Priya and parity is close. Everyone gathers at the Ship Status screen to debate!',
    },
    winConditions: [
      'Crewmates win when ALL Imposters are ejected OR the Crew Task Bar reaches 100%.',
      'Imposters win when living Imposters equal or outnumber living Crewmates (parity) OR a Reactor Meltdown countdown hits zero before being fixed.',
    ],
    scoringTable: [
      { outcome: 'Crewmates win', points: '+2 pts to every Crewmate (including Ghosts)' },
      { outcome: 'Task helper bonus', points: '+1 extra pt to Crewmates who completed 2+ mini-game tasks' },
      { outcome: 'Imposters win', points: '+3 pts to each Imposter' },
      { outcome: 'Sabotage efficiency bonus', points: '+1 extra pt to Imposters if Crew Task Bar was below 50%' },
    ],
    tips: [
      'Everyone in the room must look away during private turns — pass the phone face-down between turns.',
      'Watch the Task Bar: if it barely moves after an Action Phase, someone on that turn was faking tasks!',
    ],
  },
};

export const MODE_LIST: ModeContent[] = [
  MODES_CONTENT['secret-word'],
  MODES_CONTENT.undercover,
  MODES_CONTENT['space-sabotage'],
];
