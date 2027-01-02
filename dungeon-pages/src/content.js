// Modular content definitions for Dungeon Pages (v1.03 Core Set + Year-Long Adventure).
// Heroes and Regions are decoupled by ID so any Hero can pair with any Region,
// and modular Year-Long batches plug cleanly into the shared registries.

import { YLA_1_HEROES, YLA_1_REGIONS } from './content-yla-1.js';
import { YLA_2_HEROES, YLA_2_REGIONS } from './content-yla-2.js';
import { YLA_3_HEROES, YLA_3_REGIONS } from './content-yla-3.js';

export const RANGE_META = {
  orthogonal: {
    id: 'orthogonal',
    name: 'Orthogonal',
    symbol: '+',
    desc: 'Measures range straight (up/down/left/right) and can change directions.',
  },
  diagonal: {
    id: 'diagonal',
    name: 'Diagonal',
    symbol: '×',
    desc: 'Measures range diagonally and can change directions.',
  },
  orthogonal_or_diagonal: {
    id: 'orthogonal_or_diagonal',
    name: 'Orthogonal or Diagonal',
    symbol: '+×',
    desc: 'Measures range either orthogonally or diagonally (can change directions within that movement type).',
  },
  straight_line: {
    id: 'straight_line',
    name: 'Straight Line',
    symbol: '↕↔',
    desc: 'Measures range only in straight orthogonal lines and cannot change directions.',
  },
  diagonal_line: {
    id: 'diagonal_line',
    name: 'Diagonal Line',
    symbol: '⤢',
    desc: 'Measures range only in straight diagonal lines and cannot change directions.',
  },
};

export const ITEMS_META = {
  coin: {
    id: 'coin',
    name: 'Gold Coin',
    short: 'Coin',
    desc: 'Modify any die value by +1 or -1 (between 1 and 6). Usable before Monster Attacks or during Explore, but not to avoid Wandering Monsters.',
  },
  key: {
    id: 'key',
    name: 'Key',
    short: 'Key',
    desc: 'During Explore, cross out to mark a Locked Door within range as if it were an empty space.',
  },
  health_potion: {
    id: 'health_potion',
    name: 'Health Potion',
    short: 'Health Pot',
    desc: 'Cross out to unlock the next Health group on your Hero sheet (row by row, left to right).',
  },
  poison_potion: {
    id: 'poison_potion',
    name: 'Poison Potion',
    short: 'Poison Pot',
    desc: 'During Explore, cross out to mark a 4 in an orthogonally adjacent empty or Trap space (no die spent).',
  },
  teleport_potion: {
    id: 'teleport_potion',
    name: 'Teleport Potion',
    short: 'Teleport Pot',
    desc: 'During Explore, cross out to mark any Wall or Locked Door within range as if it were an empty space.',
  },
  intellect_potion: {
    id: 'intellect_potion',
    name: 'Intellect Potion',
    short: 'Intellect Pot',
    desc: 'Gain 2 XP immediately (may unlock XP bonuses right away; weapons and relics are still claimed after a sequential dungeon path).',
  },
  speed_potion: {
    id: 'speed_potion',
    name: 'Speed Potion',
    short: 'Speed Pot',
    desc: 'During Explore, cross out to mark a 1, 2, or 3 in any open space in the current dungeon (no die spent).',
  },
  strength_potion: {
    id: 'strength_potion',
    name: 'Strength Potion',
    short: 'Strength Pot',
    desc: 'Cross out to gain Break 5+ (mark walls within range with 5 or 6) for the rest of the current dungeon.',
  },
};

export const HEROES = {
  zafinn: {
    id: 'zafinn',
    name: 'Zafinn',
    title: 'Wandering Wizard',
    defaultRegion: 'highmount',
    accent: '#2a5a8a',
    flavor: 'Zafinn always dreamed of adventure. After showing a talent for the mystical arts, the elders took the eager student under their wing. Though he trained in both sword and bow, he also learned that there\'s more to knighthood than a sharp blade.',
    healthGroups: [9, 3, 2, 2, 3, 2, 2],
    ability: {
      id: 'beam_of_energy',
      name: 'Beam of Energy',
      desc: 'Sacrifice a Good Die. Choose a die result of 3 or less and double it.',
    },
    xpBonuses: [
      { xp: 8, type: 'good_die', label: '+1 Good Die' },
      { xp: 13, type: 'item', item: 'health_potion', count: 1, label: 'Health Potion' },
      { xp: 20, type: 'good_die', label: '+1 Good Die' },
      { xp: 23, type: 'range_plus', amount: 1, label: '+1 Range' },
      { xp: 27, type: 'reroll_all', label: 'Reroll All (1/turn)' },
    ],
    weapons: [
      { id: 'oak_staff', name: 'Oak Staff', xp: 0, range: 1, dir: 'orthogonal', starter: true, effect: null },
      { id: 'lightning_bolt', name: 'Lightning Bolt', xp: 6, range: 2, dir: 'straight_line', effect: null },
      { id: 'elder_fire', name: 'Elder Fire', xp: 16, range: 3, dir: 'straight_line', effect: { type: 'reroll_x', values: [1], label: 'Reroll a 1 (1/turn)' } },
      { id: 'staff_of_power', name: 'Staff of Power', xp: 28, range: 2, dir: 'orthogonal', effect: { type: 'magic', amount: 2, label: 'Magic +2 on Good Die (1/turn)' } },
    ],
    relics: [
      { id: 'ring_of_good_fortune', name: 'Ring of Good Fortune', xp: 9, charges: 2, desc: 'You may reroll one Good Die.' },
      { id: 'enchanted_chainmail', name: 'Enchanted Chainmail', xp: 20, charges: 3, desc: 'Ignore 1 damage (Once per turn).' },
      { id: 'wand_of_repeat', name: 'Wand of Repeat', xp: 22, charges: 2, desc: 'Choose a die. Mark that result twice (Once per turn).' },
      { id: 'saras_amulet', name: 'Sara\'s Amulet', xp: 25, charges: 1, desc: 'Discard all Evil Dice after resolving Wandering Monsters.' },
    ],
  },

  gloria: {
    id: 'gloria',
    name: 'Gloria',
    title: 'Avenging Warrior',
    defaultRegion: 'hellenburg',
    accent: '#8f2930',
    flavor: 'Gloria may have started her life as a farmer, but when her husband was slain by monsters, she decided that becoming a knight was her mission. Now she wields a different tool, one that reaps justice. Crumbs, ever the loyal raven, was happy to follow.',
    healthGroups: [10, 4, 3, 2, 2, 2, 2],
    ability: {
      id: 'blade_and_claw',
      name: 'Blade and Claw',
      desc: 'Sacrifice a Good Die: Increase a die by 1 and/or decrease a die by 1.',
    },
    xpBonuses: [
      { xp: 8, type: 'good_die', label: '+1 Good Die' },
      { xp: 13, type: 'item', item: 'health_potion', count: 1, label: 'Health Potion' },
      { xp: 20, type: 'good_die', label: '+1 Good Die' },
      { xp: 23, type: 'item', item: 'health_potion', count: 1, label: 'Health Potion' },
      { xp: 27, type: 'tactics', label: 'Tactics (-1 Monster DEF)' },
    ],
    weapons: [
      { id: 'sickle', name: 'Sickle', xp: 0, range: 1, dir: 'orthogonal', starter: true, effect: null },
      { id: 'scythe', name: 'Scythe', xp: 7, range: 1, dir: 'orthogonal_or_diagonal', effect: null },
      { id: 'heavy_crossbow', name: 'Heavy Crossbow', xp: 15, range: 3, dir: 'straight_line', effect: null },
      { id: 'heirloom_sword', name: 'Heirloom Sword', xp: 28, range: 2, dir: 'orthogonal', effect: { type: 'magic', amount: 2, label: 'Magic +2 on Good Die (1/turn)' } },
    ],
    relics: [
      { id: 'elder_salve', name: 'Elder Salve', xp: 10, charges: 2, desc: 'Choose one: Gain a Health Potion or decrease an Evil Die by 1.' },
      { id: 'wind_up_golem', name: 'Wind-up Golem', xp: 14, charges: 2, desc: 'Reroll an activated Good Die. You may use it again this turn.' },
      { id: 'iron_crest', name: 'Iron Crest', xp: 18, charges: 3, desc: 'When you damage an enemy, you may reroll an unused die.' },
      { id: 'heirloom_platemail', name: 'Heirloom Platemail', xp: 22, charges: 2, desc: 'Ignore 2 damage (Once per turn).' },
    ],
  },

  sygrid: {
    id: 'sygrid',
    name: 'Sygrid',
    title: 'Northern Hunter',
    defaultRegion: 'cliffdrop',
    accent: '#2c6b63',
    flavor: 'Sygrid was sent by the mountain folk to find a weapon powerful enough to defeat the evil rising in the northern lands. If that means adapting to these strangers\' customs, so be it. She will do what it takes.',
    healthGroups: [9, 3, 3, 2, 3, 5],
    ability: {
      id: 'channeled_rage',
      name: 'Channeled Rage',
      desc: 'Sacrifice a Good Die to increase a die by up to 2.',
    },
    xpBonuses: [
      { xp: 8, type: 'good_die', label: '+1 Good Die' },
      { xp: 13, type: 'item', item: 'health_potion', count: 1, label: 'Health Potion' },
      { xp: 20, type: 'reroll_evil', label: '+1 Reroll Evil Die (1/turn)' },
      { xp: 23, type: 'good_die', label: '+1 Good Die' },
      { xp: 27, type: 'tactics', label: 'Tactics (-1 Monster DEF)' },
    ],
    weapons: [
      { id: 'bear_claw', name: 'Bear Claw', xp: 0, range: 1, dir: 'orthogonal', starter: true, effect: null },
      { id: 'knuckle_blades', name: 'Knuckle Blades', xp: 7, range: 1, dir: 'orthogonal_or_diagonal', effect: null },
      { id: 'war_hammer', name: 'War Hammer', xp: 15, range: 1, dir: 'orthogonal', effect: { type: 'break', minVal: 5, label: 'Break 5+ (mark wall)' } },
      { id: 'chained_axe', name: 'Chained Axe', xp: 27, range: 2, dir: 'diagonal', effect: { type: 'area', label: 'Area (2nd adjacent match, 1/turn)' } },
    ],
    relics: [
      { id: 'runed_shield', name: 'Runed Shield', xp: 12, charges: 2, desc: 'Ignore 1 damage, or 2 damage if you have a 6 in your pool.' },
      { id: 'bracers_of_strength', name: 'Bracers of Strength', xp: 24, charges: 2, desc: 'Increase a die by 2 (Once per turn).' },
      { id: 'steam_powered_boots', name: 'Steam-Powered Boots', xp: 26, charges: 2, desc: 'Mark a 1 adjacent to another marked space.' },
      { id: 'cursed_statue_any', name: 'Cursed Statue', xp: 28, charges: 2, desc: 'Mark any number in any one space. Take 2 damage.' },
    ],
  },

  amador: {
    id: 'amador',
    name: 'Amador',
    title: 'Light Cleric',
    defaultRegion: 'thorne',
    accent: '#9c6b17',
    flavor: 'The most promising of Elder Remeux\'s students, Amador carries himself with a confidence beyond his years. Resolute in the face of evil and determined to bring the Light to all corners of the land.',
    healthGroups: [9, 3, 3, 2, 3, 3, 2],
    ability: {
      id: 'beacon_of_light',
      name: 'Beacon of Light',
      desc: 'Sacrifice a Good Die to add its value to another die (max 6).',
    },
    xpBonuses: [
      { xp: 8, type: 'good_die', label: '+1 Good Die' },
      { xp: 13, type: 'item', item: 'health_potion', count: 1, label: 'Health Potion' },
      { xp: 20, type: 'reroll_evil', label: '+1 Reroll Evil Die (1/turn)' },
      { xp: 23, type: 'good_die', label: '+1 Good Die' },
      { xp: 27, type: 'reroll_good', label: '+1 Reroll Good Die (1/turn)' },
    ],
    weapons: [
      { id: 'iron_scepter', name: 'Iron Scepter', xp: 0, range: 1, dir: 'orthogonal', starter: true, effect: null },
      { id: 'wrist_sling', name: 'Wrist Sling', xp: 6, range: 2, dir: 'orthogonal', effect: null },
      { id: 'blessed_mace', name: 'Blessed Mace', xp: 14, range: 1, dir: 'straight_line', effect: { type: 'reroll_x', values: [1, 2], label: 'Reroll a 1 or 2 (1/turn)' } },
      { id: 'ancient_idol', name: 'Ancient Idol', xp: 26, range: 3, dir: 'straight_line', effect: { type: 'magic', amount: 1, label: 'Magic +1 on Good Die (1/turn)' } },
    ],
    relics: [
      { id: 'holy_ward', name: 'Holy Ward', xp: 12, charges: 3, desc: 'Decrease an Evil Die by 1.' },
      { id: 'enchanted_chainmail_amador', name: 'Enchanted Chainmail', xp: 15, charges: 2, baseId: 'enchanted_chainmail', desc: 'Ignore 1 damage (Once per turn).' },
      { id: 'ivory_crest', name: 'Ivory Crest', xp: 20, charges: 3, desc: 'When you take damage, sacrifice a Good Die to mark its value twice.' },
      { id: 'cursed_statue_adj', name: 'Cursed Statue', xp: 28, charges: 2, desc: 'Mark any number in any one adjacent space. Take 2 damage.' },
    ],
  },

  mira: {
    id: 'mira',
    name: 'Mira',
    title: 'Haunted Ranger',
    defaultRegion: 'reachport',
    accent: '#2e6b3e',
    flavor: 'Mira is only ever truly at home in the halls of oak and shelter of leaves—yet the ever advancing forces of darkness have driven her to hunt the source of evil. Her sharp eye and quick hand serve her well as long as it\'s not her hand that quivers.',
    healthGroups: [10, 2, 2, 2, 2, 2, 2, 2, 2],
    ability: {
      id: 'trick_shot',
      name: 'Trick Shot',
      desc: 'Sacrifice a Good Die, then gain +2 Range this turn and you may count range through monsters.',
    },
    xpBonuses: [
      { xp: 8, type: 'item', item: 'health_potion', count: 1, label: 'Health Potion' },
      { xp: 13, type: 'good_die', label: '+1 Good Die' },
      { xp: 20, type: 'reroll_good', label: '+1 Reroll Good Die (1/turn)' },
      { xp: 23, type: 'good_die', label: '+1 Good Die' },
      { xp: 27, type: 'range_plus', amount: 1, label: '+1 Range' },
    ],
    weapons: [
      { id: 'dagger_mira', name: 'Dagger', xp: 0, range: 1, dir: 'orthogonal', starter: true, effect: null },
      { id: 'short_bow', name: 'Short Bow', xp: 6, range: 2, dir: 'straight_line', isBow: true, effect: null },
      { id: 'greatsword', name: 'Greatsword', xp: 18, range: 2, dir: 'orthogonal_or_diagonal', effect: null },
      { id: 'fogblast', name: 'Fogblast', xp: 27, range: 2, dir: 'orthogonal_or_diagonal', effect: { type: 'area', label: 'Area (2nd adjacent match, 1/turn)' } },
    ],
    relics: [
      { id: 'elder_salve_mira', name: 'Elder Salve', xp: 8, charges: 2, baseId: 'elder_salve', desc: 'Choose one: Gain a Health Potion or reduce an Evil Die by 1.' },
      { id: 'crystal_arrows', name: 'Crystal Arrows', xp: 15, charges: 2, desc: 'When using a Bow: Gain Magic +2 on a Good Die if marked next to a monster.' },
      { id: 'jade_crest', name: 'Jade Crest', xp: 26, charges: 2, desc: 'Upon defeating a Monster, add a used Good Die back to your dice pool.' },
      { id: 'shadow_cloak_mira', name: 'Shadow Cloak', xp: 32, charges: 2, baseId: 'shadow_cloak', desc: 'This turn, ignore all wounds if Good Dice total is higher than Evil Dice total.' },
    ],
  },

  flynn: {
    id: 'flynn',
    name: 'Flynn',
    title: 'White Glove Knight',
    defaultRegion: 'iron_peaks',
    accent: '#634385',
    flavor: 'After a few run-ins with the city guard, Flynn\'s made a name for himself as the templar\'s newest \'White Glove\' recruit. These knights in training specialize in retrieving important relics from thieves and their corrupt sponsors.',
    healthGroups: [9, 1, 2, 4, 6, 2],
    ability: {
      id: 'finesse',
      name: 'Finesse',
      desc: 'Once per turn you may flip one Good Die to its opposite side (1↔6, 2↔5, 3↔4).',
    },
    xpBonuses: [
      { xp: 8, type: 'item', item: 'key', count: 1, label: 'Key' },
      { xp: 13, type: 'good_die', label: '+1 Good Die' },
      { xp: 20, type: 'item', item: 'coin', count: 2, label: '2 Coins' },
      { xp: 23, type: 'good_die', label: '+1 Good Die' },
      { xp: 27, type: 'item', item: 'health_potion', count: 2, label: '2 Health Potions' },
    ],
    weapons: [
      { id: 'dagger_flynn', name: 'Dagger', xp: 0, range: 1, dir: 'orthogonal', starter: true, effect: null },
      { id: 'raven_star', name: 'Raven Star', xp: 6, range: 2, dir: 'straight_line', effect: null },
      { id: 'lucky_pick', name: 'Lucky Pick', xp: 15, range: 1, dir: 'orthogonal', effect: { type: 'break', minVal: 5, label: 'Break 5+ (mark wall)' } },
      { id: 'freeze_darts', name: 'Freeze Darts', xp: 22, range: 2, dir: 'orthogonal_or_diagonal', effect: { type: 'missile', label: 'Missile (mark a 1 anywhere, 1/turn)' } },
    ],
    relics: [
      { id: 'ring_of_good_fortune_flynn', name: 'Ring of Good Fortune', xp: 9, charges: 2, baseId: 'ring_of_good_fortune', desc: 'You may reroll one Good Die.' },
      { id: 'scarlet_crest', name: 'Scarlet Crest', xp: 18, charges: 2, desc: 'Upon gaining coin(s), add a used Good Die back to your dice pool.' },
      { id: 'steam_powered_boots_flynn', name: 'Steam-Powered Boots', xp: 26, charges: 2, baseId: 'steam_powered_boots', desc: 'Mark a 1 adjacent to another marked space.' },
      { id: 'shadow_cloak_flynn', name: 'Shadow Cloak', xp: 30, charges: 2, baseId: 'shadow_cloak', desc: 'This turn, ignore all damage if Good Dice total is higher than Evil Dice total.' },
    ],
  },
  ...YLA_1_HEROES,
  ...YLA_2_HEROES,
  ...YLA_3_HEROES,
};

for (const h of Object.values(HEROES)) {
  if (!h.pack) h.pack = 'core';
  if (!h.character) h.character = h.name;
}

export const HERO_LIST = Object.keys(HEROES);

// Grid cell token syntax (space-separated tokens per row):
//   .   empty white space
//   _   void (no space exists here)
//   #   wall
//   L   locked door
//   D   entry door
//   T   treasure chest (exit)
//   X   region's trap
//   c1  1 gold coin
//   c2  2 gold coins
//   k   key
//   hp  health potion
//   pp  poison potion
//   tp  teleport potion
//   m1  region monster 1
//   m2  region monster 2
//   B   region boss (1x1; or 2x2 if 4 contiguous B cells form a 2x2 block)
//   CH  chasm (Cliffdrop Boss)
//   LV  lever (Cliffdrop Boss)
//   ST  stairs (Thorne Boss)
//   TN  underwater tunnel (Reachport Boss)
//   PL  pressure plate (Iron Peaks Boss)
//   RC  rock chute (Iron Peaks Boss)

export const REGIONS = {
  highmount: {
    id: 'highmount',
    name: 'Highmount Village',
    subtitle: 'Known as the birthplace of Colyp Treepond.',
    defaultHero: 'zafinn',
    monsters: {
      m1: {
        id: 'guardian',
        slot: 'm1',
        name: 'Guardian',
        trigger: 5,
        dmg: 1,
        def: 3,
        hp: 2,
        xp: 1,
        ongoing: false,
        abilityText: '',
      },
      m2: {
        id: 'steadfast_orc',
        slot: 'm2',
        name: 'Steadfast Orc',
        trigger: 4,
        dmg: 1,
        def: 4,
        hp: 2,
        xp: 2,
        ongoing: true,
        abilityText: 'If there is only one Orc left in this dungeon, its Defense becomes 5+.',
      },
      boss: {
        id: 'berserk_dragon',
        slot: 'boss',
        name: 'Berserk Dragon',
        trigger: 4,
        dmg: 2,
        def: 6,
        hp: 5,
        xp: 5,
        isBoss: true,
        size: 2,
        ongoing: false,
        abilityText: 'Boss (2×2). Deals +1 damage when attacking if there is a marked space adjacent to this enemy.',
      },
    },
    trap: {
      id: 'cursed_fog',
      name: 'Cursed Fog',
      disarm: 6,
      desc: 'When marked without disarming (6), reroll all dice and begin a new turn with -2 Range (min 1) for that turn.',
    },
    bossRule: null,
    dungeons: [
      {
        id: 'the_cave',
        name: 'The Cave',
        evilDice: 1,
        isBoss: false,
        rows: [
          '# # # D . #',
          '. m1 . . . .',
          '. . # . c1 .',
          'hp . . . . #',
          'c1 . # . . #',
          '. . # T # #',
        ],
      },
      {
        id: 'the_crypt',
        name: 'The Crypt',
        evilDice: 2,
        isBoss: false,
        rows: [
          '. . # # m1 .',
          'D . X . . .',
          '. # # # c2 .',
          '. m1 . # . T',
          '. . . . . .',
          'c1 . . . L hp',
        ],
      },
      {
        id: 'red_eagle_inn',
        name: 'Red Eagle Inn',
        evilDice: 1,
        isBoss: false,
        rows: [
          '. D . # . T',
          '. . c1 # . .',
          '# . . X . #',
          '. . . # . .',
          '# c2 . k . .',
          '# # . m2 . tp',
        ],
      },
      {
        id: 'the_sewers',
        name: 'The Sewers',
        evilDice: 2,
        isBoss: false,
        rows: [
          'pp . . m2 hp .',
          '. . . . . .',
          '. m2 # k . c2',
          'D # # # . T',
          '. c2 # m2 . .',
          '. . X . . .',
        ],
      },
      {
        id: 'yormengods_domain',
        name: 'Yormengod\'s Domain',
        evilDice: 3,
        isBoss: true,
        rows: [
          '# . L . . X hp . . . # # . c2',
          'D . # m2 . . . . # . . . . .',
          '. . # # # . # # # . B B # .',
          'c1 . . X X . # . . . B B . .',
          '. . . # # . . . # . . . T .',
          '. m2 # # . X c2 # # hp . . # #',
        ],
      },
    ],
  },

  hellenburg: {
    id: 'hellenburg',
    name: 'Hellenburg',
    subtitle: 'Was it any surprise that this forsaken hamlet would be host to dark forces?',
    defaultHero: 'gloria',
    monsters: {
      m1: {
        id: 'gargoyle',
        slot: 'm1',
        name: 'Gargoyle',
        trigger: 5,
        dmg: 1,
        def: 4,
        hp: 1,
        xp: 1,
        ongoing: false,
        abilityText: '',
      },
      m2: {
        id: 'horror_shade',
        slot: 'm2',
        name: 'Horror Shade',
        trigger: 3,
        dmg: 0,
        def: 3,
        hp: 2,
        xp: 1,
        ongoing: false,
        abilityText: 'Deals 1 damage for each [3] you\'ve marked in this dungeon.',
      },
      boss: {
        id: 'thera',
        slot: 'boss',
        name: 'Thera, Fallen Knight',
        trigger: 4,
        dmg: 2,
        def: 6,
        hp: 4,
        xp: 5,
        isBoss: true,
        size: 1,
        ongoing: true,
        abilityText: 'Boss. All Horror Shades must be defeated before marking any space adjacent to Thera.',
      },
    },
    trap: {
      id: 'poison_dart',
      name: 'Poison Dart',
      disarm: 6,
      desc: 'Remove one unused die this turn or take 1 damage.',
    },
    bossRule: null,
    dungeons: [
      {
        id: 'undergrave',
        name: 'Undergrave',
        evilDice: 1,
        isBoss: false,
        rows: [
          'c2 . . m1 . D',
          '. m2 . . . .',
          '. . . . . #',
          'm1 . # . m2 #',
          '. . m2 . . .',
          'T . . . . hp',
        ],
      },
      {
        id: 'the_arena',
        name: 'The Arena',
        evilDice: 2,
        isBoss: false,
        rows: [
          '# # # # m1 #',
          '# . . . . #',
          'D . c1 k . .',
          '. . hp c2 . T',
          '# . . . . #',
          '# m2 . m2 . #',
        ],
      },
      {
        id: 'meeting_house',
        name: 'Meeting House',
        evilDice: 2,
        isBoss: false,
        rows: [
          '. . . . . .',
          'hp . c1 # # .',
          'm1 . # D . .',
          '# . c1 # # #',
          '# . . . . m1',
          '# T . . k #',
        ],
      },
      {
        id: 'forgotten_temple',
        name: 'Forgotten Temple',
        evilDice: 1,
        isBoss: false,
        rows: [
          'c1 . D . . c1',
          '. m1 . . m1 .',
          '. # # X . .',
          '. . X X . .',
          '. m1 . # m1 .',
          'c1 . . T . c1',
        ],
      },
      {
        id: 'citadel_of_the_deceiver',
        name: 'Citadel of the Deceiver',
        evilDice: 3,
        isBoss: true,
        rows: [
          '. D . L . . . . . . # # . .',
          '. . . # . . . # tp X # m2 . k',
          '# . # # . . B . # X . . . .',
          'm2 . . X X # L # # X # # c2 .',
          '. . # hp X m2 . c2 # . . . . #',
          'pp . . . . . . . L . . T . #',
        ],
      },
    ],
  },

  cliffdrop: {
    id: 'cliffdrop',
    name: 'Cliffdrop City',
    subtitle: 'The best shops in the Crescent, just don\'t look down!',
    defaultHero: 'sygrid',
    monsters: {
      m1: {
        id: 'orc',
        slot: 'm1',
        name: 'Orc',
        trigger: 5,
        dmg: 1,
        def: 4,
        hp: 2,
        xp: 1,
        ongoing: false,
        abilityText: '',
      },
      m2: {
        id: 'frozen_guardian',
        slot: 'm2',
        name: 'Frozen Guardian',
        trigger: 4,
        dmg: 1,
        def: 3,
        hp: 2,
        xp: 2,
        ongoing: false,
        abilityText: 'If one or more Frozen Guardians damaged you this turn, discard 1 unused Good Die this turn.',
      },
      boss: {
        id: 'hunting_spiders',
        slot: 'boss',
        name: 'Hunting Spiders',
        trigger: 4,
        dmg: 1,
        def: 5,
        hp: 2,
        xp: 3,
        isBoss: true,
        size: 1,
        ongoing: false,
        abilityText: 'Boss (×3). If this monster is triggered, decrease all Good Dice by 2 (min 1).',
      },
    },
    trap: {
      id: 'spike_pit',
      name: 'Spike Pit',
      disarm: 6,
      desc: 'When marked without disarming (6), reroll the most recently activated die (abilities/coins may modify this roll). If the result is 3 or more, take 2 damage. Discard that die.',
    },
    bossRule: {
      title: 'Chasm & Lever',
      desc: 'Chasm: Cannot mark on or count range across a Chasm unless bridged. Lever: Activate like an item (2 matching adjacent numbers) to bridge any Chasm, allowing it to be marked.',
    },
    dungeons: [
      {
        id: 'abandoned_tavern',
        name: 'Abandoned Tavern',
        evilDice: 1,
        isBoss: false,
        rows: [
          '# . c1 # . k',
          'D . . . . .',
          '# . # . . .',
          'm1 . # . . hp',
          '. . X . # #',
          '. . c2 . . T',
        ],
      },
      {
        id: 'alchemy_school',
        name: 'Alchemy School',
        evilDice: 2,
        isBoss: false,
        rows: [
          '# pp . m1 D #',
          '. . . L . #',
          '# c2 # # . m1',
          '. . . . . .',
          'tp . # # . hp',
          '# . T X . #',
        ],
      },
      {
        id: 'forest_hut',
        name: 'Forest Hut',
        evilDice: 2,
        isBoss: false,
        rows: [
          '# D # # # #',
          '# . . # m2 .',
          '. . . . . .',
          'hp X # # # .',
          'L . c2 T k .',
          'm2 . . . . .',
        ],
      },
      {
        id: 'haunted_cottage',
        name: 'Haunted Cottage',
        evilDice: 1,
        isBoss: false,
        rows: [
          'X . . . . T',
          '. hp # # c1 .',
          '. # m2 . . .',
          '. c1 . . . c1',
          '. # . . . #',
          'D . . . # #',
        ],
      },
      {
        id: 'everdark_castle',
        name: 'Everdark Castle',
        evilDice: 2,
        isBoss: true,
        rows: [
          'D . LV . . CH . . B T',
          '. . . . CH . CH . . .',
          'LV L CH . CH . CH CH . .',
          '. B . CH B . . . # #',
          '. . . CH . X . LV . .',
          'c2 . hp CH . LV . . . .',
        ],
      },
    ],
  },

  thorne: {
    id: 'thorne',
    name: 'Thorne Valley',
    subtitle: 'Can anyone break the grip of Gregor Thorne over the people of the Valley?',
    defaultHero: 'amador',
    monsters: {
      m1: {
        id: 'bats',
        slot: 'm1',
        name: 'Bats',
        trigger: 6,
        dmg: 1,
        def: 3,
        hp: 1,
        xp: 1,
        ongoing: false,
        abilityText: '',
      },
      m2: {
        id: 'frozen_guardian_thorne',
        slot: 'm2',
        baseId: 'frozen_guardian',
        name: 'Frozen Guardian',
        trigger: 4,
        dmg: 1,
        def: 3,
        hp: 2,
        xp: 2,
        ongoing: false,
        abilityText: 'If one or more Frozen Guardians damaged you this turn, discard 1 unused Good Die this turn.',
      },
      boss: {
        id: 'grim_vampire',
        slot: 'boss',
        name: 'Grim Vampire',
        trigger: 4,
        dmg: 1,
        def: 6,
        hp: 4,
        xp: 5,
        isBoss: true,
        size: 1,
        ongoing: true,
        abilityText: 'Boss. Roll 1 less Good Die for each mark in this monster\'s column or row (min 0 Good Dice).',
      },
    },
    trap: {
      id: 'spike_pit_thorne',
      baseId: 'spike_pit',
      name: 'Spike Pit',
      disarm: 6,
      desc: 'When marked without disarming (6), reroll the most recently activated die (abilities/coins may modify this roll). If the result is 3 or more, take 2 damage. Discard that die.',
    },
    bossRule: {
      title: 'Stairs',
      desc: 'After you mark a space adjacent to any Stairs, you may mark spaces adjacent to other Stairs in this dungeon. For pathfinding, all marked spaces adjacent to Stairs count as adjacent to each other.',
    },
    dungeons: [
      {
        id: 'blacksmith',
        name: 'Blacksmith',
        evilDice: 1,
        isBoss: false,
        rows: [
          '# . D . m1 #',
          '# m1 . . . k',
          'c1 . . . . .',
          '. . m1 T . c1',
          'hp . . . . m1',
          '# c1 . . . #',
        ],
      },
      {
        id: 'decaying_mill',
        name: 'Decaying Mill',
        evilDice: 2,
        isBoss: false,
        rows: [
          'pp . . . . .',
          'X # X m2 c2 T',
          '. m2 . . . .',
          'D . . . c1 .',
          '. # hp m2 # .',
          '. . . . . k',
        ],
      },
      {
        id: 'the_vault',
        name: 'The Vault',
        evilDice: 2,
        isBoss: false,
        rows: [
          '# m2 . k . c2',
          '. . . . . .',
          'D . m1 # . .',
          'c1 . . # . T',
          '. . . L . .',
          'm1 . m2 # hp .',
        ],
      },
      {
        id: 'the_keep',
        name: 'The Keep',
        evilDice: 1,
        isBoss: false,
        rows: [
          'D . . . . m2',
          '. . hp X # .',
          '. . # X . c2',
          '. c2 # X L #',
          '. # # . . T',
          'm2 . . . tp .',
        ],
      },
      {
        id: 'thorne_tower',
        name: 'Thorne Tower',
        evilDice: 3,
        isBoss: true,
        rows: [
          '. . . D _ . ST . hp . c2',
          'm1 . . . _ . . . . . .',
          'c1 . . . _ X # . # X T',
          '. . . c1 _ . . B . . .',
          'L L . m1 _ # # . # m2 .',
          'ST L . . X X . . . . .',
        ],
      },
    ],
  },

  reachport: {
    id: 'reachport',
    name: 'Reachport',
    subtitle: 'The island village bordering the undersea kingdom of Byss.',
    defaultHero: 'mira',
    monsters: {
      m1: {
        id: 'cultist',
        slot: 'm1',
        name: 'Cultist',
        trigger: 4,
        dmg: 1,
        def: 3,
        hp: 2,
        xp: 1,
        ongoing: false,
        abilityText: '',
      },
      m2: {
        id: 'corrupt_merfolk',
        slot: 'm2',
        name: 'Corrupt Merfolk',
        trigger: 3,
        dmg: 1,
        def: 4,
        hp: 2,
        xp: 2,
        ongoing: true,
        abilityText: 'Before determining if monsters attack, increase each Evil Die by 1 (max 6) for each living Merfolk.',
      },
      boss: {
        id: 'king_tritus',
        slot: 'boss',
        name: 'King Tritus',
        trigger: 6,
        dmg: 2,
        def: 5,
        hp: 4,
        xp: 5,
        isBoss: true,
        size: 1,
        ongoing: false,
        abilityText: 'Boss. If you take damage from this monster, you must spend a Good Die to mark an Underwater space or take 1 extra damage.',
      },
    },
    trap: {
      id: 'underwater',
      name: 'Underwater',
      disarm: 6,
      desc: 'Before marking this space without disarming (6), reduce an unused Good Die by 1 (to a minimum of 1) or take 1 damage.',
    },
    bossRule: {
      title: 'Underwater Tunnel',
      desc: 'When you mark a space adjacent to a Tunnel icon, you travel through the underwater tunnel and may mark spaces adjacent to any Tunnel icon in this dungeon (connected for pathfinding).',
    },
    dungeons: [
      {
        id: 'shipwright',
        name: 'Shipwright',
        evilDice: 2,
        isBoss: false,
        rows: [
          '# hp . . c2 .',
          '# . . . . .',
          '# . m2 X # .',
          '. . . X # .',
          '# c1 . T # .',
          '# # # # # D',
        ],
      },
      {
        id: 'bries_baubles',
        name: 'Brie\'s Baubles',
        evilDice: 1,
        isBoss: false,
        rows: [
          'D . . . . L',
          '. c2 m1 m1 c1 .',
          '. . . . pp .',
          '. hp . . . .',
          '. c1 m1 m1 c2 .',
          'X . . . . T',
        ],
      },
      {
        id: 'the_inverted_tower',
        name: 'The Inverted Tower',
        evilDice: 1,
        isBoss: false,
        rows: [
          'X X X X X X',
          'X # m2 # k X',
          'X D X X # X',
          'X # X X T X',
          'X hp # m2 # X',
          'X X X X X X',
        ],
      },
      {
        id: 'coral_outpost',
        name: 'Coral Outpost',
        evilDice: 2,
        isBoss: false,
        rows: [
          'X X D X X k',
          '# X X m2 X X',
          '# # X X X m2',
          '# . . . X X',
          '# . hp # T X',
          '# # # # # #',
        ],
      },
      {
        id: 'submerged_palace',
        name: 'Submerged Palace of Byss',
        evilDice: 3,
        isBoss: true,
        rows: [
          '# m2 X D X # pp X # _ _ _ _ _',
          '# X X X X . . . . _ _ _ _ _',
          'hp . # X # . X . # _ _ _ _ _',
          'X . # X # . # . . _ c2 X X X',
          '. . # X # . X . m2 _ X X B X',
          'c2 . # TN L . . T . _ TN X X X',
        ],
      },
    ],
  },

  iron_peaks: {
    id: 'iron_peaks',
    name: 'The Iron Peaks',
    subtitle: 'Providing the strongest metal for swords, armor and golems.',
    defaultHero: 'flynn',
    monsters: {
      m1: {
        id: 'plant',
        slot: 'm1',
        name: 'Plant',
        trigger: 5,
        dmg: 1,
        def: 3,
        hp: 1,
        xp: 1,
        ongoing: false,
        abilityText: '',
      },
      m2: {
        id: 'stealing_thieves',
        slot: 'm2',
        name: 'Stealing Thieves',
        trigger: 4,
        dmg: 1,
        def: 3,
        hp: 2,
        xp: 1,
        ongoing: false,
        abilityText: 'If any of your Evil Dice show a [6], cross out one of your hero\'s unused Coins.',
      },
      boss: {
        id: 'vodan',
        slot: 'boss',
        name: 'Vodan, Architect',
        trigger: 4,
        dmg: 1,
        def: 4,
        hp: 2,
        xp: 4,
        isBoss: true,
        size: 1,
        ongoing: false,
        abilityText: 'Boss. If any of your Evil Dice show a [1], mark a Rock Chute with an [X].',
      },
    },
    trap: {
      id: 'shifting_tiles',
      name: 'Shifting Tiles',
      disarm: 6,
      desc: 'If you mark this space without disarming (6), you must immediately mark an adjacent open space with a [1]. If you cannot do so, take 1 damage.',
    },
    bossRule: {
      title: 'Pressure Plate & Rock Chute',
      desc: 'Pressure Plate: Normal space; after marking it, immediately mark a Rock Chute with an [X]. Rock Chute: Normal space; once marked with [X], it becomes an impassable wall that cannot be marked by any ability.',
    },
    dungeons: [
      {
        id: 'factory_tunnels',
        name: 'Factory Tunnels',
        evilDice: 2,
        isBoss: false,
        rows: [
          'c2 . . . . #',
          '. . . # . m2',
          '# . D # . .',
          '# . # T # .',
          'm2 . . . . .',
          '. . # k . c2',
        ],
      },
      {
        id: 'vodans_chateau',
        name: 'Vodan\'s Chateau',
        evilDice: 1,
        isBoss: false,
        rows: [
          'k . # . . T',
          '. X X X . .',
          '. . . # X .',
          '. c1 # . X #',
          '. # hp . X .',
          'D . . X . c2',
        ],
      },
      {
        id: 'overgrown_shop',
        name: 'Overgrown Shop',
        evilDice: 1,
        isBoss: false,
        rows: [
          '. . c1 m1 . D',
          'm2 . . . . .',
          '# k # . . m1',
          'T . # . # #',
          '. . . . . .',
          '. tp . hp . pp',
        ],
      },
      {
        id: 'the_curious_cat',
        name: 'The Curious Cat',
        evilDice: 2,
        isBoss: false,
        rows: [
          '. . L . . c2',
          'D . # . . .',
          '. . # m2 . hp',
          'm2 . c1 # L #',
          '. . . # . .',
          '. tp . # . T',
        ],
      },
      {
        id: 'nightshade_keep',
        name: 'Vodan\'s \'Nightshade Keep\'',
        evilDice: 3,
        isBoss: true,
        rows: [
          'B . # # c1 . D . . .',
          '. . # PL RC . # # . c2',
          '. # m1 . # PL # . . .',
          'PL . RC PL # . hp m1 PL #',
          '# L # RC # RC PL . . .',
          'T . . . PL RC . . pp .',
        ],
      },
    ],
  },
  ...YLA_1_REGIONS,
  ...YLA_2_REGIONS,
  ...YLA_3_REGIONS,
};

for (const r of Object.values(REGIONS)) {
  if (!r.pack) r.pack = 'core';
}

export const REGION_LIST = Object.keys(REGIONS);

export function parseDungeonGrid(dungeonDef, regionDef) {
  const rows = dungeonDef.rows.map((line) => line.trim().split(/\s+/));
  const height = rows.length;
  const width = rows[0].length;

  const cells = [];
  const monsters = [];
  const items = [];
  const levers = [];
  const stairs = [];
  const tunnels = [];
  let door = null;
  let chest = null;

  // Track visited cells belonging to multi-cell monsters/bosses (2x2, 3x3, 4x4, 5x5)
  const bigVisited = new Set();

  for (let r = 0; r < height; r++) {
    const rowArr = [];
    for (let c = 0; c < width; c++) {
      const tok = rows[r][c];
      const cell = {
        r,
        c,
        type: 'empty', // empty | void | wall | locked | combo_lock | door | chest | trap | item | monster | chasm | lever | stairs | tunnel | plate | chute
        mark: null,    // null | 1..6 (or 'F' for Wyrm Egg Free space)
        wild: false,   // Chalk / Wyrm Egg sequential wildcard
        free: false,   // Wyrm Egg Free space
        green: false,  // Bakorio Arena Final Score green space
        echoDir: null, // Capital City Echo Chamber arrow: 'U'|'D'|'L'|'R'
        slidWall: false, // Lariss Sliding Wall X-wall
        blockedX: false, // Rock Chute marked with X or Crushing Wall
        bridged: false,  // Chasm bridged by lever
        comboReq: null,  // e.g. [4, 5] for Combination Lock
        monsterId: null,
        itemId: null,
        leverId: null,
      };

      if (tok === '.') {
        cell.type = 'empty';
      } else if (tok === 'G') {
        cell.type = 'empty';
        cell.green = true;
      } else if (tok === '_') {
        cell.type = 'void';
      } else if (tok === '#') {
        cell.type = 'wall';
      } else if (tok === 'L') {
        cell.type = 'locked';
      } else if (tok.startsWith('CL:')) {
        cell.type = 'combo_lock';
        cell.comboReq = tok.slice(3).split(',').map(Number);
      } else if (tok === 'D') {
        cell.type = 'door';
        door = { r, c };
      } else if (tok === 'T') {
        cell.type = 'chest';
        chest = { r, c };
      } else if (tok === 'X') {
        cell.type = 'trap';
      } else if (tok.startsWith('X:')) {
        cell.type = 'trap';
        cell.echoDir = tok.slice(2);
      } else if (tok === 'CH') {
        cell.type = 'chasm';
      } else if (tok === 'LV') {
        const leverId = `lv_${levers.length}`;
        cell.type = 'lever';
        cell.leverId = leverId;
        levers.push({ id: leverId, r, c, used: false });
      } else if (tok === 'ST') {
        cell.type = 'stairs';
        stairs.push({ r, c });
      } else if (tok === 'TN') {
        cell.type = 'tunnel';
        tunnels.push({ r, c });
      } else if (tok === 'PL') {
        cell.type = 'plate';
      } else if (tok === 'RC') {
        cell.type = 'chute';
      } else if (tok === 'c1' || tok === 'c2' || tok === 'k' || tok === 'hp' || tok === 'pp' || tok === 'tp' || tok === 'ip' || tok === 'sp' || tok === 'strp') {
        const itemId = `it_${items.length}`;
        const map = {
          c1: { kind: 'coin', amount: 1 },
          c2: { kind: 'coin', amount: 2 },
          k: { kind: 'key', amount: 1 },
          hp: { kind: 'health_potion', amount: 1 },
          pp: { kind: 'poison_potion', amount: 1 },
          tp: { kind: 'teleport_potion', amount: 1 },
          ip: { kind: 'intellect_potion', amount: 1 },
          sp: { kind: 'speed_potion', amount: 1 },
          strp: { kind: 'strength_potion', amount: 1 },
        }[tok];
        cell.type = 'item';
        cell.itemId = itemId;
        items.push({ id: itemId, r, c, kind: map.kind, amount: map.amount, collected: false });
      } else if (tok === 'm1' || tok === 'm2' || tok === 'B') {
        const slot = tok === 'B' ? 'boss' : tok;
        const mdef = regionDef.monsters[slot];
        const key = `${r},${c}`;
        cell.type = 'monster';
        const sz = mdef.size || 1;
        if (sz >= 2) {
          if (!bigVisited.has(key)) {
            const mId = `mon_${monsters.length}`;
            const coords = [];
            for (let dr = 0; dr < sz; dr++) {
              for (let dc = 0; dc < sz; dc++) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr < height && nc < width && rows[nr][nc] === tok) {
                  coords.push({ r: nr, c: nc });
                  bigVisited.add(`${nr},${nc}`);
                }
              }
            }
            const spanRows = Math.max(...coords.map((p) => p.r)) - r + 1;
            const spanCols = Math.max(...coords.map((p) => p.c)) - c + 1;
            monsters.push({
              id: mId,
              slot,
              defId: mdef.id,
              cells: coords,
              spanRows,
              spanCols,
              hp: mdef.hp,
              maxHp: mdef.hp,
              defeated: false,
            });
            cell.monsterId = mId;
          } else {
            const existing = monsters.find((m) => m.cells.some((p) => p.r === r && p.c === c));
            cell.monsterId = existing.id;
          }
        } else {
          const mId = `mon_${monsters.length}`;
          monsters.push({
            id: mId,
            slot,
            defId: mdef.id,
            cells: [{ r, c }],
            spanRows: 1,
            spanCols: 1,
            hp: mdef.hp,
            maxHp: mdef.hp,
            defeated: false,
            sleeping: Boolean(dungeonDef.sleepingSerpents && mdef.id === 'serpent_sunset'),
          });
          cell.monsterId = mId;
        }
      } else {
        throw new Error(`Unknown dungeon token "${tok}" in ${dungeonDef.id} at (${r},${c})`);
      }

      rowArr.push(cell);
    }
    cells.push(rowArr);
  }

  return {
    id: dungeonDef.id,
    name: dungeonDef.name,
    evilDice: dungeonDef.evilDice,
    isBoss: dungeonDef.isBoss,
    crushingWall: Boolean(dungeonDef.crushingWall),
    finalScore: Boolean(dungeonDef.finalScore),
    sleepingSerpents: Boolean(dungeonDef.sleepingSerpents),
    strengthBreak: false,
    crushedCols: [],
    bonusCompletedCols: [],
    trapTriggeredHere: false,
    bloodChaliceUsed: false,
    itemsCollectedHere: 0,
    height,
    width,
    cells,
    monsters,
    items,
    levers,
    stairs,
    tunnels,
    door,
    chest,
  };
}
