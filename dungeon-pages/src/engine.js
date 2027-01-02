// Pure, deterministic rules engine for Dungeon Pages (v1.03 Core Set).
// Zero DOM dependencies so it can be unit-tested and fuzz-simulated in Node.

import { HEROES, REGIONS, parseDungeonGrid } from './content.js';

export const DIRS_ORTHO = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export const DIRS_DIAG = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function defaultRng() {
  return Math.floor(Math.random() * 6) + 1;
}

export function getHero(state) {
  return HEROES[state.heroId];
}

export function getRegion(state) {
  return REGIONS[state.regionId];
}

export function getRelicDef(hero, relicId) {
  return hero.relics.find((r) => r.id === relicId) || null;
}

export function getRelicBaseId(relicDef) {
  return relicDef.baseId || relicDef.id;
}

export function getWeaponDef(hero, weaponId) {
  return hero.weapons.find((w) => w.id === weaponId) || null;
}

export function getMonsterDef(region, slot) {
  return region.monsters[slot];
}

export function getHealthSummary(state) {
  let remaining = 0;
  let unlockedTotal = 0;
  let maxTotal = 0;
  let nextLockedIdx = -1;
  let poisonedTotal = 0;
  state.health.groups.forEach((g, idx) => {
    const p = g.poisoned || 0;
    poisonedTotal += p;
    maxTotal += g.size;
    if (g.unlocked) {
      const cap = Math.max(0, g.size - p);
      unlockedTotal += cap;
      remaining += Math.max(0, cap - g.used);
    } else if (nextLockedIdx === -1 && g.size - p > 0) {
      nextLockedIdx = idx;
    }
  });
  return { remaining, unlockedTotal, maxTotal, nextLockedIdx, poisonedTotal };
}

export function addLog(state, msg) {
  state.log.unshift(msg);
  if (state.log.length > 60) state.log.length = 60;
}

export function pushUndo(state) {
  const snap = cloneState(state);
  snap.undoStack = [];
  state.undoStack.push(snap);
  if (state.undoStack.length > 40) state.undoStack.shift();
}

export function canUndo(state) {
  return state.undoStack && state.undoStack.length > 0;
}

export function undo(state) {
  if (!canUndo(state)) return state;
  const prev = state.undoStack.pop();
  prev.undoStack = state.undoStack;
  return prev;
}

export function findUnlockedRelicByBase(state, baseId) {
  const hero = getHero(state);
  if (!hero) return null;
  for (const rDef of hero.relics) {
    if (getRelicBaseId(rDef) === baseId) {
      const rSt = state.relics[rDef.id];
      if (rSt && rSt.unlocked && rSt.chargesLeft > 0) {
        return { rDef, rSt };
      }
    }
  }
  return null;
}

export function migrateState(state) {
  if (!state || typeof state !== 'object') return state;
  if (!state.items) state.items = {};
  if (typeof state.items.intellect_potion !== 'number') state.items.intellect_potion = 0;
  if (typeof state.items.speed_potion !== 'number') state.items.speed_potion = 0;
  if (typeof state.items.strength_potion !== 'number') state.items.strength_potion = 0;
  if (state.breakMinVal === undefined) state.breakMinVal = null;
  if (typeof state.nextTurnEvilDiceMod !== 'number') state.nextTurnEvilDiceMod = 0;
  if (typeof state.unmarkedCursedRunesPast !== 'number') state.unmarkedCursedRunesPast = 0;
  if (typeof state.poisonedHpCount !== 'number') state.poisonedHpCount = 0;
  if (typeof state.undeadArmyLeft !== 'number') {
    const h = HEROES[state.heroId];
    state.undeadArmyLeft = h?.ability?.id === 'undead_army' ? (h.ability.uses || 4) : 0;
  }
  if (state.health && Array.isArray(state.health.groups)) {
    for (const g of state.health.groups) {
      if (typeof g.poisoned !== 'number') g.poisoned = 0;
    }
  }
  if (state.dungeon) {
    if (!Array.isArray(state.dungeon.crushedCols)) state.dungeon.crushedCols = [];
    if (!Array.isArray(state.dungeon.bonusCompletedCols)) state.dungeon.bonusCompletedCols = [];
    if (typeof state.dungeon.itemsCollectedHere !== 'number') state.dungeon.itemsCollectedHere = 0;
    if (typeof state.dungeon.crushingWall !== 'boolean') state.dungeon.crushingWall = false;
    if (typeof state.dungeon.finalScore !== 'boolean') state.dungeon.finalScore = false;
    if (typeof state.dungeon.sleepingSerpents !== 'boolean') state.dungeon.sleepingSerpents = false;
    if (typeof state.dungeon.strengthBreak !== 'boolean') state.dungeon.strengthBreak = false;
    if (typeof state.dungeon.trapTriggeredHere !== 'boolean') state.dungeon.trapTriggeredHere = false;
    if (typeof state.dungeon.bloodChaliceUsed !== 'boolean') state.dungeon.bloodChaliceUsed = false;
  }
  if (state.turn) {
    if (typeof state.turn.corruptRatsApplied !== 'boolean') state.turn.corruptRatsApplied = false;
    if (typeof state.turn.corruptDragonApplied !== 'boolean') state.turn.corruptDragonApplied = false;
    if (typeof state.turn.corruptWhelkApplied !== 'boolean') state.turn.corruptWhelkApplied = false;
    if (typeof state.turn.groundShakeUsed !== 'boolean') state.turn.groundShakeUsed = false;
    if (typeof state.turn.twoOfAKindUsed !== 'boolean') state.turn.twoOfAKindUsed = false;
    if (!Array.isArray(state.turn.naturalDoublesVals)) state.turn.naturalDoublesVals = [];
    if (typeof state.turn.goodNaturalDoubles !== 'boolean') state.turn.goodNaturalDoubles = false;
    if (typeof state.turn.attackedThisTurn !== 'boolean') state.turn.attackedThisTurn = false;
    if (typeof state.turn.heirloomShieldActive !== 'boolean') state.turn.heirloomShieldActive = false;
    if (typeof state.turn.heavyPlatemailActive !== 'boolean') state.turn.heavyPlatemailActive = false;
    if (typeof state.turn.ignoreOneWall !== 'boolean') state.turn.ignoreOneWall = false;
    if (typeof state.turn.luteNullifyAll !== 'number') state.turn.luteNullifyAll = 0;
    if (typeof state.turn.luteNullifyNonBoss !== 'number') state.turn.luteNullifyNonBoss = 0;
    if (typeof state.turn.gabrielTimepieceActive !== 'boolean') state.turn.gabrielTimepieceActive = false;
    if (typeof state.turn.ignoreNonBossAbilities !== 'boolean') state.turn.ignoreNonBossAbilities = false;
  }
  return state;
}

function emptyTurnState() {
  return {
    wanderingTriggered: false,
    wanderingResolved: false,
    merfolkApplied: false,
    corruptRatsApplied: false,
    corruptDragonApplied: false,
    corruptWhelkApplied: false,
    monstersAttacked: false,
    rangeMod: 0,
    rangeThroughMonsters: false,
    ignoreOneWall: false,
    finesseUsed: false,
    groundShakeUsed: false,
    twoOfAKindUsed: false,
    naturalDoublesVals: [],
    goodNaturalDoubles: false,
    xpRerollGoodUsed: false,
    xpRerollEvilUsed: false,
    xpRerollAllUsed: false,
    weaponEffectUsed: {},
    relicOncePerTurnUsed: {},
    shadowCloakActive: false,
    heirloomShieldActive: false,
    heavyPlatemailActive: false,
    luteNullifyAll: 0,
    luteNullifyNonBoss: 0,
    gabrielTimepieceActive: false,
    ignoreNonBossAbilities: false,
    attackedThisTurn: false,
    tookDamageThisTurn: false,
    lastMarkedDieId: null,
    lastMarkedCell: null,
    pending: [],
  };
}

export function createGame(heroId = 'zafinn', regionId = null) {
  const hero = HEROES[heroId];
  if (!hero) throw new Error(`Unknown hero: ${heroId}`);
  const rId = regionId || hero.defaultRegion;
  const region = REGIONS[rId];
  if (!region) throw new Error(`Unknown region: ${rId}`);

  const relics = {};
  for (const r of hero.relics) {
    relics[r.id] = { unlocked: false, chargesLeft: r.charges };
  }

  const starterWeapon = hero.weapons.find((w) => w.starter) || hero.weapons[0];

  const state = {
    version: 1,
    heroId: hero.id,
    regionId: region.id,
    phase: 'select_dungeon',
    outcomeReason: '',
    xp: 0,
    xpBonusesClaimed: [],
    goodDiceCount: 1,
    rangeBonus: 0,
    tactics: false,
    breakMinVal: null,
    hasRerollGood: false,
    hasRerollEvil: false,
    hasRerollAll: false,
    nextTurnEvilDiceMod: 0,
    unmarkedCursedRunesPast: 0,
    poisonedHpCount: 0,
    undeadArmyLeft: hero.ability.id === 'undead_army' ? (hero.ability.uses || 4) : 0,
    health: {
      groups: hero.healthGroups.map((size, idx) => ({
        size,
        unlocked: idx === 0,
        used: 0,
        poisoned: 0,
      })),
    },
    weapons: [starterWeapon.id],
    selectedWeaponId: starterWeapon.id,
    relics,
    items: {
      coin: 0,
      key: 0,
      health_potion: 0,
      poison_potion: 0,
      teleport_potion: 0,
      intellect_potion: 0,
      speed_potion: 0,
      strength_potion: 0,
    },
    completedDungeons: {},
    dungeon: null,
    turnNumber: 0,
    dice: [],
    turn: emptyTurnState(),
    lastCompletion: null,
    log: [`${hero.name} (${hero.title}) sets out for ${region.name}. Choose your first minor dungeon.`],
    undoStack: [],
  };

  return state;
}

export function canEnterDungeon(state, dungeonId) {
  if (state.phase !== 'select_dungeon') return false;
  const region = getRegion(state);
  const d = region.dungeons.find((x) => x.id === dungeonId);
  if (!d) return false;
  if (state.completedDungeons[dungeonId]) return false;
  if (d.isBoss) {
    const minors = region.dungeons.filter((x) => !x.isBoss);
    return minors.every((m) => Boolean(state.completedDungeons[m.id]));
  }
  return true;
}

export function enterDungeon(state, dungeonId) {
  if (!canEnterDungeon(state, dungeonId)) return state;
  const next = cloneState(state);
  next.undoStack = [];
  const region = getRegion(next);
  const dDef = region.dungeons.find((x) => x.id === dungeonId);
  next.dungeon = parseDungeonGrid(dDef, region);
  next.turnNumber = 0;
  next.nextTurnEvilDiceMod = 0;
  next.dice = [];
  next.turn = emptyTurnState();
  next.lastCompletion = null;
  next.phase = 'pre_roll';
  addLog(next, `Entered ${dDef.name} (${dDef.evilDice} Evil ${dDef.evilDice === 1 ? 'Die' : 'Dice'}).`);
  return next;
}

// --- Dungeon helpers ---

export function inBounds(dungeon, r, c) {
  return r >= 0 && r < dungeon.height && c >= 0 && c < dungeon.width;
}

export function getCell(dungeon, r, c) {
  if (!inBounds(dungeon, r, c)) return null;
  return dungeon.cells[r][c];
}

export function getMonsterById(dungeon, id) {
  return dungeon.monsters.find((m) => m.id === id) || null;
}

export function getItemById(dungeon, id) {
  return dungeon.items.find((it) => it.id === id) || null;
}

export function getLeverById(dungeon, id) {
  return dungeon.levers.find((lv) => lv.id === id) || null;
}

export function getUndefeatedMonsters(dungeon) {
  return dungeon.monsters.filter((m) => !m.defeated);
}

export function countUnmarkedTraps(dungeon) {
  if (!dungeon) return 0;
  let n = 0;
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (cell.type === 'trap' && cell.mark === null && !cell.crushed) n++;
    }
  }
  return n;
}

export function hasComboDiceInPool(state, comboReq) {
  if (!Array.isArray(comboReq) || comboReq.length === 0) return true;
  const counts = {};
  for (const d of state.dice) {
    if (d.status !== 'sacrificed' && d.status !== 'discarded') {
      counts[d.val] = (counts[d.val] || 0) + 1;
    }
  }
  for (const req of comboReq) {
    if (!counts[req] || counts[req] <= 0) return false;
    counts[req] -= 1;
  }
  return true;
}

export function getFairyEligibleItems(state) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const res = [];
  for (const it of dungeon.items) {
    if (it.collected) continue;
    const cell = getCell(dungeon, it.r, it.c);
    if (!cell || cell.crushed) continue;
    const hasAdjMark = DIRS_ORTHO.some(([dr, dc]) => {
      const nb = getCell(dungeon, it.r + dr, it.c + dc);
      return nb && nb.mark !== null;
    });
    if (hasAdjMark) res.push(it);
  }
  return res;
}

export function getMonsterDefValue(state, monster) {
  const region = getRegion(state);
  const mdef = getMonsterDef(region, monster.slot);
  if (mdef.id === 'gareth') return 99; // Cannot be damaged directly; defeated by disarming all Snap Traps
  let def = mdef.def;
  const ignoreAbility = !mdef.isBoss && state.turn?.ignoreNonBossAbilities;
  if (!ignoreAbility && mdef.id === 'steadfast_orc') {
    const aliveOrcs = state.dungeon.monsters.filter((m) => !m.defeated && m.defId === 'steadfast_orc').length;
    if (aliveOrcs === 1) def = 5;
  } else if (!ignoreAbility && mdef.id === 'steadfast_cultist') {
    def = Math.min(6, mdef.def + (state.dungeon.itemsCollectedHere || 0));
  } else if (!ignoreAbility && mdef.id === 'steadfast_merfolk') {
    const aliveMerfolk = state.dungeon.monsters.filter((m) => !m.defeated && m.defId === 'steadfast_merfolk').length;
    def = Math.min(6, mdef.def + aliveMerfolk);
  } else if (!ignoreAbility && mdef.id === 'stone_gargoyle') {
    def = Math.max(1, mdef.def - getCompletedColumns(state.dungeon).length);
  } else if (mdef.id === 'steadfast_dragons') {
    const aliveDragons = state.dungeon.monsters.filter((m) => !m.defeated && m.defId === 'steadfast_dragons').length;
    if (aliveDragons === 1) def = 6;
  }
  if (state.tactics) def = Math.max(1, def - 1);
  return def;
}

export function isAdjacentToMonster(dungeon, r, c, monster) {
  for (const p of monster.cells) {
    if (Math.abs(p.r - r) + Math.abs(p.c - c) === 1) return true;
  }
  return false;
}

export function getMonstersAdjacentToCell(dungeon, r, c) {
  const found = [];
  const seen = new Set();
  for (const [dr, dc] of DIRS_ORTHO) {
    const nb = getCell(dungeon, r + dr, c + dc);
    if (nb && nb.type === 'monster' && nb.monsterId && !seen.has(nb.monsterId)) {
      seen.add(nb.monsterId);
      const mon = getMonsterById(dungeon, nb.monsterId);
      if (mon && !mon.defeated) found.push(mon);
    }
  }
  return found;
}

export function countMarkedValue(dungeon, val) {
  let n = 0;
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      if (dungeon.cells[r][c].mark === val) n++;
    }
  }
  return n;
}

export function countGrimVampireReduction(dungeon) {
  const vamp = dungeon.monsters.find((m) => !m.defeated && m.defId === 'grim_vampire');
  if (!vamp) return 0;
  const { r: vr, c: vc } = vamp.cells[0];
  let marks = 0;
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      if ((r === vr || c === vc) && dungeon.cells[r][c].mark !== null) {
        marks++;
      }
    }
  }
  return marks;
}

// --- Rolling & Monster Phase ---

export function getAvailableDamageMitigationRelics(state, source = '') {
  const hero = getHero(state);
  const avail = [];
  const activeDice = state.dice.filter((d) => d.status !== 'sacrificed' && d.status !== 'discarded');
  for (const rDef of hero.relics) {
    const st = state.relics[rDef.id];
    if (!st || !st.unlocked || st.chargesLeft <= 0) continue;
    const base = getRelicBaseId(rDef);
    if (state.turn.relicOncePerTurnUsed[rDef.id]) continue;
    if (base === 'enchanted_chainmail') {
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 1 });
    } else if (base === 'heirloom_platemail') {
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 2 });
    } else if (base === 'heavy_platemail') {
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 99 });
    } else if (base === 'scarlet_tunic') {
      const evenCount = activeDice.filter((d) => d.val % 2 === 0).length;
      if (evenCount > 0) {
        avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: evenCount });
      }
    } else if (base === 'runed_shield') {
      const req = rDef.reqVal || 6;
      const hasReq = activeDice.some((d) => d.val === req);
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: hasReq ? 2 : 1 });
    } else if (base === 'shadow_cloak') {
      const goodSum = activeDice.filter((d) => d.kind === 'good').reduce((s, d) => s + d.val, 0);
      const evilSum = activeDice.filter((d) => d.kind === 'evil').reduce((s, d) => s + d.val, 0);
      if (goodSum > evilSum) {
        avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 99 });
      }
    } else if (base === 'heirloom_shield') {
      const req = rDef.reqVal || 6;
      const hasReq = activeDice.some((d) => d.val === req);
      if (hasReq) {
        avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 99 });
      }
    } else if (base === 'smoke_amulet' && source === 'Wandering Monster') {
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 99 });
    }
  }
  return avail;
}

export function applyDamageRaw(state, amount, source) {
  if (amount <= 0) return 0;
  if (state.turn.shadowCloakActive) {
    addLog(state, `Shadow Cloak ignores ${amount} damage from ${source}.`);
    return 0;
  }
  if (state.turn.heirloomShieldActive) {
    addLog(state, `Heirloom Shield ignores ${amount} damage from ${source}.`);
    return 0;
  }
  if (state.turn.heavyPlatemailActive) {
    addLog(state, `Heavy Platemail ignores ${amount} damage from ${source}.`);
    return 0;
  }
  let left = amount;
  for (const g of state.health.groups) {
    if (!g.unlocked) continue;
    const avail = Math.max(0, g.size - (g.poisoned || 0) - g.used);
    const take = Math.min(avail, left);
    g.used += take;
    left -= take;
    if (left <= 0) break;
  }
  const dealt = amount - left;
  if (dealt > 0) {
    state.turn.tookDamageThisTurn = true;
    addLog(state, `Took ${dealt} damage from ${source}.`);
  }
  const hp = getHealthSummary(state);
  if (hp.remaining <= 0) {
    state.phase = 'defeat';
    state.outcomeReason = `Defeated by ${source} in ${state.dungeon ? state.dungeon.name : 'the dungeon'}.`;
    state.turn.pending = [];
    addLog(state, state.outcomeReason);
  }
  return dealt;
}

function queueOrApplyDamage(state, amount, source, onAfter = null, extra = {}) {
  if (amount <= 0) {
    if (onAfter) runAfterDamage(state, 0, onAfter);
    return;
  }
  if (state.turn.shadowCloakActive) {
    addLog(state, `Shadow Cloak ignores ${amount} damage from ${source}.`);
    if (onAfter) runAfterDamage(state, 0, onAfter);
    return;
  }
  if (state.turn.heirloomShieldActive) {
    addLog(state, `Heirloom Shield ignores ${amount} damage from ${source}.`);
    if (onAfter) runAfterDamage(state, 0, onAfter);
    return;
  }
  if (state.turn.heavyPlatemailActive) {
    addLog(state, `Heavy Platemail ignores ${amount} damage from ${source}.`);
    if (onAfter) runAfterDamage(state, 0, onAfter);
    return;
  }
  const mitigators = getAvailableDamageMitigationRelics(state, source);
  const hp = getHealthSummary(state);
  const canPopHealthPot = state.items.health_potion > 0 && hp.nextLockedIdx !== -1 && hp.remaining <= amount;
  const maestroDmg = extra.maestroDmg || 0;
  const canMaestroCoin = maestroDmg > 0 && state.items.coin > 0;
  if (mitigators.length > 0 || canPopHealthPot || canMaestroCoin) {
    state.turn.pending.unshift({
      type: 'damage_mitigate',
      amount,
      source,
      maestroDmg,
      onAfter,
    });
  } else {
    const dealt = applyDamageRaw(state, amount, source);
    if (state.phase !== 'defeat' && onAfter) {
      runAfterDamage(state, dealt, onAfter);
    }
  }
}

function runAfterDamage(state, dealt, onAfter) {
  if (!onAfter || state.phase === 'defeat') return;
  if (onAfter.kind === 'wandering_done') {
    if (state.turn.wanderingTriggered) state.turn.attackedThisTurn = true;
    state.turn.wanderingResolved = true;
    checkHorrorBatsAndFinalize(state);
  } else if (onAfter.kind === 'horror_bats_done') {
    finalizePostWandering(state);
  } else if (onAfter.kind === 'monster_attacks_done') {
    finalizePostMonsterAttacks(state, dealt, onAfter);
  } else if (onAfter.kind === 'underwater_done') {
    completeMarkCell(state, onAfter.r, onAfter.c, onAfter.dieId, onAfter.weaponId, onAfter.markVal, onAfter.opts);
  } else if (onAfter.kind === 'crushing_wall_done') {
    state.phase = 'pre_roll';
    addLog(state, 'All dice activated. Ready to roll next turn.');
  } else if (onAfter.kind === 'check_turn_end') {
    checkExploreTurnProgress(state);
  }
}

function maybeOfferIvoryCrest(state) {
  const found = findUnlockedRelicByBase(state, 'ivory_crest');
  if (!found) return;
  const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
  if (unusedGood.length === 0) return;
  if (!state.turn.pending.some((p) => p.type === 'ivory_crest')) {
    state.turn.pending.push({ type: 'ivory_crest', relicId: found.rDef.id });
  }
}

function hasAnyMarkedTrap(dungeon) {
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (cell.type === 'trap' && cell.mark !== null && !cell.crushed) return true;
    }
  }
  return false;
}

export function previewMonsterAttacks(state) {
  const region = getRegion(state);
  const dungeon = state.dungeon;
  if (!dungeon) return { attackers: [], totalDamage: 0, specials: [] };

  const ignoreNonBoss = Boolean(state.turn?.ignoreNonBossAbilities);
  const activeDice = state.dice.filter((d) => d.status !== 'discarded' && d.status !== 'sacrificed');
  const activeEvil = activeDice.filter((d) => d.kind === 'evil');
  const activeGood = activeDice.filter((d) => d.kind === 'good');
  const goodSum = activeGood.reduce((s, d) => s + d.val, 0);
  const evilSum = activeEvil.reduce((s, d) => s + d.val, 0);

  const hasCorruptRats = !ignoreNonBoss && dungeon.monsters.some((m) => !m.defeated && m.defId === 'corrupt_rats');
  const corruptRatsWillBoost = hasCorruptRats && !state.turn.corruptRatsApplied && activeEvil.length > 0 && evilSum > goodSum;

  const evilVals = activeEvil.map((d) => (corruptRatsWillBoost ? Math.min(6, d.val + 1) : d.val));
  const poolVals = activeDice.map((d) => (d.kind === 'evil' && corruptRatsWillBoost ? Math.min(6, d.val + 1) : d.val));
  const uniquePoolCount = new Set(poolVals).size;

  const attackers = [];
  const specials = [];
  let totalDamage = 0;

  let frozenTriggered = false;
  let spidersTriggered = false;
  let tritusTriggered = false;
  let thievesTriggered = false;
  let vodanTriggered = false;
  let stunningSpidersCount = 0;
  let abyssalOutsiderTriggered = false;
  let eyeOfAbyssTriggered = false;
  let poisonSerpentCount = 0;
  let fazDinderIds = [];
  let maestroDmg = 0;

  const markedThrees = countMarkedValue(dungeon, 3);
  const aliveTrolls = dungeon.monsters.filter((m) => !m.defeated && m.defId === 'berserk_troll').length;
  const unmarkedTrapsHere = countUnmarkedTraps(dungeon);
  const anyMarkedTrap = hasAnyMarkedTrap(dungeon);

  if (corruptRatsWillBoost) {
    specials.push(`Corrupt Rats: Evil total (${evilSum}) > Good (${goodSum}) → Evil Dice +1 before attacks`);
  }

  for (const mon of getUndefeatedMonsters(dungeon)) {
    if (mon.sleeping) continue;
    const mdef = getMonsterDef(region, mon.slot);
    const monIgnore = !mdef.isBoss && ignoreNonBoss;
    const triggers = evilVals.some((v) => v >= mdef.trigger);
    if (triggers) {
      let dmg = mdef.dmg;
      if (mdef.id === 'horror_shade' && !monIgnore) {
        dmg = markedThrees;
      } else if (mdef.id === 'berserk_dragon') {
        let hasAdjMark = false;
        for (let r = 0; r < dungeon.height && !hasAdjMark; r++) {
          for (let c = 0; c < dungeon.width && !hasAdjMark; c++) {
            if (dungeon.cells[r][c].mark !== null && isAdjacentToMonster(dungeon, r, c, mon)) {
              hasAdjMark = true;
            }
          }
        }
        if (hasAdjMark) dmg += 1;
      } else if (mdef.id === 'gareth') {
        dmg = unmarkedTrapsHere;
      } else if (mdef.id === 'berserk_troll' && !monIgnore) {
        if (aliveTrolls === 1) dmg += 1;
      } else if (mdef.id === 'vhor_gi_shan') {
        dmg = 1 + (state.unmarkedCursedRunesPast || 0) + unmarkedTrapsHere;
      } else if (mdef.id === 'the_maestro') {
        dmg = uniquePoolCount;
      } else if (mdef.id === 'berserk_rats' && !monIgnore) {
        if (evilSum > goodSum) dmg += 1;
      } else if (mdef.id === 'koraviss') {
        dmg = mdef.dmg + (state.poisonedHpCount || 0);
      } else if (mdef.id === 'berserk_piranha' && !monIgnore) {
        if (anyMarkedTrap) dmg += 1;
      } else if (mdef.id === 'dire_golem') {
        if (dungeon.trapTriggeredHere) dmg = 4;
      }

      attackers.push({ monsterId: mon.id, name: mdef.name, dmg, defId: mdef.id, isBoss: Boolean(mdef.isBoss), nullified: false });

      if (!monIgnore && (mdef.baseId === 'frozen_guardian' || mdef.id === 'frozen_guardian')) frozenTriggered = true;
      if (!monIgnore && mdef.id === 'hunting_spiders') spidersTriggered = true;
      if (mdef.id === 'king_tritus') tritusTriggered = true;
      if (mdef.id === 'stunning_spider') stunningSpidersCount += 1;
      if (!monIgnore && mdef.id === 'abyssal_outsider') abyssalOutsiderTriggered = true;
      if (!monIgnore && mdef.id === 'poison_serpent') poisonSerpentCount += 1;
      if (mdef.id === 'faz_dinder') fazDinderIds.push(mon.id);
      if (mdef.id === 'eye_of_the_abyss') {
        let hasAdjMark = false;
        for (let r = 0; r < dungeon.height && !hasAdjMark; r++) {
          for (let c = 0; c < dungeon.width && !hasAdjMark; c++) {
            if (dungeon.cells[r][c].mark !== null && isAdjacentToMonster(dungeon, r, c, mon)) {
              hasAdjMark = true;
            }
          }
        }
        if (hasAdjMark) eyeOfAbyssTriggered = true;
      }
    }
    if (!monIgnore && mdef.id === 'stealing_thieves' && evilVals.includes(6)) thievesTriggered = true;
    if (mdef.id === 'vodan' && evilVals.includes(1)) vodanTriggered = true;
  }

  // Apply Heartstring Lute (all monsters) and Lute (non-boss only), silencing highest damage first
  let nullNonBoss = state.turn?.luteNullifyNonBoss || 0;
  let nullAll = state.turn?.luteNullifyAll || 0;
  if (nullNonBoss > 0 || nullAll > 0) {
    const byDmgDesc = [...attackers].filter((a) => a.dmg > 0).sort((a, b) => b.dmg - a.dmg);
    for (const a of byDmgDesc) {
      if (!a.isBoss && nullNonBoss > 0) {
        a.dmg = 0;
        a.nullified = true;
        nullNonBoss -= 1;
      }
    }
    for (const a of byDmgDesc) {
      if (!a.nullified && nullAll > 0) {
        a.dmg = 0;
        a.nullified = true;
        nullAll -= 1;
      }
    }
  }

  for (const a of attackers) {
    totalDamage += a.dmg;
    if (a.defId === 'the_maestro' && a.dmg > 0) maestroDmg += a.dmg;
  }

  // Linemen Goblin: triggers if Evil Dice trigger ANY monster(s)
  const linemenGoblinIds =
    !ignoreNonBoss && attackers.length > 0
      ? getUndefeatedMonsters(dungeon)
          .filter((m) => m.defId === 'linemen_goblin')
          .map((m) => m.id)
      : [];

  if (frozenTriggered) specials.push('Frozen Guardian: discard 1 unused Good Die if damaged');
  if (spidersTriggered) specials.push('Hunting Spiders: decrease all Good Dice by 2 (min 1)');
  if (tritusTriggered) specials.push('King Tritus: spend a Good Die on Underwater or take +1 DMG');
  if (thievesTriggered) specials.push('Stealing Thieves (6): lose 1 unused Coin');
  if (vodanTriggered) specials.push('Vodan, Architect (1): mark a Rock Chute with X');
  if (stunningSpidersCount > 0) specials.push(`Stunning Spider: -${stunningSpidersCount} Range this turn (min 1)`);
  if (abyssalOutsiderTriggered) specials.push('Abyssal Outsider: lose 1 earned XP if damaged');
  if (eyeOfAbyssTriggered) specials.push('Eye of the Abyss: roll d6 & lose that much earned XP (or lose!)');
  if (poisonSerpentCount > 0) specials.push(`Poison Serpent: circle & cross out ${poisonSerpentCount} unearned + if damaged`);
  if (linemenGoblinIds.length > 0) specials.push(`Linemen Goblin: mark [1] diagonal to Goblin or a 1 (else 1 DMG)`);
  if (fazDinderIds.length > 0) specials.push(`Faz Dinder: mark [3] diagonal to Boss or a 3`);
  if (maestroDmg > 0) specials.push(`The Maestro: may spend Coins (-2 DMG each) when taking damage`);

  const aliveNests = !ignoreNonBoss ? getUndefeatedMonsters(dungeon).filter((m) => m.defId === 'swarming_nest').length : 0;
  if (aliveNests > 0) specials.push(`Swarming Nest (×${aliveNests}): spawns [H] Hornet in an empty space after Monster Phase`);
  const aliveFrozenOrcs = !ignoreNonBoss ? getUndefeatedMonsters(dungeon).filter((m) => m.defId === 'frozen_orc').length : 0;
  if (aliveFrozenOrcs === 1) specials.push('Frozen Orc (last Orc): remove 1 die from pool after Monster Phase');

  return {
    attackers,
    totalDamage,
    maestroDmg,
    specials,
    corruptRatsWillBoost,
    frozenTriggered,
    spidersTriggered,
    tritusTriggered,
    thievesTriggered,
    vodanTriggered,
    stunningSpidersCount,
    abyssalOutsiderTriggered,
    eyeOfAbyssTriggered,
    poisonSerpentCount,
    linemenGoblinIds,
    fazDinderIds,
  };
}

function applyCorruptMerfolkBoost(state) {
  if (state.turn.merfolkApplied || !state.dungeon) return;
  const aliveMerfolk = state.dungeon.monsters.filter((m) => !m.defeated && m.defId === 'corrupt_merfolk').length;
  state.turn.merfolkApplied = true;
  if (aliveMerfolk > 0 && !state.turn.ignoreNonBossAbilities) {
    for (const d of state.dice) {
      if (d.kind === 'evil' && d.status === 'unused') {
        d.val = Math.min(6, d.val + aliveMerfolk);
      }
    }
    addLog(state, `Corrupt Merfolk (+${aliveMerfolk}): Evil Dice increased by ${aliveMerfolk} (max 6).`);
  }
}

function applyCorruptDragonBoost(state) {
  if (state.turn.corruptDragonApplied || !state.dungeon) return;
  state.turn.corruptDragonApplied = true;
  const dragon = state.dungeon.monsters.find((m) => !m.defeated && m.defId === 'corrupt_dragon');
  if (!dragon) return;
  let adjMarked = 0;
  for (let r = 0; r < state.dungeon.height; r++) {
    for (let c = 0; c < state.dungeon.width; c++) {
      if (state.dungeon.cells[r][c].mark !== null && isAdjacentToMonster(state.dungeon, r, c, dragon)) {
        adjMarked++;
      }
    }
  }
  if (adjMarked > 0) {
    for (const d of state.dice) {
      if (d.kind === 'evil' && d.status === 'unused') {
        d.val = Math.min(6, d.val + adjMarked);
      }
    }
    addLog(state, `Corrupt Dragon (+${adjMarked} adj marks): Evil Dice increased by ${adjMarked} (max 6).`);
  }
}

function applyCorruptWhelkBoost(state) {
  if (state.turn.corruptWhelkApplied || !state.dungeon) return;
  state.turn.corruptWhelkApplied = true;
  const whelk = state.dungeon.monsters.find((m) => !m.defeated && m.defId === 'corrupt_whelk');
  if (!whelk) return;
  const combinedRoll = state.dice.reduce((s, d) => s + (d.naturalVal || d.val), 0);
  if (combinedRoll > 20) {
    for (const d of state.dice) {
      if (d.kind === 'evil' && d.status === 'unused') {
        d.val = Math.min(6, d.val + 1);
      }
    }
    addLog(state, `Corrupt Whelk (roll total ${combinedRoll} > 20): increased each Evil Die by 1 (max 6)!`);
  }
}

function checkHorrorBatsAndFinalize(state) {
  if (state.phase === 'defeat') return;
  const ignoreNonBoss = Boolean(state.turn?.ignoreNonBossAbilities);
  const hasHorrorBats =
    !ignoreNonBoss &&
    state.turn.goodNaturalDoubles &&
    state.dungeon?.monsters?.some((m) => !m.defeated && m.defId === 'horror_bats');
  if (hasHorrorBats) {
    addLog(state, 'Horror Bats! Natural doubles on Good Dice (1 damage).');
    queueOrApplyDamage(state, 1, 'Horror Bats (Good doubles)', { kind: 'horror_bats_done' });
    return;
  }
  finalizePostWandering(state);
}

function queuePostMonsterPhaseEffects(state) {
  if (state.phase === 'defeat' || !state.dungeon) return;
  const ignoreNonBoss = Boolean(state.turn?.ignoreNonBossAbilities);
  if (ignoreNonBoss) return;

  // Swarming Nest (Chundar Village): after Monster Phase, add [H] Hornet to an empty space (else 1 DMG)
  const aliveNests = getUndefeatedMonsters(state.dungeon).filter((m) => m.defId === 'swarming_nest');
  let emptyCount = getSwarmingNestTargets(state).length;
  for (const nest of aliveNests) {
    if (emptyCount > 0) {
      state.turn.pending.push({ type: 'swarming_nest', nestId: nest.id });
      emptyCount--;
      addLog(state, 'Swarming Nest: choose an empty space to spawn a [H] Hornet.');
    } else {
      addLog(state, 'Swarming Nest: no empty space left to spawn a Hornet — taking 1 damage!');
      queueOrApplyDamage(state, 1, 'Swarming Nest (no empty space)', { kind: 'check_turn_end' });
    }
  }

  // Frozen Orc (Belgor Mountain): if exactly 1 Orc remains, remove 1 die from pool after Monster Phase
  const aliveFrozenOrcs = getUndefeatedMonsters(state.dungeon).filter((m) => m.defId === 'frozen_orc');
  if (aliveFrozenOrcs.length === 1) {
    const unused = state.dice.filter((d) => d.status === 'unused');
    if (unused.length === 1) {
      unused[0].status = 'discarded';
      addLog(state, `Frozen Orc (last Orc): removed ${unused[0].kind} Die [${unused[0].val}] from pool.`);
    } else if (unused.length > 1) {
      state.turn.pending.push({ type: 'frozen_orc_discard' });
      addLog(state, 'Frozen Orc (last Orc): choose 1 die to remove from your pool.');
    }
  }
}

function finalizePostWandering(state) {
  if (state.phase === 'defeat') return;
  applyCorruptMerfolkBoost(state);
  applyCorruptDragonBoost(state);
  applyCorruptWhelkBoost(state);

  const preview = previewMonsterAttacks(state);
  const hero = getHero(state);
  const hasEvil = state.dice.some((d) => d.kind === 'evil' && d.status === 'unused');
  const hasSarasAmulet = Boolean(findUnlockedRelicByBase(state, 'saras_amulet')) && hasEvil;
  const hasSmokeAmulet = Boolean(findUnlockedRelicByBase(state, 'smoke_amulet')) && hasEvil;
  const hasGroundShake = hero.ability.id === 'ground_shake' && !state.turn.groundShakeUsed && hasEvil;

  // Pause in monster_phase whenever any monster or special will trigger, OR player has pre-attack amulet/ability
  const hasThreat =
    preview.totalDamage > 0 ||
    preview.specials.length > 0 ||
    hasSarasAmulet ||
    hasSmokeAmulet ||
    hasGroundShake;

  if (hasThreat) {
    state.phase = 'monster_phase';
  } else {
    state.turn.monstersAttacked = true;
    state.phase = 'explore';
    if (state.turn.tookDamageThisTurn) maybeOfferIvoryCrest(state);
    queuePostMonsterPhaseEffects(state);
    addLog(state, 'No monsters attack. Begin Explore Phase.');
    checkExploreTurnProgress(state);
  }
}

export function rollDice(state, rng = defaultRng, options = {}) {
  if (state.phase !== 'pre_roll' && !options.fromCursedFog) return state;
  const next = cloneState(state);
  // Rolling dice clears mid-turn undo stack
  next.undoStack = [];
  next.turnNumber += 1;

  const preserveRangeMod = options.fromCursedFog ? -2 : 0;
  next.turn = emptyTurnState();
  next.turn.rangeMod = preserveRangeMod;

  const vampReduction = countGrimVampireReduction(next.dungeon);
  const goodCount = Math.max(0, next.goodDiceCount - vampReduction);
  const evilMod = next.nextTurnEvilDiceMod || 0;
  const evilCount = Math.max(0, next.dungeon.evilDice + evilMod);
  next.nextTurnEvilDiceMod = 0;

  const dice = [];
  for (let i = 0; i < goodCount; i++) {
    const v = rng();
    dice.push({ id: `g${i}`, kind: 'good', val: v, naturalVal: v, status: 'unused' });
  }
  for (let i = 0; i < evilCount; i++) {
    const v = rng();
    dice.push({ id: `e${i}`, kind: 'evil', val: v, naturalVal: v, status: 'unused' });
  }
  next.dice = dice;

  // Record natural doubles across all dice (for Krete & Kreeg Two of a Kind) and Good doubles (for Stunning Bats / Horror Bats)
  const counts = {};
  for (const d of dice) counts[d.naturalVal] = (counts[d.naturalVal] || 0) + 1;
  next.turn.naturalDoublesVals = Object.keys(counts)
    .map(Number)
    .filter((v) => counts[v] >= 2)
    .sort((a, b) => a - b);
  const goodVals = dice.filter((d) => d.kind === 'good').map((d) => d.naturalVal);
  next.turn.goodNaturalDoubles = goodVals.length >= 2 && new Set(goodVals).size < goodVals.length;

  const gStr = dice.filter((d) => d.kind === 'good').map((d) => d.val).join(', ') || 'none';
  const eStr = dice.filter((d) => d.kind === 'evil').map((d) => d.val).join(', ') || 'none';
  addLog(
    next,
    `Turn ${next.turnNumber}: Rolled Good [${gStr}]${vampReduction ? ` (-${vampReduction} Vampire)` : ''} | Evil [${eStr}]${evilMod < 0 ? ` (${evilMod} Frost Giant Hand)` : ''}.`
  );

  // Check Wandering Monsters (natural Evil Dice doubles, max once per turn, only if >= 2 Evil Dice)
  const evilVals = dice.filter((d) => d.kind === 'evil').map((d) => d.naturalVal);
  const hasDoubles = evilVals.length >= 2 && new Set(evilVals).size < evilVals.length;

  next.phase = 'monster_phase';
  if (hasDoubles) {
    next.turn.wanderingTriggered = true;
    addLog(next, 'Wandering Monster! Natural doubles on Evil Dice (1 damage).');
    queueOrApplyDamage(next, 1, 'Wandering Monster', { kind: 'wandering_done' });
  } else {
    next.turn.wanderingResolved = true;
    checkHorrorBatsAndFinalize(next);
  }

  return next;
}

export function resolveMonsterAttacks(state, rng = defaultRng) {
  if (state.phase !== 'monster_phase' || state.turn.pending.length > 0) return state;
  const next = cloneState(state);
  pushUndo(next);

  const preview = previewMonsterAttacks(next);
  if (preview.corruptRatsWillBoost) {
    next.turn.corruptRatsApplied = true;
    for (const d of next.dice) {
      if (d.kind === 'evil' && d.status === 'unused') {
        d.val = Math.min(6, d.val + 1);
      }
    }
    addLog(next, 'Corrupt Rats triggered: all unused Evil Dice increased by 1 (max 6).');
  }

  next.turn.monstersAttacked = true;
  if (preview.attackers.length > 0) {
    next.turn.attackedThisTurn = true;
  }

  // Apply non-damage triggered effects
  if (preview.spidersTriggered) {
    for (const d of next.dice) {
      if (d.kind === 'good' && d.status === 'unused') {
        d.val = Math.max(1, d.val - 2);
      }
    }
    addLog(next, 'Hunting Spiders triggered: all unused Good Dice reduced by 2 (min 1).');
  }
  if (preview.stunningSpidersCount > 0) {
    next.turn.rangeMod -= preview.stunningSpidersCount;
    addLog(next, `Stunning Spider triggered: -${preview.stunningSpidersCount} Range this turn (min 1).`);
  }
  if (preview.thievesTriggered && next.items.coin > 0) {
    next.items.coin -= 1;
    addLog(next, 'Stealing Thieves (Evil 6): crossed out 1 Gold Coin.');
  }
  if (preview.vodanTriggered) {
    const openChutes = getOpenRockChutes(next.dungeon);
    if (openChutes.length > 0) {
      next.turn.pending.push({ type: 'vodan_chute' });
      addLog(next, 'Vodan, Architect (Evil 1): choose a Rock Chute to mark with X.');
    }
  }
  if (preview.eyeOfAbyssTriggered) {
    next.undoStack = [];
    const drain = rng();
    if (next.xp < drain) {
      next.phase = 'defeat';
      next.outcomeReason = `Eye of the Abyss rolled [${drain}] XP drain, but you only had ${next.xp} XP!`;
      next.turn.pending = [];
      addLog(next, next.outcomeReason);
      return next;
    }
    next.xp -= drain;
    addLog(next, `Eye of the Abyss gaze: rolled [${drain}] and drained ${drain} XP (${next.xp} XP remaining).`);
  }

  const afterInfo = {
    kind: 'monster_attacks_done',
    frozenTriggered: preview.frozenTriggered,
    tritusTriggered: preview.tritusTriggered,
    abyssalOutsiderTriggered: preview.abyssalOutsiderTriggered,
    poisonSerpentCount: preview.poisonSerpentCount,
    linemenGoblinIds: preview.linemenGoblinIds,
    fazDinderIds: preview.fazDinderIds,
  };

  if (preview.totalDamage > 0) {
    const src = preview.attackers.filter((a) => a.dmg > 0).map((a) => `${a.name} (${a.dmg})`).join(', ');
    queueOrApplyDamage(next, preview.totalDamage, src || 'Monsters', afterInfo, { maestroDmg: preview.maestroDmg });
  } else {
    finalizePostMonsterAttacks(next, 0, afterInfo);
  }

  return next;
}

function finalizePostMonsterAttacks(state, dealt, info) {
  if (state.phase === 'defeat') return;
  if (info.frozenTriggered && dealt > 0) {
    const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    if (unusedGood.length === 1) {
      unusedGood[0].status = 'discarded';
      addLog(state, `Frozen Guardian: discarded Good Die [${unusedGood[0].val}].`);
    } else if (unusedGood.length > 1) {
      state.turn.pending.push({ type: 'frozen_guardian_discard', source: 'Frozen Guardian' });
    }
  }
  if (info.tritusTriggered && dealt > 0) {
    state.turn.pending.push({ type: 'king_tritus' });
  }
  if (info.abyssalOutsiderTriggered && dealt > 0 && state.xp > 0) {
    state.xp = Math.max(0, state.xp - 1);
    addLog(state, `Abyssal Outsider: drained 1 earned XP (${state.xp} XP left).`);
  }
  if (info.poisonSerpentCount > 0 && dealt > 0) {
    let poisonedNow = 0;
    for (let i = 0; i < info.poisonSerpentCount; i++) {
      const targetGroup = state.health.groups.find((g) => !g.unlocked && (g.poisoned || 0) < g.size);
      if (targetGroup) {
        targetGroup.poisoned = (targetGroup.poisoned || 0) + 1;
        state.poisonedHpCount = (state.poisonedHpCount || 0) + 1;
        poisonedNow++;
      }
    }
    if (poisonedNow > 0) {
      addLog(state, `Poison Serpent: crossed out & circled ${poisonedNow} unearned + (${state.poisonedHpCount} total).`);
    }
  }
  // Linemen Goblin & Faz Dinder forced diagonal marks
  if (info.linemenGoblinIds && info.linemenGoblinIds.length > 0) {
    for (const mId of info.linemenGoblinIds) {
      const tgts = getForceMarkTargets(state, mId, 1);
      if (tgts.length > 0) {
        state.turn.pending.push({ type: 'force_mark', val: 1, monsterId: mId, source: 'Linemen Goblin' });
        addLog(state, 'Linemen Goblin: choose a space diagonal to it or a [1] to mark [1].');
      } else {
        addLog(state, 'Linemen Goblin: no diagonal space available — taking 1 damage!');
        queueOrApplyDamage(state, 1, 'Linemen Goblin (no diagonal space)', { kind: 'check_turn_end' });
      }
    }
  }
  if (info.fazDinderIds && info.fazDinderIds.length > 0) {
    for (const mId of info.fazDinderIds) {
      const tgts = getForceMarkTargets(state, mId, 3);
      if (tgts.length > 0) {
        state.turn.pending.push({ type: 'force_mark', val: 3, monsterId: mId, source: 'Faz Dinder, Goldfoot', noDamageOnEmpty: true });
        addLog(state, 'Faz Dinder: choose a space diagonal to him or a [3] to mark [3].');
      }
    }
  }
  if (dealt > 0) {
    maybeOfferIvoryCrest(state);
  }
  if (state.phase !== 'defeat') {
    state.phase = 'explore';
    queuePostMonsterPhaseEffects(state);
    addLog(state, 'Monster Phase complete. Activate dice to explore.');
    checkExploreTurnProgress(state);
  }
}

// --- Damage Mitigation Prompt Resolution ---

export function resolveDamageMitigation(state, action) {
  const pend = state.turn.pending[0];
  if (!pend || pend.type !== 'damage_mitigate') return state;
  const next = cloneState(state);
  pushUndo(next);
  const p = next.turn.pending[0];

  if (action.type === 'maestro_coin') {
    if (!p.maestroDmg || p.maestroDmg <= 0 || next.items.coin <= 0) return state;
    next.items.coin -= 1;
    const red = Math.min(2, p.maestroDmg);
    p.maestroDmg = Math.max(0, p.maestroDmg - red);
    p.amount = Math.max(0, p.amount - red);
    addLog(next, `Spent 1 Coin against The Maestro: reduced damage by ${red} (${p.amount} remaining).`);
    if (p.amount <= 0) {
      next.turn.pending.shift();
      if (p.onAfter) runAfterDamage(next, 0, p.onAfter);
    }
    return next;
  }

  if (action.type === 'use_relic') {
    const hero = getHero(next);
    const rDef = getRelicDef(hero, action.relicId);
    const rSt = next.relics[action.relicId];
    if (!rDef || !rSt || !rSt.unlocked || rSt.chargesLeft <= 0 || next.turn.relicOncePerTurnUsed[action.relicId]) {
      return state;
    }
    const base = getRelicBaseId(rDef);
    const activeDice = next.dice.filter((d) => d.status !== 'sacrificed' && d.status !== 'discarded');
    let block = 0;
    if (base === 'enchanted_chainmail') block = 1;
    else if (base === 'heirloom_platemail') block = 2;
    else if (base === 'heavy_platemail') {
      block = p.amount;
      next.turn.heavyPlatemailActive = true;
    } else if (base === 'scarlet_tunic') {
      block = activeDice.filter((d) => d.val % 2 === 0).length;
      if (block <= 0) return state;
    } else if (base === 'runed_shield') {
      const req = rDef.reqVal || 6;
      const hasReq = activeDice.some((d) => d.val === req);
      block = hasReq ? 2 : 1;
    } else if (base === 'shadow_cloak') {
      const goodSum = activeDice.filter((d) => d.kind === 'good').reduce((s, d) => s + d.val, 0);
      const evilSum = activeDice.filter((d) => d.kind === 'evil').reduce((s, d) => s + d.val, 0);
      if (goodSum <= evilSum) return state;
      block = p.amount;
      next.turn.shadowCloakActive = true;
    } else if (base === 'heirloom_shield') {
      const req = rDef.reqVal || 6;
      const hasReq = activeDice.some((d) => d.val === req);
      if (!hasReq) return state;
      block = p.amount;
      next.turn.heirloomShieldActive = true;
    } else if (base === 'smoke_amulet') {
      if (p.source !== 'Wandering Monster') return state;
      block = p.amount;
      for (const d of next.dice) {
        if (d.kind === 'evil' && d.status === 'unused') d.status = 'discarded';
      }
      next.turn.wanderingTriggered = false;
    } else {
      return state;
    }
    rSt.chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[action.relicId] = true;
    p.amount = Math.max(0, p.amount - block);
    addLog(
      next,
      base === 'smoke_amulet'
        ? 'Used Smoke Amulet: discarded all Evil Dice and cancelled Wandering Monster!'
        : `Used ${rDef.name}: ignored ${block} damage.`
    );
    if (p.amount <= 0) {
      next.turn.pending.shift();
      if (p.onAfter) runAfterDamage(next, 0, p.onAfter);
    }
    return next;
  }

  if (action.type === 'accept') {
    next.turn.pending.shift();
    const dealt = applyDamageRaw(next, p.amount, p.source);
    if (next.phase !== 'defeat' && p.onAfter) {
      runAfterDamage(next, dealt, p.onAfter);
    }
    return next;
  }

  return state;
}

// --- Items & Health ---

export function useHealthPotion(state) {
  if (state.items.health_potion <= 0) return state;
  const hp = getHealthSummary(state);
  if (hp.nextLockedIdx === -1) return state;
  if (state.phase === 'victory' || state.phase === 'defeat') return state;
  const next = cloneState(state);
  if (next.dungeon) pushUndo(next);
  next.items.health_potion -= 1;
  const g = next.health.groups[hp.nextLockedIdx];
  g.unlocked = true;
  addLog(next, `Used Health Potion: unlocked +${g.size} Health group.`);
  return next;
}

export function useIntellectPotion(state) {
  if ((state.items.intellect_potion || 0) <= 0) return state;
  if (state.phase === 'victory' || state.phase === 'defeat') return state;
  const next = cloneState(state);
  if (next.dungeon) pushUndo(next);
  next.items.intellect_potion -= 1;
  awardXpAndUnlockBonuses(next, 2, true);
  addLog(next, `Used Intellect Potion: gained +2 XP (total ${next.xp} XP).`);
  return next;
}

export function useStrengthPotion(state) {
  if ((state.items.strength_potion || 0) <= 0) return state;
  if (!state.dungeon || state.dungeon.strengthBreak) return state;
  if (state.phase === 'victory' || state.phase === 'defeat') return state;
  const next = cloneState(state);
  pushUndo(next);
  next.items.strength_potion -= 1;
  next.dungeon.strengthBreak = true;
  addLog(next, 'Used Strength Potion: gained Break 5+ for the rest of this dungeon!');
  return next;
}

export function useSpeedPotion(state, r, c, val, rng = defaultRng) {
  if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
  if ((state.items.speed_potion || 0) <= 0) return state;
  if (val !== 1 && val !== 2 && val !== 3) return state;
  const targets = getAllOpenTargets(state);
  if (!targets.some((t) => t.r === r && t.c === c)) return state;
  const next = cloneState(state);
  pushUndo(next);
  next.items.speed_potion -= 1;
  addLog(next, `Used Speed Potion: marked [${val}] at (${r + 1},${c + 1}).`);
  placeFreeMark(next, r, c, val, 'Speed Potion', rng);
  return next;
}

export function useCoin(state, dieId, delta) {
  if (state.items.coin <= 0) return state;
  if (delta !== 1 && delta !== -1) return state;
  // Cannot modify dice to avoid Wandering Monsters (handled before monster_phase pause)
  if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;

  // Allow modifying Spike Pit reroll if pending
  const pend = state.turn.pending[0];
  if (pend && pend.type === 'spike_pit' && dieId === 'spike_pit') {
    const nv = pend.rolledVal + delta;
    if (nv < 1 || nv > 6) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.items.coin -= 1;
    next.turn.pending[0].rolledVal = nv;
    addLog(next, `Spent 1 Coin on Spike Pit roll (${pend.rolledVal} → ${nv}).`);
    return next;
  }

  const die = state.dice.find((d) => d.id === dieId && d.status === 'unused');
  if (!die) return state;
  const nv = die.val + delta;
  if (nv < 1 || nv > 6) return state;
  const next = cloneState(state);
  pushUndo(next);
  next.items.coin -= 1;
  const nd = next.dice.find((d) => d.id === dieId);
  nd.val = nv;
  addLog(next, `Spent 1 Coin: ${nd.kind === 'good' ? 'Good' : 'Evil'} Die ${die.val} → ${nv}.`);
  return next;
}

// --- Hero Abilities ---

export function useHeroAbility(state, params = {}, rng = defaultRng) {
  if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
  const hero = getHero(state);
  const ab = hero.ability.id;

  // Flynn's Finesse: flip a Good Die once per turn (no sacrifice)
  if (ab === 'finesse') {
    if (state.turn.finesseUsed) return state;
    const die = state.dice.find((d) => d.id === params.targetDieId && d.kind === 'good' && d.status === 'unused');
    if (!die) return state;
    const next = cloneState(state);
    pushUndo(next);
    const nd = next.dice.find((d) => d.id === die.id);
    const oldVal = nd.val;
    nd.val = 7 - nd.val;
    next.turn.finesseUsed = true;
    addLog(next, `Finesse: flipped Good Die ${oldVal} → ${nd.val}.`);
    return next;
  }

  // Krete & Kreeg's Two of a Kind: when natural doubles are rolled, change any one other die to match them (1/turn)
  if (ab === 'two_of_a_kind') {
    if (state.turn.twoOfAKindUsed || !state.turn.wanderingResolved || state.turn.pending.length > 0) return state;
    const doublesVals = state.turn.naturalDoublesVals || [];
    if (doublesVals.length === 0) return state;
    const matchVal = Number(params.matchVal ?? doublesVals[0]);
    if (!doublesVals.includes(matchVal)) return state;
    const die = state.dice.find((d) => d.id === params.targetDieId && d.status === 'unused' && d.val !== matchVal);
    if (!die) return state;
    const next = cloneState(state);
    pushUndo(next);
    const nd = next.dice.find((d) => d.id === die.id);
    const oldVal = nd.val;
    nd.val = matchVal;
    next.turn.twoOfAKindUsed = true;
    addLog(next, `Two of a Kind: changed ${nd.kind} Die [${oldVal} → ${matchVal}] to match natural doubles.`);
    return next;
  }

  // Drok's Ground Shake: immediately after Wandering Monsters, reroll any number of Evil Dice (1/turn)
  if (ab === 'ground_shake') {
    if (state.phase !== 'monster_phase' || state.turn.monstersAttacked || state.turn.groundShakeUsed || state.turn.pending.length > 0) {
      return state;
    }
    const ids = Array.isArray(params.dieIds) ? params.dieIds : [];
    const valid = ids
      .map((id) => state.dice.find((d) => d.id === id && d.kind === 'evil' && d.status === 'unused'))
      .filter(Boolean);
    if (valid.length === 0) return state;
    const next = cloneState(state);
    next.undoStack = [];
    const changes = [];
    for (const d of valid) {
      const nd = next.dice.find((x) => x.id === d.id);
      const oldVal = nd.val;
      nd.val = rng();
      changes.push(`[${oldVal}→${nd.val}]`);
    }
    next.turn.groundShakeUsed = true;
    addLog(next, `Ground Shake: rerolled Evil Dice ${changes.join(', ')}.`);
    return next;
  }

  // All other hero abilities sacrifice an unused Good Die
  const sac = state.dice.find((d) => d.id === params.sacrificeDieId && d.kind === 'good' && d.status === 'unused');
  if (!sac) return state;

  if (ab === 'trick_shot') {
    const next = cloneState(state);
    pushUndo(next);
    next.dice.find((d) => d.id === sac.id).status = 'sacrificed';
    next.turn.rangeMod += 2;
    next.turn.rangeThroughMonsters = true;
    addLog(next, `Trick Shot: sacrificed Good [${sac.val}] for +2 Range & shoot through monsters this turn.`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (ab === 'beam_of_energy') {
    const tgt = state.dice.find((d) => d.id === params.targetDieId && d.status === 'unused' && d.id !== sac.id);
    if (!tgt || tgt.val > 3) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.dice.find((d) => d.id === sac.id).status = 'sacrificed';
    const nt = next.dice.find((d) => d.id === tgt.id);
    const oldVal = nt.val;
    nt.val = oldVal * 2;
    addLog(next, `Beam of Energy: sacrificed Good [${sac.val}] to double ${nt.kind} [${oldVal} → ${nt.val}].`);
    return next;
  }

  if (ab === 'channeled_rage') {
    const delta = params.delta === 1 ? 1 : 2;
    const tgt = state.dice.find((d) => d.id === params.targetDieId && d.status === 'unused' && d.id !== sac.id);
    if (!tgt || tgt.val >= 6) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.dice.find((d) => d.id === sac.id).status = 'sacrificed';
    const nt = next.dice.find((d) => d.id === tgt.id);
    const oldVal = nt.val;
    nt.val = Math.min(6, oldVal + delta);
    addLog(next, `Channeled Rage: sacrificed Good [${sac.val}] to boost ${nt.kind} [${oldVal} → ${nt.val}].`);
    return next;
  }

  if (ab === 'beacon_of_light') {
    const tgt = state.dice.find((d) => d.id === params.targetDieId && d.status === 'unused' && d.id !== sac.id);
    if (!tgt || tgt.val >= 6) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.dice.find((d) => d.id === sac.id).status = 'sacrificed';
    const nt = next.dice.find((d) => d.id === tgt.id);
    const oldVal = nt.val;
    nt.val = Math.min(6, oldVal + sac.val);
    addLog(next, `Beacon of Light: sacrificed Good [${sac.val}] to add to ${nt.kind} [${oldVal} → ${nt.val}].`);
    return next;
  }

  if (ab === 'blade_and_claw') {
    // Increase upDieId by 1 and/or decrease downDieId by 1 (neither can be sac; must do at least one)
    const up = params.upDieId ? state.dice.find((d) => d.id === params.upDieId && d.status === 'unused' && d.id !== sac.id && d.val < 6) : null;
    const down = params.downDieId ? state.dice.find((d) => d.id === params.downDieId && d.status === 'unused' && d.id !== sac.id && d.val > 1) : null;
    if (!up && !down) return state;
    if (up && down && up.id === down.id) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.dice.find((d) => d.id === sac.id).status = 'sacrificed';
    const parts = [];
    if (up) {
      const nu = next.dice.find((d) => d.id === up.id);
      parts.push(`${nu.kind} [${nu.val}→${nu.val + 1}]`);
      nu.val += 1;
    }
    if (down) {
      const nd = next.dice.find((d) => d.id === down.id);
      parts.push(`${nd.kind} [${nd.val}→${nd.val - 1}]`);
      nd.val -= 1;
    }
    addLog(next, `Blade and Claw: sacrificed Good [${sac.val}] (${parts.join(', ')}).`);
    return next;
  }

  return state;
}

// --- XP Reroll Bonuses ---

export function useXpReroll(state, kind, dieIds, rng = defaultRng) {
  if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
  const ids = Array.isArray(dieIds) ? dieIds : [dieIds];
  if (ids.length === 0) return state;

  if (kind === 'good') {
    if (!state.hasRerollGood || state.turn.xpRerollGoodUsed) return state;
    const d = state.dice.find((x) => x.id === ids[0] && x.kind === 'good' && x.status === 'unused');
    if (!d) return state;
    const next = cloneState(state);
    // Rerolls involve randomness, so clear undo stack after reroll!
    next.undoStack = [];
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = rng();
    next.turn.xpRerollGoodUsed = true;
    addLog(next, `XP Bonus Reroll Good: [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (kind === 'evil') {
    if (!state.hasRerollEvil || state.turn.xpRerollEvilUsed) return state;
    const d = state.dice.find((x) => x.id === ids[0] && x.kind === 'evil' && x.status === 'unused');
    if (!d) return state;
    const next = cloneState(state);
    next.undoStack = [];
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = rng();
    next.turn.xpRerollEvilUsed = true;
    addLog(next, `XP Bonus Reroll Evil: [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (kind === 'all') {
    if (!state.hasRerollAll || state.turn.xpRerollAllUsed) return state;
    const valid = ids
      .map((id) => state.dice.find((x) => x.id === id && x.status === 'unused'))
      .filter(Boolean);
    if (valid.length === 0) return state;
    const next = cloneState(state);
    next.undoStack = [];
    const changes = [];
    for (const d of valid) {
      const nd = next.dice.find((x) => x.id === d.id);
      const oldVal = nd.val;
      nd.val = rng();
      changes.push(`${nd.kind}[${oldVal}→${nd.val}]`);
    }
    next.turn.xpRerollAllUsed = true;
    addLog(next, `XP Bonus Reroll All: ${changes.join(', ')}.`);
    return next;
  }

  return state;
}

// --- Relics ---

export function useRelic(state, relicId, params = {}, rng = defaultRng) {
  const hero = getHero(state);
  const rDef = getRelicDef(hero, relicId);
  const rSt = state.relics[relicId];
  if (!rDef || !rSt || !rSt.unlocked || rSt.chargesLeft <= 0) return state;
  const base = getRelicBaseId(rDef);

  if (base === 'ring_of_good_fortune') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.kind === 'good' && x.status === 'unused');
    if (!d) return state;
    const next = cloneState(state);
    next.undoStack = [];
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = rng();
    addLog(next, `Ring of Good Fortune: rerolled Good [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (base === 'ring_of_confounding') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    const unusedEvil = state.dice.filter((x) => x.kind === 'evil' && x.status === 'unused');
    if (unusedEvil.length === 0) return state;
    const next = cloneState(state);
    next.undoStack = [];
    next.relics[relicId].chargesLeft -= 1;
    const changes = [];
    for (const d of next.dice) {
      if (d.kind === 'evil' && d.status === 'unused') {
        const oldVal = d.val;
        d.val = rng();
        changes.push(`[${oldVal}→${d.val}]`);
      }
    }
    addLog(next, `Ring of Confounding: rerolled all Evil Dice ${changes.join(', ')}.`);
    return next;
  }

  if (base === 'saras_amulet' || base === 'smoke_amulet') {
    if (state.phase !== 'monster_phase' || state.turn.monstersAttacked) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    for (const d of next.dice) {
      if (d.kind === 'evil' && d.status === 'unused') d.status = 'discarded';
    }
    addLog(next, `${rDef.name}: discarded all Evil Dice this turn!`);
    return next;
  }

  if (base === 'wand_of_growth') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.status === 'unused' && x.val < 6);
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = Math.min(6, nd.val + 1);
    addLog(next, `Wand of Growth: increased ${nd.kind} Die [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (base === 'elder_salve') {
    if (params.choice === 'health_potion') {
      const next = cloneState(state);
      if (next.dungeon) pushUndo(next);
      next.relics[relicId].chargesLeft -= 1;
      next.items.health_potion += 1;
      addLog(next, 'Elder Salve: gained 1 Health Potion.');
      return next;
    }
    if (params.choice === 'reduce_evil') {
      if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
      const d = state.dice.find((x) => x.id === params.dieId && x.kind === 'evil' && x.status === 'unused' && x.val > 1);
      if (!d) return state;
      const next = cloneState(state);
      pushUndo(next);
      next.relics[relicId].chargesLeft -= 1;
      const nd = next.dice.find((x) => x.id === d.id);
      nd.val -= 1;
      addLog(next, `Elder Salve: reduced Evil Die [${d.val} → ${nd.val}].`);
      return next;
    }
    return state;
  }

  if (base === 'improved_salve') {
    if (params.choice === 'health_potion') {
      const next = cloneState(state);
      if (next.dungeon) pushUndo(next);
      next.relics[relicId].chargesLeft -= 1;
      next.items.health_potion += 1;
      addLog(next, 'Improved Salve: gained 1 Health Potion.');
      return next;
    }
    if (params.choice === 'increase_evil') {
      if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
      const delta = params.delta === 2 ? 2 : 1;
      const d = state.dice.find((x) => x.id === params.dieId && x.kind === 'evil' && x.status === 'unused' && x.val < 6);
      if (!d) return state;
      const next = cloneState(state);
      pushUndo(next);
      next.relics[relicId].chargesLeft -= 1;
      const nd = next.dice.find((x) => x.id === d.id);
      const oldVal = nd.val;
      nd.val = Math.min(6, nd.val + delta);
      addLog(next, `Improved Salve: increased Evil Die [${oldVal} → ${nd.val}].`);
      return next;
    }
    return state;
  }

  if (base === 'holy_ward') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.kind === 'evil' && x.status === 'unused' && x.val > 1);
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    nd.val -= 1;
    addLog(next, `Holy Ward: decreased Evil Die [${d.val} → ${nd.val}].`);
    return next;
  }

  if (base === 'bracers_of_strength') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (state.turn.relicOncePerTurnUsed[relicId]) return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.status === 'unused' && x.val < 6);
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[relicId] = true;
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = Math.min(6, nd.val + 2);
    addLog(next, `Bracers of Strength: increased ${nd.kind} Die [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (base === 'bone_helm') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (!state.turn.attackedThisTurn) return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.status === 'unused' && x.val < 6);
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = Math.min(6, nd.val + 1);
    addLog(next, `Bone Helm: increased ${nd.kind} Die [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (base === 'spiked_helm') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    if (!state.turn.attackedThisTurn) return state;
    const unused = state.dice.filter((x) => x.status === 'unused');
    if (unused.length === 0) return state;
    const minVal = Math.min(...unused.map((x) => x.val));
    const d = unused.find((x) => x.id === params.dieId && x.val === minVal) || unused.find((x) => x.val === minVal);
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.dice.find((x) => x.id === d.id).status = 'used';
    next.turn.pending.push({ type: 'repeat_mark', val: d.val, remaining: 2, source: 'Spiked Helm', dieId: d.id });
    addLog(next, `Spiked Helm: mark lowest Die [${d.val}] twice using your weapons!`);
    return next;
  }

  if (base === 'rescued_fairy') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    const eligible = getFairyEligibleItems(state);
    const target = eligible.find((it) => it.id === params.itemId);
    if (!target) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    const it = getItemById(next.dungeon, target.id);
    it.collected = true;
    next.items[it.kind] = (next.items[it.kind] || 0) + it.amount;
    next.dungeon.itemsCollectedHere = (next.dungeon.itemsCollectedHere || 0) + 1;
    addLog(next, `Rescued Fairy: collected ${it.amount > 1 ? `${it.amount}× ` : ''}${it.kind.replace('_', ' ')}!`);
    if (it.kind === 'coin') {
      const sc = findUnlockedRelicByBase(next, 'scarlet_crest');
      if (sc && next.dice.some((d) => d.kind === 'good' && d.status === 'used')) {
        next.turn.pending.push({ type: 'scarlet_crest', relicId: sc.rDef.id });
      }
    }
    return next;
  }

  if (base === 'frost_giant_hand') {
    if (!state.dungeon || state.phase === 'victory' || state.phase === 'defeat') return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.nextTurnEvilDiceMod = (next.nextTurnEvilDiceMod || 0) - 1;
    addLog(next, 'Frost Giant Hand: next turn will roll 1 fewer Evil Die.');
    return next;
  }

  if (base === 'gabriels_timepiece') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (state.turn.gabrielTimepieceActive) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.gabrielTimepieceActive = true;
    addLog(next, "Gabriel's Timepiece activated: you may mark each Good Die twice this turn!");
    return next;
  }

  if (base === 'love_letter') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (state.turn.ignoreNonBossAbilities) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.ignoreNonBossAbilities = true;
    addLog(next, "Love Letter activated: ignoring all non-boss monsters' abilities this turn!");
    return next;
  }

  if (base === 'destiny_mirror') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.status === 'unused');
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = 7 - nd.val;
    addLog(next, `Destiny Mirror: flipped ${nd.kind} Die [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (base === 'wind_up_golem') {
    if (state.phase !== 'explore') return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.kind === 'good' && x.status === 'used');
    if (!d) return state;
    const next = cloneState(state);
    next.undoStack = [];
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    nd.val = rng();
    nd.status = 'unused';
    addLog(next, `Wind-up Golem: rerolled activated Good Die → [${nd.val}] (usable again!).`);
    return next;
  }

  if (base === 'shadow_cloak') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (state.turn.relicOncePerTurnUsed[relicId]) return state;
    const goodSum = state.dice.filter((d) => d.kind === 'good' && d.status !== 'sacrificed' && d.status !== 'discarded').reduce((s, d) => s + d.val, 0);
    const evilSum = state.dice.filter((d) => d.kind === 'evil' && d.status !== 'sacrificed' && d.status !== 'discarded').reduce((s, d) => s + d.val, 0);
    if (goodSum <= evilSum) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[relicId] = true;
    next.turn.shadowCloakActive = true;
    addLog(next, `Shadow Cloak activated (Good ${goodSum} > Evil ${evilSum}): ignoring all damage this turn!`);
    return next;
  }

  if (base === 'heirloom_shield') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (state.turn.relicOncePerTurnUsed[relicId]) return state;
    const req = rDef.reqVal || 6;
    const hasReq = state.dice.some((d) => d.status !== 'sacrificed' && d.status !== 'discarded' && d.val === req);
    if (!hasReq) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[relicId] = true;
    next.turn.heirloomShieldActive = true;
    addLog(next, `Heirloom Shield activated (${req} in pool): ignoring all damage this turn!`);
    return next;
  }

  if (base === 'heavy_platemail') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (state.turn.heavyPlatemailActive) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[relicId] = true;
    next.turn.heavyPlatemailActive = true;
    addLog(next, 'Heavy Platemail activated: ignoring all damage for the rest of this turn!');
    return next;
  }

  if (base === 'festarios_spyglass') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    if (state.turn.ignoreOneWall) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.ignoreOneWall = true;
    addLog(next, "Festario's Spyglass: may ignore 1 wall or locked door when counting range this turn!");
    return next;
  }

  if (base === 'heartstring_lute' || base === 'lute') {
    if (state.phase !== 'monster_phase' || state.turn.monstersAttacked) return state;
    const req = rDef.reqVal || 4;
    const count = state.dice.filter((d) => d.status !== 'sacrificed' && d.status !== 'discarded' && d.val === req).length;
    if (count <= 0) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    if (base === 'heartstring_lute') {
      next.turn.luteNullifyAll = (next.turn.luteNullifyAll || 0) + count;
      addLog(next, `Heartstring Lute: ${count}× [${req}] in pool — ${count} monster(s) deal no damage this turn!`);
    } else {
      next.turn.luteNullifyNonBoss = (next.turn.luteNullifyNonBoss || 0) + count;
      addLog(next, `Lute: ${count}× [${req}] in pool — ${count} non-boss monster(s) deal no damage this turn!`);
    }
    return next;
  }

  if (base === 'liars_lyre') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    const gDie = state.dice.find((x) => x.id === params.goodDieId && x.kind === 'good' && x.status === 'unused');
    const eDie = state.dice.find((x) => x.id === params.evilDieId && x.kind === 'evil' && x.status === 'unused');
    if (!gDie || !eDie || gDie.val === eDie.val) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    const ng = next.dice.find((x) => x.id === gDie.id);
    const ne = next.dice.find((x) => x.id === eDie.id);
    const tmp = ng.val;
    ng.val = ne.val;
    ne.val = tmp;
    addLog(next, `Liar's Lyre: swapped Good [${tmp}→${ng.val}] with Evil [${ng.val}→${ne.val}].`);
    return next;
  }

  if (base === 'wand_of_shrinking') {
    if (state.phase !== 'monster_phase' && state.phase !== 'explore') return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.status === 'unused' && x.val > 1);
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = Math.max(1, nd.val - 1);
    addLog(next, `Wand of Shrinking: decreased ${nd.kind} Die [${oldVal} → ${nd.val}].`);
    return next;
  }

  if (base === 'ring_of_repeat') {
    if ((state.phase !== 'monster_phase' && state.phase !== 'explore') || !state.turn.wanderingResolved) return state;
    const unused = state.dice.filter((x) => x.status === 'unused');
    const freq = {};
    for (const d of unused) freq[d.val] = (freq[d.val] || 0) + 1;
    const matching = unused.filter((d) => freq[d.val] >= 2);
    if (matching.length === 0) return state;
    const next = cloneState(state);
    next.undoStack = [];
    next.relics[relicId].chargesLeft -= 1;
    const changes = [];
    for (const m of matching) {
      const nd = next.dice.find((x) => x.id === m.id);
      const oldVal = nd.val;
      nd.val = rng();
      changes.push(`${nd.kind}[${oldVal}→${nd.val}]`);
    }
    addLog(next, `Ring of Repeat: rerolled matching dice ${changes.join(', ')}.`);
    return next;
  }

  if (base === 'lucky_helm') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    if (!state.turn.attackedThisTurn) return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.status === 'unused');
    const { r, c } = params;
    if (!d) return state;
    const targets = getLuckyHelmTargets(state, d);
    if (!targets.some((t) => t.r === r && t.c === c)) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.dice.find((x) => x.id === d.id).status = 'used';
    next.turn.lastMarkedDieId = d.id;
    addLog(next, `Lucky Helm: marked [${d.val}] next to item at (${r + 1},${c + 1}).`);
    completeMarkCell(next, r, c, d.id, null, d.val, { freeSource: 'Lucky Helm' }, rng);
    return next;
  }

  if (base === 'old_boots') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    if (state.turn.relicOncePerTurnUsed[relicId]) return state;
    const { r, c } = params;
    const targets = getAdjacentToMarkedTargets(state, false);
    if (!targets.some((t) => t.r === r && t.c === c)) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[relicId] = true;
    addLog(next, `Old Boots: marked [2] at (${r + 1},${c + 1}).`);
    placeFreeMark(next, r, c, 2, 'Old Boots', rng);
    return next;
  }

  if (base === 'chalk') {
    if (!state.dungeon || state.phase === 'victory' || state.phase === 'defeat') return state;
    const { r, c } = params;
    const cell = getCell(state.dungeon, r, c);
    if (!cell || cell.mark === null || cell.wild || cell.crushed) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    getCell(next.dungeon, r, c).wild = true;
    addLog(next, `Chalk: circled (${r + 1},${c + 1}) as wildcard for sequential paths!`);
    return next;
  }

  if (base === 'wyrm_egg') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    const completedCount = Object.keys(state.completedDungeons || {}).length;
    if (completedCount <= 0) return state;
    if (getWyrmEggTargets(state).length === 0) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.pending.push({ type: 'wyrm_egg', remaining: completedCount });
    addLog(next, `Wyrm Egg: choose ${completedCount} Free space(s) up to 3 Range!`);
    return next;
  }

  if (base === 'wand_of_repeat') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    if (state.turn.relicOncePerTurnUsed[relicId]) return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.status === 'unused');
    if (!d) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[relicId] = true;
    next.dice.find((x) => x.id === d.id).status = 'used';
    next.turn.pending.push({ type: 'repeat_mark', val: d.val, remaining: 2, source: 'Wand of Repeat', dieId: d.id });
    addLog(next, `Wand of Repeat: mark [${d.val}] twice using your weapons!`);
    return next;
  }

  if (base === 'steam_powered_boots') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    const { r, c } = params;
    const targets = getAdjacentToMarkedTargets(state, false);
    if (!targets.some((t) => t.r === r && t.c === c)) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    addLog(next, `Steam-Powered Boots: marked [1] at (${r + 1},${c + 1}).`);
    placeFreeMark(next, r, c, 1, 'Steam-Powered Boots', rng);
    return next;
  }

  if (base === 'cursed_statue_any' || base === 'cursed_statue_adj') {
    if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
    const { r, c, val } = params;
    if (!val || val < 1 || val > 6) return state;
    const targets = base === 'cursed_statue_any' ? getAllOpenTargets(state) : getAdjacentToMarkedTargets(state, true);
    if (!targets.some((t) => t.r === r && t.c === c)) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    addLog(next, `Cursed Statue: marked [${val}] at (${r + 1},${c + 1}) (taking 2 damage).`);
    placeFreeMark(next, r, c, val, 'Cursed Statue', rng);
    if (next.phase !== 'victory' && next.phase !== 'defeat' && next.phase !== 'reward_choice' && next.phase !== 'select_dungeon') {
      queueOrApplyDamage(next, 2, 'Cursed Statue', { kind: 'check_turn_end' });
    }
    return next;
  }

  if (base === 'cursed_orb') {
    if (!state.dungeon || (state.phase !== 'explore' && state.phase !== 'monster_phase' && state.phase !== 'pre_roll') || state.turn.pending.length > 0) return state;
    const col = Number(params.col);
    const eligible = getCursedOrbColumns(state);
    if (!eligible.includes(col)) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    if (!Array.isArray(next.dungeon.bonusCompletedCols)) next.dungeon.bonusCompletedCols = [];
    next.dungeon.bonusCompletedCols.push(col);
    addLog(next, `Cursed Orb: dotted Column ${col + 1} as explored (taking 2 damage).`);
    queueOrApplyDamage(next, 2, 'Cursed Orb', { kind: 'check_turn_end' });
    return next;
  }

  if (base === 'great_ale') {
    if ((state.phase !== 'monster_phase' && state.phase !== 'explore') || state.turn.pending.length > 0) return state;
    if (params.mode === 'boost_all') {
      const boostable = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused' && d.val < 6);
      if (boostable.length === 0) return state;
      const next = cloneState(state);
      pushUndo(next);
      next.relics[relicId].chargesLeft -= 1;
      for (const d of next.dice) {
        if (d.kind === 'good' && d.status === 'unused') d.val = Math.min(6, d.val + 1);
      }
      addLog(next, 'Great Ale: increased all unused Good Dice by 1 (max 6).');
      return next;
    }
    if (params.mode === 'set_one') {
      const val = Number(params.val);
      if (!val || val < 1 || val > 6) return state;
      const d = state.dice.find((x) => x.id === params.dieId && x.kind === 'good' && x.status === 'unused' && x.val !== val);
      if (!d) return state;
      const next = cloneState(state);
      pushUndo(next);
      next.relics[relicId].chargesLeft -= 1;
      const nd = next.dice.find((x) => x.id === d.id);
      const oldVal = nd.val;
      nd.val = val;
      addLog(next, `Great Ale: changed Good Die [${oldVal} → ${val}].`);
      return next;
    }
    return state;
  }

  if (base === 'ring_of_trickery') {
    if ((state.phase !== 'monster_phase' && state.phase !== 'explore') || state.turn.pending.length > 0) return state;
    const d = state.dice.find((x) => x.id === params.dieId && x.kind === 'evil' && x.status === 'unused');
    if (!d) return state;
    const next = cloneState(state);
    next.undoStack = [];
    next.relics[relicId].chargesLeft -= 1;
    const nd = next.dice.find((x) => x.id === d.id);
    const oldVal = nd.val;
    nd.val = rng();
    addLog(next, `Ring of Trickery: rerolled Evil Die [${oldVal} → ${nd.val}].`);
    return next;
  }

  return state;
}

// --- Range & Targeting ---

export function getCursedOrbColumns(state) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const done = new Set(getCompletedColumns(dungeon));
  const res = [];
  for (let c = 0; c < dungeon.width; c++) {
    if (done.has(c)) continue;
    if (dungeon.crushedCols && dungeon.crushedCols.includes(c)) continue;
    let hasWhite = false;
    for (let r = 0; r < dungeon.height; r++) {
      const cell = dungeon.cells[r][c];
      if (cell.crushed) continue;
      if (
        cell.type === 'empty' ||
        cell.type === 'trap' ||
        cell.type === 'plate' ||
        (cell.type === 'chute' && !cell.blockedX) ||
        (cell.type === 'chasm' && cell.bridged)
      ) {
        hasWhite = true;
        break;
      }
    }
    if (hasWhite) res.push(c);
  }
  return res;
}

export function getSwarmingNestTargets(state) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const res = [];
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (cell && cell.type === 'empty' && cell.mark === null && !cell.crushed) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

export function hasDoublesInPool(state) {
  const active = (state.dice || []).filter((d) => d.status !== 'sacrificed' && d.status !== 'discarded');
  const seen = new Set();
  for (const d of active) {
    if (seen.has(d.val)) return true;
    seen.add(d.val);
  }
  return false;
}

export function isTwinGriffinsAdjacent(dungeon, r, c) {
  return dungeon.monsters.some((m) => !m.defeated && m.defId === 'twin_griffins' && isAdjacentToMonster(dungeon, r, c, m));
}

export function isRangeBlocker(state, r, c) {
  const dungeon = state.dungeon;
  const cell = getCell(dungeon, r, c);
  if (!cell) return true;
  if (cell.crushed) return true;
  if (cell.type === 'void') return true;
  if (cell.type === 'wall') return cell.mark === null;
  if (cell.type === 'locked') return cell.mark === null;
  if (cell.type === 'combo_lock') return cell.mark === null;
  if (cell.type === 'chasm') return !cell.bridged;
  if (cell.type === 'chute' && cell.blockedX) return true;
  if (cell.type === 'trap') return cell.mark === null;
  if (cell.type === 'item') {
    const it = getItemById(dungeon, cell.itemId);
    return it ? !it.collected : true;
  }
  if (cell.type === 'lever') {
    const lv = getLeverById(dungeon, cell.leverId);
    return lv ? !lv.used : true;
  }
  if (cell.type === 'monster') {
    if (state.turn.rangeThroughMonsters) return false;
    const mon = getMonsterById(dungeon, cell.monsterId);
    return mon ? !mon.defeated : true;
  }
  return false;
}

export function isTheraBlocked(state, r, c) {
  const dungeon = state.dungeon;
  const thera = dungeon.monsters.find((m) => !m.defeated && m.defId === 'thera');
  if (!thera) return false;
  const aliveShades = dungeon.monsters.some((m) => !m.defeated && m.defId === 'horror_shade');
  if (!aliveShades) return false;
  return isAdjacentToMonster(dungeon, r, c, thera);
}

export function isHinVakaAdjacent(dungeon, r, c) {
  const hv = dungeon.monsters.find((m) => !m.defeated && m.defId === 'hin_vaka');
  if (!hv) return false;
  return isAdjacentToMonster(dungeon, r, c, hv);
}

export function canPayHinVakaSacrifice(state, excludeDieId = null) {
  return state.dice.some((d) => d.status === 'unused' && d.val === 6 && d.id !== excludeDieId);
}

export function isCellNormallyMarkable(state, r, c, opts = {}) {
  const cell = getCell(state.dungeon, r, c);
  if (!cell) return false;
  if (cell.crushed) return false;
  if (cell.mark !== null) return false;
  if (isTheraBlocked(state, r, c)) return false;

  // Shallow Grave trap (The Hungry Isles): cannot place an Evil Die here
  if (cell.type === 'trap' && opts.dieKind === 'evil') {
    const region = getRegion(state);
    const trapBase = region.trap ? (region.trap.baseId || region.trap.id) : '';
    if (trapBase === 'shallow_grave') return false;
  }

  // Hin Vaka, 3rd Sword (The Hungry Isles Boss): must sacrifice a 6 to mark an adjacent space
  if (!opts.ignoreHinVaka && isHinVakaAdjacent(state.dungeon, r, c)) {
    if (!canPayHinVakaSacrifice(state, opts.dieId || null)) return false;
  }

  // Twin Griffins (Belgor Mountain Boss): must have doubles in your dice pool to mark adjacent
  if (!opts.ignoreTwinGriffins && isTwinGriffinsAdjacent(state.dungeon, r, c)) {
    if (!hasDoublesInPool(state)) return false;
  }

  if (cell.type === 'empty' || cell.type === 'trap' || cell.type === 'plate') return true;
  if (cell.type === 'chute' && !cell.blockedX) return true;
  if (cell.type === 'chasm' && cell.bridged) return true;
  if (cell.type === 'combo_lock') return Boolean(opts.teleport) || hasComboDiceInPool(state, cell.comboReq);
  if (opts.allowWall && cell.type === 'wall' && !cell.slidWall) return true;
  if (opts.allowLocked && cell.type === 'locked') return true;
  return false;
}

export function getRangeAnchors(state) {
  const dungeon = state.dungeon;
  const anchors = [];
  const seen = new Set();
  const add = (r, c) => {
    const k = `${r},${c}`;
    if (!seen.has(k)) {
      seen.add(k);
      anchors.push({ r, c });
    }
  };

  if (dungeon.door && !getCell(dungeon, dungeon.door.r, dungeon.door.c)?.crushed) {
    add(dungeon.door.r, dungeon.door.c);
  }
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      if (dungeon.cells[r][c].mark !== null && !dungeon.cells[r][c].crushed) add(r, c);
    }
  }

  // Stairs portal activation: once any space adjacent to any stairs is marked, all stairs become anchors
  if (dungeon.stairs.length > 0) {
    const stairsActive = dungeon.stairs.some((st) =>
      DIRS_ORTHO.some(([dr, dc]) => {
        const nb = getCell(dungeon, st.r + dr, st.c + dc);
        return nb && nb.mark !== null;
      })
    );
    if (stairsActive) {
      for (const st of dungeon.stairs) add(st.r, st.c);
    }
  }

  // Underwater Tunnel portal activation: once any space adjacent to any tunnel is marked, all tunnels become anchors
  if (dungeon.tunnels.length > 0) {
    const tunnelsActive = dungeon.tunnels.some((tn) =>
      DIRS_ORTHO.some(([dr, dc]) => {
        const nb = getCell(dungeon, tn.r + dr, tn.c + dc);
        return nb && nb.mark !== null;
      })
    );
    if (tunnelsActive) {
      for (const tn of dungeon.tunnels) add(tn.r, tn.c);
    }
  }

  return anchors;
}

export function getEffectiveWeaponRange(state, weapon) {
  let mod = state.turn.rangeMod || 0;
  // Stunning Bats (Capital City): if Good Dice rolled natural doubles, -1 Range this turn (min 1)
  if (
    state.turn?.goodNaturalDoubles &&
    !state.turn?.ignoreNonBossAbilities &&
    state.dungeon?.monsters?.some((m) => !m.defeated && m.defId === 'stunning_bats')
  ) {
    mod -= 1;
  }
  return Math.max(1, weapon.range + state.rangeBonus + mod);
}

function isSpyglassWall(state, r, c) {
  const cell = getCell(state.dungeon, r, c);
  if (!cell || cell.crushed) return false;
  return (cell.type === 'wall' || cell.type === 'locked' || cell.type === 'combo_lock') && cell.mark === null;
}

function canStepDiag(state, r, c, dr, dc) {
  // Rules p.6: cannot squeeze diagonally between TWO blockers
  const b1 = isRangeBlocker(state, r + dr, c);
  const b2 = isRangeBlocker(state, r, c + dc);
  return !(b1 && b2);
}

export function getValidTargets(state, weaponId, dieVal, opts = {}) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const hero = getHero(state);
  const weapon = getWeaponDef(hero, weaponId) || hero.weapons[0];

  const effectiveBreakMin = Math.min(
    weapon.effect && weapon.effect.type === 'break' ? weapon.effect.minVal : 99,
    state.breakMinVal || 99,
    dungeon.strengthBreak ? 5 : 99
  );
  const allowWall = Boolean(opts.teleport) || dieVal >= effectiveBreakMin;
  const allowLocked = Boolean(opts.key) || Boolean(opts.teleport);

  // Missile effect (Freeze Darts, Blunderbow): if using a 1 with Missile, ANY open space in dungeon!
  if (opts.missile && weapon.effect?.type === 'missile' && dieVal === 1 && !state.turn.weaponEffectUsed[weapon.id]) {
    return getAllOpenTargets(state, {
      allowWall: false,
      allowLocked: false,
      dieKind: opts.dieKind,
      dieId: opts.dieId,
    });
  }

  const maxRange = getEffectiveWeaponRange(state, weapon);
  const anchors = getRangeAnchors(state);
  const reachable = new Set();
  const canIgnoreWall = Boolean(state.turn?.ignoreOneWall);

  const tryReach = (r, c) => {
    if (!inBounds(dungeon, r, c)) return;
    if (
      isCellNormallyMarkable(state, r, c, {
        allowWall,
        allowLocked,
        teleport: Boolean(opts.teleport),
        dieKind: opts.dieKind,
        dieId: opts.dieId,
      })
    ) {
      if (opts.crystalArrows) {
        if (getMonstersAdjacentToCell(dungeon, r, c).length === 0) return;
      }
      reachable.add(`${r},${c}`);
    }
  };

  const runBfs = (dirs, isDiag) => {
    for (const start of anchors) {
      const dist = new Map();
      const q = [{ r: start.r, c: start.c, d: 0, w: 0 }];
      dist.set(`${start.r},${start.c},0`, 0);
      while (q.length > 0) {
        const cur = q.shift();
        if (cur.d >= maxRange) continue;
        for (const [dr, dc] of dirs) {
          const nr = cur.r + dr;
          const nc = cur.c + dc;
          if (!inBounds(dungeon, nr, nc)) continue;
          if (isDiag && !canStepDiag(state, cur.r, cur.c, dr, dc)) continue;
          const nd = cur.d + 1;
          tryReach(nr, nc);
          // Can continue counting THROUGH (nr, nc) if not a blocker, OR if Festario's Spyglass ignores 1 wall/lock
          const blocked = isRangeBlocker(state, nr, nc);
          let nw = cur.w;
          if (blocked) {
            if (canIgnoreWall && cur.w === 0 && isSpyglassWall(state, nr, nc)) {
              nw = 1;
            } else {
              continue;
            }
          }
          const key = `${nr},${nc},${nw}`;
          if (!dist.has(key) || dist.get(key) > nd) {
            dist.set(key, nd);
            q.push({ r: nr, c: nc, d: nd, w: nw });
          }
        }
      }
    }
  };

  const runRays = (dirs, isDiag) => {
    for (const start of anchors) {
      for (const [dr, dc] of dirs) {
        let cr = start.r;
        let cc = start.c;
        let wallsIgnored = 0;
        for (let step = 1; step <= maxRange; step++) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (!inBounds(dungeon, nr, nc)) break;
          if (isDiag && !canStepDiag(state, cr, cc, dr, dc)) break;
          tryReach(nr, nc);
          if (isRangeBlocker(state, nr, nc)) {
            if (canIgnoreWall && wallsIgnored === 0 && isSpyglassWall(state, nr, nc)) {
              wallsIgnored = 1;
            } else {
              break;
            }
          }
          cr = nr;
          cc = nc;
        }
      }
    }
  };

  if (weapon.dir === 'orthogonal') {
    runBfs(DIRS_ORTHO, false);
  } else if (weapon.dir === 'diagonal') {
    runBfs(DIRS_DIAG, true);
  } else if (weapon.dir === 'orthogonal_or_diagonal') {
    runBfs(DIRS_ORTHO, false);
    runBfs(DIRS_DIAG, true);
  } else if (weapon.dir === 'straight_line') {
    runRays(DIRS_ORTHO, false);
  } else if (weapon.dir === 'diagonal_line') {
    runRays(DIRS_DIAG, true);
  }

  return [...reachable].map((k) => {
    const [r, c] = k.split(',').map(Number);
    return { r, c };
  });
}

export function getLuckyHelmTargets(state, die) {
  const dungeon = state.dungeon;
  if (!dungeon || !die) return [];
  const res = [];
  const seen = new Set();
  for (const it of dungeon.items) {
    if (it.collected) continue;
    for (const [dr, dc] of DIRS_ORTHO) {
      const nr = it.r + dr;
      const nc = it.c + dc;
      const k = `${nr},${nc}`;
      if (!seen.has(k) && isCellNormallyMarkable(state, nr, nc, { dieKind: die.kind, dieId: die.id })) {
        seen.add(k);
        res.push({ r: nr, c: nc });
      }
    }
  }
  return res;
}

export function getWyrmEggTargets(state) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const anchors = getRangeAnchors(state);
  const reachable = new Set();
  for (const start of anchors) {
    const dist = new Map();
    const q = [{ r: start.r, c: start.c, d: 0 }];
    dist.set(`${start.r},${start.c}`, 0);
    while (q.length > 0) {
      const cur = q.shift();
      if (cur.d >= 3) continue;
      for (const [dr, dc] of DIRS_ORTHO) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (!inBounds(dungeon, nr, nc)) continue;
        const nd = cur.d + 1;
        const cell = getCell(dungeon, nr, nc);
        if (cell && !cell.crushed && cell.mark === null && !isTheraBlocked(state, nr, nc) && (cell.type === 'empty' || cell.type === 'trap' || cell.type === 'plate' || (cell.type === 'chute' && !cell.blockedX) || (cell.type === 'chasm' && cell.bridged))) {
          reachable.add(`${nr},${nc}`);
        }
        if (!isRangeBlocker(state, nr, nc)) {
          const key = `${nr},${nc}`;
          if (!dist.has(key) || dist.get(key) > nd) {
            dist.set(key, nd);
            q.push({ r: nr, c: nc, d: nd });
          }
        }
      }
    }
  }
  return [...reachable].map((k) => {
    const [r, c] = k.split(',').map(Number);
    return { r, c };
  });
}

export function getForceMarkTargets(state, monsterId, val) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const origins = [];
  const mon = getMonsterById(dungeon, monsterId);
  if (mon && !mon.defeated) {
    for (const p of mon.cells) origins.push(p);
  }
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      if (dungeon.cells[r][c].mark === val && !dungeon.cells[r][c].crushed) {
        origins.push({ r, c });
      }
    }
  }
  const seen = new Set();
  const res = [];
  for (const o of origins) {
    for (const [dr, dc] of DIRS_DIAG) {
      const nr = o.r + dr;
      const nc = o.c + dc;
      const k = `${nr},${nc}`;
      if (!seen.has(k) && isCellNormallyMarkable(state, nr, nc, { ignoreHinVaka: true })) {
        seen.add(k);
        res.push({ r: nr, c: nc });
      }
    }
  }
  return res;
}

export function getChalkTargets(state) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const res = [];
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (cell.mark !== null && !cell.wild && !cell.crushed) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

export function getAllOpenTargets(state, opts = {}) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const res = [];
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      if (isCellNormallyMarkable(state, r, c, opts)) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

export function getAdjacentToMarkedTargets(state, includeDoor = false) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const res = [];
  const seen = new Set();
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (!cell.crushed && (cell.mark !== null || (includeDoor && cell.type === 'door'))) {
        for (const [dr, dc] of DIRS_ORTHO) {
          const nr = r + dr;
          const nc = c + dc;
          const k = `${nr},${nc}`;
          if (!seen.has(k) && isCellNormallyMarkable(state, nr, nc)) {
            seen.add(k);
            res.push({ r: nr, c: nc });
          }
        }
      }
    }
  }
  return res;
}

export function getPoisonPotionTargets(state) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const anchors = getRangeAnchors(state);
  const seen = new Set();
  const res = [];
  for (const a of anchors) {
    for (const [dr, dc] of DIRS_ORTHO) {
      const nr = a.r + dr;
      const nc = a.c + dc;
      const k = `${nr},${nc}`;
      if (seen.has(k)) continue;
      if (isCellNormallyMarkable(state, nr, nc)) {
        seen.add(k);
        res.push({ r: nr, c: nc });
      }
    }
  }
  return res;
}

export function getOpenRockChutes(dungeon) {
  const res = [];
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (cell.type === 'chute' && cell.mark === null && !cell.blockedX && !cell.crushed) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

export function getUnbridgedChasms(dungeon) {
  const res = [];
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (cell.type === 'chasm' && !cell.bridged && !cell.crushed) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

export function getOpenUnderwaterCells(state) {
  const dungeon = state.dungeon;
  if (!dungeon) return [];
  const res = [];
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      const cell = dungeon.cells[r][c];
      if (cell.type === 'trap' && cell.mark === null && !cell.crushed && !isTheraBlocked(state, r, c)) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

// --- Weapon Special Reroll ('Reroll an X') & Split ('Spiked Whips') ---

export function useWeaponReroll(state, weaponId, dieId, rng = defaultRng) {
  if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
  const hero = getHero(state);
  const weapon = getWeaponDef(hero, weaponId);
  if (!weapon || !state.weapons.includes(weaponId)) return state;
  if (!weapon.effect || weapon.effect.type !== 'reroll_x') return state;
  if (state.turn.weaponEffectUsed[weaponId]) return state;
  const die = state.dice.find((d) => d.id === dieId && d.status === 'unused');
  if (!die || !weapon.effect.values.includes(die.val)) return state;

  const next = cloneState(state);
  next.undoStack = [];
  const nd = next.dice.find((d) => d.id === dieId);
  const oldVal = nd.val;
  nd.val = rng();
  next.turn.weaponEffectUsed[weaponId] = true;
  next.selectedWeaponId = weaponId;
  addLog(next, `${weapon.name}: rerolled ${nd.kind} [${oldVal} → ${nd.val}].`);
  return next;
}

export function useWeaponSplit(state, weaponId, dieId) {
  if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
  const hero = getHero(state);
  const weapon = getWeaponDef(hero, weaponId);
  if (!weapon || !state.weapons.includes(weaponId)) return state;
  if (!weapon.effect || weapon.effect.type !== 'split') return state;
  const die = state.dice.find((d) => d.id === dieId && d.status === 'unused');
  if (!die || die.val % 2 !== 0) return state;
  const half = die.val / 2;
  if (getValidTargets(state, weaponId, half).length === 0) return state;

  const next = cloneState(state);
  pushUndo(next);
  next.selectedWeaponId = weaponId;
  next.dice.find((d) => d.id === dieId).status = 'used';
  next.turn.pending.push({
    type: 'repeat_mark',
    val: half,
    remaining: 2,
    source: weapon.name,
    dieId: die.id,
    lockWeaponId: weaponId,
  });
  addLog(next, `${weapon.name}: split [${die.val}] into two [${half}] marks!`);
  return next;
}

// --- Marking Spaces & Immediate Effects ---

export function usePoisonPotion(state, r, c, rng = defaultRng) {
  if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
  if (state.items.poison_potion <= 0) return state;
  const targets = getPoisonPotionTargets(state);
  if (!targets.some((t) => t.r === r && t.c === c)) return state;

  const next = cloneState(state);
  pushUndo(next);
  next.items.poison_potion -= 1;
  addLog(next, `Used Poison Potion: marked [4] at (${r + 1},${c + 1}).`);
  placeFreeMark(next, r, c, 4, 'Poison Potion', rng);
  return next;
}

export function previewPlacement(state, r, c, markVal) {
  const sim = cloneState(state);
  const cell = getCell(sim.dungeon, r, c);
  if (!cell) return { completes: false, sequential: false, bossIncomplete: false, snapTrapLethal: false };
  const region = getRegion(sim);
  const trap = region.trap;
  const trapBase = trap ? (trap.baseId || trap.id) : '';
  const snapTrapLethal = cell.type === 'trap' && trapBase === 'snap_trap' && markVal < trap.disarm;
  if (snapTrapLethal) {
    return { completes: false, sequential: false, bossIncomplete: false, snapTrapLethal: true };
  }
  cell.mark = markVal;
  if (markVal === 'F') {
    cell.wild = true;
    cell.free = true;
  }
  // Simulate monster damage & Gareth snap trap defeat
  for (const mon of getMonstersAdjacentToCell(sim.dungeon, r, c)) {
    if (markVal >= getMonsterDefValue(sim, mon)) {
      mon.hp -= 1;
      if (mon.hp <= 0) mon.defeated = true;
    }
  }
  if (cell.type === 'trap' && trapBase === 'snap_trap' && markVal >= trap.disarm && countUnmarkedTraps(sim.dungeon) === 0) {
    for (const m of sim.dungeon.monsters) {
      if (m.defId === 'gareth') {
        m.hp = 0;
        m.defeated = true;
      }
    }
  }
  const path = evaluateDungeonPath(sim.dungeon);
  if (!path.connected) return { completes: false, sequential: false, bossIncomplete: false, snapTrapLethal: false };
  const bossAlive = sim.dungeon.isBoss && sim.dungeon.monsters.some((m) => !m.defeated && getMonsterDef(region, m.slot).isBoss);
  return {
    completes: true,
    sequential: path.sequential,
    bossIncomplete: bossAlive,
    snapTrapLethal: false,
    seqPath: path.seqPath,
    anyPath: path.anyPath,
  };
}

export function activateDieOnCell(state, dieId, weaponId, r, c, opts = {}, rng = defaultRng) {
  if (state.phase !== 'explore' || state.turn.pending.length > 0) return state;
  const die = state.dice.find((d) => d.id === dieId && d.status === 'unused');
  if (!die) return state;

  const hero = getHero(state);
  const weapon = getWeaponDef(hero, weaponId);
  if (!weapon || !state.weapons.includes(weaponId)) return state;

  // Validate optional enhancements
  let markVal = die.val;
  let usedMagic = false;
  let usedCrystalRelicId = null;
  let usedFinalStrikeRelicId = null;
  let usedKey = false;
  let usedTeleport = false;
  let usedMissile = false;

  if (opts.useMagic) {
    if (die.kind !== 'good') return state;
    if (!weapon.effect || weapon.effect.type !== 'magic') return state;
    if (state.turn.weaponEffectUsed[weapon.id]) return state;
    markVal = Math.min(6, markVal + weapon.effect.amount);
    usedMagic = true;
  }

  if (opts.crystalArrows) {
    if (!weapon.isBow || die.kind !== 'good') return state;
    const found = findUnlockedRelicByBase(state, 'crystal_arrows');
    if (!found) return state;
    markVal = Math.min(6, markVal + 2);
    usedCrystalRelicId = found.rDef.id;
  }

  let usedScrollOfPlentyRelicId = null;
  let usedUndeadArmyBonus = 0;

  if (opts.finalStrike) {
    const unusedCount = state.dice.filter((d) => d.status === 'unused').length;
    if (unusedCount !== 1) return state;
    const found = findUnlockedRelicByBase(state, 'scroll_of_final_strike');
    if (!found) return state;
    markVal = Math.min(6, markVal * 2);
    usedFinalStrikeRelicId = found.rDef.id;
  }

  if (opts.scrollOfPlenty) {
    const unusedCount = state.dice.filter((d) => d.status === 'unused').length;
    if (unusedCount !== 1) return state;
    const found = findUnlockedRelicByBase(state, 'scroll_of_plenty');
    if (!found) return state;
    usedScrollOfPlentyRelicId = found.rDef.id;
  }

  if (opts.undeadArmyBonus > 0) {
    const heroDef = getHero(state);
    if (heroDef.ability.id !== 'undead_army' || (state.undeadArmyLeft || 0) <= 0) return state;
    const maxX = Object.keys(state.completedDungeons || {}).length + 1;
    const add = Math.min(maxX, Math.floor(Number(opts.undeadArmyBonus)));
    if (add < 1) return state;
    markVal = Math.min(6, markVal + add);
    usedUndeadArmyBonus = add;
  }

  if (weapon.effect && weapon.effect.type === 'curse') {
    markVal = Math.max(1, markVal - (weapon.effect.amount || 1));
  }

  if (opts.key) {
    if (state.items.key <= 0) return state;
    usedKey = true;
  }
  if (opts.teleport) {
    if (state.items.teleport_potion <= 0) return state;
    usedTeleport = true;
  }
  if (opts.missile) {
    if (!weapon.effect || weapon.effect.type !== 'missile' || die.val !== 1 || state.turn.weaponEffectUsed[weapon.id]) return state;
    usedMissile = true;
  }

  const targets = getValidTargets(state, weaponId, markVal, {
    key: usedKey,
    teleport: usedTeleport,
    missile: usedMissile,
    crystalArrows: Boolean(usedCrystalRelicId),
    dieKind: die.kind,
    dieId: die.id,
  });
  if (!targets.some((t) => t.r === r && t.c === c)) return state;

  const next = cloneState(state);
  pushUndo(next);
  next.selectedWeaponId = weaponId;

  // Check Underwater trap BEFORE marking (if trap is underwater and markVal < disarm 6)
  const region = getRegion(next);
  const cell = getCell(next.dungeon, r, c);
  const trap = region.trap;
  const trapBase = trap ? (trap.baseId || trap.id) : '';
  const isUnderwater = cell.type === 'trap' && trapBase === 'underwater' && markVal < trap.disarm;

  // Consume tools/die now
  next.dice.find((d) => d.id === dieId).status = 'used';
  next.turn.lastMarkedDieId = dieId;
  if (usedMagic) next.turn.weaponEffectUsed[weapon.id] = true;
  if (usedMissile) next.turn.weaponEffectUsed[weapon.id] = true;
  if (usedCrystalRelicId) next.relics[usedCrystalRelicId].chargesLeft -= 1;
  if (usedFinalStrikeRelicId) {
    next.relics[usedFinalStrikeRelicId].chargesLeft -= 1;
    addLog(next, `Scroll of Final Strike: doubled last die [${die.val} → ${markVal}]!`);
  }
  if (usedScrollOfPlentyRelicId) {
    next.relics[usedScrollOfPlentyRelicId].chargesLeft -= 1;
    addLog(next, `Scroll of Plenty activated: repeating [${markVal}] on all adjacent open spaces!`);
  }
  if (usedUndeadArmyBonus > 0) {
    next.undeadArmyLeft -= 1;
    addLog(next, `Undead Army (+${usedUndeadArmyBonus}): boosted mark to [${markVal}] (${next.undeadArmyLeft} boxes left).`);
  }
  if (usedKey) next.items.key -= 1;
  if (usedTeleport) next.items.teleport_potion -= 1;

  // Hin Vaka, 3rd Sword: marking adjacent requires sacrificing an unused 6 (prefer Evil 6 first)
  if (isHinVakaAdjacent(next.dungeon, r, c)) {
    const sacSix =
      next.dice.find((d) => d.status === 'unused' && d.val === 6 && d.kind === 'evil') ||
      next.dice.find((d) => d.status === 'unused' && d.val === 6);
    if (!sacSix) return state;
    sacSix.status = 'sacrificed';
    addLog(next, `Hin Vaka: sacrificed ${sacSix.kind} [6] to mark adjacent space.`);
  }

  const markOpts = {
    usedMagic,
    usedCrystal: Boolean(usedCrystalRelicId),
    scrollOfPlenty: Boolean(usedScrollOfPlentyRelicId),
    gabrielGoodRepeat: Boolean(next.turn.gabrielTimepieceActive && die.kind === 'good'),
  };

  if (isUnderwater) {
    next.dungeon.trapTriggeredHere = true;
    const unusedGood = next.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    if (unusedGood.length > 0) {
      next.turn.pending.unshift({
        type: 'underwater',
        r,
        c,
        dieId,
        weaponId,
        markVal,
        opts: markOpts,
      });
      addLog(next, `Underwater at (${r + 1},${c + 1}): reduce an unused Good Die by 1 or take 1 damage.`);
      return next;
    } else {
      addLog(next, `Underwater at (${r + 1},${c + 1}): no unused Good Die left, taking 1 damage.`);
      queueOrApplyDamage(next, 1, 'Underwater Trap', {
        kind: 'underwater_done',
        r,
        c,
        dieId,
        weaponId,
        markVal,
        opts: markOpts,
      });
      return next;
    }
  }

  completeMarkCell(next, r, c, dieId, weaponId, markVal, markOpts, rng);
  return next;
}

function placeFreeMark(state, r, c, markVal, sourceLabel, rng = defaultRng, extraOpts = {}) {
  if (!extraOpts.ignoreHinVaka && isHinVakaAdjacent(state.dungeon, r, c)) {
    const sacSix =
      state.dice.find((d) => d.status === 'unused' && d.val === 6 && d.kind === 'evil') ||
      state.dice.find((d) => d.status === 'unused' && d.val === 6);
    if (sacSix) {
      sacSix.status = 'sacrificed';
      addLog(state, `Hin Vaka: sacrificed ${sacSix.kind} [6] to mark adjacent space.`);
    }
  }
  completeMarkCell(state, r, c, null, null, markVal, { freeSource: sourceLabel, ...extraOpts }, rng);
}

function completeMarkCell(state, r, c, dieId, weaponId, markVal, opts = {}, rng = defaultRng) {
  const dungeon = state.dungeon;
  const region = getRegion(state);
  const hero = getHero(state);
  const cell = getCell(dungeon, r, c);
  const wasTrap = cell.type === 'trap';
  const wasPlate = cell.type === 'plate';
  const trap = region.trap;
  const trapBase = trap ? (trap.baseId || trap.id) : '';
  const ignoreNonBoss = Boolean(state.turn?.ignoreNonBossAbilities);

  // Lightning Orb trap (Stormshield, Disarm 5+): reroll die and place the new number instead
  if (wasTrap && trapBase === 'lightning_orb' && typeof markVal === 'number' && markVal < trap.disarm && !opts.fromLightningReroll) {
    dungeon.trapTriggeredHere = true;
    state.undoStack = [];
    const rolled = rng();
    addLog(state, `Lightning Orb zapped [${markVal}] → rerolled [${rolled}] at (${r + 1},${c + 1})!`);
    markVal = rolled;
  }

  // Check Horror Mummy duplicate adjacent mark BEFORE setting cell.mark (while undefeated)
  let horrorMummyDmg = 0;
  if (!ignoreNonBoss && typeof markVal === 'number') {
    for (const mon of getMonstersAdjacentToCell(dungeon, r, c)) {
      if (mon.defId === 'horror_mummy') {
        const mc = mon.cells[0];
        const hasDup = DIRS_ORTHO.some(([dr, dc]) => {
          const nr = mc.r + dr;
          const nc = mc.c + dc;
          if (nr === r && nc === c) return false;
          const nb = getCell(dungeon, nr, nc);
          return nb && nb.mark === markVal;
        });
        if (hasDup) horrorMummyDmg += 1;
      }
    }
  }

  cell.mark = markVal;
  state.turn.lastMarkedCell = { r, c };

  if (!opts.freeSource) {
    const wName = weaponId ? getWeaponDef(hero, weaponId)?.name : '';
    addLog(state, `Marked [${markVal}] at (${r + 1},${c + 1})${wName ? ` with ${wName}` : ''}.`);
  }

  // Batch 3: Sleeping Serpents (Knollrise Mansion) wake up when a space in their row or column is marked
  if (dungeon.sleepingSerpents) {
    for (const mon of dungeon.monsters) {
      if (!mon.defeated && mon.sleeping && (mon.cells[0].r === r || mon.cells[0].c === c)) {
        mon.sleeping = false;
        addLog(state, `Awoke a Sleeping Serpent at (${mon.cells[0].r + 1},${mon.cells[0].c + 1})!`);
      }
    }
  }

  // Batch 3: Stealing Shade (mark a [3] -> lose 1 unused coin) & Shade King (mark a [3] -> +1 HP, max 12)
  if (markVal === 3) {
    if (!ignoreNonBoss && dungeon.monsters.some((m) => !m.defeated && m.defId === 'stealing_shade') && state.items.coin > 0) {
      state.items.coin -= 1;
      addLog(state, 'Stealing Shade: crossed out 1 unused Coin on marking [3].');
    }
    for (const mon of dungeon.monsters) {
      if (!mon.defeated && mon.defId === 'shade_king' && mon.maxHp < 12) {
        mon.hp += 1;
        mon.maxHp += 1;
        addLog(state, `Shade King grew stronger on [3] (${mon.hp}/${mon.maxHp} HP).`);
      }
    }
  }

  // Snap Trap immediate lethal check BEFORE path completion!
  if (wasTrap && trapBase === 'snap_trap' && typeof markVal === 'number' && markVal < trap.disarm) {
    dungeon.trapTriggeredHere = true;
    state.phase = 'defeat';
    state.outcomeReason = `Triggered a Snap Trap at (${r + 1},${c + 1}) with [${markVal}] — instant defeat!`;
    state.turn.pending = [];
    state.undoStack = [];
    addLog(state, state.outcomeReason);
    return;
  }

  // 1. Check monster attacks (adjacent marks >= DEF)
  let damagedAny = false;
  let defeatedAny = false;
  const splatterTriggers = [];
  let frozenDragonAdj = false;
  let vilsaAdj = false;
  let hornetCounterDmg = 0;
  for (const mon of getMonstersAdjacentToCell(dungeon, r, c)) {
    const mdef = getMonsterDef(region, mon.slot);
    if (mdef.id === 'frozen_dragon' && !mon.defeated) {
      frozenDragonAdj = true;
    }
    if (mdef.id === 'vilsa_lapree' && !mon.defeated) {
      vilsaAdj = true;
    }
    const def = getMonsterDefValue(state, mon);
    if (typeof markVal === 'number' && markVal >= def) {
      mon.hp -= 1;
      damagedAny = true;
      if (!ignoreNonBoss && mdef.id === 'splatter_plant') {
        splatterTriggers.push({ r: mon.cells[0].r, c: mon.cells[0].c });
      }
      if (mdef.id === 'commanding_queen') {
        const aliveHornets = dungeon.monsters.filter((hm) => !hm.defeated && hm.defId === 'hornet').length;
        if (aliveHornets > 0) hornetCounterDmg += aliveHornets;
      }
      if (mon.hp <= 0) {
        mon.defeated = true;
        defeatedAny = true;
        addLog(state, `Defeated ${mdef.name}! (+${mdef.xp} XP on sequential exit)`);
        if (mdef.id === 'vilsa_lapree' && dungeon.sleepingSerpents) {
          let slain = 0;
          for (const sm of dungeon.monsters) {
            if (!sm.defeated && sm.defId === 'serpent_sunset') {
              sm.hp = 0;
              sm.defeated = true;
              sm.sleeping = false;
              slain++;
            }
          }
          if (slain > 0) addLog(state, `Vilsa LaPree defeated: ${slain} remaining Serpent(s) defeated!`);
        }
      } else {
        addLog(state, `Hit ${mdef.name} (${mon.hp}/${mon.maxHp} HP left).`);
      }
    }
  }

  // 1b. Snap Trap disarm check for Gareth BEFORE path completion
  if (wasTrap && trapBase === 'snap_trap' && markVal >= trap.disarm && countUnmarkedTraps(dungeon) === 0) {
    for (const mon of dungeon.monsters) {
      if (!mon.defeated && mon.defId === 'gareth') {
        mon.hp = 0;
        mon.defeated = true;
        defeatedAny = true;
        addLog(state, 'All Snap Traps disarmed — Gareth, Trapper is defeated! (+5 XP on sequential exit)');
      }
    }
  }

  // 1c. Blood Chalice (Valensi): when all monsters in a dungeon are eliminated, gain a Health Potion
  if (
    defeatedAny &&
    !dungeon.bloodChaliceUsed &&
    dungeon.monsters.length > 0 &&
    dungeon.monsters.every((m) => m.defeated)
  ) {
    const bc = findUnlockedRelicByBase(state, 'blood_chalice');
    if (bc) {
      state.relics[bc.rDef.id].chargesLeft -= 1;
      dungeon.bloodChaliceUsed = true;
      state.items.health_potion = (state.items.health_potion || 0) + 1;
      addLog(state, 'Blood Chalice: all monsters eliminated — gained 1 Health Potion!');
    }
  }

  // 2. Check item & lever collection (any adjacent item/lever with 2 matching adjacent marks)
  let gainedCoins = false;
  for (const [dr, dc] of DIRS_ORTHO) {
    const nb = getCell(dungeon, r + dr, c + dc);
    if (!nb) continue;
    if (nb.type === 'item' && nb.itemId) {
      const it = getItemById(dungeon, nb.itemId);
      if (it && !it.collected && hasMatchingAdjacentPair(dungeon, it.r, it.c)) {
        it.collected = true;
        state.items[it.kind] = (state.items[it.kind] || 0) + it.amount;
        dungeon.itemsCollectedHere = (dungeon.itemsCollectedHere || 0) + 1;
        if (it.kind === 'coin') gainedCoins = true;
        addLog(state, `Collected ${it.amount > 1 ? `${it.amount}× ` : ''}${it.kind.replace('_', ' ')}!`);
      }
    }
    if (nb.type === 'lever' && nb.leverId) {
      const lv = getLeverById(dungeon, nb.leverId);
      if (lv && !lv.used && hasMatchingAdjacentPair(dungeon, lv.r, lv.c)) {
        lv.used = true;
        const unbridged = getUnbridgedChasms(dungeon);
        if (unbridged.length > 0) {
          state.turn.pending.push({ type: 'lever_bridge', leverId: lv.id });
          addLog(state, 'Lever activated! Choose a Chasm to bridge.');
        } else {
          addLog(state, 'Lever activated (all chasms already bridged).');
        }
      }
    }
  }

  // 3. Check Immediate Dungeon Completion (Rules p.3 & p.5: immediate upon completing a path!)
  const path = evaluateDungeonPath(dungeon);
  if (path.connected) {
    completeDungeon(state, path);
    return;
  }

  // 3a. Scroll of Plenty: repeat markVal on all orthogonally adjacent open spaces
  if (opts.scrollOfPlenty && !opts.fromScrollOfPlenty && typeof markVal === 'number') {
    for (const [dr, dc] of DIRS_ORTHO) {
      if (state.phase !== 'explore') return;
      const nr = r + dr;
      const nc = c + dc;
      if (isCellNormallyMarkable(state, nr, nc)) {
        addLog(state, `Scroll of Plenty repeated [${markVal}] at (${nr + 1},${nc + 1}).`);
        placeFreeMark(state, nr, nc, markVal, 'Scroll of Plenty', rng, { fromScrollOfPlenty: true, skipTurnEndCheck: true });
      }
    }
    if (state.phase !== 'explore') return;
  }

  // 3b. Gabriel's Timepiece optional 2nd mark for Good Dice
  if (opts.gabrielGoodRepeat) {
    state.turn.pending.push({
      type: 'repeat_mark',
      val: markVal,
      remaining: 1,
      source: "Gabriel's Timepiece",
      dieId,
      skippable: true,
    });
  }

  // 4. Optional Relic triggers on damage/defeat/coins (matched by baseId!)
  if (damagedAny) {
    const ic = findUnlockedRelicByBase(state, 'iron_crest');
    if (ic && state.dice.some((d) => d.status === 'unused')) {
      state.turn.pending.push({ type: 'iron_crest', relicId: ic.rDef.id });
    }
  }
  if (defeatedAny) {
    const jc = findUnlockedRelicByBase(state, 'jade_crest');
    if (jc && state.dice.some((d) => d.kind === 'good' && d.status === 'used')) {
      state.turn.pending.push({ type: 'jade_crest', relicId: jc.rDef.id });
    }
  }
  if (gainedCoins) {
    const sc = findUnlockedRelicByBase(state, 'scarlet_crest');
    if (sc && state.dice.some((d) => d.kind === 'good' && d.status === 'used')) {
      state.turn.pending.push({ type: 'scarlet_crest', relicId: sc.rDef.id });
    }
  }

  // 5. Area weapon follow-up (Chained Axe, Fogblast, Lava Blast, Caviler, Fiery Oak)
  if (weaponId && !opts.fromArea) {
    const weapon = getWeaponDef(hero, weaponId);
    if (weapon?.effect?.type === 'area' && !state.turn.weaponEffectUsed[weapon.id]) {
      const adjOpen = DIRS_ORTHO.map(([dr, dc]) => ({ r: r + dr, c: c + dc })).filter((p) =>
        isCellNormallyMarkable(state, p.r, p.c)
      );
      if (adjOpen.length > 0) {
        state.turn.pending.push({
          type: 'area_follow',
          originR: r,
          originC: c,
          val: markVal,
          weaponId,
        });
      }
    }
  }

  // 5b. Batch 1 Monster reactive abilities on marking
  // Splatter Plant: place [1] adjacent to the Splatter Plant if open space exists
  for (const sp of splatterTriggers) {
    const adjOpen = DIRS_ORTHO.map(([dr, dc]) => ({ r: sp.r + dr, c: sp.c + dc })).filter((p) =>
      isCellNormallyMarkable(state, p.r, p.c)
    );
    if (adjOpen.length > 0) {
      state.turn.pending.push({ type: 'splatter_plant', originR: sp.r, originC: sp.c });
      addLog(state, 'Splatter Plant bursts! Place a [1] adjacent to it.');
    }
  }

  // Frozen Dragon: if undefeated & marked adjacent, discard 1 unused Good Die
  const frozenDragon = dungeon.monsters.find((m) => !m.defeated && m.defId === 'frozen_dragon');
  if (frozenDragonAdj && frozenDragon) {
    const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    if (unusedGood.length === 1) {
      unusedGood[0].status = 'discarded';
      addLog(state, `Frozen Dragon aura: discarded Good Die [${unusedGood[0].val}].`);
    } else if (unusedGood.length > 1) {
      state.turn.pending.push({ type: 'frozen_guardian_discard', source: 'Frozen Dragon' });
      addLog(state, 'Frozen Dragon aura: choose 1 unused Good Die to discard.');
    }
  }

  // Horror Vampire: while undefeated, take 1 damage when marking in its row or column
  let horrorVampDmg = 0;
  const horrorVamp = dungeon.monsters.find((m) => !m.defeated && m.defId === 'horror_vampire');
  if (horrorVamp) {
    const { r: vr, c: vc } = horrorVamp.cells[0];
    if (r === vr || c === vc) horrorVampDmg = 1;
  }

  // Vilsa LaPree (Sunset Quarter Boss): end your turn when you mark a space adjacent to her
  if (vilsaAdj) {
    let discarded = 0;
    for (const d of state.dice) {
      if (d.status === 'unused') {
        d.status = 'discarded';
        discarded++;
      }
    }
    addLog(state, `Vilsa LaPree: marked adjacent — turn ends immediately${discarded ? ` (${discarded} remaining die discarded)` : ''}!`);
  }

  // 6. Pressure Plate trigger (Iron Peaks Boss)
  if (wasPlate) {
    const chutes = getOpenRockChutes(dungeon);
    if (chutes.length > 0) {
      state.turn.pending.unshift({ type: 'pressure_plate' });
      addLog(state, 'Pressure Plate triggered! Choose a Rock Chute to mark with X.');
    }
  }

  // 7. Trap triggers (if trap and markVal < disarm; Snap Trap disarm bonus; Underwater already handled before marking)
  if (wasTrap && trap) {
    if (!trap.undisarmable && markVal >= trap.disarm) {
      addLog(state, `Disarmed ${trap.name} with [${markVal}]!`);
      if (trapBase === 'snap_trap') {
        const gareth = dungeon.monsters.find((m) => m.defId === 'gareth');
        if (gareth) {
          state.undoStack = [];
          const reroll = rng();
          const gc = gareth.cells[0];
          const adjOpen = DIRS_ORTHO.map(([dr, dc]) => ({ r: gc.r + dr, c: gc.c + dc })).filter((p) =>
            isCellNormallyMarkable(state, p.r, p.c)
          );
          if (adjOpen.length > 0) {
            state.turn.pending.unshift({ type: 'snap_trap_mark', val: reroll, garethR: gc.r, garethC: gc.c });
            addLog(state, `Snap Trap disarmed! Rerolled [${reroll}] — mark adjacent to Gareth or take 1 damage.`);
          } else {
            addLog(state, `Snap Trap disarmed! Rerolled [${reroll}], no open space next to Gareth — taking 1 damage.`);
            queueOrApplyDamage(state, 1, 'Snap Trap (no space next to Gareth)', { kind: 'check_turn_end' });
          }
        }
      }
    } else if (trapBase === 'cursed_fog') {
      dungeon.trapTriggeredHere = true;
      addLog(state, 'Cursed Fog triggered! Rerolling all dice for a new turn with -2 Range (min 1).');
      const fresh = rollDice(state, rng, { fromCursedFog: true });
      Object.assign(state, fresh);
      return;
    } else if (trapBase === 'poison_dart') {
      dungeon.trapTriggeredHere = true;
      const unused = state.dice.filter((d) => d.status === 'unused');
      if (unused.length > 0) {
        state.turn.pending.unshift({ type: 'poison_dart' });
        addLog(state, 'Poison Dart triggered! Discard 1 unused die or take 1 damage.');
      } else {
        addLog(state, 'Poison Dart triggered (no unused dice left): taking 1 damage.');
        queueOrApplyDamage(state, 1, 'Poison Dart', { kind: 'check_turn_end' });
      }
    } else if (trapBase === 'spike_pit') {
      dungeon.trapTriggeredHere = true;
      const reroll = rng();
      state.undoStack = [];
      state.turn.pending.unshift({ type: 'spike_pit', rolledVal: reroll });
      addLog(state, `Spike Pit triggered! Rerolled [${reroll}] (3+ deals 2 damage; may modify with Coins).`);
    } else if (trapBase === 'shifting_tiles') {
      dungeon.trapTriggeredHere = true;
      const adjOpen = DIRS_ORTHO.map(([dr, dc]) => ({ r: r + dr, c: c + dc })).filter((p) =>
        isCellNormallyMarkable(state, p.r, p.c)
      );
      if (adjOpen.length > 0) {
        state.turn.pending.unshift({ type: 'shifting_tiles', originR: r, originC: c });
        addLog(state, 'Shifting Tiles triggered! Mark an adjacent open space with [1].');
      } else {
        addLog(state, 'Shifting Tiles triggered (no adjacent open space): taking 1 damage.');
        queueOrApplyDamage(state, 1, 'Shifting Tiles', { kind: 'check_turn_end' });
      }
    } else if (trapBase === 'cursed_rune') {
      dungeon.trapTriggeredHere = true;
      if (state.xp > 0) {
        state.xp -= 1;
        addLog(state, `Cursed Rune triggered: crossed out 1 earned XP (${state.xp} XP left).`);
      } else {
        addLog(state, 'Cursed Rune triggered (0 XP — no effect).');
      }
    } else if (trapBase === 'odd_statue') {
      dungeon.trapTriggeredHere = true;
      state.undoStack = [];
      const reroll = rng();
      if (reroll % 2 === 0) {
        awardXpAndUnlockBonuses(state, 2, true);
        addLog(state, `Odd Statue rerolled [${reroll}] (Even): gained +2 XP (${state.xp} XP)!`);
      } else if (state.xp > 0) {
        state.xp -= 1;
        addLog(state, `Odd Statue rerolled [${reroll}] (Odd): lost 1 earned XP (${state.xp} XP left).`);
      } else {
        state.phase = 'defeat';
        state.outcomeReason = `Odd Statue rerolled [${reroll}] (Odd) with 0 XP — defeated!`;
        state.turn.pending = [];
        addLog(state, state.outcomeReason);
        return;
      }
    } else if (trapBase === 'echo_chamber' && cell.echoDir && typeof markVal === 'number') {
      dungeon.trapTriggeredHere = true;
      // Echo Chamber: mark all unmarked white spaces (empty/trap) in arrow direction to dungeon edge; chains additional Echo Chambers
      const dirVec = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
      const echoQueue = [{ r, c, dir: cell.echoDir }];
      const triggeredEchoes = new Set([`${r},${c}`]);
      while (echoQueue.length > 0 && state.phase === 'explore') {
        const curEcho = echoQueue.shift();
        const vec = dirVec[curEcho.dir];
        if (!vec) continue;
        let er = curEcho.r + vec[0];
        let ec = curEcho.c + vec[1];
        while (inBounds(dungeon, er, ec)) {
          const ecCell = getCell(dungeon, er, ec);
          if (
            ecCell &&
            !ecCell.crushed &&
            ecCell.mark === null &&
            (ecCell.type === 'empty' || ecCell.type === 'trap') &&
            !isTheraBlocked(state, er, ec)
          ) {
            ecCell.mark = markVal;
            addLog(state, `Echo Chamber echoed [${markVal}] at (${er + 1},${ec + 1}).`);
            // Check adjacent monster hits
            for (const mon of getMonstersAdjacentToCell(dungeon, er, ec)) {
              const mdef = getMonsterDef(region, mon.slot);
              if (markVal >= getMonsterDefValue(state, mon)) {
                mon.hp -= 1;
                if (mon.hp <= 0) {
                  mon.defeated = true;
                  addLog(state, `Echo defeated ${mdef.name}! (+${mdef.xp} XP on sequential exit)`);
                } else {
                  addLog(state, `Echo hit ${mdef.name} (${mon.hp}/${mon.maxHp} HP left).`);
                }
              }
            }
            // Check adjacent item collection
            for (const [idr, idc] of DIRS_ORTHO) {
              const nb = getCell(dungeon, er + idr, ec + idc);
              if (nb && nb.type === 'item' && nb.itemId) {
                const it = getItemById(dungeon, nb.itemId);
                if (it && !it.collected && hasMatchingAdjacentPair(dungeon, it.r, it.c)) {
                  it.collected = true;
                  state.items[it.kind] = (state.items[it.kind] || 0) + it.amount;
                  dungeon.itemsCollectedHere = (dungeon.itemsCollectedHere || 0) + 1;
                  addLog(state, `Collected ${it.amount > 1 ? `${it.amount}× ` : ''}${it.kind.replace('_', ' ')}!`);
                }
              }
            }
            // Chain another Echo Chamber if hit
            if (ecCell.type === 'trap' && ecCell.echoDir && !triggeredEchoes.has(`${er},${ec}`)) {
              triggeredEchoes.add(`${er},${ec}`);
              echoQueue.push({ r: er, c: ec, dir: ecCell.echoDir });
            }
            // Immediate completion check
            const echoPath = evaluateDungeonPath(dungeon);
            if (echoPath.connected) {
              completeDungeon(state, echoPath);
              return;
            }
          }
          er += vec[0];
          ec += vec[1];
        }
      }
    } else if (trapBase === 'powderkeg' && typeof markVal === 'number') {
      if (markVal % 2 === 1) {
        dungeon.trapTriggeredHere = true;
        addLog(state, `Powderkeg exploded on odd [${markVal}] at (${r + 1},${c + 1}) (1 damage)!`);
        queueOrApplyDamage(state, 1, 'Powderkeg', { kind: 'check_turn_end' });
        return;
      }
    } else if (trapBase === 'sliding_wall') {
      dungeon.trapTriggeredHere = true;
      const adjEmpty = DIRS_ORTHO.map(([dr, dc]) => ({ r: r + dr, c: c + dc })).filter((p) => {
        const nb = getCell(dungeon, p.r, p.c);
        return nb && nb.type === 'empty' && nb.mark === null && !nb.crushed;
      });
      if (adjEmpty.length > 0) {
        state.turn.pending.unshift({ type: 'sliding_wall', originR: r, originC: c });
        addLog(state, 'Sliding Wall triggered! Choose an empty adjacent space to turn into an X wall.');
      } else {
        addLog(state, 'Sliding Wall triggered (no empty adjacent space): taking 1 damage.');
        queueOrApplyDamage(state, 1, 'Sliding Wall', { kind: 'check_turn_end' });
        return;
      }
    } else if (trapBase === 'swinging_log') {
      dungeon.trapTriggeredHere = true;
      addLog(state, `Swinging Log triggered at (${r + 1},${c + 1}): placing [1] in each unmarked adjacent space!`);
      for (const [dr, dc] of DIRS_ORTHO) {
        if (state.phase !== 'explore') return;
        const nr = r + dr;
        const nc = c + dc;
        if (isCellNormallyMarkable(state, nr, nc, { ignoreHinVaka: true, ignoreTwinGriffins: true })) {
          placeFreeMark(state, nr, nc, 1, 'Swinging Log', rng, { ignoreHinVaka: true, ignoreTwinGriffins: true, skipTurnEndCheck: true });
        }
      }
      if (state.phase !== 'explore') return;
    } else if (trapBase === 'sticky_honey') {
      dungeon.trapTriggeredHere = true;
      let lowered = 0;
      for (const d of state.dice) {
        if (d.status === 'unused' && d.val > 1) {
          d.val = Math.max(1, d.val - 1);
          lowered++;
        }
      }
      addLog(state, `Sticky Honey triggered: reduced ${lowered ? 'all remaining dice by 1 (min 1)' : 'remaining dice (already at 1)'}.`);
    } else if (trapBase === 'rockslide') {
      dungeon.trapTriggeredHere = true;
      const unused = state.dice.filter((d) => d.status === 'unused');
      if (unused.length > 0) {
        const maxVal = Math.max(...unused.map((d) => d.val));
        const hi = unused.find((d) => d.val === maxVal);
        state.undoStack = [];
        const oldVal = hi.val;
        hi.val = rng();
        addLog(state, `Rockslide triggered (cannot disarm): rerolled highest die ${hi.kind} [${oldVal} → ${hi.val}]!`);
      } else {
        addLog(state, 'Rockslide triggered (no remaining dice to reroll).');
      }
    }
  }

  // Apply reactive mark damages (Horror Mummy / Horror Vampire / Commanding Queen Hornets)
  const reactiveDmg = horrorMummyDmg + horrorVampDmg + hornetCounterDmg;
  if (reactiveDmg > 0 && state.phase !== 'defeat') {
    const srcParts = [];
    if (horrorMummyDmg > 0) srcParts.push(`Horror Mummy (${horrorMummyDmg})`);
    if (horrorVampDmg > 0) srcParts.push(`Horror Vampire (${horrorVampDmg})`);
    if (hornetCounterDmg > 0) srcParts.push(`Commanding Queen Hornets (${hornetCounterDmg})`);
    queueOrApplyDamage(state, reactiveDmg, srcParts.join(', '), { kind: 'check_turn_end' });
    return;
  }

  if (!opts.skipTurnEndCheck) {
    checkExploreTurnProgress(state);
  }
}

function hasMatchingAdjacentPair(dungeon, r, c) {
  const vals = [];
  for (const [dr, dc] of DIRS_ORTHO) {
    const nb = getCell(dungeon, r + dr, c + dc);
    if (nb && typeof nb.mark === 'number') {
      if (vals.includes(nb.mark)) return true;
      vals.push(nb.mark);
    }
  }
  return false;
}

// --- Pending Sub-Prompt Resolution ---

export function resolvePending(state, action, rng = defaultRng) {
  const pend = state.turn.pending[0];
  if (!pend) return state;

  if (pend.type === 'damage_mitigate') {
    return resolveDamageMitigation(state, action);
  }

  const next = cloneState(state);
  const p = next.turn.pending[0];

  if (p.type === 'poison_dart') {
    pushUndo(next);
    next.turn.pending.shift();
    if (action.choice === 'discard') {
      const d = next.dice.find((x) => x.id === action.dieId && x.status === 'unused');
      if (!d) return state;
      d.status = 'discarded';
      addLog(next, `Poison Dart: discarded ${d.kind} [${d.val}].`);
      checkExploreTurnProgress(next);
      return next;
    }
    if (action.choice === 'damage') {
      queueOrApplyDamage(next, 1, 'Poison Dart', { kind: 'check_turn_end' });
      return next;
    }
    return state;
  }

  if (p.type === 'spike_pit') {
    if (action.choice !== 'confirm') return state;
    pushUndo(next);
    next.turn.pending.shift();
    if (p.rolledVal >= 3) {
      addLog(next, `Spike Pit roll [${p.rolledVal}] (3+): taking 2 damage.`);
      queueOrApplyDamage(next, 2, 'Spike Pit', { kind: 'check_turn_end' });
    } else {
      addLog(next, `Spike Pit roll [${p.rolledVal}]: dodged the spikes!`);
      checkExploreTurnProgress(next);
    }
    return next;
  }

  if (p.type === 'underwater') {
    pushUndo(next);
    next.turn.pending.shift();
    if (action.choice === 'reduce_good') {
      const d = next.dice.find((x) => x.id === action.dieId && x.kind === 'good' && x.status === 'unused');
      if (!d) return state;
      const oldVal = d.val;
      d.val = Math.max(1, d.val - 1);
      addLog(next, `Underwater: reduced Good Die [${oldVal} → ${d.val}].`);
      completeMarkCell(next, p.r, p.c, p.dieId, p.weaponId, p.markVal, p.opts, rng);
      return next;
    }
    if (action.choice === 'damage') {
      queueOrApplyDamage(next, 1, 'Underwater Trap', {
        kind: 'underwater_done',
        r: p.r,
        c: p.c,
        dieId: p.dieId,
        weaponId: p.weaponId,
        markVal: p.markVal,
        opts: p.opts,
      });
      return next;
    }
    return state;
  }

  if (p.type === 'shifting_tiles' || p.type === 'splatter_plant') {
    const { r, c } = action;
    if (Math.abs(r - p.originR) + Math.abs(c - p.originC) !== 1) return state;
    if (!isCellNormallyMarkable(next, r, c)) return state;
    pushUndo(next);
    next.turn.pending.shift();
    const label = p.type === 'splatter_plant' ? 'Splatter Plant' : 'Shifting Tiles';
    addLog(next, `${label}: marked [1] at (${r + 1},${c + 1}).`);
    placeFreeMark(next, r, c, 1, label, rng);
    return next;
  }

  if (p.type === 'snap_trap_mark') {
    pushUndo(next);
    next.turn.pending.shift();
    if (action.choice === 'damage') {
      queueOrApplyDamage(next, 1, 'Snap Trap (refused Gareth mark)', { kind: 'check_turn_end' });
      return next;
    }
    const { r, c } = action;
    if (Math.abs(r - p.garethR) + Math.abs(c - p.garethC) !== 1) return state;
    if (!isCellNormallyMarkable(next, r, c)) return state;
    addLog(next, `Snap Trap disarm: marked [${p.val}] adjacent to Gareth at (${r + 1},${c + 1}).`);
    placeFreeMark(next, r, c, p.val, 'Snap Trap', rng);
    return next;
  }

  if (p.type === 'pressure_plate' || p.type === 'vodan_chute') {
    const { r, c } = action;
    const cell = getCell(next.dungeon, r, c);
    if (!cell || cell.type !== 'chute' || cell.mark !== null || cell.blockedX) return state;
    pushUndo(next);
    next.turn.pending.shift();
    cell.blockedX = true;
    addLog(next, `${p.type === 'vodan_chute' ? 'Vodan' : 'Pressure Plate'}: sealed Rock Chute at (${r + 1},${c + 1}) with X.`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'lever_bridge') {
    const { r, c } = action;
    const cell = getCell(next.dungeon, r, c);
    if (!cell || cell.type !== 'chasm' || cell.bridged) return state;
    pushUndo(next);
    next.turn.pending.shift();
    cell.bridged = true;
    addLog(next, `Built bridge across Chasm at (${r + 1},${c + 1})!`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'area_follow') {
    pushUndo(next);
    next.turn.pending.shift();
    if (action.choice === 'skip') {
      checkExploreTurnProgress(next);
      return next;
    }
    const { r, c } = action;
    if (Math.abs(r - p.originR) + Math.abs(c - p.originC) !== 1) return state;
    if (!isCellNormallyMarkable(next, r, c)) return state;
    next.turn.weaponEffectUsed[p.weaponId] = true;
    addLog(next, `Area effect: marked matching [${p.val}] at (${r + 1},${c + 1}).`);
    completeMarkCell(next, r, c, null, p.weaponId, p.val, { freeSource: 'Area', fromArea: true }, rng);
    return next;
  }

  if (p.type === 'repeat_mark') {
    if (action.choice === 'skip') {
      pushUndo(next);
      next.turn.pending.shift();
      checkExploreTurnProgress(next);
      return next;
    }
    const { r, c, weaponId } = action;
    const wId = p.lockWeaponId || weaponId || next.selectedWeaponId;
    const targets = getValidTargets(next, wId, p.val);
    if (!targets.some((t) => t.r === r && t.c === c)) return state;
    pushUndo(next);
    p.remaining -= 1;
    if (p.remaining <= 0) next.turn.pending.shift();
    completeMarkCell(next, r, c, p.dieId || null, wId, p.val, { freeSource: p.source }, rng);
    return next;
  }

  if (p.type === 'frozen_guardian_discard') {
    const d = next.dice.find((x) => x.id === action.dieId && x.kind === 'good' && x.status === 'unused');
    if (!d) return state;
    pushUndo(next);
    next.turn.pending.shift();
    d.status = 'discarded';
    addLog(next, `${p.source || 'Frozen Guardian'}: discarded Good Die [${d.val}].`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'king_tritus') {
    pushUndo(next);
    next.turn.pending.shift();
    if (action.choice === 'spend_good') {
      const d = next.dice.find((x) => x.id === action.dieId && x.kind === 'good' && x.status === 'unused');
      const { r, c } = action;
      const cell = getCell(next.dungeon, r, c);
      if (!d || !cell || cell.type !== 'trap' || cell.mark !== null || isTheraBlocked(next, r, c)) return state;
      d.status = 'used';
      addLog(next, `King Tritus: spent Good [${d.val}] on Underwater (${r + 1},${c + 1}).`);
      completeMarkCell(next, r, c, d.id, null, d.val, { freeSource: 'King Tritus' }, rng);
      return next;
    }
    if (action.choice === 'damage') {
      queueOrApplyDamage(next, 1, 'King Tritus (Underwater Curse)', { kind: 'check_turn_end' });
      return next;
    }
    return state;
  }

  if (p.type === 'iron_crest') {
    const rId = p.relicId || 'iron_crest';
    if (action.choice === 'skip') {
      pushUndo(next);
      next.turn.pending.shift();
      checkExploreTurnProgress(next);
      return next;
    }
    const d = next.dice.find((x) => x.id === action.dieId && x.status === 'unused');
    if (!d || !next.relics[rId] || next.relics[rId].chargesLeft <= 0) return state;
    next.undoStack = [];
    next.turn.pending.shift();
    next.relics[rId].chargesLeft -= 1;
    const oldVal = d.val;
    d.val = rng();
    addLog(next, `Iron Crest: rerolled ${d.kind} [${oldVal} → ${d.val}].`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'jade_crest' || p.type === 'scarlet_crest') {
    const rId = p.relicId || p.type;
    if (action.choice === 'skip') {
      pushUndo(next);
      next.turn.pending.shift();
      checkExploreTurnProgress(next);
      return next;
    }
    const d = next.dice.find((x) => x.id === action.dieId && x.kind === 'good' && x.status === 'used');
    if (!d || !next.relics[rId] || next.relics[rId].chargesLeft <= 0) return state;
    pushUndo(next);
    next.turn.pending.shift();
    next.relics[rId].chargesLeft -= 1;
    d.status = 'unused';
    addLog(next, `${p.type === 'jade_crest' ? 'Jade Crest' : 'Scarlet Crest'}: returned used Good [${d.val}] to pool!`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'ivory_crest') {
    const rId = p.relicId || 'ivory_crest';
    if (action.choice === 'skip') {
      pushUndo(next);
      next.turn.pending.shift();
      checkExploreTurnProgress(next);
      return next;
    }
    const d = next.dice.find((x) => x.id === action.dieId && x.kind === 'good' && x.status === 'unused');
    if (!d || !next.relics[rId] || next.relics[rId].chargesLeft <= 0) return state;
    pushUndo(next);
    next.turn.pending.shift();
    next.relics[rId].chargesLeft -= 1;
    d.status = 'sacrificed';
    next.turn.pending.unshift({ type: 'repeat_mark', val: d.val, remaining: 2, source: 'Ivory Crest', dieId: d.id });
    addLog(next, `Ivory Crest: sacrificed Good [${d.val}] to mark [${d.val}] twice!`);
    return next;
  }

  if (p.type === 'sliding_wall') {
    const { r, c } = action;
    if (Math.abs(r - p.originR) + Math.abs(c - p.originC) !== 1) return state;
    const cell = getCell(next.dungeon, r, c);
    if (!cell || cell.type !== 'empty' || cell.mark !== null || cell.crushed) return state;
    pushUndo(next);
    next.turn.pending.shift();
    cell.type = 'wall';
    cell.slidWall = true;
    cell.blockedX = true;
    addLog(next, `Sliding Wall: sealed (${r + 1},${c + 1}) into an X wall.`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'force_mark') {
    const tgts = getForceMarkTargets(next, p.monsterId, p.val);
    if (tgts.length === 0) {
      pushUndo(next);
      next.turn.pending.shift();
      if (!p.noDamageOnEmpty) {
        addLog(next, `${p.source}: no diagonal space left — taking 1 damage.`);
        queueOrApplyDamage(next, 1, p.source, { kind: 'check_turn_end' });
      } else {
        checkExploreTurnProgress(next);
      }
      return next;
    }
    const { r, c } = action;
    if (!tgts.some((t) => t.r === r && t.c === c)) return state;
    pushUndo(next);
    next.turn.pending.shift();
    addLog(next, `${p.source}: marked [${p.val}] at (${r + 1},${c + 1}).`);
    placeFreeMark(next, r, c, p.val, p.source, rng, { ignoreHinVaka: true });
    return next;
  }

  if (p.type === 'wyrm_egg') {
    if (action.choice === 'skip') {
      pushUndo(next);
      next.turn.pending.shift();
      checkExploreTurnProgress(next);
      return next;
    }
    const { r, c } = action;
    const tgts = getWyrmEggTargets(next);
    if (!tgts.some((t) => t.r === r && t.c === c)) return state;
    pushUndo(next);
    p.remaining -= 1;
    if (p.remaining <= 0) next.turn.pending.shift();
    const cell = getCell(next.dungeon, r, c);
    cell.mark = 'F';
    cell.free = true;
    cell.wild = true;
    next.turn.lastMarkedCell = { r, c };
    addLog(next, `Wyrm Egg: marked Free (★) space at (${r + 1},${c + 1})!`);
    const path = evaluateDungeonPath(next.dungeon);
    if (path.connected) {
      completeDungeon(next, path);
      return next;
    }
    if (p.remaining > 0 && getWyrmEggTargets(next).length === 0) {
      next.turn.pending.shift();
    }
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'swarming_nest') {
    const tgts = getSwarmingNestTargets(next);
    if (tgts.length === 0) {
      pushUndo(next);
      next.turn.pending.shift();
      addLog(next, 'Swarming Nest: no empty space left — taking 1 damage!');
      queueOrApplyDamage(next, 1, 'Swarming Nest (no empty space)', { kind: 'check_turn_end' });
      return next;
    }
    const { r, c } = action;
    if (!tgts.some((t) => t.r === r && t.c === c)) return state;
    pushUndo(next);
    next.turn.pending.shift();
    const cell = getCell(next.dungeon, r, c);
    const mId = `mon_${next.dungeon.monsters.length}`;
    cell.type = 'monster';
    cell.monsterId = mId;
    next.dungeon.monsters.push({
      id: mId,
      slot: 'm1',
      defId: 'hornet',
      cells: [{ r, c }],
      spanRows: 1,
      spanCols: 1,
      hp: 1,
      maxHp: 1,
      defeated: false,
      spawned: true,
    });
    addLog(next, `Swarming Nest spawned a Hornet [H] at (${r + 1},${c + 1})!`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'frozen_orc_discard') {
    const d = next.dice.find((x) => x.id === action.dieId && x.status === 'unused');
    if (!d) return state;
    pushUndo(next);
    next.turn.pending.shift();
    d.status = 'discarded';
    addLog(next, `Frozen Orc (last Orc): removed ${d.kind} Die [${d.val}] from pool.`);
    checkExploreTurnProgress(next);
    return next;
  }

  return state;
}

// --- Pathfinding & Dungeon Completion ---

export function evaluateDungeonPath(dungeon) {
  if (!dungeon.door || !dungeon.chest) return { connected: false, sequential: false, anyPath: [], seqPath: [] };
  if (getCell(dungeon, dungeon.door.r, dungeon.door.c)?.crushed) {
    return { connected: false, sequential: false, anyPath: [], seqPath: [] };
  }

  const startCells = [];
  const goalSet = new Set();

  for (const [dr, dc] of DIRS_ORTHO) {
    const s = getCell(dungeon, dungeon.door.r + dr, dungeon.door.c + dc);
    if (s && s.mark !== null && !s.crushed) startCells.push({ r: s.r, c: s.c });
    const g = getCell(dungeon, dungeon.chest.r + dr, dungeon.chest.c + dc);
    if (g && g.mark !== null && !g.crushed) goalSet.add(`${g.r},${g.c}`);
  }

  if (startCells.length === 0 || goalSet.size === 0) {
    return { connected: false, sequential: false, anyPath: [], seqPath: [] };
  }

  // Precompute portal groups (all marked cells adjacent to any stairs; all marked cells adjacent to any tunnel)
  const portalGroup = (portals) => {
    const members = [];
    const memberSet = new Set();
    for (const pt of portals) {
      for (const [dr, dc] of DIRS_ORTHO) {
        const nb = getCell(dungeon, pt.r + dr, pt.c + dc);
        if (nb && nb.mark !== null && !nb.crushed) {
          const k = `${nb.r},${nb.c}`;
          if (!memberSet.has(k)) {
            memberSet.add(k);
            members.push({ r: nb.r, c: nb.c });
          }
        }
      }
    }
    return { members, memberSet };
  };

  const stairsGroup = portalGroup(dungeon.stairs);
  const tunnelGroup = portalGroup(dungeon.tunnels);

  const getNeighbors = (r, c) => {
    const res = [];
    const seen = new Set([`${r},${c}`]);
    for (const [dr, dc] of DIRS_ORTHO) {
      const nb = getCell(dungeon, r + dr, c + dc);
      if (nb && nb.mark !== null && !nb.crushed) {
        const k = `${nb.r},${nb.c}`;
        if (!seen.has(k)) {
          seen.add(k);
          res.push({ r: nb.r, c: nb.c });
        }
      }
    }
    const selfKey = `${r},${c}`;
    if (stairsGroup.memberSet.has(selfKey)) {
      for (const m of stairsGroup.members) {
        const k = `${m.r},${m.c}`;
        if (!seen.has(k)) {
          seen.add(k);
          res.push(m);
        }
      }
    }
    if (tunnelGroup.memberSet.has(selfKey)) {
      for (const m of tunnelGroup.members) {
        const k = `${m.r},${m.c}`;
        if (!seen.has(k)) {
          seen.add(k);
          res.push(m);
        }
      }
    }
    return res;
  };

  const bfs = (requireSeq) => {
    const q = [];
    const parent = new Map();
    for (const s of startCells) {
      const k = `${s.r},${s.c}`;
      parent.set(k, null);
      q.push(s);
    }
    while (q.length > 0) {
      const cur = q.shift();
      const ck = `${cur.r},${cur.c}`;
      if (goalSet.has(ck)) {
        const path = [];
        let trace = ck;
        while (trace) {
          const [pr, pc] = trace.split(',').map(Number);
          path.push({ r: pr, c: pc });
          trace = parent.get(trace);
        }
        return path.reverse();
      }
      const curCell = dungeon.cells[cur.r][cur.c];
      for (const nb of getNeighbors(cur.r, cur.c)) {
        const nk = `${nb.r},${nb.c}`;
        if (parent.has(nk)) continue;
        if (requireSeq) {
          const nbCell = dungeon.cells[nb.r][nb.c];
          if (!curCell.wild && !nbCell.wild && Math.abs(nbCell.mark - curCell.mark) > 1) continue;
        }
        parent.set(nk, ck);
        q.push(nb);
      }
    }
    return null;
  };

  const anyPath = bfs(false);
  if (!anyPath) return { connected: false, sequential: false, anyPath: [], seqPath: [] };
  const seqPath = bfs(true);
  return {
    connected: true,
    sequential: Boolean(seqPath),
    anyPath,
    seqPath: seqPath || [],
  };
}

export function getCompletedColumns(dungeon) {
  const cols = [];
  for (let c = 0; c < dungeon.width; c++) {
    if (dungeon.crushedCols && dungeon.crushedCols.includes(c)) continue;
    if (dungeon.bonusCompletedCols && dungeon.bonusCompletedCols.includes(c)) {
      cols.push(c);
      continue;
    }
    let whiteCount = 0;
    let allMarked = true;
    for (let r = 0; r < dungeon.height; r++) {
      const cell = dungeon.cells[r][c];
      if (cell.crushed) continue;
      const isWhite =
        cell.type === 'empty' ||
        cell.type === 'trap' ||
        cell.type === 'plate' ||
        (cell.type === 'chute' && !cell.blockedX) ||
        (cell.type === 'chasm' && cell.bridged);
      if (isWhite) {
        whiteCount++;
        if (cell.mark === null) {
          allMarked = false;
          break;
        }
      }
    }
    if (whiteCount > 0 && allMarked) cols.push(c);
  }
  return cols;
}

function awardXpAndUnlockBonuses(state, gainedXp, allowBonuses = true) {
  state.xp += gainedXp;
  if (!allowBonuses) return [];
  const hero = getHero(state);
  const newlyUnlocked = [];
  hero.xpBonuses.forEach((b, idx) => {
    if (state.xp >= b.xp && !state.xpBonusesClaimed.includes(idx)) {
      state.xpBonusesClaimed.push(idx);
      newlyUnlocked.push(b);
      if (b.type === 'good_die') state.goodDiceCount += 1;
      else if (b.type === 'range_plus') state.rangeBonus += b.amount || 1;
      else if (b.type === 'tactics') state.tactics = true;
      else if (b.type === 'break_plus') {
        const mv = b.minVal || 5;
        state.breakMinVal = state.breakMinVal ? Math.min(state.breakMinVal, mv) : mv;
      } else if (b.type === 'reroll_good') state.hasRerollGood = true;
      else if (b.type === 'reroll_evil') state.hasRerollEvil = true;
      else if (b.type === 'reroll_all') state.hasRerollAll = true;
      else if (b.type === 'item') state.items[b.item] = (state.items[b.item] || 0) + (b.count || 1);
      addLog(state, `XP Milestone (${b.xp} XP): Unlocked ${b.label}!`);
    }
  });
  return newlyUnlocked;
}

function completeDungeon(state, path) {
  const dungeon = state.dungeon;
  const region = getRegion(state);
  state.turn.pending = [];
  state.undoStack = [];

  // Boss Dungeon check: all boss monsters MUST be defeated before reaching Treasure Chest!
  if (dungeon.isBoss) {
    const undefeatedBosses = dungeon.monsters.filter(
      (m) => !m.defeated && getMonsterDef(region, m.slot).isBoss
    );
    if (undefeatedBosses.length > 0) {
      state.phase = 'defeat';
      state.outcomeReason = `Reached the Boss Treasure Chest in ${dungeon.name} before defeating all Boss monsters!`;
      addLog(state, state.outcomeReason);
      return;
    }
  }

  // Bakorio Province Arena of the People Final Score check
  let finalScoreBonus = 0;
  if (dungeon.finalScore) {
    let oddGreen = 0;
    let evenGreen = 0;
    for (let r = 0; r < dungeon.height; r++) {
      for (let c = 0; c < dungeon.width; c++) {
        const cell = dungeon.cells[r][c];
        if (cell.green && typeof cell.mark === 'number') {
          if (cell.mark % 2 === 1) oddGreen++;
          else evenGreen++;
        }
      }
    }
    if (oddGreen > evenGreen) {
      state.phase = 'defeat';
      state.outcomeReason = `Final Score failed in ${dungeon.name}: more green spaces had odd numbers (${oddGreen}) than even (${evenGreen})!`;
      addLog(state, state.outcomeReason);
      return;
    }
    finalScoreBonus = evenGreen;
  }

  const completedCols = getCompletedColumns(dungeon);
  const defeatedMonsters = dungeon.monsters.filter((m) => m.defeated);
  const monsterXp = defeatedMonsters.reduce((s, m) => s + getMonsterDef(region, m.slot).xp, 0);

  let xpEarned = 0;
  let bonusesUnlocked = [];

  if (dungeon.isBoss) {
    xpEarned = (path.sequential ? completedCols.length + monsterXp : 0) + finalScoreBonus;
    if (xpEarned > 0) {
      awardXpAndUnlockBonuses(state, xpEarned, false);
    }
    state.completedDungeons[dungeon.id] = {
      sequential: path.sequential,
      xpEarned,
      colsCompleted: completedCols.length,
      monstersDefeated: defeatedMonsters.length,
    };
    state.lastCompletion = {
      dungeonId: dungeon.id,
      dungeonName: dungeon.name,
      isBoss: true,
      sequential: path.sequential,
      colsCompleted: completedCols.length,
      monsterXp,
      finalScoreBonus,
      xpEarned,
      bonusesUnlocked: [],
      seqPath: path.seqPath,
      anyPath: path.anyPath,
    };
    state.phase = 'victory';
    state.outcomeReason = `Conquered ${region.name}!${finalScoreBonus > 0 ? ` (+${finalScoreBonus} Final Score XP)` : ''} Final Score: ${state.xp} XP.`;
    addLog(state, state.outcomeReason);
    return;
  }

  // Track unmarked Cursed Runes left behind in minor dungeons for Vhor gi Shan (Shan Tomb)
  const trapBase = region.trap ? (region.trap.baseId || region.trap.id) : '';
  if (trapBase === 'cursed_rune') {
    const leftRunes = countUnmarkedTraps(dungeon);
    if (leftRunes > 0) {
      state.unmarkedCursedRunesPast = (state.unmarkedCursedRunesPast || 0) + leftRunes;
      addLog(state, `Left ${leftRunes} unmarked Cursed Rune(s) behind (Vhor gi Shan grows stronger!).`);
    }
  }

  // Minor dungeon completion
  if (path.sequential) {
    xpEarned = completedCols.length + monsterXp;
    bonusesUnlocked = awardXpAndUnlockBonuses(state, xpEarned, true);
    addLog(
      state,
      `Completed ${dungeon.name} with a Sequential Path! +${xpEarned} XP (${completedCols.length} cols + ${monsterXp} monsters).`
    );
  } else {
    addLog(state, `Completed ${dungeon.name} with a non-sequential path (0 XP, items kept).`);
  }

  state.completedDungeons[dungeon.id] = {
    sequential: path.sequential,
    xpEarned,
    colsCompleted: completedCols.length,
    monstersDefeated: defeatedMonsters.length,
  };
  state.lastCompletion = {
    dungeonId: dungeon.id,
    dungeonName: dungeon.name,
    isBoss: false,
    sequential: path.sequential,
    colsCompleted: completedCols.length,
    monsterXp,
    xpEarned,
    bonusesUnlocked,
    seqPath: path.seqPath,
    anyPath: path.anyPath,
  };

  const eligibleRewards = path.sequential ? getEligibleRewards(state) : { weapons: [], relics: [] };
  if (path.sequential && (eligibleRewards.weapons.length > 0 || eligibleRewards.relics.length > 0)) {
    state.phase = 'reward_choice';
  } else {
    state.phase = 'select_dungeon';
    state.dungeon = null;
    state.dice = [];
  }
}

export function getEligibleRewards(state) {
  const hero = getHero(state);
  const weapons = hero.weapons.filter((w) => !state.weapons.includes(w.id) && w.xp <= state.xp);
  const relics = hero.relics.filter((r) => !state.relics[r.id]?.unlocked && r.xp <= state.xp);
  return { weapons, relics };
}

export function chooseReward(state, kind, id) {
  if (state.phase !== 'reward_choice') return state;
  const next = cloneState(state);
  const hero = getHero(next);

  if (kind === 'weapon') {
    const w = getWeaponDef(hero, id);
    if (!w || next.weapons.includes(id) || w.xp > next.xp) return state;
    next.weapons.push(id);
    next.selectedWeaponId = id;
    addLog(next, `Equipped new Weapon: ${w.name}!`);
  } else if (kind === 'relic') {
    const r = getRelicDef(hero, id);
    if (!r || next.relics[id]?.unlocked || r.xp > next.xp) return state;
    next.relics[id].unlocked = true;
    addLog(next, `Unlocked new Relic: ${r.name}!`);
  } else if (kind !== 'skip') {
    return state;
  }

  next.phase = 'select_dungeon';
  next.dungeon = null;
  next.dice = [];
  next.turn = emptyTurnState();
  return next;
}

// --- Turn Progression & Stuck Detection ---

export function hasAnyLegalExploreMove(state) {
  if (state.phase !== 'explore') return true;
  if (state.turn.pending.length > 0) return true;
  const unused = state.dice.filter((d) => d.status === 'unused');
  if (unused.length === 0) return true;

  const hero = getHero(state);
  for (const d of unused) {
    const dOpts = { dieKind: d.kind, dieId: d.id };
    for (const wId of state.weapons) {
      const w = getWeaponDef(hero, wId);
      const effVal = w.effect?.type === 'curse' ? Math.max(1, d.val - (w.effect.amount || 1)) : d.val;
      if (getValidTargets(state, wId, effVal, dOpts).length > 0) return true;
      if (state.items.key > 0 && getValidTargets(state, wId, effVal, { ...dOpts, key: true }).length > 0) return true;
      if (state.items.teleport_potion > 0 && getValidTargets(state, wId, effVal, { ...dOpts, teleport: true }).length > 0) return true;
      if (w.effect?.type === 'missile' && d.val === 1 && !state.turn.weaponEffectUsed[w.id] && getValidTargets(state, wId, 1, { ...dOpts, missile: true }).length > 0) return true;
      if (w.effect?.type === 'magic' && d.kind === 'good' && !state.turn.weaponEffectUsed[w.id]) {
        const boosted = Math.min(6, d.val + w.effect.amount);
        if (getValidTargets(state, wId, boosted, dOpts).length > 0) return true;
      }
      if (w.effect?.type === 'split' && d.val % 2 === 0 && getValidTargets(state, wId, d.val / 2, dOpts).length > 0) return true;
      if (unused.length === 1 && findUnlockedRelicByBase(state, 'scroll_of_final_strike')) {
        const doubled = Math.min(6, d.val * 2);
        if (getValidTargets(state, wId, doubled, dOpts).length > 0) return true;
      }
      if (hero.ability.id === 'undead_army' && (state.undeadArmyLeft || 0) > 0 && d.val < 6) {
        const maxBonus = Math.min(6 - d.val, Object.keys(state.completedDungeons || {}).length + 1);
        for (let b = 1; b <= maxBonus; b++) {
          if (getValidTargets(state, wId, Math.min(6, d.val + b), dOpts).length > 0) return true;
        }
      }
    }
  }
  if (state.items.poison_potion > 0 && getPoisonPotionTargets(state).length > 0) return true;
  if ((state.items.speed_potion || 0) > 0 && getAllOpenTargets(state).length > 0) return true;
  if ((state.items.strength_potion || 0) > 0 && !state.dungeon?.strengthBreak) return true;
  if (state.items.coin > 0) return true;
  const unusedGood = unused.filter((d) => d.kind === 'good');
  const unusedEvil = unused.filter((d) => d.kind === 'evil');
  if (hero.ability.id === 'trick_shot' && unusedGood.length > 0) return true;
  if (hero.ability.id === 'finesse' && !state.turn.finesseUsed && unusedGood.length > 0) return true;
  if (hero.ability.id === 'two_of_a_kind' && !state.turn.twoOfAKindUsed && (state.turn.naturalDoublesVals || []).length > 0) return true;
  for (const r of hero.relics) {
    const st = state.relics[r.id];
    if (!st || !st.unlocked || st.chargesLeft <= 0) continue;
    const base = getRelicBaseId(r);
    if (base === 'steam_powered_boots' && getAdjacentToMarkedTargets(state, false).length > 0) return true;
    if (base === 'old_boots' && !state.turn.relicOncePerTurnUsed[r.id] && getAdjacentToMarkedTargets(state, false).length > 0) return true;
    if (base === 'festarios_spyglass' && !state.turn.ignoreOneWall) return true;
    if (base === 'wyrm_egg' && Object.keys(state.completedDungeons || {}).length > 0 && getWyrmEggTargets(state).length > 0) return true;
    if (base === 'lucky_helm' && state.turn.attackedThisTurn && unused.some((d) => getLuckyHelmTargets(state, d).length > 0)) return true;
    if ((base === 'cursed_statue_any' && getAllOpenTargets(state).length > 0) || (base === 'cursed_statue_adj' && getAdjacentToMarkedTargets(state, true).length > 0)) return true;
    if (base === 'great_ale' && unusedGood.length > 0) return true;
    if (base === 'ring_of_trickery' && unusedEvil.length > 0) return true;
    if (base === 'destiny_mirror' || base === 'wand_of_growth' || base === 'wand_of_shrinking' || base === 'liars_lyre' || base === 'ring_of_good_fortune' || base === 'ring_of_confounding' || base === 'ring_of_repeat') return true;
    if (base === 'rescued_fairy' && getFairyEligibleItems(state).length > 0) return true;
  }
  return false;
}

function applyCrushingWallEndOfTurn(state) {
  const dungeon = state.dungeon;
  if (!dungeon || !dungeon.crushingWall) return false;
  if (!Array.isArray(dungeon.crushedCols)) dungeon.crushedCols = [];

  let targetCol = -1;
  for (let c = 0; c < dungeon.width; c++) {
    if (!dungeon.crushedCols.includes(c)) {
      targetCol = c;
      break;
    }
  }
  if (targetCol === -1) return false;

  dungeon.crushedCols.push(targetCol);
  let hadMark = false;
  let crushedDoorOrChest = false;
  for (let r = 0; r < dungeon.height; r++) {
    const cell = dungeon.cells[r][targetCol];
    if (cell.mark !== null) {
      hadMark = true;
      cell.mark = null;
    }
    cell.crushed = true;
    if (cell.type === 'door' || cell.type === 'chest') {
      crushedDoorOrChest = true;
    }
  }
  addLog(state, `Crushing Wall: Column ${targetCol + 1} collapsed into X walls!`);

  if (crushedDoorOrChest) {
    state.phase = 'defeat';
    state.outcomeReason = `The Crushing Wall collapsed the dungeon entrance/treasure in ${dungeon.name}!`;
    state.turn.pending = [];
    addLog(state, state.outcomeReason);
    return true;
  }

  if (hadMark) {
    addLog(state, `Crushing Wall destroyed marked spaces in Column ${targetCol + 1} (1 damage)!`);
    queueOrApplyDamage(state, 1, 'Crushing Wall', { kind: 'crushing_wall_done' });
    return true;
  }
  return false;
}

function checkExploreTurnProgress(state) {
  if (state.phase !== 'explore') return;
  if (state.turn.pending.length > 0) return;
  const unused = state.dice.filter((d) => d.status === 'unused');
  if (unused.length === 0) {
    const handledAsyncOrDefeat = applyCrushingWallEndOfTurn(state);
    if (handledAsyncOrDefeat) return;
    state.phase = 'pre_roll';
    addLog(state, 'All dice activated. Ready to roll next turn.');
    return;
  }
  if (!hasAnyLegalExploreMove(state)) {
    state.phase = 'defeat';
    state.outcomeReason = `No legal spaces left to mark in ${state.dungeon.name} — failed to reach the treasure chest.`;
    addLog(state, state.outcomeReason);
  }
}

export function concedeDungeon(state) {
  if (!state.dungeon || state.phase === 'victory' || state.phase === 'defeat') return state;
  const next = cloneState(state);
  next.phase = 'defeat';
  next.outcomeReason = `Abandoned ${next.dungeon.name} before reaching the treasure chest.`;
  next.turn.pending = [];
  next.undoStack = [];
  addLog(next, next.outcomeReason);
  return next;
}
