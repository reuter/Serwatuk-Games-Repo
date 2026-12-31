// Modular content definitions for The 80s vs Evil.
// Heroes, Allies, Enemies, Locations, Traps, Stories, Bosses, and Showdowns are
// decoupled by ID so adventures can be played as designed or mixed-and-matched.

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
  alien_drone: {
    id: 'alien_drone',
    name: 'Alien Drone',
    trg: 4,
    dmg: 1,
    def: 3,
    life: 1,
    rewardChoice: [1, 2],
    desc: 'Triggers on Evil 4+. Deals 1 damage. Defeat with one 3+ adjacent mark for a free 1 or 2.',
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
  arcade_kid: {
    id: 'arcade_kid',
    name: 'The Arcade Kid',
    quote: '"Come on guys, it\'s just like Cosmic Invaders. Well, I mean, except we don\'t get any bonus lives if we screw this up."',
    abilityName: 'Power-Up',
    abilityText: 'The first time you defeat an enemy at each location, gain an upgrade (Stamina, Focus, or Health).',
  },
  monster_kid: {
    id: 'monster_kid',
    name: 'The Monster Kid',
    quote: '"I\'ve got the garlic, lock of hair and the amulet. Who\'s got the Snickers?"',
    abilityName: 'Double Take',
    abilityText: 'Once per turn you may discard an unused Good Die and use an Evil Die twice instead.',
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
    tracks: {
      health: [6, 2, 2, 2, 2],
      stamina: [2, 2, 2, 2, 2, 2],
      focus: [2, 2, 2, 2, 2, 2],
      song: [1, 1, 1, 1, 1],
    },
  },
  rocker: {
    id: 'rocker',
    name: 'The Rocker',
    tagline: '"Nothin\' a little bass and drums can\'t fix."',
    abilityId: 'turn_it_up',
    abilityName: 'Turn It Up',
    abilityText: 'When you use a Song, you may roll two used dice instead of one.',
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
  silver_bullet: {
    id: 'silver_bullet',
    name: 'Silver Bullet',
    cost: [1, 1, 2],
    uses: 2,
    text: 'When you mark a space next to an enemy, you may mark a number one lower next to it.',
  },
  oil_slick: {
    id: 'oil_slick',
    name: 'Oil Slick',
    cost: [2, 2, 3],
    uses: 2,
    text: 'Reduce all Evil Dice by 1 (usable before enemies activate or while marking).',
  },
  steel_cage: {
    id: 'steel_cage',
    name: 'Steel Cage',
    cost: [3, 3, 4],
    uses: 3,
    text: 'Gain double the reward from a defeated non-boss enemy.',
  },
  pump_up_the_jam: {
    id: 'pump_up_the_jam',
    name: 'Pump Up The Jam',
    cost: [4, 4, 5, 6],
    uses: 1,
    text: 'Increase all unused Good Dice by 2 (max 6).',
  },
};

export const TRAP_SETS = {
  weird_guy_traps: {
    id: 'weird_guy_traps',
    name: 'Weird Guy Traps',
    desc: 'Crossbow · Smoke Bomb · Bear Trap · Final Countdown',
    trapIds: ['crossbow', 'smoke_bomb', 'bear_trap', 'final_countdown'],
  },
  rocker_traps: {
    id: 'rocker_traps',
    name: 'Rocker Traps',
    desc: 'Silver Bullet · Oil Slick · Steel Cage · Pump Up The Jam',
    trapIds: ['silver_bullet', 'oil_slick', 'steel_cage', 'pump_up_the_jam'],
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
  imagining_things: {
    id: 'imagining_things',
    name: 'Imagining Things',
    rolls: [3, 4],
    penaltyText: 'Each turn, discard one Good Die, unused, if it is a 1, 2 or 3.',
    clearText: 'Rescue an Ally or collect a Plot Icon.',
    rewardName: '"Sorry we doubted you."',
    rewardText: 'Gain a free 1, 2, and 3 to mark immediately.',
    rewardType: 'free_dice',
    rewardDice: [1, 2, 3],
  },
  homework_first: {
    id: 'homework_first',
    name: 'Homework First!',
    rolls: [5, 6],
    penaltyText: 'You may not spend dice on Traps.',
    clearText: 'Mark a sequence of 3 or more unique numbers.',
    rewardName: 'Research',
    rewardText: 'Gain a free 2 and 4 to mark immediately.',
    rewardType: 'free_dice',
    rewardDice: [2, 4],
  },
};

export const STORY_SETS = {
  weird_guy_stories: {
    id: 'weird_guy_stories',
    name: 'Weird Guy Stories',
    desc: "You're Grounded! · Once Bitten · Clean Your Room!",
    storyIds: ['grounded', 'once_bitten', 'clean_your_room'],
  },
  rocker_stories: {
    id: 'rocker_stories',
    name: 'Rocker Stories',
    desc: "You're Grounded! · Imagining Things · Homework First!",
    storyIds: ['grounded', 'imagining_things', 'homework_first'],
  },
};

export const BOSSES = {
  wolfman: {
    id: 'wolfman',
    name: 'Wolfman',
    tagline: 'Everyone has nards, even...',
    showdownId: 'secret_lab',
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
  alien_invader: {
    id: 'alien_invader',
    name: 'Alien Invader',
    tagline: 'Get your tin foil hats ready for the...',
    showdownId: 'secret_lab_alien',
    trg: 4,
    dmg: 1,
    def: 5,
    life: 7,
    abduct: true,
    feedback: true,
    abilities: [
      {
        name: 'Abduct',
        text: 'When Evil Dice result in doubles, cross out a rescued Ally (you keep their 10 victory points).',
      },
      {
        name: 'Feedback',
        text: 'Once per turn, when you spend a Song, you may cross out a collected Plot Icon to deal 1 damage to this enemy.',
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
    packLabel: 'Weird Guy',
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
    packLabel: 'Weird Guy',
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
    packLabel: 'Weird Guy',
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
  quickstop_rocker: {
    id: 'quickstop_rocker',
    name: 'Quickstop',
    packLabel: 'Rocker',
    subtitle: 'Late-night convenience store (Alien Drones)',
    time: 3,
    allyId: 'popular_girl',
    enemies: ['alien_drone'],
    grid: [
      '.D. ',
      '... ',
      '1..1',
      '1.S.',
      '....',
      'AH.M',
    ],
  },
  biker_bar: {
    id: 'biker_bar',
    name: 'Biker Bar',
    packLabel: 'Rocker',
    subtitle: 'Neon roadhouse & arcade corner',
    time: 3,
    allyId: 'arcade_kid',
    enemies: ['shadow_agent'],
    grid: [
      ' .D  ',
      ' ....',
      ' 1.1H',
      ' ....',
      '..F.S',
      'A... ',
    ],
  },
  records_reels_rocker: {
    id: 'records_reels_rocker',
    name: 'Records + Reels',
    packLabel: 'Rocker',
    subtitle: 'Vinyl & VHS shop (Drones & Agents)',
    time: 3,
    allyId: 'monster_kid',
    enemies: ['alien_drone', 'shadow_agent'],
    grid: [
      'D..1 ',
      '....M',
      '.SF..',
      '..1.2',
      ' M.. ',
      ' ..A ',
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
  secret_lab_alien: {
    id: 'secret_lab_alien',
    name: 'Secret Lab',
    subtitle: 'The Dessert Factory was a great cover until employees started disappearing!',
    time: 7,
    cardSplitCol: 8,
    enemies: ['alien_drone', 'shadow_agent'],
    grid: [
      '....... .M...2..',
      '.P.1... ...PBB..',
      '.....2P .H1.BB..',
      '..  ............',
      'D.  S......F....',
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
    trapSetId: 'weird_guy_traps',
    trapIds: ['crossbow', 'smoke_bomb', 'bear_trap', 'final_countdown'],
    storySetId: 'weird_guy_stories',
    storyIds: ['grounded', 'once_bitten', 'clean_your_room'],
    bossId: 'wolfman',
    showdownId: 'secret_lab',
  },
  rocker_alien_invader: {
    id: 'rocker_alien_invader',
    name: 'The Rocker vs Alien Invader',
    description: 'Tear through Quickstop, Biker Bar, and Records + Reels, then bring Feedback to Alien Invader in the Secret Lab.',
    heroId: 'rocker',
    locationIds: ['quickstop_rocker', 'biker_bar', 'records_reels_rocker'],
    trapSetId: 'rocker_traps',
    trapIds: ['silver_bullet', 'oil_slick', 'steel_cage', 'pump_up_the_jam'],
    storySetId: 'rocker_stories',
    storyIds: ['grounded', 'imagining_things', 'homework_first'],
    bossId: 'alien_invader',
    showdownId: 'secret_lab_alien',
  },
};
