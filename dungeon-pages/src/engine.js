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
  state.health.groups.forEach((g, idx) => {
    maxTotal += g.size;
    if (g.unlocked) {
      unlockedTotal += g.size;
      remaining += g.size - g.used;
    } else if (nextLockedIdx === -1) {
      nextLockedIdx = idx;
    }
  });
  return { remaining, unlockedTotal, maxTotal, nextLockedIdx };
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

function emptyTurnState() {
  return {
    wanderingTriggered: false,
    wanderingResolved: false,
    merfolkApplied: false,
    monstersAttacked: false,
    rangeMod: 0,
    rangeThroughMonsters: false,
    finesseUsed: false,
    xpRerollGoodUsed: false,
    xpRerollEvilUsed: false,
    xpRerollAllUsed: false,
    weaponEffectUsed: {},
    relicOncePerTurnUsed: {},
    shadowCloakActive: false,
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
    hasRerollGood: false,
    hasRerollEvil: false,
    hasRerollAll: false,
    health: {
      groups: hero.healthGroups.map((size, idx) => ({
        size,
        unlocked: idx === 0,
        used: 0,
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

export function getMonsterDefValue(state, monster) {
  const region = getRegion(state);
  const mdef = getMonsterDef(region, monster.slot);
  let def = mdef.def;
  if (mdef.id === 'steadfast_orc') {
    const aliveOrcs = state.dungeon.monsters.filter((m) => !m.defeated && m.defId === 'steadfast_orc').length;
    if (aliveOrcs === 1) def = 5;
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

export function getAvailableDamageMitigationRelics(state) {
  const hero = getHero(state);
  const avail = [];
  for (const rDef of hero.relics) {
    const st = state.relics[rDef.id];
    if (!st || !st.unlocked || st.chargesLeft <= 0) continue;
    const base = getRelicBaseId(rDef);
    if (state.turn.relicOncePerTurnUsed[rDef.id]) continue;
    if (base === 'enchanted_chainmail') {
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 1 });
    } else if (base === 'heirloom_platemail') {
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 2 });
    } else if (base === 'runed_shield') {
      const hasSix = state.dice.some((d) => d.status !== 'sacrificed' && d.status !== 'discarded' && d.val === 6);
      avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: hasSix ? 2 : 1 });
    } else if (base === 'shadow_cloak') {
      const goodSum = state.dice.filter((d) => d.kind === 'good' && d.status !== 'sacrificed' && d.status !== 'discarded').reduce((s, d) => s + d.val, 0);
      const evilSum = state.dice.filter((d) => d.kind === 'evil' && d.status !== 'sacrificed' && d.status !== 'discarded').reduce((s, d) => s + d.val, 0);
      if (goodSum > evilSum) {
        avail.push({ relicId: rDef.id, baseId: base, name: rDef.name, block: 99 });
      }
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
  let left = amount;
  for (const g of state.health.groups) {
    if (!g.unlocked) continue;
    const avail = g.size - g.used;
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

function queueOrApplyDamage(state, amount, source, onAfter = null) {
  if (amount <= 0) {
    if (onAfter) runAfterDamage(state, 0, onAfter);
    return;
  }
  if (state.turn.shadowCloakActive) {
    addLog(state, `Shadow Cloak ignores ${amount} damage from ${source}.`);
    if (onAfter) runAfterDamage(state, 0, onAfter);
    return;
  }
  const mitigators = getAvailableDamageMitigationRelics(state);
  const hp = getHealthSummary(state);
  const canPopHealthPot = state.items.health_potion > 0 && hp.nextLockedIdx !== -1 && hp.remaining <= amount;
  if (mitigators.length > 0 || canPopHealthPot) {
    state.turn.pending.unshift({
      type: 'damage_mitigate',
      amount,
      source,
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
    state.turn.wanderingResolved = true;
    finalizePostWandering(state);
  } else if (onAfter.kind === 'monster_attacks_done') {
    finalizePostMonsterAttacks(state, dealt, onAfter);
  } else if (onAfter.kind === 'underwater_done') {
    completeMarkCell(state, onAfter.r, onAfter.c, onAfter.dieId, onAfter.weaponId, onAfter.markVal, onAfter.opts);
  } else if (onAfter.kind === 'check_turn_end') {
    checkExploreTurnProgress(state);
  }
}

function maybeOfferIvoryCrest(state) {
  const hero = getHero(state);
  const ivory = hero.relics.find((r) => r.id === 'ivory_crest');
  if (!ivory) return;
  const st = state.relics[ivory.id];
  if (!st || !st.unlocked || st.chargesLeft <= 0) return;
  const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
  if (unusedGood.length === 0) return;
  if (!state.turn.pending.some((p) => p.type === 'ivory_crest')) {
    state.turn.pending.push({ type: 'ivory_crest' });
  }
}

export function previewMonsterAttacks(state) {
  const region = getRegion(state);
  const dungeon = state.dungeon;
  if (!dungeon) return { attackers: [], totalDamage: 0, specials: [] };

  const activeEvil = state.dice.filter((d) => d.kind === 'evil' && d.status !== 'discarded' && d.status !== 'sacrificed');
  const evilVals = activeEvil.map((d) => d.val);
  const attackers = [];
  const specials = [];
  let totalDamage = 0;

  let frozenTriggered = false;
  let spidersTriggered = false;
  let tritusTriggered = false;
  let thievesTriggered = false;
  let vodanTriggered = false;

  const markedThrees = countMarkedValue(dungeon, 3);

  for (const mon of getUndefeatedMonsters(dungeon)) {
    const mdef = getMonsterDef(region, mon.slot);
    const triggers = evilVals.some((v) => v >= mdef.trigger);
    if (triggers) {
      let dmg = mdef.dmg;
      if (mdef.id === 'horror_shade') {
        dmg = markedThrees;
      } else if (mdef.id === 'berserk_dragon') {
        // +1 damage if any marked space is adjacent to this 2x2 boss
        let hasAdjMark = false;
        for (let r = 0; r < dungeon.height && !hasAdjMark; r++) {
          for (let c = 0; c < dungeon.width && !hasAdjMark; c++) {
            if (dungeon.cells[r][c].mark !== null && isAdjacentToMonster(dungeon, r, c, mon)) {
              hasAdjMark = true;
            }
          }
        }
        if (hasAdjMark) dmg += 1;
      }
      attackers.push({ monsterId: mon.id, name: mdef.name, dmg, defId: mdef.id });
      totalDamage += dmg;
      if (mdef.baseId === 'frozen_guardian' || mdef.id === 'frozen_guardian') frozenTriggered = true;
      if (mdef.id === 'hunting_spiders') spidersTriggered = true;
      if (mdef.id === 'king_tritus') tritusTriggered = true;
    }
    // Check specific-number triggers even if main attack didn't trigger (or alongside)
    if (mdef.id === 'stealing_thieves' && evilVals.includes(6)) thievesTriggered = true;
    if (mdef.id === 'vodan' && evilVals.includes(1)) vodanTriggered = true;
  }

  if (frozenTriggered) specials.push('Frozen Guardian: discard 1 unused Good Die if damaged');
  if (spidersTriggered) specials.push('Hunting Spiders: decrease all Good Dice by 2 (min 1)');
  if (tritusTriggered) specials.push('King Tritus: spend a Good Die on Underwater or take +1 DMG');
  if (thievesTriggered) specials.push('Stealing Thieves (6): lose 1 unused Coin');
  if (vodanTriggered) specials.push('Vodan, Architect (1): mark a Rock Chute with X');

  return {
    attackers,
    totalDamage,
    specials,
    frozenTriggered,
    spidersTriggered,
    tritusTriggered,
    thievesTriggered,
    vodanTriggered,
  };
}

function applyCorruptMerfolkBoost(state) {
  if (state.turn.merfolkApplied || !state.dungeon) return;
  const aliveMerfolk = state.dungeon.monsters.filter((m) => !m.defeated && m.defId === 'corrupt_merfolk').length;
  state.turn.merfolkApplied = true;
  if (aliveMerfolk > 0) {
    for (const d of state.dice) {
      if (d.kind === 'evil' && d.status === 'unused') {
        d.val = Math.min(6, d.val + aliveMerfolk);
      }
    }
    addLog(state, `Corrupt Merfolk (+${aliveMerfolk}): Evil Dice increased by ${aliveMerfolk} (max 6).`);
  }
}

function finalizePostWandering(state) {
  if (state.phase === 'defeat') return;
  applyCorruptMerfolkBoost(state);

  const preview = previewMonsterAttacks(state);
  const hero = getHero(state);
  const hasSarasAmulet =
    hero.relics.some((r) => r.id === 'saras_amulet') &&
    state.relics.saras_amulet?.unlocked &&
    state.relics.saras_amulet.chargesLeft > 0;

  // Pause in monster_phase whenever any monster or special will trigger, OR player has Sara's Amulet
  const hasThreat =
    preview.totalDamage > 0 ||
    preview.specials.length > 0 ||
    hasSarasAmulet;

  if (hasThreat) {
    state.phase = 'monster_phase';
  } else {
    state.turn.monstersAttacked = true;
    state.phase = 'explore';
    if (state.turn.tookDamageThisTurn) maybeOfferIvoryCrest(state);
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
  const evilCount = next.dungeon.evilDice;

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

  const gStr = dice.filter((d) => d.kind === 'good').map((d) => d.val).join(', ') || 'none';
  const eStr = dice.filter((d) => d.kind === 'evil').map((d) => d.val).join(', ');
  addLog(
    next,
    `Turn ${next.turnNumber}: Rolled Good [${gStr}]${vampReduction ? ` (-${vampReduction} Vampire)` : ''} | Evil [${eStr}].`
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
    finalizePostWandering(next);
  }

  return next;
}

export function resolveMonsterAttacks(state) {
  if (state.phase !== 'monster_phase' || state.turn.pending.length > 0) return state;
  const next = cloneState(state);
  pushUndo(next);

  const preview = previewMonsterAttacks(next);
  next.turn.monstersAttacked = true;

  // Apply non-damage triggered effects
  if (preview.spidersTriggered) {
    for (const d of next.dice) {
      if (d.kind === 'good' && d.status === 'unused') {
        d.val = Math.max(1, d.val - 2);
      }
    }
    addLog(next, 'Hunting Spiders triggered: all unused Good Dice reduced by 2 (min 1).');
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

  const afterInfo = {
    kind: 'monster_attacks_done',
    frozenTriggered: preview.frozenTriggered,
    tritusTriggered: preview.tritusTriggered,
  };

  if (preview.totalDamage > 0) {
    const src = preview.attackers.filter((a) => a.dmg > 0).map((a) => `${a.name} (${a.dmg})`).join(', ');
    queueOrApplyDamage(next, preview.totalDamage, src || 'Monsters', afterInfo);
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
      state.turn.pending.push({ type: 'frozen_guardian_discard' });
    }
  }
  if (info.tritusTriggered && dealt > 0) {
    state.turn.pending.push({ type: 'king_tritus' });
  }
  if (dealt > 0) {
    maybeOfferIvoryCrest(state);
  }
  state.phase = 'explore';
  addLog(state, 'Monster Phase complete. Activate dice to explore.');
  checkExploreTurnProgress(state);
}

// --- Damage Mitigation Prompt Resolution ---

export function resolveDamageMitigation(state, action) {
  const pend = state.turn.pending[0];
  if (!pend || pend.type !== 'damage_mitigate') return state;
  const next = cloneState(state);
  pushUndo(next);
  const p = next.turn.pending[0];

  if (action.type === 'use_relic') {
    const hero = getHero(next);
    const rDef = getRelicDef(hero, action.relicId);
    const rSt = next.relics[action.relicId];
    if (!rDef || !rSt || !rSt.unlocked || rSt.chargesLeft <= 0 || next.turn.relicOncePerTurnUsed[action.relicId]) {
      return state;
    }
    const base = getRelicBaseId(rDef);
    let block = 0;
    if (base === 'enchanted_chainmail') block = 1;
    else if (base === 'heirloom_platemail') block = 2;
    else if (base === 'runed_shield') {
      const hasSix = next.dice.some((d) => d.status !== 'sacrificed' && d.status !== 'discarded' && d.val === 6);
      block = hasSix ? 2 : 1;
    } else if (base === 'shadow_cloak') {
      const goodSum = next.dice.filter((d) => d.kind === 'good' && d.status !== 'sacrificed' && d.status !== 'discarded').reduce((s, d) => s + d.val, 0);
      const evilSum = next.dice.filter((d) => d.kind === 'evil' && d.status !== 'sacrificed' && d.status !== 'discarded').reduce((s, d) => s + d.val, 0);
      if (goodSum <= evilSum) return state;
      block = p.amount;
      next.turn.shadowCloakActive = true;
    }
    rSt.chargesLeft -= 1;
    next.turn.relicOncePerTurnUsed[action.relicId] = true;
    p.amount = Math.max(0, p.amount - block);
    addLog(next, `Used ${rDef.name}: ignored ${block} damage.`);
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

export function useHeroAbility(state, params = {}) {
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

  // All other 5 Core Set hero abilities sacrifice an unused Good Die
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

  if (base === 'saras_amulet') {
    if (state.phase !== 'monster_phase' || state.turn.monstersAttacked) return state;
    const next = cloneState(state);
    pushUndo(next);
    next.relics[relicId].chargesLeft -= 1;
    for (const d of next.dice) {
      if (d.kind === 'evil' && d.status === 'unused') d.status = 'discarded';
    }
    addLog(next, 'Sara\'s Amulet: discarded all Evil Dice this turn!');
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
    placeFreeMark(next, r, c, 1, 'Steam-Powered Boots');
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
    placeFreeMark(next, r, c, val, 'Cursed Statue');
    if (next.phase !== 'victory' && next.phase !== 'defeat' && next.phase !== 'reward_choice' && next.phase !== 'select_dungeon') {
      queueOrApplyDamage(next, 2, 'Cursed Statue', { kind: 'check_turn_end' });
    }
    return next;
  }

  return state;
}

// --- Range & Targeting ---

export function isRangeBlocker(state, r, c) {
  const dungeon = state.dungeon;
  const cell = getCell(dungeon, r, c);
  if (!cell) return true;
  if (cell.type === 'void') return true;
  if (cell.type === 'wall') return cell.mark === null;
  if (cell.type === 'locked') return cell.mark === null;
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

export function isCellNormallyMarkable(state, r, c, opts = {}) {
  const cell = getCell(state.dungeon, r, c);
  if (!cell) return false;
  if (cell.mark !== null) return false;
  if (isTheraBlocked(state, r, c)) return false;

  if (cell.type === 'empty' || cell.type === 'trap' || cell.type === 'plate') return true;
  if (cell.type === 'chute' && !cell.blockedX) return true;
  if (cell.type === 'chasm' && cell.bridged) return true;
  if (opts.allowWall && cell.type === 'wall') return true;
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

  if (dungeon.door) add(dungeon.door.r, dungeon.door.c);
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = 0; c < dungeon.width; c++) {
      if (dungeon.cells[r][c].mark !== null) add(r, c);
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
  return Math.max(1, weapon.range + state.rangeBonus + state.turn.rangeMod);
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

  const allowWall =
    Boolean(opts.teleport) ||
    Boolean(weapon.effect && weapon.effect.type === 'break' && dieVal >= weapon.effect.minVal);
  const allowLocked = Boolean(opts.key) || Boolean(opts.teleport);

  // Missile effect (Freeze Darts): if using a 1 with Missile, ANY open space in dungeon!
  if (opts.missile && weapon.effect?.type === 'missile' && dieVal === 1 && !state.turn.weaponEffectUsed[weapon.id]) {
    return getAllOpenTargets(state, { allowWall: false, allowLocked: false });
  }

  const maxRange = getEffectiveWeaponRange(state, weapon);
  const anchors = getRangeAnchors(state);
  const reachable = new Set();

  const tryReach = (r, c) => {
    if (!inBounds(dungeon, r, c)) return;
    if (isCellNormallyMarkable(state, r, c, { allowWall, allowLocked })) {
      if (opts.crystalArrows) {
        if (getMonstersAdjacentToCell(dungeon, r, c).length === 0) return;
      }
      reachable.add(`${r},${c}`);
    }
  };

  const runBfs = (dirs, isDiag) => {
    for (const start of anchors) {
      const dist = new Map();
      const q = [{ r: start.r, c: start.c, d: 0 }];
      dist.set(`${start.r},${start.c}`, 0);
      while (q.length > 0) {
        const cur = q.shift();
        if (cur.d >= maxRange) continue;
        for (const [dr, dc] of dirs) {
          const nr = cur.r + dr;
          const nc = cur.c + dc;
          if (!inBounds(dungeon, nr, nc)) continue;
          if (isDiag && !canStepDiag(state, cur.r, cur.c, dr, dc)) continue;
          const nd = cur.d + 1;
          const key = `${nr},${nc}`;
          tryReach(nr, nc);
          // Can only continue counting THROUGH (nr, nc) if it is not a range blocker
          if (!isRangeBlocker(state, nr, nc)) {
            if (!dist.has(key) || dist.get(key) > nd) {
              dist.set(key, nd);
              q.push({ r: nr, c: nc, d: nd });
            }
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
        for (let step = 1; step <= maxRange; step++) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (!inBounds(dungeon, nr, nc)) break;
          if (isDiag && !canStepDiag(state, cr, cc, dr, dc)) break;
          tryReach(nr, nc);
          if (isRangeBlocker(state, nr, nc)) break;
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
      if (cell.mark !== null || (includeDoor && cell.type === 'door')) {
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
      const cell = getCell(dungeon, nr, nc);
      if (cell && cell.mark === null && (cell.type === 'empty' || cell.type === 'trap' || cell.type === 'plate' || (cell.type === 'chute' && !cell.blockedX) || (cell.type === 'chasm' && cell.bridged)) && !isTheraBlocked(state, nr, nc)) {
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
      if (cell.type === 'chute' && cell.mark === null && !cell.blockedX) {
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
      if (cell.type === 'chasm' && !cell.bridged) {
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
      if (cell.type === 'trap' && cell.mark === null && !isTheraBlocked(state, r, c)) {
        res.push({ r, c });
      }
    }
  }
  return res;
}

// --- Weapon Special Reroll ('Reroll an X') ---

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
  // Check if marking (r, c) with markVal would complete the dungeon, and whether it's sequential or early-boss-loss
  const sim = cloneState(state);
  const cell = getCell(sim.dungeon, r, c);
  if (!cell) return { completes: false, sequential: false, bossIncomplete: false };
  cell.mark = markVal;
  // Simulate monster damage from this mark so we know if this mark defeats the last boss!
  for (const mon of getMonstersAdjacentToCell(sim.dungeon, r, c)) {
    if (markVal >= getMonsterDefValue(sim, mon)) {
      mon.hp -= 1;
      if (mon.hp <= 0) mon.defeated = true;
    }
  }
  const path = evaluateDungeonPath(sim.dungeon);
  if (!path.connected) return { completes: false, sequential: false, bossIncomplete: false };
  const bossAlive = sim.dungeon.isBoss && sim.dungeon.monsters.some((m) => !m.defeated && getMonsterDef(getRegion(sim), m.slot).isBoss);
  return {
    completes: true,
    sequential: path.sequential,
    bossIncomplete: bossAlive,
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
  let usedCrystal = false;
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
    const rSt = state.relics.crystal_arrows;
    if (!rSt || !rSt.unlocked || rSt.chargesLeft <= 0) return state;
    markVal = Math.min(6, markVal + 2);
    usedCrystal = true;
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
    crystalArrows: usedCrystal,
  });
  if (!targets.some((t) => t.r === r && t.c === c)) return state;

  const next = cloneState(state);
  pushUndo(next);
  next.selectedWeaponId = weaponId;

  // Check Underwater trap BEFORE marking (if trap is underwater and markVal < disarm 6)
  const region = getRegion(next);
  const cell = getCell(next.dungeon, r, c);
  const trap = region.trap;
  const isUnderwater = cell.type === 'trap' && trap.id === 'underwater' && markVal < trap.disarm;

  // Consume tools/die now
  next.dice.find((d) => d.id === dieId).status = 'used';
  next.turn.lastMarkedDieId = dieId;
  if (usedMagic) next.turn.weaponEffectUsed[weapon.id] = true;
  if (usedMissile) next.turn.weaponEffectUsed[weapon.id] = true;
  if (usedCrystal) next.relics.crystal_arrows.chargesLeft -= 1;
  if (usedKey) next.items.key -= 1;
  if (usedTeleport) next.items.teleport_potion -= 1;

  if (isUnderwater) {
    const unusedGood = next.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    if (unusedGood.length > 0) {
      next.turn.pending.unshift({
        type: 'underwater',
        r,
        c,
        dieId,
        weaponId,
        markVal,
        opts: { usedMagic, usedCrystal },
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
        opts: { usedMagic, usedCrystal },
      });
      return next;
    }
  }

  completeMarkCell(next, r, c, dieId, weaponId, markVal, { usedMagic, usedCrystal }, rng);
  return next;
}

function placeFreeMark(state, r, c, markVal, sourceLabel, rng = defaultRng) {
  completeMarkCell(state, r, c, null, null, markVal, { freeSource: sourceLabel }, rng);
}

function completeMarkCell(state, r, c, dieId, weaponId, markVal, opts = {}, rng = defaultRng) {
  const dungeon = state.dungeon;
  const region = getRegion(state);
  const hero = getHero(state);
  const cell = getCell(dungeon, r, c);
  const wasTrap = cell.type === 'trap';
  const wasPlate = cell.type === 'plate';

  cell.mark = markVal;
  state.turn.lastMarkedCell = { r, c };

  if (!opts.freeSource) {
    const wName = weaponId ? getWeaponDef(hero, weaponId)?.name : '';
    addLog(state, `Marked [${markVal}] at (${r + 1},${c + 1})${wName ? ` with ${wName}` : ''}.`);
  }

  // 1. Check monster attacks (adjacent marks >= DEF)
  let damagedAny = false;
  let defeatedAny = false;
  for (const mon of getMonstersAdjacentToCell(dungeon, r, c)) {
    const def = getMonsterDefValue(state, mon);
    if (markVal >= def) {
      mon.hp -= 1;
      damagedAny = true;
      const mdef = getMonsterDef(region, mon.slot);
      if (mon.hp <= 0) {
        mon.defeated = true;
        defeatedAny = true;
        addLog(state, `Defeated ${mdef.name}! (+${mdef.xp} XP on sequential exit)`);
      } else {
        addLog(state, `Hit ${mdef.name} (${mon.hp}/${mon.maxHp} HP left).`);
      }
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
        state.items[it.kind] += it.amount;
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

  // 4. Optional Relic triggers on damage/defeat/coins
  if (damagedAny && state.relics.iron_crest?.unlocked && state.relics.iron_crest.chargesLeft > 0) {
    const hasUnused = state.dice.some((d) => d.status === 'unused');
    if (hasUnused) state.turn.pending.push({ type: 'iron_crest' });
  }
  if (defeatedAny && state.relics.jade_crest?.unlocked && state.relics.jade_crest.chargesLeft > 0) {
    const hasUsedGood = state.dice.some((d) => d.kind === 'good' && d.status === 'used');
    if (hasUsedGood) state.turn.pending.push({ type: 'jade_crest' });
  }
  if (gainedCoins && state.relics.scarlet_crest?.unlocked && state.relics.scarlet_crest.chargesLeft > 0) {
    const hasUsedGood = state.dice.some((d) => d.kind === 'good' && d.status === 'used');
    if (hasUsedGood) state.turn.pending.push({ type: 'scarlet_crest' });
  }

  // 5. Area weapon follow-up (Chained Axe, Fogblast)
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

  // 6. Pressure Plate trigger (Iron Peaks Boss)
  if (wasPlate) {
    const chutes = getOpenRockChutes(dungeon);
    if (chutes.length > 0) {
      state.turn.pending.unshift({ type: 'pressure_plate' });
      addLog(state, 'Pressure Plate triggered! Choose a Rock Chute to mark with X.');
    }
  }

  // 7. Trap triggers (if trap and markVal < disarm 6; Underwater already handled before marking)
  if (wasTrap) {
    const trap = region.trap;
    const trapBase = trap.baseId || trap.id;
    if (markVal >= trap.disarm) {
      addLog(state, `Disarmed ${trap.name} with [${markVal}]!`);
    } else if (trapBase === 'cursed_fog') {
      addLog(state, 'Cursed Fog triggered! Rerolling all dice for a new turn with -2 Range (min 1).');
      // Immediately start a new turn with -2 Range (min 1)
      const fresh = rollDice(state, rng, { fromCursedFog: true });
      Object.assign(state, fresh);
      return;
    } else if (trapBase === 'poison_dart') {
      const unused = state.dice.filter((d) => d.status === 'unused');
      if (unused.length > 0) {
        state.turn.pending.unshift({ type: 'poison_dart' });
        addLog(state, 'Poison Dart triggered! Discard 1 unused die or take 1 damage.');
      } else {
        addLog(state, 'Poison Dart triggered (no unused dice left): taking 1 damage.');
        queueOrApplyDamage(state, 1, 'Poison Dart', { kind: 'check_turn_end' });
        return;
      }
    } else if (trapBase === 'spike_pit') {
      const reroll = rng();
      // Rerolling involves randomness -> clear undo stack
      state.undoStack = [];
      state.turn.pending.unshift({ type: 'spike_pit', rolledVal: reroll });
      addLog(state, `Spike Pit triggered! Rerolled [${reroll}] (3+ deals 2 damage; may modify with Coins).`);
      return;
    } else if (trapBase === 'shifting_tiles') {
      const adjOpen = DIRS_ORTHO.map(([dr, dc]) => ({ r: r + dr, c: c + dc })).filter((p) =>
        isCellNormallyMarkable(state, p.r, p.c)
      );
      if (adjOpen.length > 0) {
        state.turn.pending.unshift({ type: 'shifting_tiles', originR: r, originC: c });
        addLog(state, 'Shifting Tiles triggered! Mark an adjacent open space with [1].');
      } else {
        addLog(state, 'Shifting Tiles triggered (no adjacent open space): taking 1 damage.');
        queueOrApplyDamage(state, 1, 'Shifting Tiles', { kind: 'check_turn_end' });
        return;
      }
    }
  }

  checkExploreTurnProgress(state);
}

function hasMatchingAdjacentPair(dungeon, r, c) {
  const vals = [];
  for (const [dr, dc] of DIRS_ORTHO) {
    const nb = getCell(dungeon, r + dr, c + dc);
    if (nb && nb.mark !== null) {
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

  if (p.type === 'shifting_tiles') {
    const { r, c } = action;
    if (Math.abs(r - p.originR) + Math.abs(c - p.originC) !== 1) return state;
    if (!isCellNormallyMarkable(next, r, c)) return state;
    pushUndo(next);
    next.turn.pending.shift();
    addLog(next, `Shifting Tiles: marked [1] at (${r + 1},${c + 1}).`);
    placeFreeMark(next, r, c, 1, 'Shifting Tiles', rng);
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
    const wId = weaponId || next.selectedWeaponId;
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
    addLog(next, `Frozen Guardian: discarded Good Die [${d.val}].`);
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
    if (action.choice === 'skip') {
      pushUndo(next);
      next.turn.pending.shift();
      checkExploreTurnProgress(next);
      return next;
    }
    const d = next.dice.find((x) => x.id === action.dieId && x.status === 'unused');
    if (!d || !next.relics.iron_crest || next.relics.iron_crest.chargesLeft <= 0) return state;
    next.undoStack = [];
    next.turn.pending.shift();
    next.relics.iron_crest.chargesLeft -= 1;
    const oldVal = d.val;
    d.val = rng();
    addLog(next, `Iron Crest: rerolled ${d.kind} [${oldVal} → ${d.val}].`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'jade_crest' || p.type === 'scarlet_crest') {
    const rId = p.type;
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
    addLog(next, `${rId === 'jade_crest' ? 'Jade Crest' : 'Scarlet Crest'}: returned used Good [${d.val}] to pool!`);
    checkExploreTurnProgress(next);
    return next;
  }

  if (p.type === 'ivory_crest') {
    if (action.choice === 'skip') {
      pushUndo(next);
      next.turn.pending.shift();
      checkExploreTurnProgress(next);
      return next;
    }
    const d = next.dice.find((x) => x.id === action.dieId && x.kind === 'good' && x.status === 'unused');
    if (!d || !next.relics.ivory_crest || next.relics.ivory_crest.chargesLeft <= 0) return state;
    pushUndo(next);
    next.turn.pending.shift();
    next.relics.ivory_crest.chargesLeft -= 1;
    d.status = 'sacrificed';
    next.turn.pending.unshift({ type: 'repeat_mark', val: d.val, remaining: 2, source: 'Ivory Crest', dieId: d.id });
    addLog(next, `Ivory Crest: sacrificed Good [${d.val}] to mark [${d.val}] twice!`);
    return next;
  }

  return state;
}

// --- Pathfinding & Dungeon Completion ---

export function evaluateDungeonPath(dungeon) {
  if (!dungeon.door || !dungeon.chest) return { connected: false, sequential: false, anyPath: [], seqPath: [] };

  const startCells = [];
  const goalSet = new Set();

  for (const [dr, dc] of DIRS_ORTHO) {
    const s = getCell(dungeon, dungeon.door.r + dr, dungeon.door.c + dc);
    if (s && s.mark !== null) startCells.push({ r: s.r, c: s.c });
    const g = getCell(dungeon, dungeon.chest.r + dr, dungeon.chest.c + dc);
    if (g && g.mark !== null) goalSet.add(`${g.r},${g.c}`);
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
        if (nb && nb.mark !== null) {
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
      if (nb && nb.mark !== null) {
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
      const curVal = dungeon.cells[cur.r][cur.c].mark;
      for (const nb of getNeighbors(cur.r, cur.c)) {
        const nk = `${nb.r},${nb.c}`;
        if (parent.has(nk)) continue;
        if (requireSeq) {
          const nbVal = dungeon.cells[nb.r][nb.c].mark;
          if (Math.abs(nbVal - curVal) > 1) continue;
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
    let whiteCount = 0;
    let allMarked = true;
    for (let r = 0; r < dungeon.height; r++) {
      const cell = dungeon.cells[r][c];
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
      else if (b.type === 'reroll_good') state.hasRerollGood = true;
      else if (b.type === 'reroll_evil') state.hasRerollEvil = true;
      else if (b.type === 'reroll_all') state.hasRerollAll = true;
      else if (b.type === 'item') state.items[b.item] += b.count || 1;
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

  const completedCols = getCompletedColumns(dungeon);
  const defeatedMonsters = dungeon.monsters.filter((m) => m.defeated);
  const monsterXp = defeatedMonsters.reduce((s, m) => s + getMonsterDef(region, m.slot).xp, 0);

  let xpEarned = 0;
  let bonusesUnlocked = [];

  if (dungeon.isBoss) {
    // Rules p.6 End of Game: "Add any experience gained from defeated monsters and completed columns to determine your final score. You do not gain weapons, relics, or experience bonuses after completing this dungeon."
    xpEarned = path.sequential ? completedCols.length + monsterXp : 0;
    // Wait: Rules p.6 says "If you complete the boss dungeon by defeating all the boss monsters and reaching the treasure, you win the game! Add any experience gained from defeated monsters and completed columns to determine your final score."
    // In Dungeon Pages, XP is still only earned on a sequential path (or always on boss win? Rules p.5: "If you created a Sequential Path: Experience Points... If you did not create a Sequential Path: You do not earn extra rewards"). Let's follow sequential path XP consistently, and note it in the victory breakdown!
    if (path.sequential) {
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
      xpEarned,
      bonusesUnlocked: [],
      seqPath: path.seqPath,
      anyPath: path.anyPath,
    };
    state.phase = 'victory';
    state.outcomeReason = `Conquered ${region.name}! Final Score: ${state.xp} XP.`;
    addLog(state, state.outcomeReason);
    return;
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
    for (const wId of state.weapons) {
      const w = getWeaponDef(hero, wId);
      if (getValidTargets(state, wId, d.val).length > 0) return true;
      if (state.items.key > 0 && getValidTargets(state, wId, d.val, { key: true }).length > 0) return true;
      if (state.items.teleport_potion > 0 && getValidTargets(state, wId, d.val, { teleport: true }).length > 0) return true;
      if (w.effect?.type === 'missile' && d.val === 1 && !state.turn.weaponEffectUsed[w.id] && getValidTargets(state, wId, 1, { missile: true }).length > 0) return true;
      if (w.effect?.type === 'magic' && d.kind === 'good' && !state.turn.weaponEffectUsed[w.id]) {
        const boosted = Math.min(6, d.val + w.effect.amount);
        if (getValidTargets(state, wId, boosted).length > 0) return true;
      }
    }
  }
  // Also check if player has Coins, Poison Potion, Breakable-via-coin, Trick Shot, Boots, Cursed Statue, or Sacrifice abilities that could open a move
  if (state.items.poison_potion > 0 && getPoisonPotionTargets(state).length > 0) return true;
  if (state.items.coin > 0) return true;
  const unusedGood = unused.filter((d) => d.kind === 'good');
  if (hero.ability.id === 'trick_shot' && unusedGood.length > 0) return true;
  if (hero.ability.id === 'finesse' && !state.turn.finesseUsed && unusedGood.length > 0) return true;
  for (const r of hero.relics) {
    const st = state.relics[r.id];
    if (!st || !st.unlocked || st.chargesLeft <= 0) continue;
    const base = getRelicBaseId(r);
    if (base === 'steam_powered_boots' && getAdjacentToMarkedTargets(state, false).length > 0) return true;
    if ((base === 'cursed_statue_any' && getAllOpenTargets(state).length > 0) || (base === 'cursed_statue_adj' && getAdjacentToMarkedTargets(state, true).length > 0)) return true;
  }
  return false;
}

function checkExploreTurnProgress(state) {
  if (state.phase !== 'explore') return;
  if (state.turn.pending.length > 0) return;
  const unused = state.dice.filter((d) => d.status === 'unused');
  if (unused.length === 0) {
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
