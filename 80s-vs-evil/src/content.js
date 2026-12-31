// Modular content definitions for The 80s vs Evil.
// Heroes, Allies, Enemies, Locations, Traps, Stories, Bosses, and Showdowns are
// decoupled by ID so future adventures can be added and mixed-and-matched cleanly.

export const ENEMIES = {
  shadow_agent: {
    id: 'shadow_agent',
    name: 'Shadow Agent',
    trg: 5,
    dmg: 1,
    def: 5,
    life: 2,
    rewardChoice: [3, 4],
    desc: 'Triggers on Evil 5+. Deals 1 damage. Defeat with two 5+ adjacent marks for a free 3 or 4.',
  },
  furkill: {
    id: 'furkill',
    name: 'Furkill',
    trg: 5,
    dmg: 1,
    def: 4,
    life: 1,
    rewardChoice: [1, 2],
    desc: 'Triggers on Evil 5+. Deals 1 damage. Defeat with one 4+ adjacent mark for a free 1 or 2.',
  },
};

export const ALLIES = {
  jock: {
    id: 'jock',
    name: 'The Jock',
    quote: '"Here, let me draw up a game plan. Guys? Hey! Where\'d everybody go?"',
    abilityName: 'Game Plan',
    abilityText: 'When you spend Focus, you may increase a Good Die by 1.',
  },
  reporter: {
    id: 'reporter',
    name: 'The Reporter',
    quote: '"I\'m coming at you live from the town of Hellenburg, and it\'s raining cats, dogs and... demons?"',
    abilityName: 'Breaking Scoop',
    abilityText: 'At the start of the Final Showdown, you may gain one unclaimed Story reward.',
  },
  popular_girl: {
    id: 'popular_girl',
    name: 'The Popular Girl',
    quote: '"Of course I believe in magic. I mean, I put this outfit together in like 15 mins, so yeah, duh."',
    abilityName: 'Mixtape Magic',
    abilityText: 'You may spend a Song as if it were Health (ignore 1 damage) or Focus.',
  },
};

export const HEROES = {
  weird_guy: {
    id: 'weird_guy',
    name: 'The Weird Guy',
    tagline: '"I\'m tellin\' you — it\'s Elvis. He\'s behind this whole thing!"',
    abilityId: 'connect_the_dots',
    abilityName: 'Connect the Dots',
    abilityText: 'When you complete a Trap, gain a free 2 and 3 to mark immediately.',
    // First entry is starting resources; remaining entries are unlockable upgrade groups.
    tracks: {
      health: [6, 2, 2, 2, 2],
      stamina: [2, 2, 2, 2, 2, 2],
      focus: [2, 2, 2, 2, 2, 2],
      song: [1, 1, 1, 1, 1],
    },
  },
};

export const TRAPS = {
  crossbow: {
    id: 'crossbow',
    name: 'Crossbow',
    cost: [1, 1, 2],
    uses: 2,
    text: 'Increase a die by 2 when marking it adjacent to an enemy (max 6).',
  },
  smoke_bomb: {
    id: 'smoke_bomb',
    name: 'Smoke Bomb',
    cost: [2, 2, 3],
    uses: 3,
    text: 'Ignore 1 damage.',
  },
  bear_trap: {
    id: 'bear_trap',
    name: 'Bear Trap',
    cost: [3, 3, 4],
    uses: 3,
    text: 'When you roll doubles on Good Dice, you may immediately mark a 5.',
  },
  final_countdown: {
    id: 'final_countdown',
    name: 'Final Countdown',
    cost: [4, 4, 5, 6],
    uses: 1,
    text: 'Take an extra turn. Do not cross out Time and do not trigger evil effects.',
  },
};

export const STORIES = {
  grounded: {
    id: 'grounded',
    name: "You're Grounded!",
    rolls: [1, 2],
    penaltyText: 'Your parents have had it. You may not collect Songs.',
    clearText: 'Collect a Stamina icon.',
    rewardName: 'Allowance earned',
    rewardText: 'Circle any two Trap numbers.',
    rewardType: 'trap_circles',
    rewardCount: 2,
  },
  once_bitten: {
    id: 'once_bitten',
    name: 'Once Bitten',
    rolls: [3, 4],
    penaltyText: 'At the start of the Final Showdown, cross out a rescued Ally, if any.',
    clearText: 'Collect 2 Focus icons.',
    clearTarget: 2,
    rewardName: 'Cure the curse',
    rewardText: 'Gain a free 2, 4, and 6 to mark immediately.',
    rewardType: 'free_dice',
    rewardDice: [2, 4, 6],
  },
  clean_your_room: {
    id: 'clean_your_room',
    name: 'Clean Your Room!',
    rolls: [5, 6],
    penaltyText: 'You must mark your rolled dice in order of value (lowest to highest).',
    clearText: 'Defeat an enemy.',
    rewardName: 'Found my Walkman!',
    rewardText: 'Gain 1 Song.',
    rewardType: 'gain_song',
    rewardCount: 1,
  },
};

export const BOSSES = {
  wolfman: {
    id: 'wolfman',
    name: 'Wolfman',
    tagline: 'Everyone has nards, even...',
    trg: 5,
    dmg: 1,
    def: 5,
    life: 8,
    deadly: true,
    silverShavingsBase: 6,
    abilities: [
      {
        name: 'Deadly',
        text: 'This enemy attacks for each Evil Die of 5+.',
      },
      {
        name: 'Silver Shavings',
        text: 'Defeat this enemy by marking 6 unique numbers adjacent to it. Each collected Plot Icon reduces this requirement by 1.',
      },
    ],
  },
};

// Grid legend:
// ' ' = wall / outside grid
// '.' = empty markable space
// 'D' = Door
// 'A' = Ally portrait
// 'H' = Health upgrade (+)
// 'S' = Stamina upgrade (lightning)
// 'F' = Focus upgrade (star)
// 'M' = Song upgrade (music note)
// 'P' = Plot icon
// '1' = Enemy type A (location.enemies[0])
// '2' = Enemy type B (location.enemies[1])
// 'B' = Boss space (2x2 footprint in Final Showdown)

export const LOCATIONS = {
  quickstop: {
    id: 'quickstop',
    name: 'Quickstop',
    subtitle: 'Late-night convenience store',
    time: 3,
    allyId: 'jock',
    enemies: ['shadow_agent'],
    grid: [
      '.D. ',
      'H.. ',
      '...1',
      'S...',
      '..1.',
      'A..M',
    ],
  },
  kxtv: {
    id: 'kxtv',
    name: 'KXTV',
    subtitle: 'Channel 8 broadcast studio',
    time: 3,
    allyId: 'reporter',
    enemies: ['shadow_agent'],
    grid: [
      '.D.S ',
      '1... ',
      'H.1. ',
      '....1',
      ' M...',
      '  .A ',
    ],
  },
  records_reels: {
    id: 'records_reels',
    name: 'Records + Reels',
    subtitle: 'Vinyl & VHS rental shop',
    time: 3,
    allyId: 'popular_girl',
    enemies: ['furkill'],
    grid: [
      'D..S ',
      'S...H',
      '..F..',
      '1.1.M',
      ' ... ',
      ' 1.A ',
    ],
  },
};

export const SHOWDOWNS = {
  secret_lab: {
    id: 'secret_lab',
    name: 'Secret Lab',
    subtitle: 'The Dessert Factory was a great cover until employees started disappearing!',
    time: 7,
    cardSplitCol: 8,
    enemies: ['furkill', 'shadow_agent'],
    grid: [
      '.S.P.F. .2......',
      '....... ....BB..',
      '1.1...M P...BB..',
      '..  .....H......',
      'D.  2..P.....F..',
    ],
  },
};

export const ADVENTURES = {
  weird_guy_wolfman: {
    id: 'weird_guy_wolfman',
    name: 'The Weird Guy vs Wolfman',
    description: 'Explore Quickstop, KXTV, and Records + Reels before confronting Wolfman in the Secret Lab.',
    heroId: 'weird_guy',
    locationIds: ['quickstop', 'kxtv', 'records_reels'],
    trapIds: ['crossbow', 'smoke_bomb', 'bear_trap', 'final_countdown'],
    storyIds: ['grounded', 'once_bitten', 'clean_your_room'],
    bossId: 'wolfman',
    showdownId: 'secret_lab',
  },
};
