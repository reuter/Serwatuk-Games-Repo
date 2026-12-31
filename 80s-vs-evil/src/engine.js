// Headless rules engine for The 80s vs Evil.
// Pure JSON state with deterministic PRNG and snapshot-based mid-turn undo.

import {
  ENEMIES,
  ALLIES,
  HEROES,
  TRAPS,
  STORIES,
  BOSSES,
  LOCATIONS,
  SHOWDOWNS,
  ADVENTURES,
} from './content.js';

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

// --- Deterministic PRNG (Mulberry32) ---
function nextRand(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function rollD6(state) {
  return Math.floor(nextRand(state) * 6) + 1;
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function serializeState(state) {
  return JSON.stringify(state);
}

export function deserializeState(json) {
  const s = typeof json === 'string' ? JSON.parse(json) : json;
  if (!s || s.version !== 1 || !s.hero || !s.locations) {
    throw new Error('Invalid saved game state');
  }
  return s;
}

function pushLog(state, text, kind = 'info') {
  state.log.push({ turn: state.turnNumber, text, kind });
  if (state.log.length > 80) state.log.shift();
}

function saveUndoSnapshot(state) {
  const snap = cloneState({ ...state, undoStack: [] });
  state.undoStack.push(snap);
  if (state.undoStack.length > 40) state.undoStack.shift();
}

function clearUndo(state) {
  state.undoStack = [];
}

export function canUndo(state) {
  return Array.isArray(state.undoStack) && state.undoStack.length > 0 && state.phase !== 'game_over';
}

export function undo(state) {
  if (!canUndo(state)) return { ok: false, error: 'Nothing to undo' };
  const prev = state.undoStack.pop();
  const stack = state.undoStack;
  Object.keys(state).forEach((k) => delete state[k]);
  Object.assign(state, prev, { undoStack: stack });
  return { ok: true };
}

// --- Grid Parsing ---
function parseLocationGrid(def, isShowdown, bossDef) {
  const rows = def.grid.length;
  const cols = Math.max(...def.grid.map((r) => r.length));
  const cells = [];
  const enemies = [];
  const bossCells = [];
  let door = null;
  let allyCell = null;

  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      const ch = def.grid[r][c] || ' ';
      if (ch === ' ') {
        row.push(null);
      } else if (ch === '.') {
        row.push({ r, c, type: 'empty', value: null, markedBy: null });
      } else if (ch === 'D') {
        door = { r, c };
        row.push({ r, c, type: 'door' });
      } else if (ch === 'A') {
        allyCell = { r, c };
        row.push({ r, c, type: 'ally', allyId: def.allyId });
      } else if (ch === 'H' || ch === 'S' || ch === 'F' || ch === 'M') {
        const map = { H: 'health', S: 'stamina', F: 'focus', M: 'song' };
        row.push({ r, c, type: 'upgrade', resource: map[ch], collected: false });
      } else if (ch === 'P') {
        row.push({ r, c, type: 'plot', collected: false });
      } else if (ch === '1' || ch === '2') {
        const enemyTypeId = def.enemies[ch === '1' ? 0 : 1];
        const eDef = ENEMIES[enemyTypeId];
        const enemyIdx = enemies.length;
        enemies.push({
          idx: enemyIdx,
          typeId: enemyTypeId,
          r,
          c,
          damage: 0,
          life: eDef.life,
          defeated: false,
        });
        row.push({ r, c, type: 'enemy', enemyIdx, enemyTypeId });
      } else if (ch === 'B') {
        bossCells.push({ r, c });
        row.push({ r, c, type: 'boss', bossId: bossDef ? bossDef.id : null });
      } else {
        row.push({ r, c, type: 'empty', value: null, markedBy: null });
      }
    }
    cells.push(row);
  }

  return {
    id: def.id,
    name: def.name,
    subtitle: def.subtitle || '',
    isShowdown: !!isShowdown,
    cardSplitCol: def.cardSplitCol || null,
    allyId: def.allyId || null,
    enemyTypes: [...def.enemies],
    timeMax: def.time,
    timeLeft: def.time,
    visited: false,
    completed: false,
    allyRescued: false,
    rows,
    cols,
    door,
    allyCell,
    bossCells,
    enemies,
    cells,
  };
}

function buildResourceTrack(groups) {
  return {
    groups: groups.map((size, idx) => ({
      unlocked: idx === 0,
      size,
      used: 0,
    })),
    bonus: 0,
    bonusUsed: 0,
  };
}

export function getResourceAvailable(track) {
  let avail = track.bonus - track.bonusUsed;
  for (const g of track.groups) {
    if (g.unlocked) avail += g.size - g.used;
  }
  return avail;
}

export function getResourceTotal(track) {
  let total = track.bonus;
  for (const g of track.groups) {
    if (g.unlocked) total += g.size;
  }
  return total;
}

function spendOneResource(track) {
  for (const g of track.groups) {
    if (g.unlocked && g.used < g.size) {
      g.used++;
      return true;
    }
  }
  if (track.bonusUsed < track.bonus) {
    track.bonusUsed++;
    return true;
  }
  return false;
}

function unlockNextGroup(track) {
  for (let i = 1; i < track.groups.length; i++) {
    if (!track.groups[i].unlocked) {
      track.groups[i].unlocked = true;
      return true;
    }
  }
  return false;
}

// --- Game Creation ---
export function createGame(options = {}) {
  const adv = ADVENTURES[options.adventureId || 'weird_guy_wolfman'] || ADVENTURES.weird_guy_wolfman;
  const heroDef = HEROES[options.heroId || adv.heroId];
  const bossDef = BOSSES[options.bossId || adv.bossId];
  const showdownDef = SHOWDOWNS[options.showdownId || adv.showdownId];
  const locationIds = options.locationIds || adv.locationIds;
  const trapIds = options.trapIds || adv.trapIds;
  const storyIds = options.storyIds || adv.storyIds;

  const seed = options.seed !== undefined
    ? (options.seed >>> 0)
    : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);

  const locations = {};
  for (const id of locationIds) {
    locations[id] = parseLocationGrid(LOCATIONS[id], false, null);
  }
  const showdown = parseLocationGrid(showdownDef, true, bossDef);
  locations[showdown.id] = showdown;

  const traps = {};
  for (const id of trapIds) {
    const t = TRAPS[id];
    traps[id] = {
      id: t.id,
      name: t.name,
      cost: [...t.cost],
      circled: t.cost.map(() => false),
      built: false,
      usesMax: t.uses,
      usesLeft: t.uses,
    };
  }

  const stories = {};
  for (const id of storyIds) {
    const st = STORIES[id];
    stories[id] = {
      id: st.id,
      name: st.name,
      rolls: [...st.rolls],
      activated: false,
      cleared: false,
      rewardEarned: false,
      progress: 0,
    };
  }

  const state = {
    version: 1,
    rng: seed || 1,
    seed: seed || 1,
    adventureId: adv.id,
    heroId: heroDef.id,
    bossId: bossDef.id,
    showdownId: showdown.id,
    locationOrder: [...locationIds],
    trapOrder: [...trapIds],
    storyOrder: [...storyIds],
    hero: {
      id: heroDef.id,
      name: heroDef.name,
      abilityId: heroDef.abilityId,
      tracks: {
        health: buildResourceTrack(heroDef.tracks.health),
        stamina: buildResourceTrack(heroDef.tracks.stamina),
        focus: buildResourceTrack(heroDef.tracks.focus),
        song: buildResourceTrack(heroDef.tracks.song),
      },
    },
    boss: {
      id: bossDef.id,
      name: bossDef.name,
      trg: bossDef.trg,
      dmg: bossDef.dmg,
      def: bossDef.def,
      life: bossDef.life,
      deadly: !!bossDef.deadly,
      silverShavingsBase: bossDef.silverShavingsBase || null,
      damage: 0,
      defeated: false,
      defeatMethod: null,
    },
    locations,
    traps,
    stories,
    // Allies rescued: { [allyId]: { rescued: true, active: boolean, crossedOut: boolean } }
    allies: {},
    currentLocationId: null,
    locationsCompleted: 0,
    phase: 'choose_location', // choose_location | roll_story | showdown_setup | roll | resolve_damage | mark | game_over
    turnNumber: 0,
    extraTurn: false,
    finalCountdownQueued: false,
    allyRescuedThisTurn: null,
    lastStoryRoll: null,
    dice: [], // [{ id, kind: 'good'|'evil', value, used, discarded, fromSong }]
    pendingDamage: null, // { total, remaining, sources: [{ label, amount }], mitigated: [] }
    pending: [], // FIFO queue of immediate rewards / offers / choices
    plotIconsCollected: 0,
    stats: {
      enemiesDefeated: 0,
      songsCollected: 0,
      upgradeGroupsUnlocked: 0, // health, stamina, focus groups unlocked (2 pts each)
      turnsPlayed: 0,
      trapsBuilt: 0,
      damageTaken: 0,
    },
    outcome: null, // null | 'victory' | 'defeat'
    endReason: null,
    log: [],
    undoStack: [],
  };

  pushLog(state, `New adventure: ${heroDef.name} vs ${bossDef.name}. Pick your first location!`, 'system');
  return state;
}

// --- Helper queries ---
export function getCurrentLocation(state) {
  return state.currentLocationId ? state.locations[state.currentLocationId] : null;
}

export function isAllyActive(state, allyId) {
  const a = state.allies[allyId];
  return !!(a && a.rescued && a.active && !a.crossedOut);
}

export function isStoryActive(state, storyId) {
  const s = state.stories[storyId];
  return !!(s && s.activated && !s.cleared);
}

function getCell(loc, r, c) {
  if (!loc || r < 0 || r >= loc.rows || c < 0 || c >= loc.cols) return null;
  return loc.cells[r][c];
}

function getNeighbors(loc, r, c) {
  const out = [];
  for (const [dr, dc] of DIRS) {
    const cell = getCell(loc, r + dr, c + dc);
    if (cell) out.push(cell);
  }
  return out;
}

function isAdjacentToBoss(loc, r, c) {
  if (!loc || !loc.bossCells.length) return false;
  for (const bc of loc.bossCells) {
    if (Math.abs(bc.r - r) + Math.abs(bc.c - c) === 1) return true;
  }
  return false;
}

export function isAdjacentToUndefeatedEnemy(state, loc, r, c) {
  for (const nb of getNeighbors(loc, r, c)) {
    if (nb.type === 'enemy') {
      const e = loc.enemies[nb.enemyIdx];
      if (e && !e.defeated) return true;
    }
    if (nb.type === 'boss' && !state.boss.defeated) return true;
  }
  return false;
}

export function getLegalSpaces(state, { useCrossbow = false } = {}) {
  const loc = getCurrentLocation(state);
  if (!loc) return [];
  const res = [];
  for (let r = 0; r < loc.rows; r++) {
    for (let c = 0; c < loc.cols; c++) {
      const cell = loc.cells[r][c];
      if (!cell || cell.type !== 'empty' || cell.value !== null) continue;
      const nbs = getNeighbors(loc, r, c);
      const connected = nbs.some(
        (n) => n.type === 'door' || (n.type === 'empty' && n.value !== null)
      );
      if (!connected) continue;
      if (useCrossbow && !isAdjacentToUndefeatedEnemy(state, loc, r, c)) continue;
      res.push({ r, c });
    }
  }
  return res;
}

export function getLegalTrapSlots(state, value) {
  const slots = [];
  for (const tid of state.trapOrder) {
    const trap = state.traps[tid];
    if (trap.built) continue;
    for (let i = 0; i < trap.cost.length; i++) {
      if (!trap.circled[i] && trap.cost[i] === value) {
        slots.push({ trapId: tid, slotIndex: i });
      }
    }
  }
  return slots;
}

export function getAllUncircledTrapSlots(state) {
  const slots = [];
  for (const tid of state.trapOrder) {
    const trap = state.traps[tid];
    if (trap.built) continue;
    for (let i = 0; i < trap.cost.length; i++) {
      if (!trap.circled[i]) {
        slots.push({ trapId: tid, slotIndex: i, needed: trap.cost[i] });
      }
    }
  }
  return slots;
}

export function getSequentialPathInfo(loc) {
  if (!loc || !loc.door) return { reached: new Set(), allyRescued: false };
  const reached = new Set();
  const queue = [];

  for (const nb of getNeighbors(loc, loc.door.r, loc.door.c)) {
    if (nb.type === 'empty' && nb.value !== null) {
      const k = `${nb.r},${nb.c}`;
      if (!reached.has(k)) {
        reached.add(k);
        queue.push(nb);
      }
    }
  }

  let allyRescued = false;
  while (queue.length) {
    const cur = queue.shift();
    for (const nb of getNeighbors(loc, cur.r, cur.c)) {
      if (nb.type === 'ally') {
        allyRescued = true;
      } else if (nb.type === 'empty' && nb.value !== null) {
        // Sequential path: equal, +1, or -1 (no 1 <-> 6 wrap)
        if (Math.abs(nb.value - cur.value) <= 1) {
          const k = `${nb.r},${nb.c}`;
          if (!reached.has(k)) {
            reached.add(k);
            queue.push(nb);
          }
        }
      }
    }
  }

  return { reached, allyRescued };
}

export function getWolfmanProgress(state) {
  const loc = state.locations[state.showdownId];
  const uniqueSet = new Set();
  if (loc) {
    for (let r = 0; r < loc.rows; r++) {
      for (let c = 0; c < loc.cols; c++) {
        const cell = loc.cells[r][c];
        if (cell && cell.type === 'empty' && cell.value !== null && isAdjacentToBoss(loc, r, c)) {
          uniqueSet.add(cell.value);
        }
      }
    }
  }
  const uniqueNumbers = [...uniqueSet].sort((a, b) => a - b);
  const base = state.boss.silverShavingsBase || 6;
  const requiredUnique = Math.max(1, base - state.plotIconsCollected);
  return {
    damage: state.boss.damage,
    life: state.boss.life,
    uniqueNumbers,
    requiredUnique,
    plotIcons: state.plotIconsCollected,
  };
}

export function getSelectableRolledDice(state) {
  if (state.phase !== 'mark' || state.pending.length > 0) return [];
  const unused = state.dice
    .map((d, idx) => ({ d, idx }))
    .filter(({ d }) => !d.used && !d.discarded);
  if (!unused.length) return [];
  if (isStoryActive(state, 'clean_your_room')) {
    const minVal = Math.min(...unused.map(({ d }) => d.value));
    return unused.filter(({ d }) => d.value === minVal).map(({ idx }) => idx);
  }
  return unused.map(({ idx }) => idx);
}

export function canDieBePlaced(state, die) {
  if (!die || die.used || die.discarded) return false;
  if (getLegalSpaces(state).length > 0) return true;
  if (die.kind === 'good' && getLegalTrapSlots(state, die.value).length > 0) return true;
  return false;
}

// --- Phase Transitions ---
export function chooseLocation(state, locationId) {
  if (state.phase !== 'choose_location') {
    return { ok: false, error: 'Not choosing a location' };
  }
  const loc = state.locations[locationId];
  if (!loc || loc.isShowdown || loc.completed || loc.visited) {
    return { ok: false, error: 'Invalid location choice' };
  }
  clearUndo(state);
  loc.visited = true;
  state.currentLocationId = locationId;
  state.phase = 'roll';
  state.extraTurn = false;
  state.finalCountdownQueued = false;
  state.allyRescuedThisTurn = null;
  pushLog(state, `Entered ${loc.name} (${loc.timeLeft} Time).`, 'location');
  return { ok: true };
}

export function rollStory(state) {
  if (state.phase !== 'roll_story') {
    return { ok: false, error: 'Not rolling a story' };
  }
  const available = state.storyOrder.filter((id) => !state.stories[id].activated);
  if (!available.length) {
    state.phase = 'choose_location';
    return { ok: true, storyId: null };
  }
  clearUndo(state);
  let roll = 1;
  let chosen = null;
  // Reroll until an unactivated story is rolled (Rules p.4)
  for (let tries = 0; tries < 50; tries++) {
    roll = rollD6(state);
    const match = state.storyOrder.find(
      (id) => !state.stories[id].activated && state.stories[id].rolls.includes(roll)
    );
    if (match) {
      chosen = match;
      break;
    }
  }
  if (!chosen) {
    chosen = available[0];
    roll = state.stories[chosen].rolls[0];
  }
  state.stories[chosen].activated = true;
  state.lastStoryRoll = { roll, storyId: chosen };
  state.phase = 'choose_location';
  pushLog(state, `Story roll (${roll}): "${state.stories[chosen].name}" activated!`, 'story');
  return { ok: true, roll, storyId: chosen };
}

function enterFinalShowdown(state) {
  clearUndo(state);
  const loc = state.locations[state.showdownId];
  loc.visited = true;
  state.currentLocationId = loc.id;
  state.extraTurn = false;
  state.finalCountdownQueued = false;
  state.allyRescuedThisTurn = null;
  pushLog(state, `Entered Final Showdown: ${loc.name} (${loc.timeLeft} Time)!`, 'boss');

  // Check Start-of-Final-Showdown triggers:
  // 1. Once Bitten (if active and any rescued ally exists)
  const rescuedIds = Object.keys(state.allies).filter(
    (id) => state.allies[id].rescued && !state.allies[id].crossedOut
  );
  if (isStoryActive(state, 'once_bitten') && rescuedIds.length > 0) {
    state.pending.push({
      type: 'once_bitten_sacrifice',
      allyIds: rescuedIds,
    });
    state.phase = 'showdown_setup';
    return;
  }

  // 2. The Reporter (if rescued and not crossed out)
  maybeQueueReporter(state);
}

function maybeQueueReporter(state) {
  const unclaimed = state.storyOrder.filter((id) => !state.stories[id].rewardEarned);
  if (isAllyActive(state, 'reporter') && unclaimed.length > 0) {
    state.pending.push({
      type: 'reporter_choice',
      storyIds: unclaimed,
    });
    state.phase = 'showdown_setup';
    return;
  }
  if (state.pending.length === 0) {
    state.phase = 'roll';
  }
}

export function resolveOnceBitten(state, allyId) {
  const top = state.pending[0];
  if (!top || top.type !== 'once_bitten_sacrifice') {
    return { ok: false, error: 'Once Bitten sacrifice not pending' };
  }
  if (!top.allyIds.includes(allyId)) {
    return { ok: false, error: 'Invalid ally selection' };
  }
  saveUndoSnapshot(state);
  state.allies[allyId].crossedOut = true;
  state.allies[allyId].active = false;
  state.stories.once_bitten.cleared = true; // Penalty has resolved
  state.pending.shift();
  pushLog(
    state,
    `Once Bitten! ${ALLIES[allyId].name}'s ability is lost (still counts for 10 pts).`,
    'danger'
  );
  maybeQueueReporter(state);
  return { ok: true };
}

export function resolveReporterChoice(state, storyId) {
  const top = state.pending[0];
  if (!top || top.type !== 'reporter_choice') {
    return { ok: false, error: 'Reporter choice not pending' };
  }
  saveUndoSnapshot(state);
  state.pending.shift();
  if (storyId === null) {
    pushLog(state, 'The Reporter: skipped claiming a Story reward.', 'ally');
  } else {
    if (!top.storyIds.includes(storyId)) {
      return { ok: false, error: 'Invalid story reward choice' };
    }
    grantStoryReward(state, storyId, 'The Reporter');
  }
  if (state.pending.length === 0) {
    state.phase = 'roll';
  }
  return { ok: true };
}

// --- Step 1 & 2: Roll Dice & Activate Enemies ---
function checkBearTrapDoubles(state, sourceLabel) {
  const bt = state.traps.bear_trap;
  if (!bt || !bt.built || bt.usesLeft <= 0) return;
  // Already have an unanswered offer? Don't duplicate
  if (state.pending.some((p) => p.type === 'bear_trap_offer')) return;
  const unusedGood = state.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded);
  const seen = new Set();
  let hasDoubles = false;
  for (const d of unusedGood) {
    if (seen.has(d.value)) {
      hasDoubles = true;
      break;
    }
    seen.add(d.value);
  }
  if (hasDoubles) {
    state.pending.push({
      type: 'bear_trap_offer',
      value: 5,
      source: sourceLabel,
    });
  }
}

export function rollDice(state) {
  if (state.phase !== 'roll') {
    return { ok: false, error: 'Cannot roll dice in current phase' };
  }
  const loc = getCurrentLocation(state);
  if (!loc) return { ok: false, error: 'No active location' };

  clearUndo(state);
  state.turnNumber++;
  state.stats.turnsPlayed++;
  state.allyRescuedThisTurn = null;
  state.pendingDamage = null;

  const g1 = rollD6(state);
  const g2 = rollD6(state);
  const g3 = rollD6(state);
  const e1 = rollD6(state);
  const e2 = rollD6(state);

  state.dice = [
    { id: 0, kind: 'good', value: g1, used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: g2, used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: g3, used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: e1, used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: e2, used: false, discarded: false, fromSong: false },
  ];

  pushLog(
    state,
    `${state.extraTurn ? '[Extra Turn] ' : ''}Rolled Good [${g1}, ${g2}, ${g3}] & Evil [${e1}, ${e2}].`,
    'roll'
  );

  // Check Bear Trap doubles offer (resolved once Step 2 finishes, at start of Step 3)
  checkBearTrapDoubles(state, 'Good Dice doubles');

  if (state.extraTurn) {
    pushLog(state, 'Final Countdown: Evil effects skipped this turn!', 'trap');
    state.phase = 'mark';
    return { ok: true };
  }

  // Step 2: Activate Enemies & Bad Luck
  const evilVals = [e1, e2];
  const sources = [];
  let totalDmg = 0;

  // Group undefeated minions by type
  const aliveByType = {};
  for (const e of loc.enemies) {
    if (!e.defeated) {
      aliveByType[e.typeId] = (aliveByType[e.typeId] || 0) + 1;
    }
  }
  for (const typeId of Object.keys(aliveByType)) {
    const eDef = ENEMIES[typeId];
    const trgCount = evilVals.filter((v) => v >= eDef.trg).length;
    const activations = Math.min(trgCount, aliveByType[typeId]);
    if (activations > 0) {
      const dmg = activations * eDef.dmg;
      totalDmg += dmg;
      sources.push({
        label: activations > 1 ? `${activations}x ${eDef.name}` : eDef.name,
        amount: dmg,
      });
    }
  }

  // Boss activation in Final Showdown
  if (loc.isShowdown && !state.boss.defeated) {
    const trgCount = evilVals.filter((v) => v >= state.boss.trg).length;
    const activations = state.boss.deadly ? trgCount : Math.min(1, trgCount);
    if (activations > 0) {
      const dmg = activations * state.boss.dmg;
      totalDmg += dmg;
      sources.push({
        label:
          activations > 1
            ? `${state.boss.name} (Deadly x${activations})`
            : state.boss.name,
        amount: dmg,
      });
    }
  }

  // Bad Luck (Evil Dice doubles)
  if (e1 === e2) {
    totalDmg += 1;
    sources.push({ label: `Bad Luck (Evil ${e1}-${e2})`, amount: 1 });
  }

  if (totalDmg > 0) {
    state.pendingDamage = {
      total: totalDmg,
      remaining: totalDmg,
      sources,
      mitigated: [],
    };
    state.phase = 'resolve_damage';
    pushLog(
      state,
      `Evil strikes for ${totalDmg} dmg (${sources.map((s) => `${s.label}: ${s.amount}`).join(', ')}).`,
      'danger'
    );
  } else {
    state.phase = 'mark';
  }

  return { ok: true };
}

export function useSmokeBomb(state) {
  if (state.phase !== 'resolve_damage' || !state.pendingDamage || state.pendingDamage.remaining <= 0) {
    return { ok: false, error: 'No incoming damage to block' };
  }
  const sb = state.traps.smoke_bomb;
  if (!sb || !sb.built || sb.usesLeft <= 0) {
    return { ok: false, error: 'Smoke Bomb not available' };
  }
  saveUndoSnapshot(state);
  sb.usesLeft--;
  state.pendingDamage.remaining--;
  state.pendingDamage.mitigated.push('Smoke Bomb (-1)');
  pushLog(state, 'Used Smoke Bomb to ignore 1 damage.', 'trap');
  return { ok: true };
}

export function usePopularGirlHealth(state) {
  if (state.phase !== 'resolve_damage' || !state.pendingDamage || state.pendingDamage.remaining <= 0) {
    return { ok: false, error: 'No incoming damage to absorb' };
  }
  if (!isAllyActive(state, 'popular_girl')) {
    return { ok: false, error: 'The Popular Girl is not active' };
  }
  if (getResourceAvailable(state.hero.tracks.song) <= 0) {
    return { ok: false, error: 'No Songs available' };
  }
  saveUndoSnapshot(state);
  spendOneResource(state.hero.tracks.song);
  state.pendingDamage.remaining--;
  state.pendingDamage.mitigated.push('Popular Girl: Song (-1)');
  pushLog(state, 'The Popular Girl: spent 1 Song as Health to absorb 1 damage.', 'ally');
  return { ok: true };
}

export function confirmDamage(state) {
  if (state.phase !== 'resolve_damage' || !state.pendingDamage) {
    return { ok: false, error: 'No pending damage to confirm' };
  }
  saveUndoSnapshot(state);
  const dmg = state.pendingDamage.remaining;
  state.pendingDamage = null;

  for (let i = 0; i < dmg; i++) {
    spendOneResource(state.hero.tracks.health);
    state.stats.damageTaken++;
  }

  if (dmg > 0) {
    pushLog(
      state,
      `Took ${dmg} damage (${getResourceAvailable(state.hero.tracks.health)} Health left).`,
      'danger'
    );
  } else {
    pushLog(state, 'Avoided all incoming damage!', 'good');
  }

  if (getResourceAvailable(state.hero.tracks.health) <= 0) {
    state.phase = 'game_over';
    state.outcome = 'defeat';
    state.endReason = 'health';
    clearUndo(state);
    pushLog(state, 'You ran out of Health! The night is lost.', 'danger');
    return { ok: true, defeated: true };
  }

  state.phase = 'mark';
  return { ok: true, defeated: false };
}

// --- Step 3: Hero Resources & Abilities ---
export function spendStamina(state, dieIndices) {
  if (state.phase !== 'mark') return { ok: false, error: 'Stamina can only be used while marking dice' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };
  if (getResourceAvailable(state.hero.tracks.stamina) <= 0) {
    return { ok: false, error: 'No Stamina available' };
  }
  if (!Array.isArray(dieIndices) || dieIndices.length === 0) {
    return { ok: false, error: 'Select at least one unused Good Die to reroll' };
  }
  const uniq = [...new Set(dieIndices)];
  for (const idx of uniq) {
    const d = state.dice[idx];
    if (!d || d.kind !== 'good' || d.used || d.discarded) {
      return { ok: false, error: 'Stamina can only reroll unused Good Dice' };
    }
  }
  // Random roll -> clear undo stack so player cannot undo RNG
  clearUndo(state);
  spendOneResource(state.hero.tracks.stamina);
  const results = [];
  for (const idx of uniq) {
    const oldVal = state.dice[idx].value;
    const newVal = rollD6(state);
    state.dice[idx].value = newVal;
    results.push(`${oldVal}->${newVal}`);
  }
  pushLog(state, `Spent 1 Stamina to reroll Good Dice (${results.join(', ')}).`, 'resource');
  checkBearTrapDoubles(state, 'Stamina reroll doubles');
  return { ok: true };
}

export function spendFocus(state, dieIndex, delta, { useSong = false } = {}) {
  if (state.phase !== 'mark') return { ok: false, error: 'Focus can only be used while marking dice' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };
  const d = state.dice[dieIndex];
  if (!d || d.kind !== 'good' || d.used || d.discarded) {
    return { ok: false, error: 'Focus can only modify an unused Good Die' };
  }
  const allowedDeltas = isAllyActive(state, 'jock') ? [-2, -1, 1] : [-2, -1];
  if (!allowedDeltas.includes(delta)) {
    return { ok: false, error: 'Invalid Focus adjustment' };
  }
  const nextVal = Math.max(1, Math.min(6, d.value + delta));
  if (nextVal === d.value) {
    return { ok: false, error: 'Die value would not change' };
  }

  if (useSong) {
    if (!isAllyActive(state, 'popular_girl')) {
      return { ok: false, error: 'The Popular Girl is not active' };
    }
    if (getResourceAvailable(state.hero.tracks.song) <= 0) {
      return { ok: false, error: 'No Songs available' };
    }
    saveUndoSnapshot(state);
    spendOneResource(state.hero.tracks.song);
    d.value = nextVal;
    pushLog(
      state,
      `The Popular Girl: spent 1 Song as Focus (${delta > 0 ? '+' : ''}${delta} -> ${nextVal}).`,
      'ally'
    );
  } else {
    if (getResourceAvailable(state.hero.tracks.focus) <= 0) {
      return { ok: false, error: 'No Focus available' };
    }
    saveUndoSnapshot(state);
    spendOneResource(state.hero.tracks.focus);
    d.value = nextVal;
    pushLog(
      state,
      `Spent 1 Focus${delta > 0 ? ' (The Jock)' : ''} on Good Die (${delta > 0 ? '+' : ''}${delta} -> ${nextVal}).`,
      'resource'
    );
  }
  return { ok: true };
}

export function spendSong(state, dieIndex) {
  if (state.phase !== 'mark') return { ok: false, error: 'Songs can only be used while marking dice' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };
  if (getResourceAvailable(state.hero.tracks.song) <= 0) {
    return { ok: false, error: 'No Songs available' };
  }
  const d = state.dice[dieIndex];
  if (!d || d.kind !== 'good' || !d.used) {
    return { ok: false, error: 'Pick a USED Good Die to roll again with a Song' };
  }
  clearUndo(state);
  spendOneResource(state.hero.tracks.song);
  const newVal = rollD6(state);
  d.value = newVal;
  d.used = false;
  d.discarded = false;
  d.fromSong = true;
  pushLog(state, `Spent 1 Song to roll a used Good Die -> ${newVal}!`, 'resource');
  checkBearTrapDoubles(state, 'Song Good Die doubles');
  return { ok: true };
}

export function activateFinalCountdown(state) {
  if (state.phase !== 'mark') {
    return { ok: false, error: 'Use Final Countdown during your turn' };
  }
  const fc = state.traps.final_countdown;
  if (!fc || !fc.built || fc.usesLeft <= 0) {
    return { ok: false, error: 'Final Countdown is not available' };
  }
  if (state.finalCountdownQueued) {
    return { ok: false, error: 'Extra turn is already queued' };
  }
  saveUndoSnapshot(state);
  fc.usesLeft--;
  state.finalCountdownQueued = true;
  pushLog(
    state,
    'Final Countdown armed! You will take an extra turn with no Evil effects and no Time cost.',
    'trap'
  );
  return { ok: true };
}

// --- Core Marking & Trigger Resolution ---
function grantStoryReward(state, storyId, sourceLabel) {
  const st = state.stories[storyId];
  const stDef = STORIES[storyId];
  if (!st || st.rewardEarned) return;
  st.rewardEarned = true;
  pushLog(state, `${sourceLabel}: earned "${stDef.rewardName}" (+5 pts)!`, 'story');

  if (stDef.rewardType === 'trap_circles') {
    if (getAllUncircledTrapSlots(state).length > 0) {
      state.pending.push({
        type: 'free_trap_circle',
        remaining: stDef.rewardCount,
        source: stDef.rewardName,
      });
    }
  } else if (stDef.rewardType === 'free_dice') {
    for (const val of stDef.rewardDice) {
      state.pending.push({
        type: 'free_die',
        value: val,
        source: stDef.rewardName,
      });
    }
  } else if (stDef.rewardType === 'gain_song') {
    for (let i = 0; i < stDef.rewardCount; i++) {
      if (!unlockNextGroup(state.hero.tracks.song)) {
        state.hero.tracks.song.bonus++;
      }
      state.stats.songsCollected++;
    }
    pushLog(state, `Gained ${stDef.rewardCount} Song!`, 'good');
  }
}

function collectIcon(state, cell) {
  if (cell.collected) return;
  if (cell.type === 'upgrade') {
    if (cell.resource === 'song' && isStoryActive(state, 'grounded')) {
      // You're Grounded! prevents collecting Songs
      return;
    }
    cell.collected = true;
    const track = state.hero.tracks[cell.resource];
    const unlocked = unlockNextGroup(track);
    if (cell.resource === 'song') {
      if (unlocked) state.stats.songsCollected++;
      pushLog(
        state,
        unlocked ? 'Collected a Song upgrade (+3 pts)!' : 'Collected Song icon (track full).',
        'good'
      );
    } else {
      if (unlocked) state.stats.upgradeGroupsUnlocked++;
      pushLog(
        state,
        unlocked
          ? `Collected ${cell.resource} upgrade (+2 pts)!`
          : `Collected ${cell.resource} icon (track full).`,
        'good'
      );
    }

    // Check Story clear triggers
    if (cell.resource === 'stamina' && isStoryActive(state, 'grounded')) {
      state.stories.grounded.cleared = true;
      grantStoryReward(state, 'grounded', "Cleared You're Grounded!");
      // Re-check any Song icons in current location that already had matching pairs
      recheckSongsInCurrentLocation(state);
    }
    if (cell.resource === 'focus' && isStoryActive(state, 'once_bitten')) {
      state.stories.once_bitten.progress++;
      const target = STORIES.once_bitten.clearTarget || 2;
      if (state.stories.once_bitten.progress >= target) {
        state.stories.once_bitten.cleared = true;
        grantStoryReward(state, 'once_bitten', 'Cleared Once Bitten!');
      } else {
        pushLog(
          state,
          `Once Bitten progress: ${state.stories.once_bitten.progress}/${target} Focus collected.`,
          'story'
        );
      }
    }
  } else if (cell.type === 'plot') {
    cell.collected = true;
    state.plotIconsCollected++;
    const wp = getWolfmanProgress(state);
    pushLog(
      state,
      `Collected Plot Icon! Silver Shavings now needs ${wp.requiredUnique} unique numbers.`,
      'good'
    );
    checkBossVictory(state);
  }
}

function hasMatchingAdjacentPair(loc, r, c) {
  const counts = {};
  for (const nb of getNeighbors(loc, r, c)) {
    if (nb.type === 'empty' && nb.value !== null) {
      counts[nb.value] = (counts[nb.value] || 0) + 1;
      if (counts[nb.value] >= 2) return true;
    }
  }
  return false;
}

function recheckSongsInCurrentLocation(state) {
  const loc = getCurrentLocation(state);
  if (!loc) return;
  for (let r = 0; r < loc.rows; r++) {
    for (let c = 0; c < loc.cols; c++) {
      const cell = loc.cells[r][c];
      if (cell && cell.type === 'upgrade' && cell.resource === 'song' && !cell.collected) {
        if (hasMatchingAdjacentPair(loc, r, c)) {
          collectIcon(state, cell);
        }
      }
    }
  }
}

function checkBossVictory(state) {
  if (state.boss.defeated) return true;
  const wp = getWolfmanProgress(state);
  const loc = getCurrentLocation(state);
  const finishVictory = (method, reason, msg) => {
    // Normal turn in Final Showdown consumes its 1 Time icon; Final Countdown extra turn & showdown_setup do not.
    if (loc && loc.isShowdown && state.phase === 'mark' && !state.extraTurn) {
      loc.timeLeft = Math.max(0, loc.timeLeft - 1);
    }
    state.boss.defeated = true;
    state.boss.defeatMethod = method;
    state.phase = 'game_over';
    state.outcome = 'victory';
    state.endReason = reason;
    clearUndo(state);
    pushLog(state, msg, 'victory');
  };
  if (state.boss.damage >= state.boss.life) {
    finishVictory(
      'health',
      'boss_health',
      `${state.boss.name} defeated by damage! YOU SAVED THE NEIGHBORHOOD!`
    );
    return true;
  }
  if (state.boss.silverShavingsBase && wp.uniqueNumbers.length >= wp.requiredUnique) {
    finishVictory(
      'silver_shavings',
      'silver_shavings',
      `Silver Shavings (${wp.uniqueNumbers.join(', ')}) defeated ${state.boss.name}! YOU SAVED THE NEIGHBORHOOD!`
    );
    return true;
  }
  return false;
}

function applySpaceMark(state, r, c, value, markedBy) {
  const loc = getCurrentLocation(state);
  const cell = loc.cells[r][c];
  cell.value = value;
  cell.markedBy = markedBy;

  // 1. Check adjacent Upgrades & Plot Icons
  for (const nb of getNeighbors(loc, r, c)) {
    if ((nb.type === 'upgrade' || nb.type === 'plot') && !nb.collected) {
      if (hasMatchingAdjacentPair(loc, nb.r, nb.c)) {
        collectIcon(state, nb);
        if (state.phase === 'game_over') return;
      }
    }
  }

  // 2. Check adjacent Minion Enemies
  for (const nb of getNeighbors(loc, r, c)) {
    if (nb.type === 'enemy') {
      const e = loc.enemies[nb.enemyIdx];
      if (!e.defeated) {
        const eDef = ENEMIES[e.typeId];
        if (value >= eDef.def) {
          e.damage++;
          pushLog(state, `Hit ${eDef.name} (${e.damage}/${e.life}).`, 'combat');
          if (e.damage >= e.life) {
            e.defeated = true;
            state.stats.enemiesDefeated++;
            pushLog(state, `Defeated ${eDef.name}! (+5 pts)`, 'good');
            state.pending.push({
              type: 'reward_choice',
              values: [...eDef.rewardChoice],
              source: eDef.name,
            });
            if (isStoryActive(state, 'clean_your_room')) {
              state.stories.clean_your_room.cleared = true;
              grantStoryReward(state, 'clean_your_room', 'Cleared Clean Your Room!');
            }
          }
        }
      }
    }
  }

  // 3. Check Boss adjacency (damage + Silver Shavings)
  if (loc.isShowdown && !state.boss.defeated && isAdjacentToBoss(loc, r, c)) {
    if (value >= state.boss.def) {
      state.boss.damage++;
      pushLog(
        state,
        `Struck ${state.boss.name} for 1 damage (${state.boss.damage}/${state.boss.life})!`,
        'combat'
      );
    }
    if (checkBossVictory(state)) return;
  }

  // 4. Check Ally Rescue (sequential path from Door to Ally)
  if (!loc.isShowdown && !loc.allyRescued && loc.allyId) {
    const seq = getSequentialPathInfo(loc);
    if (seq.allyRescued) {
      loc.allyRescued = true;
      state.allyRescuedThisTurn = loc.allyId;
      state.allies[loc.allyId] = {
        rescued: true,
        active: false, // Activates on the FOLLOWING turn (Rules p.3)
        crossedOut: false,
      };
      pushLog(
        state,
        `Rescued ${ALLIES[loc.allyId].name}! Finish marking your dice — their ability activates next turn.`,
        'ally'
      );
    }
  }
}

function applyTrapCircle(state, trapId, slotIndex) {
  const trap = state.traps[trapId];
  trap.circled[slotIndex] = true;
  if (trap.circled.every(Boolean)) {
    trap.built = true;
    state.stats.trapsBuilt++;
    pushLog(state, `Trap built: ${trap.name}! Usable immediately.`, 'trap');
    // Hero ability: The Weird Guy — Connect the Dots
    if (state.hero.abilityId === 'connect_the_dots') {
      state.pending.push({ type: 'free_die', value: 2, source: 'Connect the Dots' });
      state.pending.push({ type: 'free_die', value: 3, source: 'Connect the Dots' });
      pushLog(state, 'Connect the Dots: gained a free 2 and 3!', 'good');
    }
  }
}

// --- Public Marking Actions ---
export function markDieInLocation(state, dieIndex, r, c, { useCrossbow = false } = {}) {
  if (state.phase !== 'mark') return { ok: false, error: 'Not in marking phase' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };

  const selectable = getSelectableRolledDice(state);
  if (!selectable.includes(dieIndex)) {
    return {
      ok: false,
      error: isStoryActive(state, 'clean_your_room')
        ? 'Clean Your Room!: you must mark your lowest remaining rolled die first'
        : 'Die cannot be selected',
    };
  }
  const die = state.dice[dieIndex];

  if (useCrossbow) {
    const cb = state.traps.crossbow;
    if (!cb || !cb.built || cb.usesLeft <= 0) {
      return { ok: false, error: 'Crossbow is not available' };
    }
  }

  const legal = getLegalSpaces(state, { useCrossbow });
  if (!legal.some((p) => p.r === r && p.c === c)) {
    return {
      ok: false,
      error: useCrossbow
        ? 'Crossbow must be marked adjacent to an undefeated enemy'
        : 'Space is not legally adjacent to the Door or a marked space',
    };
  }

  saveUndoSnapshot(state);
  let val = die.value;
  if (useCrossbow) {
    state.traps.crossbow.usesLeft--;
    val = Math.min(6, val + 2);
    pushLog(state, `Crossbow boosted ${die.value} -> ${val} adjacent to an enemy!`, 'trap');
  }
  die.used = true;
  applySpaceMark(state, r, c, val, die.kind);
  return { ok: true };
}

export function markDieOnTrap(state, dieIndex, trapId, slotIndex) {
  if (state.phase !== 'mark') return { ok: false, error: 'Not in marking phase' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };

  const selectable = getSelectableRolledDice(state);
  if (!selectable.includes(dieIndex)) {
    return {
      ok: false,
      error: isStoryActive(state, 'clean_your_room')
        ? 'Clean Your Room!: you must use your lowest remaining rolled die first'
        : 'Die cannot be selected',
    };
  }
  const die = state.dice[dieIndex];
  if (die.kind !== 'good') {
    return { ok: false, error: 'Evil Dice cannot be used to build Traps' };
  }
  const trap = state.traps[trapId];
  if (!trap || trap.built || trap.circled[slotIndex] || trap.cost[slotIndex] !== die.value) {
    return { ok: false, error: 'Invalid Trap slot for this die' };
  }

  saveUndoSnapshot(state);
  die.used = true;
  pushLog(state, `Circled ${die.value} on ${trap.name}.`, 'trap');
  applyTrapCircle(state, trapId, slotIndex);
  return { ok: true };
}

export function discardDie(state, dieIndex) {
  if (state.phase !== 'mark') return { ok: false, error: 'Not in marking phase' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };
  const selectable = getSelectableRolledDice(state);
  if (!selectable.includes(dieIndex)) {
    return { ok: false, error: 'Die cannot be selected' };
  }
  const die = state.dice[dieIndex];
  if (canDieBePlaced(state, die)) {
    return { ok: false, error: 'Die has a legal placement and cannot be discarded' };
  }
  saveUndoSnapshot(state);
  die.discarded = true;
  pushLog(state, `Discarded unplaceable ${die.kind} die (${die.value}) without penalty.`, 'info');
  return { ok: true };
}

// --- Pending Reward Resolution ---
export function acceptBearTrap(state) {
  const top = state.pending[0];
  if (!top || top.type !== 'bear_trap_offer') {
    return { ok: false, error: 'No Bear Trap offer active' };
  }
  const bt = state.traps.bear_trap;
  if (!bt || !bt.built || bt.usesLeft <= 0) {
    return { ok: false, error: 'Bear Trap has no uses left' };
  }
  saveUndoSnapshot(state);
  bt.usesLeft--;
  state.pending[0] = { type: 'free_die', value: top.value, source: 'Bear Trap' };
  pushLog(state, 'Bear Trap sprung! Mark a free 5 immediately.', 'trap');
  return { ok: true };
}

export function resolvePendingChoice(state, chosenValue) {
  const top = state.pending[0];
  if (!top || top.type !== 'reward_choice') {
    return { ok: false, error: 'No reward choice pending' };
  }
  if (chosenValue === null) {
    return skipPending(state);
  }
  if (!top.values.includes(chosenValue)) {
    return { ok: false, error: 'Invalid reward value' };
  }
  saveUndoSnapshot(state);
  state.pending[0] = { type: 'free_die', value: chosenValue, source: `${top.source} reward` };
  return { ok: true };
}

export function markPendingDieInLocation(state, r, c, { useCrossbow = false } = {}) {
  const top = state.pending[0];
  if (!top || top.type !== 'free_die') {
    return { ok: false, error: 'No free reward die pending' };
  }
  if (useCrossbow) {
    const cb = state.traps.crossbow;
    if (!cb || !cb.built || cb.usesLeft <= 0) {
      return { ok: false, error: 'Crossbow is not available' };
    }
  }
  const legal = getLegalSpaces(state, { useCrossbow });
  if (!legal.some((p) => p.r === r && p.c === c)) {
    return { ok: false, error: 'Space is not legally markable' };
  }

  saveUndoSnapshot(state);
  let val = top.value;
  if (useCrossbow) {
    state.traps.crossbow.usesLeft--;
    val = Math.min(6, val + 2);
    pushLog(state, `Crossbow boosted ${top.source} ${top.value} -> ${val}!`, 'trap');
  }
  state.pending.shift();
  applySpaceMark(state, r, c, val, 'reward');

  if (state.phase === 'showdown_setup' && state.pending.length === 0) {
    state.phase = 'roll';
  }
  return { ok: true };
}

export function markPendingDieOnTrap(state, trapId, slotIndex) {
  const top = state.pending[0];
  if (!top || top.type !== 'free_die') {
    return { ok: false, error: 'No free reward die pending' };
  }
  const trap = state.traps[trapId];
  if (!trap || trap.built || trap.circled[slotIndex] || trap.cost[slotIndex] !== top.value) {
    return { ok: false, error: 'Invalid Trap slot for this reward die' };
  }
  saveUndoSnapshot(state);
  state.pending.shift();
  pushLog(state, `Used ${top.source} (${top.value}) on ${trap.name}.`, 'trap');
  applyTrapCircle(state, trapId, slotIndex);

  if (state.phase === 'showdown_setup' && state.pending.length === 0) {
    state.phase = 'roll';
  }
  return { ok: true };
}

export function useFreeTrapCircle(state, trapId, slotIndex) {
  const top = state.pending[0];
  if (!top || top.type !== 'free_trap_circle') {
    return { ok: false, error: 'No free Trap circle pending' };
  }
  const trap = state.traps[trapId];
  if (!trap || trap.built || trap.circled[slotIndex]) {
    return { ok: false, error: 'Trap slot already circled or built' };
  }
  saveUndoSnapshot(state);
  const val = trap.cost[slotIndex];
  top.remaining--;
  if (top.remaining <= 0) {
    state.pending.shift();
  }
  pushLog(state, `${top.source}: circled ${val} on ${trap.name}.`, 'trap');
  applyTrapCircle(state, trapId, slotIndex);

  // If no more uncircled trap slots exist at all, clear remaining
  if (state.pending[0] && state.pending[0].type === 'free_trap_circle') {
    if (getAllUncircledTrapSlots(state).length === 0) {
      state.pending.shift();
    }
  }
  if (state.phase === 'showdown_setup' && state.pending.length === 0) {
    state.phase = 'roll';
  }
  return { ok: true };
}

export function skipPending(state) {
  const top = state.pending[0];
  if (!top) return { ok: false, error: 'Nothing pending' };
  if (top.type === 'once_bitten_sacrifice') {
    return { ok: false, error: 'Once Bitten requires crossing out a rescued Ally' };
  }
  saveUndoSnapshot(state);
  state.pending.shift();
  if (top.type === 'bear_trap_offer') {
    pushLog(state, 'Saved Bear Trap for later.', 'info');
  } else {
    pushLog(state, `Skipped ${top.source || top.type}.`, 'info');
  }
  if (state.phase === 'showdown_setup' && state.pending.length === 0) {
    state.phase = 'roll';
  }
  return { ok: true };
}

// --- Step 4: Advance Time ---
export function canAdvanceTime(state) {
  if (state.phase !== 'mark') return false;
  if (state.pending.length > 0) return false;
  return state.dice.every((d) => d.used || d.discarded);
}

export function advanceTime(state) {
  if (!canAdvanceTime(state)) {
    return { ok: false, error: 'Finish marking all dice and resolving rewards first' };
  }
  clearUndo(state);
  const loc = getCurrentLocation(state);

  // Activate Ally rescued this turn for subsequent turns (Rules p.3)
  if (state.allyRescuedThisTurn) {
    const a = state.allies[state.allyRescuedThisTurn];
    if (a && !a.crossedOut) a.active = true;
    state.allyRescuedThisTurn = null;
  }

  // Cross out 1 Time unless this was a Final Countdown extra turn
  if (!state.extraTurn) {
    loc.timeLeft = Math.max(0, loc.timeLeft - 1);
  }
  state.extraTurn = false;

  // Check starting location end (Ally rescued ends location immediately; unused Time kept for 3 pts each!)
  if (!loc.isShowdown && loc.allyRescued) {
    loc.completed = true;
    state.locationsCompleted++;
    state.finalCountdownQueued = false;
    pushLog(
      state,
      `Completed ${loc.name} with ${loc.timeLeft} unused Time (+${loc.timeLeft * 3} pts)!`,
      'location'
    );
    transitionAfterStartingLocation(state);
    return { ok: true };
  }

  // If Final Countdown was armed, grant the Extra Turn right now!
  if (state.finalCountdownQueued) {
    state.finalCountdownQueued = false;
    state.extraTurn = true;
    state.phase = 'roll';
    pushLog(state, 'Final Countdown! Roll for your Extra Turn (no Evil effects, no Time cost).', 'trap');
    return { ok: true };
  }

  // Out of Time?
  if (loc.timeLeft <= 0) {
    if (loc.isShowdown) {
      state.phase = 'game_over';
      state.outcome = 'defeat';
      state.endReason = 'time';
      pushLog(state, `Ran out of Time in ${loc.name}! ${state.boss.name} escaped into the night.`, 'danger');
      return { ok: true };
    } else {
      loc.completed = true;
      state.locationsCompleted++;
      pushLog(state, `Time ran out at ${loc.name}. Moving on!`, 'location');
      transitionAfterStartingLocation(state);
      return { ok: true };
    }
  }

  // Continue in same Location
  state.phase = 'roll';
  return { ok: true };
}

function transitionAfterStartingLocation(state) {
  state.currentLocationId = null;
  if (state.locationsCompleted >= state.locationOrder.length) {
    enterFinalShowdown(state);
  } else {
    // Story roll before Locations 2 and 3 (Rules p.2, p.4)
    state.phase = 'roll_story';
  }
}

// --- Final Scoring (Rules p.5) ---
export function calculateScore(state) {
  const alliesRescued = Object.values(state.allies).filter((a) => a.rescued).length;
  const enemiesDefeated = state.stats.enemiesDefeated;
  const storyRewards = Object.values(state.stories).filter((s) => s.rewardEarned).length;
  const songsCollected = state.stats.songsCollected;
  const bossDefeated = state.boss.defeated ? 1 : 0;
  const upgradeGroups = state.stats.upgradeGroupsUnlocked;

  let unusedTime = 0;
  for (const id of state.locationOrder) {
    unusedTime += state.locations[id].timeLeft;
  }
  unusedTime += state.locations[state.showdownId].timeLeft;

  const items = [
    { label: 'Allies rescued', count: alliesRescued, each: 10, pts: alliesRescued * 10 },
    { label: 'Enemies defeated', count: enemiesDefeated, each: 5, pts: enemiesDefeated * 5 },
    { label: 'Story rewards earned', count: storyRewards, each: 5, pts: storyRewards * 5 },
    { label: 'Songs collected', count: songsCollected, each: 3, pts: songsCollected * 3 },
    { label: 'Boss defeated', count: bossDefeated, each: 20, pts: bossDefeated * 20 },
    { label: 'Health / Stamina / Focus groups unlocked', count: upgradeGroups, each: 2, pts: upgradeGroups * 2 },
    { label: 'Unused Time icons', count: unusedTime, each: 3, pts: unusedTime * 3 },
  ];

  const total = state.outcome === 'victory' ? items.reduce((s, it) => s + it.pts, 0) : 0;
  return { total, items, victory: state.outcome === 'victory' };
}
