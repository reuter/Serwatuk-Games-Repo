// Headless rules engine for The 80s vs Evil.
// Pure JSON state with deterministic PRNG and snapshot-based mid-turn undo.

import {
  ENEMIES,
  ALLIES,
  HEROES,
  TRAPS,
  TRAP_SETS,
  STORIES,
  STORY_SETS,
  BOSSES,
  LOCATIONS,
  SHOWDOWNS,
  LOCATION_SETS,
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
  if (typeof s.plotIconsSpent !== 'number') s.plotIconsSpent = 0;
  if (typeof s.bonusTime !== 'number') s.bonusTime = 0;
  if (typeof s.freeFocusCharges !== 'number') s.freeFocusCharges = 0;
  if (typeof s.monsterKidUsedThisTurn !== 'boolean') s.monsterKidUsedThisTurn = false;
  if (typeof s.feedbackUsedThisTurn !== 'boolean') s.feedbackUsedThisTurn = false;
  if (typeof s.copUsedThisTurn !== 'boolean') s.copUsedThisTurn = false;
  if (!Array.isArray(s.strobeIgnoredEvilIds)) s.strobeIgnoredEvilIds = [];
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
      } else if (ch === '#') {
        row.push({ r, c, type: 'blocked' });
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
    arcadeKidTriggered: false,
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

export function getAvailablePlotIcons(state) {
  return Math.max(0, (state.plotIconsCollected || 0) - (state.plotIconsSpent || 0));
}

// --- Game Creation ---
export function createGame(options = {}) {
  const adv = ADVENTURES[options.adventureId || 'weird_guy_wolfman'] || ADVENTURES.weird_guy_wolfman;
  const heroDef = HEROES[options.heroId || adv.heroId];
  const bossDef = BOSSES[options.bossId || adv.bossId];
  const locSet = options.locationSetId ? LOCATION_SETS[options.locationSetId] : null;
  const trapSet = options.trapSetId ? TRAP_SETS[options.trapSetId] : null;
  const showdownDef =
    SHOWDOWNS[
      options.showdownId ||
        (locSet ? locSet.showdownId : null) ||
        (options.customMix ? bossDef.showdownId : adv.showdownId) ||
        bossDef.showdownId
    ];
  const locationIds = options.locationIds || (locSet ? locSet.locationIds : adv.locationIds);
  const trapIds = options.trapIds || (trapSet ? trapSet.trapIds : adv.trapIds);
  const storyIds =
    options.storyIds ||
    (locSet && STORY_SETS[locSet.storySetId] ? STORY_SETS[locSet.storySetId].storyIds : adv.storyIds);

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
      permanent: !!t.permanent,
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
    adventureId: options.customMix ? 'custom' : adv.id,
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
      abduct: !!bossDef.abduct,
      feedback: !!bossDef.feedback,
      dominate: !!bossDef.dominate,
      reconfigure: !!bossDef.reconfigure,
      weakspot: !!bossDef.weakspot,
      silverShavingsBase: bossDef.silverShavingsBase || null,
      damage: 0,
      defeated: false,
      defeatMethod: null,
    },
    locations,
    traps,
    stories,
    allies: {},
    currentLocationId: null,
    locationsCompleted: 0,
    phase: 'choose_location',
    turnNumber: 0,
    extraTurn: false,
    finalCountdownQueued: false,
    allyRescuedThisTurn: null,
    monsterKidUsedThisTurn: false,
    feedbackUsedThisTurn: false,
    copUsedThisTurn: false,
    bmxKidUsedThisTurn: false,
    clerkUsedThisTurn: false,
    grandmaUsedThisTurn: false,
    cheerleaderUsedThisTurn: false,
    mechaReconfigureUsedThisTurn: false,
    evenMarkedThisTurn: 0,
    freeFocusCharges: 0,
    strobeIgnoredEvilIds: [],
    jingleBellsTargetId: null,
    bonusTime: 0,
    lastStoryRoll: null,
    dice: [],
    pendingDamage: null,
    pending: [],
    plotIconsCollected: 0,
    plotIconsSpent: 0,
    stats: {
      enemiesDefeated: 0,
      songsCollected: 0,
      upgradeGroupsUnlocked: 0,
      turnsPlayed: 0,
      trapsBuilt: 0,
      damageTaken: 0,
    },
    outcome: null,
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

export function areTrapsBlocked(state) {
  const loc = getCurrentLocation(state);
  return !!(loc && loc.isShowdown && isStoryActive(state, 'hack_alien_ship'));
}

export function getEffectiveEnemyDef(state, enemyTypeId) {
  const eDef = ENEMIES[enemyTypeId];
  if (!eDef) return 6;
  let def = eDef.def;
  if (isStoryActive(state, 'bully_brigade') && def < 6) {
    def = Math.min(6, def + 1);
  }
  if (state.jingleBellsTargetId === enemyTypeId) {
    def = Math.max(1, def - 1);
  }
  return def;
}

export function getEffectiveBossDef(state) {
  let def = state.boss.def;
  if (state.boss.weakspot) {
    def = Math.max(1, def - (state.plotIconsCollected || 0));
  }
  if (isStoryActive(state, 'bully_brigade') && def < 6) {
    def = Math.min(6, def + 1);
  }
  if (state.jingleBellsTargetId === state.bossId) {
    def = Math.max(1, def - 1);
  }
  return def;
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

function isCanSwingReachable(loc, r, c) {
  // Reachable by skipping 1 orthogonally adjacent grid space from Door or a marked space
  for (const [dr, dc] of DIRS) {
    const mid = getCell(loc, r + dr, c + dc);
    const anchor = getCell(loc, r + 2 * dr, c + 2 * dc);
    if (
      mid &&
      anchor &&
      (anchor.type === 'door' || (anchor.type === 'empty' && anchor.value !== null))
    ) {
      return true;
    }
  }
  return false;
}

export function getLegalSpaces(
  state,
  {
    useCrossbow = false,
    useSilverBullet = false,
    useCop = false,
    useCanSwing = false,
    useBmxKid = false,
    adjacentTo = null,
  } = {}
) {
  const loc = getCurrentLocation(state);
  if (!loc) return [];
  const res = [];
  const needEnemyAdj = useCrossbow || useSilverBullet || useCop || useCanSwing;
  for (let r = 0; r < loc.rows; r++) {
    for (let c = 0; c < loc.cols; c++) {
      const cell = loc.cells[r][c];
      if (!cell || cell.type !== 'empty' || cell.value !== null) continue;
      if (adjacentTo) {
        if (Math.abs(r - adjacentTo.r) + Math.abs(c - adjacentTo.c) !== 1) continue;
        res.push({ r, c });
        continue;
      }
      const nbs = getNeighbors(loc, r, c);
      const normalConnected = nbs.some(
        (n) => n.type === 'door' || (n.type === 'empty' && n.value !== null)
      );
      if (useCanSwing || useBmxKid) {
        if (!isCanSwingReachable(loc, r, c)) continue;
      } else {
        if (!normalConnected) continue;
      }
      if (needEnemyAdj && !isAdjacentToUndefeatedEnemy(state, loc, r, c)) continue;
      if (useSilverBullet) {
        const hasEmptyNb = nbs.some((n) => n.type === 'empty' && n.value === null);
        if (!hasEmptyNb) continue;
      }
      res.push({ r, c });
    }
  }
  return res;
}

export function getLegalTrapSlots(state, value) {
  if (isStoryActive(state, 'homework_first')) return [];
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

export function hasSequentialUniqueRun(loc, target = 3) {
  if (!loc) return false;
  const visited = new Set();
  for (let r = 0; r < loc.rows; r++) {
    for (let c = 0; c < loc.cols; c++) {
      const cell = loc.cells[r][c];
      if (!cell || cell.type !== 'empty' || cell.value === null) continue;
      const startKey = `${r},${c}`;
      if (visited.has(startKey)) continue;
      const compVals = new Set();
      const q = [cell];
      visited.add(startKey);
      while (q.length) {
        const cur = q.shift();
        compVals.add(cur.value);
        if (compVals.size >= target) return true;
        for (const nb of getNeighbors(loc, cur.r, cur.c)) {
          if (nb.type === 'empty' && nb.value !== null && Math.abs(nb.value - cur.value) <= 1) {
            const k = `${nb.r},${nb.c}`;
            if (!visited.has(k)) {
              visited.add(k);
              q.push(nb);
            }
          }
        }
      }
    }
  }
  return false;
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
    availablePlotIcons: getAvailablePlotIcons(state),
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

  if (isStoryActive(state, 'smoldering_crash') && state.stories.smoldering_crash.pendingCrossOut) {
    state.stories.smoldering_crash.pendingCrossOut = false;
    state.stories.smoldering_crash.targetLocationId = locationId;
    let emptyCount = 0;
    for (let r = 0; r < loc.rows; r++) {
      for (let c = 0; c < loc.cols; c++) {
        const cell = loc.cells[r][c];
        if (cell && cell.type === 'empty' && cell.value === null) emptyCount++;
      }
    }
    const count = Math.min(4, emptyCount);
    if (count > 0) {
      state.pending.unshift({
        type: 'smoldering_cross_out',
        remaining: count,
        source: 'Smoldering Crash',
      });
      pushLog(state, `Smoldering Crash! Cross out ${count} empty spaces in ${loc.name}.`, 'story');
    }
  }
  return { ok: true };
}

export function useSmolderingCrossOut(state, r, c) {
  const top = state.pending[0];
  if (!top || top.type !== 'smoldering_cross_out') {
    return { ok: false, error: 'No Smoldering Crash cross-out pending' };
  }
  const loc = getCurrentLocation(state);
  const cell = getCell(loc, r, c);
  if (!cell || cell.type !== 'empty' || cell.value !== null) {
    return { ok: false, error: 'Choose an empty unmarked space to cross out' };
  }
  saveUndoSnapshot(state);
  cell.type = 'blocked';
  cell.crossedOut = true;
  top.remaining--;
  pushLog(
    state,
    `Smoldering Crash: crossed out (${r + 1},${c + 1}) (${top.remaining} left).`,
    'story'
  );
  if (top.remaining <= 0) {
    state.pending.shift();
  }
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
  if (chosen === 'smoldering_crash') {
    state.stories[chosen].pendingCrossOut = true;
  }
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

  // Home Before Dark penalty: cross out 1 Time in the Final Showdown if still active
  if (isStoryActive(state, 'home_before_dark')) {
    loc.timeLeft = Math.max(1, loc.timeLeft - 1);
    state.stories.home_before_dark.cleared = true;
    pushLog(state, `Home Before Dark: crossed out 1 Time in ${loc.name} (${loc.timeLeft} left).`, 'danger');
  }

  pushLog(state, `Entered Final Showdown: ${loc.name} (${loc.timeLeft} Time)!`, 'boss');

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
  if (state.stories.once_bitten) state.stories.once_bitten.cleared = true;
  state.pending.shift();
  pushLog(
    state,
    `Once Bitten! ${ALLIES[allyId].name}'s ability is lost (still counts for 10 pts).`,
    'danger'
  );
  maybeQueueReporter(state);
  return { ok: true };
}

export function resolveAbduct(state, allyId) {
  const top = state.pending[0];
  if (!top || top.type !== 'abduct_ally') {
    return { ok: false, error: 'Abduct sacrifice not pending' };
  }
  if (!top.allyIds.includes(allyId)) {
    return { ok: false, error: 'Invalid ally selection' };
  }
  saveUndoSnapshot(state);
  state.allies[allyId].crossedOut = true;
  state.allies[allyId].active = false;
  state.pending.shift();
  pushLog(
    state,
    `Abducted! ${ALLIES[allyId].name} was beamed up (ability lost, 10 pts kept).`,
    'danger'
  );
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
  if (areTrapsBlocked(state)) return;
  const bt = state.traps.bear_trap;
  if (!bt || !bt.built || bt.usesLeft <= 0) return;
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

function maybeQueueStartOfMarkStories(state) {
  if (isStoryActive(state, 'ask_crush_out')) {
    if (!state.pending.some((p) => p.type === 'ask_crush_out_reduce')) {
      const unusedGood = state.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded);
      if (unusedGood.length > 0) {
        state.pending.unshift({ type: 'ask_crush_out_reduce' });
      }
    }
  }
  if (isStoryActive(state, 'imagining_things')) {
    if (!state.pending.some((p) => p.type === 'imagining_things_discard')) {
      const lowGood = state.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded && d.value <= 3);
      if (lowGood.length > 0) {
        state.pending.unshift({ type: 'imagining_things_discard' });
      }
    }
  }
}

function evaluateEvilEffects(state) {
  const loc = getCurrentLocation(state);
  const ignored = new Set(state.strobeIgnoredEvilIds || []);
  const activeEvilDice = state.dice.filter((d) => d.kind === 'evil' && !ignored.has(d.id));
  const evilVals = activeEvilDice.map((d) => d.value);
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
      const dmg = Math.floor(activations * eDef.dmg);
      if (dmg > 0) {
        totalDmg += dmg;
        sources.push({
          label: activations > 1 ? `${activations}x ${eDef.name}` : eDef.name,
          amount: dmg,
          isEnemy: true,
        });
      }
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
        isEnemy: true,
      });
    }
  }

  // Bad Luck (two non-ignored Evil Dice showing same number) + Alien Invader Abduct
  const isDoubles = evilVals.length >= 2 && evilVals[0] === evilVals[1];
  let triggersAbduct = false;
  if (isDoubles) {
    totalDmg += 1;
    sources.push({ label: `Bad Luck (Evil ${evilVals[0]}-${evilVals[1]})`, amount: 1, isEnemy: false });
    if (loc.isShowdown && !state.boss.defeated && state.boss.abduct) {
      const rescuedIds = Object.keys(state.allies).filter(
        (id) => state.allies[id].rescued && !state.allies[id].crossedOut
      );
      if (rescuedIds.length > 0) {
        triggersAbduct = true;
      }
    }
  }

  return { totalDmg, sources, triggersAbduct };
}

function maybeTriggerLilSister(state, hadEnemySource) {
  if (!hadEnemySource) return;
  if (state.hero.abilityId !== 'never_believe_me') return;
  const loc = getCurrentLocation(state);
  if (!loc || loc.lilSisterTriggered) return;
  if (getResourceAvailable(state.hero.tracks.health) <= 0) return;
  loc.lilSisterTriggered = true;
  state.hero.tracks.focus.bonus = (state.hero.tracks.focus.bonus || 0) + 1;
  pushLog(
    state,
    "You Guys Never Believe Me! First enemy damage here — gained 1 Focus.",
    'good'
  );
}

export function rollDice(state) {
  if (state.phase !== 'roll') {
    return { ok: false, error: 'Cannot roll dice in current phase' };
  }
  if (state.pending.length > 0) {
    return { ok: false, error: 'Resolve pending location effect before rolling dice' };
  }
  const loc = getCurrentLocation(state);
  if (!loc) return { ok: false, error: 'No active location' };

  clearUndo(state);
  state.turnNumber++;
  state.stats.turnsPlayed++;
  state.allyRescuedThisTurn = null;
  state.monsterKidUsedThisTurn = false;
  state.feedbackUsedThisTurn = false;
  state.copUsedThisTurn = false;
  state.bmxKidUsedThisTurn = false;
  state.clerkUsedThisTurn = false;
  state.grandmaUsedThisTurn = false;
  state.cheerleaderUsedThisTurn = false;
  state.mechaReconfigureUsedThisTurn = false;
  state.evenMarkedThisTurn = 0;
  state.freeFocusCharges = 0;
  state.strobeIgnoredEvilIds = [];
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

  checkBearTrapDoubles(state, 'Good Dice doubles');

  if (state.extraTurn) {
    pushLog(state, 'Final Countdown: Evil effects skipped this turn!', 'trap');
    state.phase = 'mark';
    maybeQueueStartOfMarkStories(state);
    return { ok: true };
  }

  const ev = evaluateEvilEffects(state);

  if (ev.totalDmg > 0 || ev.triggersAbduct) {
    state.pendingDamage = {
      total: ev.totalDmg,
      remaining: ev.totalDmg,
      mitigatedCount: 0,
      sources: ev.sources,
      mitigated: [],
      triggersAbduct: ev.triggersAbduct,
    };
    state.phase = 'resolve_damage';
    pushLog(
      state,
      `Evil strikes for ${ev.totalDmg} dmg (${ev.sources.map((s) => `${s.label}: ${s.amount}`).join(', ')})${ev.triggersAbduct ? ' + ABDUCT!' : ''}.`,
      'danger'
    );
  } else {
    state.phase = 'mark';
    maybeQueueStartOfMarkStories(state);
  }

  return { ok: true };
}

export function useSmokeBomb(state) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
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
  state.pendingDamage.mitigatedCount = (state.pendingDamage.mitigatedCount || 0) + 1;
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
  state.pendingDamage.mitigatedCount = (state.pendingDamage.mitigatedCount || 0) + 1;
  state.pendingDamage.mitigated.push('Popular Girl: Song (-1)');
  pushLog(state, 'The Popular Girl: spent 1 Song as Health to absorb 1 damage.', 'ally');
  maybeQueueFeedback(state);
  return { ok: true };
}

export function useStrobeLights(state, evilDieId) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (state.phase !== 'resolve_damage' || !state.pendingDamage) {
    return { ok: false, error: 'Use Strobe Lights during Step 2 before enemies strike' };
  }
  const sl = state.traps.strobe_lights;
  if (!sl || !sl.built || sl.usesLeft <= 0) {
    return { ok: false, error: 'Strobe Lights is not available' };
  }
  const d = state.dice.find((x) => x.id === evilDieId && x.kind === 'evil');
  if (!d) return { ok: false, error: 'Select an Evil Die to suppress' };
  if (state.strobeIgnoredEvilIds.includes(d.id)) {
    return { ok: false, error: 'That Evil Die is already suppressed this turn' };
  }
  saveUndoSnapshot(state);
  sl.usesLeft--;
  state.strobeIgnoredEvilIds.push(d.id);
  const ev = evaluateEvilEffects(state);
  const alreadyMitigated = state.pendingDamage.mitigatedCount || 0;
  state.pendingDamage.total = ev.totalDmg;
  state.pendingDamage.remaining = Math.max(0, ev.totalDmg - alreadyMitigated);
  state.pendingDamage.sources = ev.sources;
  state.pendingDamage.triggersAbduct = ev.triggersAbduct;
  state.pendingDamage.mitigated.push(`Strobe Lights (muted Evil ${d.value})`);
  pushLog(
    state,
    `Strobe Lights muted Evil ${d.value}! (${state.pendingDamage.remaining} dmg remaining).`,
    'trap'
  );
  return { ok: true };
}

export function useMarbles(state, evilDieId) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (state.phase !== 'resolve_damage' || !state.pendingDamage) {
    return { ok: false, error: 'Use Marbles during Step 2 before enemies activate' };
  }
  const mb = state.traps.marbles;
  if (!mb || !mb.built || mb.usesLeft <= 0) {
    return { ok: false, error: 'Marbles is not available' };
  }
  const d = state.dice.find((x) => x.id === evilDieId && x.kind === 'evil');
  if (!d) return { ok: false, error: 'Select an Evil Die to reroll' };
  clearUndo(state);
  mb.usesLeft--;
  const oldVal = d.value;
  d.value = rollD6(state);
  const ev = evaluateEvilEffects(state);
  const alreadyMitigated = state.pendingDamage.mitigatedCount || 0;
  state.pendingDamage.total = ev.totalDmg;
  state.pendingDamage.remaining = Math.max(0, ev.totalDmg - alreadyMitigated);
  state.pendingDamage.sources = ev.sources;
  state.pendingDamage.triggersAbduct = ev.triggersAbduct;
  state.pendingDamage.mitigated.push(`Marbles (Evil ${oldVal}→${d.value})`);
  pushLog(
    state,
    `Marbles rerolled Evil ${oldVal} -> ${d.value} (${state.pendingDamage.remaining} dmg remaining).`,
    'trap'
  );
  return { ok: true };
}

export function useFlare(state, evilDieId, goodDieId) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (state.phase !== 'resolve_damage' || !state.pendingDamage) {
    return { ok: false, error: 'Use Flare during Step 2 before enemies activate' };
  }
  const fl = state.traps.flare;
  if (!fl || !fl.built || fl.usesLeft <= 0) {
    return { ok: false, error: 'Flare is not available' };
  }
  const ed = state.dice.find((x) => x.id === evilDieId && x.kind === 'evil');
  const gd = state.dice.find((x) => x.id === goodDieId && x.kind === 'good');
  if (!ed || !gd) return { ok: false, error: 'Choose an Evil Die and a Good Die to match' };
  if (ed.value === gd.value) {
    return { ok: false, error: 'Those dice already show the same number' };
  }
  saveUndoSnapshot(state);
  fl.usesLeft--;
  const oldVal = ed.value;
  ed.value = gd.value;
  const ev = evaluateEvilEffects(state);
  const alreadyMitigated = state.pendingDamage.mitigatedCount || 0;
  state.pendingDamage.total = ev.totalDmg;
  state.pendingDamage.remaining = Math.max(0, ev.totalDmg - alreadyMitigated);
  state.pendingDamage.sources = ev.sources;
  state.pendingDamage.triggersAbduct = ev.triggersAbduct;
  state.pendingDamage.mitigated.push(`Flare (Evil ${oldVal}→${ed.value})`);
  pushLog(
    state,
    `Flare changed Evil ${oldVal} -> ${ed.value} to match Good Die (${state.pendingDamage.remaining} dmg remaining).`,
    'trap'
  );
  return { ok: true };
}

export function useOilSlick(state) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  const os = state.traps.oil_slick;
  if (!os || !os.built || os.usesLeft <= 0) {
    return { ok: false, error: 'Oil Slick is not available' };
  }
  if (state.phase === 'resolve_damage' && state.pendingDamage) {
    const evilDice = state.dice.filter((d) => d.kind === 'evil');
    if (!evilDice.some((d) => d.value > 1)) {
      return { ok: false, error: 'Evil Dice are already at minimum (1)' };
    }
    saveUndoSnapshot(state);
    os.usesLeft--;
    for (const d of evilDice) {
      d.value = Math.max(1, d.value - 1);
    }
    const ev = evaluateEvilEffects(state);
    const alreadyMitigated = state.pendingDamage.mitigatedCount || 0;
    state.pendingDamage.total = ev.totalDmg;
    state.pendingDamage.remaining = Math.max(0, ev.totalDmg - alreadyMitigated);
    state.pendingDamage.sources = ev.sources;
    state.pendingDamage.triggersAbduct = ev.triggersAbduct;
    state.pendingDamage.mitigated.push('Oil Slick (Evil -1)');
    pushLog(
      state,
      `Oil Slick reduced Evil Dice to [${evilDice.map((d) => d.value).join(', ')}] (${state.pendingDamage.remaining} dmg remaining).`,
      'trap'
    );
    return { ok: true };
  }

  if (state.phase === 'mark' && state.pending.length === 0) {
    const evilDice = state.dice.filter((d) => d.kind === 'evil' && !d.used && !d.discarded);
    if (!evilDice.some((d) => d.value > 1)) {
      return { ok: false, error: 'No unused Evil Dice above 1 to reduce' };
    }
    saveUndoSnapshot(state);
    os.usesLeft--;
    for (const d of evilDice) {
      d.value = Math.max(1, d.value - 1);
    }
    pushLog(
      state,
      `Oil Slick reduced unused Evil Dice by 1 -> [${evilDice.map((d) => d.value).join(', ')}].`,
      'trap'
    );
    return { ok: true };
  }

  return { ok: false, error: 'Oil Slick can only be used in Step 2 or Step 3' };
}

export function confirmDamage(state) {
  if (state.phase !== 'resolve_damage' || !state.pendingDamage) {
    return { ok: false, error: 'No pending damage to confirm' };
  }
  saveUndoSnapshot(state);
  const dmg = state.pendingDamage.remaining;
  const hadEnemySource = state.pendingDamage.sources.some((s) => s.isEnemy);
  const triggersAbduct = !!state.pendingDamage.triggersAbduct;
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

  if (dmg > 0) {
    maybeTriggerLilSister(state, hadEnemySource);
  }

  state.phase = 'mark';
  if (triggersAbduct) {
    const rescuedIds = Object.keys(state.allies).filter(
      (id) => state.allies[id].rescued && !state.allies[id].crossedOut
    );
    if (rescuedIds.length > 0) {
      state.pending.unshift({ type: 'abduct_ally', allyIds: rescuedIds });
    }
  }
  maybeQueueStartOfMarkStories(state);
  return { ok: true, defeated: false };
}

// --- Step 3: Hero Resources & Abilities ---
function maybeQueueFeedback(state) {
  const loc = getCurrentLocation(state);
  if (!loc || !loc.isShowdown) return;
  if (!state.boss.feedback || state.boss.defeated) return;
  if (state.feedbackUsedThisTurn) return;
  if (getAvailablePlotIcons(state) <= 0) return;
  if (state.pending.some((p) => p.type === 'feedback_offer')) return;
  state.pending.push({
    type: 'feedback_offer',
    source: `${state.boss.name}: Feedback`,
  });
}

export function acceptFeedback(state) {
  const top = state.pending[0];
  if (!top || top.type !== 'feedback_offer') {
    return { ok: false, error: 'No Feedback offer active' };
  }
  if (getAvailablePlotIcons(state) <= 0) {
    return { ok: false, error: 'No collected Plot Icons left to spend' };
  }
  saveUndoSnapshot(state);
  state.pending.shift();
  state.plotIconsSpent = (state.plotIconsSpent || 0) + 1;
  state.feedbackUsedThisTurn = true;
  state.boss.damage++;
  pushLog(
    state,
    `Feedback! Crossed out 1 Plot Icon to deal 1 damage to ${state.boss.name} (${state.boss.damage}/${state.boss.life})!`,
    'combat'
  );
  checkBossVictory(state);
  return { ok: true };
}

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

  const isRuleBreakerWrap =
    state.hero.abilityId === 'rule_breaker' &&
    ((d.value === 1 && delta === 5) || (d.value === 6 && delta === -5));

  const allowedDeltas = isAllyActive(state, 'jock') ? [-2, -1, 1] : [-2, -1];
  if (!isRuleBreakerWrap && !allowedDeltas.includes(delta)) {
    return { ok: false, error: 'Invalid Focus adjustment' };
  }
  const nextVal = Math.max(1, Math.min(6, d.value + delta));
  if (nextVal === d.value) {
    return { ok: false, error: 'Die value would not change' };
  }

  // The Brain: if a free 2nd Focus charge is active, consume it without spending ★/🎵!
  if ((state.freeFocusCharges || 0) > 0) {
    saveUndoSnapshot(state);
    state.freeFocusCharges--;
    const oldVal = d.value;
    d.value = nextVal;
    pushLog(
      state,
      `The Brain (2nd Focus): ${oldVal} -> ${nextVal}${isRuleBreakerWrap ? ' (Rule Breaker!)' : ''}.`,
      'ally'
    );
    return { ok: true };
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
    const oldVal = d.value;
    d.value = nextVal;
    if (isAllyActive(state, 'brain')) state.freeFocusCharges = (state.freeFocusCharges || 0) + 1;
    pushLog(
      state,
      `The Popular Girl: spent 1 Song as Focus (${oldVal} -> ${nextVal}${isRuleBreakerWrap ? ', Rule Breaker!' : ''}).`,
      'ally'
    );
    maybeQueueFeedback(state);
  } else {
    if (getResourceAvailable(state.hero.tracks.focus) <= 0) {
      return { ok: false, error: 'No Focus available' };
    }
    saveUndoSnapshot(state);
    spendOneResource(state.hero.tracks.focus);
    const oldVal = d.value;
    d.value = nextVal;
    if (isAllyActive(state, 'brain')) state.freeFocusCharges = (state.freeFocusCharges || 0) + 1;
    pushLog(
      state,
      `Spent 1 Focus${isRuleBreakerWrap ? ' (Rule Breaker!)' : delta > 0 ? ' (The Jock)' : ''} on Good Die (${oldVal} -> ${nextVal}).`,
      'resource'
    );
  }
  return { ok: true };
}

export function spendSong(state, dieIndices) {
  if (state.phase !== 'mark') return { ok: false, error: 'Songs can only be used while marking dice' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };
  if (getResourceAvailable(state.hero.tracks.song) <= 0) {
    return { ok: false, error: 'No Songs available' };
  }
  const list = Array.isArray(dieIndices) ? [...new Set(dieIndices)] : [dieIndices];
  const isRocker = state.hero.abilityId === 'turn_it_up';
  const maxPick = isRocker ? 2 : 1;
  if (list.length === 0 || list.length > maxPick) {
    return {
      ok: false,
      error: isRocker
        ? 'Select 1 or 2 USED dice to roll with Turn It Up'
        : 'Pick 1 USED Good Die to roll again with a Song',
    };
  }
  for (const idx of list) {
    const d = state.dice[idx];
    if (!d || !d.used) {
      return { ok: false, error: 'Selected die has not been used yet' };
    }
    if (!isRocker && d.kind !== 'good') {
      return { ok: false, error: 'Pick a USED Good Die to roll again with a Song' };
    }
  }
  clearUndo(state);
  spendOneResource(state.hero.tracks.song);
  const rolledDesc = [];
  for (const idx of list) {
    const d = state.dice[idx];
    const newVal = rollD6(state);
    d.value = newVal;
    d.used = false;
    d.discarded = false;
    d.fromSong = true;
    rolledDesc.push(`${d.kind === 'good' ? 'Good' : 'Evil'} ${newVal}`);
  }
  pushLog(
    state,
    isRocker && list.length > 1
      ? `Turn It Up! Spent 1 Song to roll two used dice -> ${rolledDesc.join(' & ')}!`
      : `Spent 1 Song to roll a used die -> ${rolledDesc[0]}!`,
    'resource'
  );
  checkBearTrapDoubles(state, 'Song Good Die doubles');
  maybeQueueFeedback(state);
  return { ok: true };
}

export function useMonsterKid(state, goodDieIdx, evilDieIdx) {
  if (state.phase !== 'mark' || state.pending.length > 0) {
    return { ok: false, error: 'Use The Monster Kid during Step 3' };
  }
  if (!isAllyActive(state, 'monster_kid')) {
    return { ok: false, error: 'The Monster Kid is not active' };
  }
  if (state.monsterKidUsedThisTurn) {
    return { ok: false, error: 'The Monster Kid can only be used once per turn' };
  }
  const gd = state.dice[goodDieIdx];
  const ed = state.dice[evilDieIdx];
  if (!gd || gd.kind !== 'good' || gd.used || gd.discarded) {
    return { ok: false, error: 'Select an unused Good Die to discard' };
  }
  if (!ed || ed.kind !== 'evil') {
    return { ok: false, error: 'Select an Evil Die to use twice' };
  }
  saveUndoSnapshot(state);
  state.monsterKidUsedThisTurn = true;
  gd.discarded = true;
  const copyId = state.dice.length;
  state.dice.push({
    id: copyId,
    kind: 'evil',
    value: ed.value,
    used: false,
    discarded: false,
    fromSong: false,
    fromMonsterKid: true,
  });
  pushLog(
    state,
    `The Monster Kid: discarded Good ${gd.value} to duplicate Evil ${ed.value}!`,
    'ally'
  );
  return { ok: true };
}

export function useClerkAbility(state, goodDieIdx, evilDieIdx) {
  if (state.phase !== 'mark' || state.pending.length > 0) {
    return { ok: false, error: 'Use But Have You Seen This? during Step 3' };
  }
  if (state.hero.abilityId !== 'have_you_seen_this') {
    return { ok: false, error: 'Only The Clerk has But Have You Seen This?' };
  }
  if (state.clerkUsedThisTurn) {
    return { ok: false, error: 'But Have You Seen This? can only be used once per turn' };
  }
  const gd = state.dice[goodDieIdx];
  const ed = state.dice[evilDieIdx];
  if (!gd || gd.kind !== 'good' || gd.used || gd.discarded) {
    return { ok: false, error: 'Select an unused Good Die to change' };
  }
  if (!ed || ed.kind !== 'evil') {
    return { ok: false, error: 'Select an Evil Die to match' };
  }
  if (gd.value === ed.value) {
    return { ok: false, error: 'That Good Die already matches the Evil Die' };
  }
  saveUndoSnapshot(state);
  const oldVal = gd.value;
  gd.value = ed.value;
  state.clerkUsedThisTurn = true;
  pushLog(
    state,
    `The Clerk: changed Good ${oldVal} -> ${gd.value} to match Evil Die!`,
    'good'
  );
  checkBearTrapDoubles(state, 'The Clerk doubles');
  return { ok: true };
}

export function useGrandma(state, dieIndices) {
  if (state.phase !== 'mark' || state.pending.length > 0) {
    return { ok: false, error: 'Use The Grandma during Step 3' };
  }
  if (!isAllyActive(state, 'grandma')) {
    return { ok: false, error: 'The Grandma is not active' };
  }
  if (state.grandmaUsedThisTurn) {
    return { ok: false, error: 'The Grandma can only be used once per turn' };
  }
  if (!Array.isArray(dieIndices) || dieIndices.length === 0) {
    return { ok: false, error: 'Select at least one unused Good Die to reroll' };
  }
  const uniq = [...new Set(dieIndices)];
  for (const idx of uniq) {
    const d = state.dice[idx];
    if (!d || d.kind !== 'good' || d.used || d.discarded) {
      return { ok: false, error: 'The Grandma can only reroll unused Good Dice' };
    }
  }
  clearUndo(state);
  state.grandmaUsedThisTurn = true;
  const changes = [];
  for (const idx of uniq) {
    const d = state.dice[idx];
    const oldVal = d.value;
    d.value = rollD6(state);
    changes.push(`${oldVal}->${d.value}`);
  }
  pushLog(state, `The Grandma rerolled Good Dice: ${changes.join(', ')}.`, 'ally');
  checkBearTrapDoubles(state, 'The Grandma reroll doubles');
  return { ok: true };
}

export function useCheerleader(state, goodDieIdx) {
  if (state.phase !== 'mark' || state.pending.length > 0) {
    return { ok: false, error: 'Use The Cheerleader during Step 3' };
  }
  if (!isAllyActive(state, 'cheerleader')) {
    return { ok: false, error: 'The Cheerleader is not active' };
  }
  if (state.cheerleaderUsedThisTurn) {
    return { ok: false, error: 'The Cheerleader can only be used once per turn' };
  }
  const gd = state.dice[goodDieIdx];
  if (!gd || gd.kind !== 'good' || gd.used || gd.discarded) {
    return { ok: false, error: 'Select an unused Good Die to change to 3' };
  }
  if (gd.value === 3) {
    return { ok: false, error: 'That die is already a 3' };
  }
  saveUndoSnapshot(state);
  const oldVal = gd.value;
  gd.value = 3;
  state.cheerleaderUsedThisTurn = true;
  pushLog(state, `The Cheerleader: changed Good ${oldVal} -> 3!`, 'ally');
  checkBearTrapDoubles(state, 'The Cheerleader doubles');
  return { ok: true };
}

export function useZapPool(state, goodDieId) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (state.phase !== 'mark' || state.pending.length > 0) {
    return { ok: false, error: 'Use Zap Pool while marking dice' };
  }
  const zp = state.traps.zap_pool;
  if (!zp || !zp.built || zp.usesLeft <= 0) {
    return { ok: false, error: 'Zap Pool is not available' };
  }
  if (getResourceAvailable(state.hero.tracks.stamina) <= 0) {
    return { ok: false, error: 'Zap Pool requires 1 Stamina' };
  }
  const gd = state.dice.find((d) => d.id === goodDieId && d.kind === 'good');
  if (!gd) {
    return { ok: false, error: 'Select a Good Die rolled this turn to copy' };
  }
  saveUndoSnapshot(state);
  zp.usesLeft--;
  spendOneResource(state.hero.tracks.stamina);
  state.pending.unshift({
    type: 'free_die',
    value: gd.value,
    source: 'Zap Pool',
  });
  pushLog(state, `Zap Pool: spent 1 Stamina to mark a bonus ${gd.value}!`, 'trap');
  return { ok: true };
}

export function usePowerBallads(state, resource) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (state.phase !== 'mark' || state.pending.length > 0) {
    return { ok: false, error: 'Use Power Ballads while marking dice' };
  }
  const pb = state.traps.power_ballads;
  if (!pb || !pb.built || pb.usesLeft <= 0) {
    return { ok: false, error: 'Power Ballads is not available' };
  }
  if (!['health', 'stamina', 'focus'].includes(resource)) {
    return { ok: false, error: 'Choose Health, Stamina, or Focus' };
  }
  const track = state.hero.tracks[resource];
  const lockedCount = track.groups.filter((g) => !g.unlocked).length;
  if (lockedCount === 0) {
    return { ok: false, error: `${resource} track is already fully upgraded` };
  }
  saveUndoSnapshot(state);
  pb.usesLeft--;
  let unlocked = 0;
  for (const g of track.groups) {
    if (!g.unlocked) {
      g.unlocked = true;
      unlocked++;
      state.stats.upgradeGroupsUnlocked++;
    }
  }
  pushLog(
    state,
    `Power Ballads! Unlocked all ${unlocked} remaining ${resource} upgrades (+${unlocked * 2} pts)!`,
    'trap'
  );
  return { ok: true };
}

export function usePumpUpTheJam(state) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (state.phase !== 'mark' || state.pending.length > 0) {
    return { ok: false, error: 'Use Pump Up The Jam while marking dice' };
  }
  const pj = state.traps.pump_up_the_jam;
  if (!pj || !pj.built || pj.usesLeft <= 0) {
    return { ok: false, error: 'Pump Up The Jam is not available' };
  }
  const unusedGood = state.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded);
  if (!unusedGood.some((d) => d.value < 6)) {
    return { ok: false, error: 'No unused Good Dice below 6 to boost' };
  }
  saveUndoSnapshot(state);
  pj.usesLeft--;
  for (const d of unusedGood) {
    d.value = Math.min(6, d.value + 2);
  }
  pushLog(
    state,
    `Pump Up The Jam! Unused Good Dice boosted by +2 -> [${unusedGood.map((d) => d.value).join(', ')}].`,
    'trap'
  );
  checkBearTrapDoubles(state, 'Pump Up The Jam doubles');
  return { ok: true };
}

export function useSteelCage(state) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  const top = state.pending[0];
  if (!top || top.type !== 'reward_choice') {
    return { ok: false, error: 'No defeated enemy reward active' };
  }
  if (top.doubled) {
    return { ok: false, error: 'Steel Cage already applied to this reward' };
  }
  const sc = state.traps.steel_cage;
  if (!sc || !sc.built || sc.usesLeft <= 0) {
    return { ok: false, error: 'Steel Cage is not available' };
  }
  saveUndoSnapshot(state);
  sc.usesLeft--;
  top.doubled = true;
  state.pending.splice(1, 0, {
    type: 'reward_choice',
    values: [...top.values],
    source: `${top.source} (Steel Cage 2nd)`,
    doubled: true,
  });
  pushLog(state, `Steel Cage sprung! Gain double reward from ${top.source}.`, 'trap');
  return { ok: true };
}

export function activateFinalCountdown(state) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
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
  } else if (stDef.rewardType === 'gain_stamina') {
    state.hero.tracks.stamina.bonus += stDef.rewardCount;
    pushLog(state, `Gained ${stDef.rewardCount} bonus Stamina!`, 'good');
  } else if (stDef.rewardType === 'gain_health') {
    state.hero.tracks.health.bonus += stDef.rewardCount;
    pushLog(state, `Gained ${stDef.rewardCount} bonus Health!`, 'good');
  } else if (stDef.rewardType === 'gain_time') {
    state.bonusTime = (state.bonusTime || 0) + stDef.rewardCount;
    pushLog(state, `Gained ${stDef.rewardCount} bonus Time icons!`, 'good');
  } else if (stDef.rewardType === 'trap_use') {
    const eligible = state.trapOrder.filter((tid) => !state.traps[tid].permanent);
    if (eligible.length > 0) {
      state.pending.push({
        type: 'tech_upgrade_choice',
        trapIds: eligible,
        source: stDef.rewardName,
      });
    }
  } else if (stDef.rewardType === 'gain_plot') {
    state.plotIconsCollected += stDef.rewardCount;
    pushLog(state, `Gained ${stDef.rewardCount} Plot Icon (Blueprints)!`, 'good');
    clearImaginingThings(state, 'gained Plot Icon');
    checkBossVictory(state);
  }
}

function clearImaginingThings(state, reason) {
  if (!isStoryActive(state, 'imagining_things')) return;
  state.stories.imagining_things.cleared = true;
  state.pending = state.pending.filter((p) => p.type !== 'imagining_things_discard');
  grantStoryReward(state, 'imagining_things', `Cleared Imagining Things (${reason})!`);
}

function clearAskCrushOut(state, reason) {
  if (!isStoryActive(state, 'ask_crush_out')) return;
  state.stories.ask_crush_out.cleared = true;
  state.pending = state.pending.filter((p) => p.type !== 'ask_crush_out_reduce');
  grantStoryReward(state, 'ask_crush_out', `Cleared Ask Crush Out (${reason})!`);
}

function collectIcon(state, cell) {
  if (cell.collected) return;
  if (cell.type === 'upgrade') {
    if (cell.resource === 'song' && isStoryActive(state, 'grounded')) {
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

    if (cell.resource === 'stamina' && isStoryActive(state, 'grounded')) {
      state.stories.grounded.cleared = true;
      grantStoryReward(state, 'grounded', "Cleared You're Grounded!");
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
    if (state.boss.silverShavingsBase) {
      const wp = getWolfmanProgress(state);
      pushLog(
        state,
        `Collected Plot Icon! Silver Shavings now needs ${wp.requiredUnique} unique numbers.`,
        'good'
      );
    } else if (state.boss.feedback) {
      pushLog(
        state,
        `Collected Plot Icon! (${getAvailablePlotIcons(state)} ready for Alien Invader Feedback).`,
        'good'
      );
    } else if (state.boss.dominate) {
      pushLog(
        state,
        state.plotIconsCollected >= 3
          ? 'Collected all 3 Plot Icons! Dracula Dominate is now neutralized!'
          : `Collected Plot Icon (${state.plotIconsCollected}/3 to neutralize Dracula Dominate).`,
        'good'
      );
    } else if (state.boss.weakspot) {
      pushLog(
        state,
        `Collected Plot Icon! ${state.boss.name} DEF is now ${getEffectiveBossDef(state)}.`,
        'good'
      );
    } else {
      pushLog(state, 'Collected Plot Icon!', 'good');
    }
    clearImaginingThings(state, 'collected Plot Icon');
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
      `${state.boss.name} defeated! YOU SAVED THE NEIGHBORHOOD!`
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

function maybeTriggerTickTickBoom(state) {
  if (!isStoryActive(state, 'tick_tick_boom')) return;
  const candidates = [];
  for (const id of state.locationOrder) {
    const l = state.locations[id];
    if (l && !l.completed && l.timeLeft > 0) candidates.push(l);
  }
  const sd = state.locations[state.showdownId];
  if (sd && !state.boss.defeated && sd.timeLeft > 0) candidates.push(sd);
  if (candidates.length === 0) return;
  if (candidates.length === 1) {
    candidates[0].timeLeft = Math.max(0, candidates[0].timeLeft - 1);
    pushLog(
      state,
      `Tick. Tick. Boom!: crossed out 1 Time at ${candidates[0].name} (${candidates[0].timeLeft} left).`,
      'danger'
    );
  } else {
    state.pending.push({
      type: 'tick_tick_boom_time',
      locationIds: candidates.map((l) => l.id),
      source: 'Tick. Tick. Boom!',
    });
    pushLog(
      state,
      'Tick. Tick. Boom! Marked a 6 — choose an unfinished location to lose 1 Time.',
      'story'
    );
  }
}

function applySpaceMark(state, r, c, value, markedBy) {
  const loc = getCurrentLocation(state);
  const cell = loc.cells[r][c];
  cell.value = value;
  cell.markedBy = markedBy;

  if (value % 2 === 0) {
    state.evenMarkedThisTurn = (state.evenMarkedThisTurn || 0) + 1;
  }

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
  let defeatedAnyMinion = false;
  for (const nb of getNeighbors(loc, r, c)) {
    if (nb.type === 'enemy') {
      const e = loc.enemies[nb.enemyIdx];
      if (!e.defeated) {
        const eDef = ENEMIES[e.typeId];
        const effDef = getEffectiveEnemyDef(state, e.typeId);
        if (value >= effDef) {
          e.damage++;
          pushLog(state, `Hit ${eDef.name} (${e.damage}/${e.life}).`, 'combat');
          if (e.damage >= e.life) {
            e.defeated = true;
            defeatedAnyMinion = true;
            state.stats.enemiesDefeated++;
            pushLog(state, `Defeated ${eDef.name}! (+5 pts)`, 'good');
            state.pending.push({
              type: 'reward_choice',
              values: [...eDef.rewardChoice],
              source: eDef.name,
            });
            if (isAllyActive(state, 'arcade_kid') && !loc.arcadeKidTriggered) {
              loc.arcadeKidTriggered = true;
              state.pending.push({
                type: 'arcade_kid_choice',
                source: 'The Arcade Kid',
              });
            }
            if (isStoryActive(state, 'clean_your_room')) {
              state.stories.clean_your_room.cleared = true;
              grantStoryReward(state, 'clean_your_room', 'Cleared Clean Your Room!');
            }
          }
        }
      }
    }
  }

  if (defeatedAnyMinion && loc.enemies.length > 0 && loc.enemies.every((en) => en.defeated)) {
    if (isStoryActive(state, 'bully_brigade')) {
      state.stories.bully_brigade.cleared = true;
      grantStoryReward(state, 'bully_brigade', 'Cleared Bully Brigade!');
    }
    if (isStoryActive(state, 'tick_tick_boom')) {
      state.stories.tick_tick_boom.cleared = true;
      grantStoryReward(state, 'tick_tick_boom', 'Cleared Tick. Tick. Boom!!');
    }
  }

  // 3. Check Boss adjacency (damage + Silver Shavings if Wolfman)
  if (loc.isShowdown && !state.boss.defeated && isAdjacentToBoss(loc, r, c)) {
    const effBossDef = getEffectiveBossDef(state);
    if (value >= effBossDef) {
      state.boss.damage++;
      pushLog(
        state,
        `Struck ${state.boss.name} for 1 damage (${state.boss.damage}/${state.boss.life})!`,
        'combat'
      );
    }
    if (checkBossVictory(state)) return;
  }

  // 4. Dracula Dominate: marking a space in Dracula's column unless all 3 Plot Icons collected
  if (
    loc.isShowdown &&
    !state.boss.defeated &&
    state.boss.dominate &&
    state.plotIconsCollected < 3 &&
    loc.bossCells.some((b) => b.c === c)
  ) {
    state.pending.push({
      type: 'dracula_dominate',
      source: 'Dracula: Dominate',
    });
    pushLog(
      state,
      "Dracula's Dominate triggered! Discard an unused Good Die or take 1 damage.",
      'danger'
    );
  }

  // 4b. Tick. Tick. Boom! penalty when marking a 6
  if (value === 6) {
    maybeTriggerTickTickBoom(state);
  }

  // 4c. Hack Alien Ship clear condition (mark 3 even numbers in a turn)
  if (isStoryActive(state, 'hack_alien_ship') && (state.evenMarkedThisTurn || 0) >= 3) {
    state.stories.hack_alien_ship.cleared = true;
    grantStoryReward(state, 'hack_alien_ship', 'Cleared Hack Alien Ship!');
  }

  // 5. Homework First! clear condition (sequence of 3+ unique numbers)
  if (isStoryActive(state, 'homework_first') && hasSequentialUniqueRun(loc, 3)) {
    state.stories.homework_first.cleared = true;
    grantStoryReward(state, 'homework_first', 'Cleared Homework First!');
  }

  // 6. Ally Rescue (sequential path from Door to Ally)
  if (!loc.isShowdown && !loc.allyRescued && loc.allyId) {
    const seq = getSequentialPathInfo(loc);
    if (seq.allyRescued) {
      loc.allyRescued = true;
      state.allyRescuedThisTurn = loc.allyId;
      state.allies[loc.allyId] = {
        rescued: true,
        active: false,
        crossedOut: false,
      };
      pushLog(
        state,
        `Rescued ${ALLIES[loc.allyId].name}! Finish marking your dice — their ability activates next turn.`,
        'ally'
      );
      if (loc.allyId === 'mallrat') {
        state.pending.push({
          type: 'mallrat_choice',
          source: 'The Mallrat',
        });
      }
      clearImaginingThings(state, `rescued ${ALLIES[loc.allyId].name}`);
      clearAskCrushOut(state, `rescued ${ALLIES[loc.allyId].name}`);
    }
  }
}

function applyNewWaveColumn(state, originR, col) {
  const loc = getCurrentLocation(state);
  if (!loc) return;
  let filled = 0;
  for (let r = 0; r < loc.rows; r++) {
    if (r === originR) continue;
    if (state.phase === 'game_over') break;
    const cell = loc.cells[r][col];
    if (cell && cell.type === 'empty' && cell.value === null) {
      filled++;
      applySpaceMark(state, r, col, 3, 'reward');
    }
  }
  pushLog(state, `New Wave! Filled ${filled} additional empty space${filled === 1 ? '' : 's'} in column ${col + 1} with 3s!`, 'trap');
}

function applyTrapCircle(state, trapId, slotIndex) {
  const trap = state.traps[trapId];
  trap.circled[slotIndex] = true;
  if (trap.circled.every(Boolean)) {
    trap.built = true;
    state.stats.trapsBuilt++;
    pushLog(state, `Trap built: ${trap.name}! Usable immediately.`, 'trap');
    if (trapId === 'jingle_bells') {
      const seen = new Set();
      for (const l of Object.values(state.locations)) {
        for (const tid of l.enemyTypes) seen.add(tid);
      }
      seen.add(state.bossId);
      state.pending.unshift({
        type: 'jingle_bells_choice',
        enemyIds: [...seen],
        source: 'Jingle Bells',
      });
    }
    if (state.hero.abilityId === 'connect_the_dots') {
      state.pending.push({ type: 'free_die', value: 2, source: 'Connect the Dots' });
      state.pending.push({ type: 'free_die', value: 3, source: 'Connect the Dots' });
      pushLog(state, 'Connect the Dots: gained a free 2 and 3!', 'good');
    }
    if (isAllyActive(state, 'weird_guy_ally')) {
      state.pending.push({ type: 'free_die', value: 2, source: 'Weird Guy Ally' });
      state.pending.push({ type: 'free_die', value: 3, source: 'Weird Guy Ally' });
      pushLog(state, 'Weird Guy: gained a free 2 and 3 for completing a Trap!', 'ally');
    }
  }
}

// --- Public Marking Actions ---
export function markDieInLocation(
  state,
  dieIndex,
  r,
  c,
  {
    useCrossbow = false,
    useSilverBullet = false,
    useCop = false,
    useCanSwing = false,
    useBmxKid = false,
    useNewWave = false,
  } = {}
) {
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

  if ((useCrossbow || useSilverBullet || useCanSwing || useNewWave) && areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (useCrossbow) {
    const cb = state.traps.crossbow;
    if (!cb || !cb.built || cb.usesLeft <= 0) return { ok: false, error: 'Crossbow is not available' };
  }
  if (useSilverBullet) {
    const sb = state.traps.silver_bullet;
    if (!sb || !sb.built || sb.usesLeft <= 0) return { ok: false, error: 'Silver Bullet is not available' };
  }
  if (useCop) {
    if (!isAllyActive(state, 'cop') || state.copUsedThisTurn) {
      return { ok: false, error: 'The Cop is not available this turn' };
    }
  }
  if (useCanSwing) {
    const cs = state.traps.can_swing;
    if (!cs || !cs.built || cs.usesLeft <= 0) return { ok: false, error: 'Can Swing is not available' };
  }
  if (useBmxKid) {
    if (!isAllyActive(state, 'bmx_kid') || state.bmxKidUsedThisTurn) {
      return { ok: false, error: 'The BMX Kid is not available this turn' };
    }
  }

  let baseVal = die.value;
  let effVal = baseVal;
  if (useCrossbow) effVal = Math.min(6, effVal + 2);
  if (useCop) effVal = Math.min(6, effVal + 1);

  if (useNewWave) {
    const nw = state.traps.new_wave;
    if (!nw || !nw.built || nw.usesLeft <= 0) return { ok: false, error: 'New Wave is not available' };
    if (effVal !== 3) return { ok: false, error: 'New Wave requires marking a 3' };
  }

  const legal = getLegalSpaces(state, {
    useCrossbow,
    useSilverBullet,
    useCop,
    useCanSwing,
    useBmxKid,
  });
  if (!legal.some((p) => p.r === r && p.c === c)) {
    return {
      ok: false,
      error: useCanSwing
        ? 'Can Swing skips 1 space to mark next to an enemy'
        : useBmxKid
          ? 'The BMX Kid jumps orthogonally over 1 square to an empty space'
          : useSilverBullet
            ? 'Silver Bullet must be marked next to an enemy with an adjacent empty space'
            : useCrossbow || useCop
              ? 'Must be marked adjacent to an undefeated enemy'
              : 'Space is not legally adjacent to the Door or a marked space',
    };
  }

  const loc = getCurrentLocation(state);
  const triggersReconfigure =
    loc.isShowdown &&
    !state.boss.defeated &&
    state.boss.reconfigure &&
    !state.mechaReconfigureUsedThisTurn &&
    isAdjacentToBoss(loc, r, c);

  if (triggersReconfigure) {
    clearUndo(state);
    state.mechaReconfigureUsedThisTurn = true;
    const origVal = baseVal;
    baseVal = rollD6(state);
    die.value = baseVal;
    effVal = baseVal;
    if (useCrossbow) effVal = Math.min(6, effVal + 2);
    if (useCop) effVal = Math.min(6, effVal + 1);
    pushLog(
      state,
      `${state.boss.name} Reconfigure! Rerolled ${origVal} -> ${baseVal} before marking.`,
      'boss'
    );
  } else {
    saveUndoSnapshot(state);
  }

  if (useCrossbow) {
    state.traps.crossbow.usesLeft--;
    pushLog(state, `Crossbow boosted ${baseVal} -> ${Math.min(6, baseVal + 2)}!`, 'trap');
  }
  if (useCop) {
    state.copUsedThisTurn = true;
    pushLog(state, `The Cop added +1 adjacent to an enemy (-> ${effVal})!`, 'ally');
  }
  if (useCanSwing) {
    state.traps.can_swing.usesLeft--;
    pushLog(state, 'Can Swing: skipped a space to land next to an enemy!', 'trap');
  }
  if (useBmxKid) {
    state.bmxKidUsedThisTurn = true;
    pushLog(state, 'The BMX Kid: jumped over 1 square!', 'ally');
  }
  if (useSilverBullet) {
    state.traps.silver_bullet.usesLeft--;
    pushLog(state, `Silver Bullet fired! Mark a ${Math.max(1, effVal - 1)} next to (${r + 1},${c + 1}).`, 'trap');
  }
  const fireNewWave = useNewWave && effVal === 3;
  if (fireNewWave) {
    state.traps.new_wave.usesLeft--;
  }

  die.used = true;
  applySpaceMark(state, r, c, effVal, die.kind);

  if (fireNewWave && state.phase !== 'game_over') {
    applyNewWaveColumn(state, r, c);
  }

  if (useSilverBullet && state.phase !== 'game_over') {
    const adjOpen = getLegalSpaces(state, { adjacentTo: { r, c } });
    if (adjOpen.length > 0) {
      state.pending.unshift({
        type: 'free_die',
        value: Math.max(1, effVal - 1),
        adjacentTo: { r, c },
        noTrap: true,
        source: 'Silver Bullet',
      });
    }
  }
  return { ok: true };
}

export function markDieOnTrap(state, dieIndex, trapId, slotIndex) {
  if (state.phase !== 'mark') return { ok: false, error: 'Not in marking phase' };
  if (state.pending.length > 0) return { ok: false, error: 'Resolve pending reward first' };
  if (isStoryActive(state, 'homework_first')) {
    return { ok: false, error: 'Homework First!: you may not spend dice on Traps until cleared' };
  }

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

// --- Pending Reward & Penalty Resolution ---
export function resolveAskCrushOut(state, dieIndex) {
  const top = state.pending[0];
  if (!top || top.type !== 'ask_crush_out_reduce') {
    return { ok: false, error: 'Ask Crush Out penalty not pending' };
  }
  const d = state.dice[dieIndex];
  if (!d || d.kind !== 'good' || d.used || d.discarded) {
    return { ok: false, error: 'Choose an unused Good Die to reduce by 2' };
  }
  saveUndoSnapshot(state);
  const oldVal = d.value;
  d.value = Math.max(1, d.value - 2);
  state.pending.shift();
  pushLog(state, `Ask Crush Out: reduced Good ${oldVal} -> ${d.value}.`, 'story');
  return { ok: true };
}

export function resolveImaginingThings(state, dieIndex) {
  const top = state.pending[0];
  if (!top || top.type !== 'imagining_things_discard') {
    return { ok: false, error: 'Imagining Things discard not pending' };
  }
  const d = state.dice[dieIndex];
  if (!d || d.kind !== 'good' || d.used || d.discarded || d.value > 3) {
    return { ok: false, error: 'Choose an unused Good Die showing 1, 2, or 3 to discard' };
  }
  saveUndoSnapshot(state);
  d.discarded = true;
  state.pending.shift();
  pushLog(state, `Imagining Things: discarded Good ${d.value} unused.`, 'story');
  return { ok: true };
}

export function resolveDominate(
  state,
  { dieIndex = null, takeDamage = false, useSmoke = false, usePopularGirl = false } = {}
) {
  const top = state.pending[0];
  if (!top || top.type !== 'dracula_dominate') {
    return { ok: false, error: 'Dracula Dominate not pending' };
  }
  if (dieIndex !== null) {
    const d = state.dice[dieIndex];
    if (!d || d.kind !== 'good' || d.used || d.discarded) {
      return { ok: false, error: 'Choose an unused Good Die to discard' };
    }
    saveUndoSnapshot(state);
    d.discarded = true;
    state.pending.shift();
    pushLog(state, `Dracula Dominate: discarded unused Good ${d.value}.`, 'danger');
    return { ok: true };
  }
  if (useSmoke) {
    if (areTrapsBlocked(state)) {
      return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
    }
    const sb = state.traps.smoke_bomb;
    if (!sb || !sb.built || sb.usesLeft <= 0) {
      return { ok: false, error: 'Smoke Bomb not available' };
    }
    saveUndoSnapshot(state);
    sb.usesLeft--;
    state.pending.shift();
    pushLog(state, 'Used Smoke Bomb to ignore Dracula Dominate damage!', 'trap');
    return { ok: true };
  }
  if (usePopularGirl) {
    if (!isAllyActive(state, 'popular_girl') || getResourceAvailable(state.hero.tracks.song) <= 0) {
      return { ok: false, error: 'The Popular Girl Song-as-Health is not available' };
    }
    saveUndoSnapshot(state);
    spendOneResource(state.hero.tracks.song);
    state.pending.shift();
    pushLog(state, 'The Popular Girl: spent 1 Song to absorb Dracula Dominate damage!', 'ally');
    maybeQueueFeedback(state);
    return { ok: true };
  }
  if (takeDamage) {
    saveUndoSnapshot(state);
    state.pending.shift();
    spendOneResource(state.hero.tracks.health);
    state.stats.damageTaken++;
    pushLog(
      state,
      `Dracula Dominate: took 1 damage (${getResourceAvailable(state.hero.tracks.health)} Health left).`,
      'danger'
    );
    if (getResourceAvailable(state.hero.tracks.health) <= 0) {
      state.phase = 'game_over';
      state.outcome = 'defeat';
      state.endReason = 'health';
      clearUndo(state);
      pushLog(state, 'You ran out of Health! Dracula claims the night.', 'danger');
    } else {
      maybeTriggerLilSister(state, true);
    }
    return { ok: true };
  }
  return { ok: false, error: 'Choose to discard an unused Good Die or take 1 damage' };
}

export function resolveArcadeKid(state, resource) {
  const top = state.pending[0];
  if (!top || top.type !== 'arcade_kid_choice') {
    return { ok: false, error: 'Arcade Kid upgrade not pending' };
  }
  if (!['health', 'stamina', 'focus'].includes(resource)) {
    return { ok: false, error: 'Choose Health, Stamina, or Focus' };
  }
  saveUndoSnapshot(state);
  state.pending.shift();
  const unlocked = unlockNextGroup(state.hero.tracks[resource]);
  if (unlocked) {
    state.stats.upgradeGroupsUnlocked++;
    pushLog(state, `The Arcade Kid: unlocked a ${resource} upgrade (+2 pts)!`, 'ally');
  } else {
    pushLog(state, `The Arcade Kid: ${resource} track is already full.`, 'ally');
  }
  return { ok: true };
}

export function resolveMallrat(state, resource) {
  const top = state.pending[0];
  if (!top || top.type !== 'mallrat_choice') {
    return { ok: false, error: 'The Mallrat upgrade not pending' };
  }
  if (!['stamina', 'focus', 'song'].includes(resource)) {
    return { ok: false, error: 'Choose Stamina, Focus, or Song' };
  }
  saveUndoSnapshot(state);
  state.pending.shift();
  const unlocked = unlockNextGroup(state.hero.tracks[resource]);
  if (resource === 'song') {
    if (unlocked) {
      state.stats.songsCollected++;
      pushLog(state, 'The Mallrat: unlocked a Song upgrade (+3 pts)!', 'ally');
    } else {
      state.hero.tracks.song.bonus++;
      state.stats.songsCollected++;
      pushLog(state, 'The Mallrat: gained 1 bonus Song (+3 pts)!', 'ally');
    }
  } else if (unlocked) {
    state.stats.upgradeGroupsUnlocked++;
    pushLog(state, `The Mallrat: unlocked a ${resource} upgrade (+2 pts)!`, 'ally');
  } else {
    pushLog(state, `The Mallrat: ${resource} track is already full.`, 'ally');
  }
  return { ok: true };
}

export function resolveJingleBells(state, enemyId) {
  const top = state.pending[0];
  if (!top || top.type !== 'jingle_bells_choice') {
    return { ok: false, error: 'Jingle Bells target choice not pending' };
  }
  if (!top.enemyIds.includes(enemyId)) {
    return { ok: false, error: 'Invalid enemy type selection' };
  }
  saveUndoSnapshot(state);
  state.jingleBellsTargetId = enemyId;
  state.pending.shift();
  const name = ENEMIES[enemyId] ? ENEMIES[enemyId].name : BOSSES[enemyId] ? BOSSES[enemyId].name : enemyId;
  pushLog(state, `Jingle Bells: ${name} DEF is permanently -1!`, 'trap');
  if (state.phase === 'showdown_setup' && state.pending.length === 0) {
    state.phase = 'roll';
  }
  return { ok: true };
}

export function resolveTickTickBoom(state, locationId) {
  const top = state.pending[0];
  if (!top || top.type !== 'tick_tick_boom_time') {
    return { ok: false, error: 'Tick. Tick. Boom! time loss not pending' };
  }
  if (!top.locationIds.includes(locationId)) {
    return { ok: false, error: 'Invalid unfinished location selection' };
  }
  const loc = state.locations[locationId];
  if (!loc || loc.timeLeft <= 0) {
    return { ok: false, error: 'Selected location has no Time left to cross out' };
  }
  saveUndoSnapshot(state);
  loc.timeLeft = Math.max(0, loc.timeLeft - 1);
  state.pending.shift();
  pushLog(
    state,
    `Tick. Tick. Boom!: crossed out 1 Time at ${loc.name} (${loc.timeLeft} left).`,
    'danger'
  );
  return { ok: true };
}

export function resolveTechUpgrade(state, trapId) {
  const top = state.pending[0];
  if (!top || top.type !== 'tech_upgrade_choice') {
    return { ok: false, error: 'Tech upgrade choice not pending' };
  }
  if (!top.trapIds.includes(trapId)) {
    return { ok: false, error: 'Invalid trap selection' };
  }
  const trap = state.traps[trapId];
  if (!trap || trap.permanent) {
    return { ok: false, error: 'Trap cannot gain checkboxes' };
  }
  saveUndoSnapshot(state);
  trap.usesMax++;
  trap.usesLeft++;
  state.pending.shift();
  pushLog(state, `Tech upgrade: ${trap.name} gained +1 use checkbox (${trap.usesLeft}/${trap.usesMax})!`, 'trap');
  if (state.phase === 'showdown_setup' && state.pending.length === 0) {
    state.phase = 'roll';
  }
  return { ok: true };
}

export function acceptBearTrap(state) {
  if (areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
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

export function markPendingDieInLocation(
  state,
  r,
  c,
  {
    useCrossbow = false,
    useSilverBullet = false,
    useCop = false,
    useCanSwing = false,
    useBmxKid = false,
    useNewWave = false,
  } = {}
) {
  const top = state.pending[0];
  if (!top || top.type !== 'free_die') {
    return { ok: false, error: 'No free reward die pending' };
  }
  if ((useCrossbow || useSilverBullet || useCanSwing || useNewWave) && areTrapsBlocked(state)) {
    return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
  }
  if (useCrossbow) {
    const cb = state.traps.crossbow;
    if (!cb || !cb.built || cb.usesLeft <= 0) return { ok: false, error: 'Crossbow is not available' };
  }
  if (useSilverBullet) {
    const sb = state.traps.silver_bullet;
    if (!sb || !sb.built || sb.usesLeft <= 0) return { ok: false, error: 'Silver Bullet is not available' };
  }
  if (useCop) {
    if (!isAllyActive(state, 'cop') || state.copUsedThisTurn) {
      return { ok: false, error: 'The Cop is not available this turn' };
    }
  }
  if (useCanSwing) {
    const cs = state.traps.can_swing;
    if (!cs || !cs.built || cs.usesLeft <= 0) return { ok: false, error: 'Can Swing is not available' };
  }
  if (useBmxKid) {
    if (!isAllyActive(state, 'bmx_kid') || state.bmxKidUsedThisTurn) {
      return { ok: false, error: 'The BMX Kid is not available this turn' };
    }
  }

  let baseVal = top.value;
  let effVal = baseVal;
  if (useCrossbow) effVal = Math.min(6, effVal + 2);
  if (useCop) effVal = Math.min(6, effVal + 1);

  if (useNewWave) {
    const nw = state.traps.new_wave;
    if (!nw || !nw.built || nw.usesLeft <= 0) return { ok: false, error: 'New Wave is not available' };
    if (effVal !== 3) return { ok: false, error: 'New Wave requires marking a 3' };
  }

  const legal = getLegalSpaces(state, {
    useCrossbow,
    useSilverBullet,
    useCop,
    useCanSwing,
    useBmxKid,
    adjacentTo: top.adjacentTo || null,
  });
  if (!legal.some((p) => p.r === r && p.c === c)) {
    return { ok: false, error: 'Space is not legally markable' };
  }

  const loc = getCurrentLocation(state);
  const triggersReconfigure =
    loc.isShowdown &&
    !state.boss.defeated &&
    state.boss.reconfigure &&
    !state.mechaReconfigureUsedThisTurn &&
    isAdjacentToBoss(loc, r, c);

  if (triggersReconfigure) {
    clearUndo(state);
    state.mechaReconfigureUsedThisTurn = true;
    const origVal = baseVal;
    baseVal = rollD6(state);
    effVal = baseVal;
    if (useCrossbow) effVal = Math.min(6, effVal + 2);
    if (useCop) effVal = Math.min(6, effVal + 1);
    pushLog(
      state,
      `${state.boss.name} Reconfigure! Rerolled ${origVal} -> ${baseVal} before marking.`,
      'boss'
    );
  } else {
    saveUndoSnapshot(state);
  }

  if (useCrossbow) {
    state.traps.crossbow.usesLeft--;
    pushLog(state, `Crossbow boosted ${top.source} ${baseVal} -> ${Math.min(6, baseVal + 2)}!`, 'trap');
  }
  if (useCop) {
    state.copUsedThisTurn = true;
    pushLog(state, `The Cop added +1 to ${top.source} (-> ${effVal})!`, 'ally');
  }
  if (useCanSwing) {
    state.traps.can_swing.usesLeft--;
    pushLog(state, 'Can Swing: skipped a space to land next to an enemy!', 'trap');
  }
  if (useBmxKid) {
    state.bmxKidUsedThisTurn = true;
    pushLog(state, 'The BMX Kid: jumped over 1 square!', 'ally');
  }
  if (useSilverBullet) {
    state.traps.silver_bullet.usesLeft--;
    pushLog(state, `Silver Bullet fired! Mark a ${Math.max(1, effVal - 1)} next to (${r + 1},${c + 1}).`, 'trap');
  }
  const fireNewWave = useNewWave && effVal === 3;
  if (fireNewWave) {
    state.traps.new_wave.usesLeft--;
  }

  state.pending.shift();
  applySpaceMark(state, r, c, effVal, 'reward');

  if (fireNewWave && state.phase !== 'game_over') {
    applyNewWaveColumn(state, r, c);
  }

  if (useSilverBullet && state.phase !== 'game_over') {
    const adjOpen = getLegalSpaces(state, { adjacentTo: { r, c } });
    if (adjOpen.length > 0) {
      state.pending.unshift({
        type: 'free_die',
        value: Math.max(1, effVal - 1),
        adjacentTo: { r, c },
        noTrap: true,
        source: 'Silver Bullet',
      });
    }
  }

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
  if (top.noTrap) {
    return { ok: false, error: `${top.source} must be marked on the Location grid` };
  }
  if (isStoryActive(state, 'homework_first')) {
    return { ok: false, error: 'Homework First!: you may not spend dice on Traps until cleared' };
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
  if (
    top.type === 'once_bitten_sacrifice' ||
    top.type === 'abduct_ally' ||
    top.type === 'imagining_things_discard' ||
    top.type === 'ask_crush_out_reduce' ||
    top.type === 'dracula_dominate' ||
    top.type === 'smoldering_cross_out' ||
    top.type === 'tick_tick_boom_time'
  ) {
    return { ok: false, error: 'This effect cannot be skipped' };
  }
  saveUndoSnapshot(state);
  state.pending.shift();
  if (top.type === 'bear_trap_offer') {
    pushLog(state, 'Saved Bear Trap for later.', 'info');
  } else if (top.type === 'feedback_offer') {
    pushLog(state, 'Saved Plot Icon for later.', 'info');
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

function maybeClearSmolderingCrash(state, loc) {
  if (
    isStoryActive(state, 'smoldering_crash') &&
    state.stories.smoldering_crash.targetLocationId === loc.id
  ) {
    state.stories.smoldering_crash.cleared = true;
    grantStoryReward(state, 'smoldering_crash', 'Cleared Smoldering Crash!');
  }
}

export function advanceTime(state, { useTripWire = false, useBonusTime = false } = {}) {
  if (!canAdvanceTime(state)) {
    return { ok: false, error: 'Finish marking all dice and resolving rewards first' };
  }
  if (useTripWire) {
    if (areTrapsBlocked(state)) {
      return { ok: false, error: 'Hack Alien Ship blocks Trap activations until cleared' };
    }
    const tw = state.traps.trip_wire;
    if (state.extraTurn || !tw || !tw.built || tw.usesLeft <= 0) {
      return { ok: false, error: 'Trip Wire cannot be used right now' };
    }
  }
  if (useBonusTime) {
    if (state.extraTurn || (state.bonusTime || 0) <= 0) {
      return { ok: false, error: 'No bonus Time icons available' };
    }
  }

  clearUndo(state);
  state.freeFocusCharges = 0;
  const loc = getCurrentLocation(state);

  // Activate Ally rescued this turn for subsequent turns (Rules p.3)
  if (state.allyRescuedThisTurn) {
    const a = state.allies[state.allyRescuedThisTurn];
    if (a && !a.crossedOut) a.active = true;
    state.allyRescuedThisTurn = null;
  }

  // Spend Time (or Trip Wire / Bonus Time / skip if Final Countdown extra turn)
  if (state.extraTurn) {
    // Extra turn costs no Time
  } else if (useTripWire) {
    state.traps.trip_wire.usesLeft--;
    pushLog(state, `Trip Wire spent instead of crossing out a Time icon at ${loc.name}!`, 'trap');
  } else if (useBonusTime) {
    state.bonusTime--;
    pushLog(state, `Spent 1 Bonus Time icon instead of Location Time (${state.bonusTime} left)!`, 'story');
  } else {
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
    if (loc.timeLeft >= 1 && isStoryActive(state, 'home_before_dark')) {
      state.stories.home_before_dark.cleared = true;
      grantStoryReward(state, 'home_before_dark', 'Cleared Home Before Dark!');
    }
    maybeClearSmolderingCrash(state, loc);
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
      maybeClearSmolderingCrash(state, loc);
      transitionAfterStartingLocation(state);
      return { ok: true };
    }
  }

  state.phase = 'roll';
  return { ok: true };
}

function transitionAfterStartingLocation(state) {
  state.currentLocationId = null;
  if (state.locationsCompleted >= state.locationOrder.length) {
    enterFinalShowdown(state);
  } else {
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

  let unusedTime = state.bonusTime || 0;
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
