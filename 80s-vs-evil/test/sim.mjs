// Headless simulation runner for The 80s vs Evil.
// Usage: node 80s-vs-evil/test/sim.mjs [games]

import {
  createGame,
  chooseLocation,
  rollStory,
  rollDice,
  useSmokeBomb,
  usePopularGirlHealth,
  confirmDamage,
  getLegalSpaces,
  getLegalTrapSlots,
  getAllUncircledTrapSlots,
  getSelectableRolledDice,
  getCurrentLocation,
  getSequentialPathInfo,
  getWolfmanProgress,
  getResourceAvailable,
  isAllyActive,
  spendFocus,
  spendStamina,
  spendSong,
  markDieInLocation,
  markDieOnTrap,
  discardDie,
  acceptBearTrap,
  resolvePendingChoice,
  markPendingDieInLocation,
  markPendingDieOnTrap,
  useFreeTrapCircle,
  skipPending,
  activateFinalCountdown,
  resolveOnceBitten,
  resolveReporterChoice,
  canAdvanceTime,
  advanceTime,
  calculateScore,
  canDieBePlaced,
} from '../src/engine.js';

function dist(a, b) {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
}

function pickBestSpace(state, value, useCrossbow = false) {
  const loc = getCurrentLocation(state);
  const spaces = getLegalSpaces(state, { useCrossbow });
  if (!spaces.length) return null;

  const seq = getSequentialPathInfo(loc);
  const wp = loc.isShowdown ? getWolfmanProgress(state) : null;
  const effVal = useCrossbow ? Math.min(6, value + 2) : value;

  let best = spaces[0];
  let bestScore = -1e9;

  for (const sp of spaces) {
    let sc = 0;
    // Check neighbors
    const nbs = [
      [sp.r - 1, sp.c],
      [sp.r + 1, sp.c],
      [sp.r, sp.c - 1],
      [sp.r, sp.c + 1],
    ]
      .map(([r, c]) => (r >= 0 && r < loc.rows && c >= 0 && c < loc.cols ? loc.cells[r][c] : null))
      .filter(Boolean);

    // Prefer continuing sequential path toward Ally
    if (!loc.isShowdown && !loc.allyRescued && loc.allyCell) {
      const touchesSeq = nbs.some(
        (n) =>
          n.type === 'door' ||
          (n.type === 'empty' &&
            n.value !== null &&
            seq.reached.has(`${n.r},${n.c}`) &&
            Math.abs(n.value - effVal) <= 1)
      );
      if (touchesSeq) {
        sc += 40 - dist(sp, loc.allyCell) * 5;
        if (nbs.some((n) => n.type === 'ally')) sc += 500;
      } else {
        sc -= dist(sp, loc.allyCell) * 2;
      }
    }

    // Prefer moving toward Boss and dealing damage / unique Silver Shavings in Final Showdown
    if (loc.isShowdown && loc.bossCells.length) {
      const bDist = Math.min(...loc.bossCells.map((b) => dist(sp, b)));
      sc += 30 - bDist * 3;
      if (bDist === 1) {
        if (effVal >= state.boss.def) sc += 120;
        if (!wp.uniqueNumbers.includes(effVal)) sc += 150;
      }
    }

    // Prefer hitting / defeating enemies
    for (const n of nbs) {
      if (n.type === 'enemy') {
        const e = loc.enemies[n.enemyIdx];
        if (!e.defeated && effVal >= (e.typeId === 'furkill' ? 4 : 5)) {
          sc += e.damage + 1 >= e.life ? 110 : 45;
        }
      }
      if ((n.type === 'upgrade' || n.type === 'plot') && !n.collected) {
        const iconNbs = [
          [n.r - 1, n.c],
          [n.r + 1, n.c],
          [n.r, n.c - 1],
          [n.r, n.c + 1],
        ]
          .map(([r, c]) => (r >= 0 && r < loc.rows && c >= 0 && c < loc.cols ? loc.cells[r][c] : null))
          .filter(Boolean);
        const matches = iconNbs.some((inb) => inb.type === 'empty' && inb.value === effVal);
        sc += matches ? (n.type === 'plot' ? 140 : 80) : 12;
      }
    }

    if (sc > bestScore) {
      bestScore = sc;
      best = sp;
    }
  }
  return best;
}

function playOneGame(seed) {
  const s = createGame({ seed });
  let guard = 0;

  while (s.phase !== 'game_over') {
    if (++guard > 2000) {
      throw new Error(`Runaway loop on seed ${seed}, phase=${s.phase}, pending=${JSON.stringify(s.pending)}`);
    }

    if (s.phase === 'choose_location') {
      const next = s.locationOrder.find((id) => !s.locations[id].completed);
      const r = chooseLocation(s, next);
      if (!r.ok) throw new Error(r.error);
      continue;
    }

    if (s.phase === 'roll_story') {
      const r = rollStory(s);
      if (!r.ok) throw new Error(r.error);
      continue;
    }

    if (s.phase === 'roll') {
      const r = rollDice(s);
      if (!r.ok) throw new Error(r.error);
      continue;
    }

    if (s.phase === 'resolve_damage') {
      while (s.pendingDamage.remaining > 0) {
        const hp = getResourceAvailable(s.hero.tracks.health);
        if (s.traps.smoke_bomb.built && s.traps.smoke_bomb.usesLeft > 0 && (hp <= 4 || s.pendingDamage.remaining >= 2)) {
          useSmokeBomb(s);
        } else if (isAllyActive(s, 'popular_girl') && getResourceAvailable(s.hero.tracks.song) > 0 && hp <= 2) {
          usePopularGirlHealth(s);
        } else {
          break;
        }
      }
      const r = confirmDamage(s);
      if (!r.ok) throw new Error(r.error);
      continue;
    }

    // Handle any pending rewards/choices (both showdown_setup and mark)
    if (s.pending.length > 0) {
      const top = s.pending[0];
      if (top.type === 'once_bitten_sacrifice') {
        const pick = top.allyIds.find((id) => id !== 'reporter') || top.allyIds[0];
        const r = resolveOnceBitten(s, pick);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'reporter_choice') {
        const pick = top.storyIds.includes('once_bitten') ? 'once_bitten' : top.storyIds[0];
        const r = resolveReporterChoice(s, pick);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'bear_trap_offer') {
        if (getLegalSpaces(s).length > 0) {
          const r = acceptBearTrap(s);
          if (!r.ok) throw new Error(r.error);
        } else {
          skipPending(s);
        }
      } else if (top.type === 'reward_choice') {
        const r = resolvePendingChoice(s, top.values[top.values.length - 1]);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'free_trap_circle') {
        const slots = getAllUncircledTrapSlots(s);
        if (slots.length) {
          const r = useFreeTrapCircle(s, slots[0].trapId, slots[0].slotIndex);
          if (!r.ok) throw new Error(r.error);
        } else {
          skipPending(s);
        }
      } else if (top.type === 'free_die') {
        const sp = pickBestSpace(s, top.value);
        if (sp) {
          const r = markPendingDieInLocation(s, sp.r, sp.c);
          if (!r.ok) throw new Error(r.error);
        } else {
          const tSlots = getLegalTrapSlots(s, top.value);
          if (tSlots.length) {
            markPendingDieOnTrap(s, tSlots[0].trapId, tSlots[0].slotIndex);
          } else {
            skipPending(s);
          }
        }
      }
      continue;
    }

    if (s.phase === 'mark') {
      if (canAdvanceTime(s)) {
        const loc = getCurrentLocation(s);
        // Use Final Countdown if out of time in Showdown!
        if (
          loc.isShowdown &&
          loc.timeLeft <= 1 &&
          !s.extraTurn &&
          s.traps.final_countdown.built &&
          s.traps.final_countdown.usesLeft > 0 &&
          !s.finalCountdownQueued
        ) {
          activateFinalCountdown(s);
        }
        // Spend Song in Final Showdown for extra mark if available and space exists
        if (
          loc.isShowdown &&
          getResourceAvailable(s.hero.tracks.song) > 0 &&
          getLegalSpaces(s).length > 0
        ) {
          const usedGood = s.dice.findIndex((d) => d.kind === 'good' && d.used);
          if (usedGood >= 0) {
            spendSong(s, usedGood);
            continue;
          }
        }
        const r = advanceTime(s);
        if (!r.ok) throw new Error(r.error);
        continue;
      }

      const selectable = getSelectableRolledDice(s);
      const dieIdx = selectable[0];
      const die = s.dice[dieIdx];

      // Occasionally build Traps with Good Dice in early locations
      const loc = getCurrentLocation(s);
      if (die.kind === 'good' && !loc.isShowdown) {
        const tSlots = getLegalTrapSlots(s, die.value);
        if (tSlots.length && (die.value <= 3 || loc.allyRescued)) {
          const r = markDieOnTrap(s, dieIdx, tSlots[0].trapId, tSlots[0].slotIndex);
          if (!r.ok) throw new Error(r.error);
          continue;
        }
      }

      // Use Crossbow in Showdown when adjacent to Wolfman/enemy and value is 3 or 4
      let useCrossbow = false;
      if (
        loc.isShowdown &&
        s.traps.crossbow.built &&
        s.traps.crossbow.usesLeft > 0 &&
        die.value >= 3 &&
        die.value <= 4 &&
        getLegalSpaces(s, { useCrossbow: true }).length > 0
      ) {
        useCrossbow = true;
      }

      // Occasionally spend Focus in Showdown if Jock is active and die is 4
      if (
        loc.isShowdown &&
        die.kind === 'good' &&
        die.value === 4 &&
        isAllyActive(s, 'jock') &&
        getResourceAvailable(s.hero.tracks.focus) > 0
      ) {
        spendFocus(s, dieIdx, 1);
      }

      const sp = pickBestSpace(s, die.value, useCrossbow);
      if (sp) {
        const r = markDieInLocation(s, dieIdx, sp.r, sp.c, { useCrossbow });
        if (!r.ok) throw new Error(r.error);
      } else if (die.kind === 'good' && getLegalTrapSlots(s, die.value).length > 0) {
        const t = getLegalTrapSlots(s, die.value)[0];
        const r = markDieOnTrap(s, dieIdx, t.trapId, t.slotIndex);
        if (!r.ok) throw new Error(r.error);
      } else if (!canDieBePlaced(s, die)) {
        const r = discardDie(s, dieIdx);
        if (!r.ok) throw new Error(r.error);
      } else {
        throw new Error(`Stuck on die ${JSON.stringify(die)}`);
      }
    }
  }

  return {
    outcome: s.outcome,
    endReason: s.endReason,
    score: calculateScore(s).total,
    turns: s.stats.turnsPlayed,
    allies: Object.values(s.allies).filter((a) => a.rescued).length,
    enemies: s.stats.enemiesDefeated,
    traps: s.stats.trapsBuilt,
  };
}

const totalGames = Number(process.argv[2]) || 500;
let wins = 0;
let winHealth = 0;
let winSilver = 0;
let lossHealth = 0;
let lossTime = 0;
let scoreSum = 0;
let bestScore = 0;

for (let i = 1; i <= totalGames; i++) {
  const res = playOneGame(i * 9973);
  if (res.outcome === 'victory') {
    wins++;
    scoreSum += res.score;
    if (res.score > bestScore) bestScore = res.score;
    if (res.endReason === 'boss_health') winHealth++;
    if (res.endReason === 'silver_shavings') winSilver++;
  } else {
    if (res.endReason === 'health') lossHealth++;
    if (res.endReason === 'time') lossTime++;
  }
}

console.log(
  `Simulated ${totalGames} games: ${wins} wins (${((wins / totalGames) * 100).toFixed(1)}%) — ` +
    `Boss HP wins: ${winHealth}, Silver Shavings wins: ${winSilver} | ` +
    `Losses: ${lossHealth} health, ${lossTime} time | ` +
    `Avg win score: ${wins ? (scoreSum / wins).toFixed(1) : 0}, Best: ${bestScore}`
);
