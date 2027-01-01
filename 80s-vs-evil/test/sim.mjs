// Headless simulation runner for The 80s vs Evil (tests all adventures + Mix & Match).
// Usage: node 80s-vs-evil/test/sim.mjs [gamesPerAdventure]

import {
  createGame,
  chooseLocation,
  rollStory,
  rollDice,
  useSmokeBomb,
  usePopularGirlHealth,
  useOilSlick,
  useStrobeLights,
  useMarbles,
  useFlare,
  usePowerBallads,
  useSmolderingCrossOut,
  confirmDamage,
  getLegalSpaces,
  getLegalTrapSlots,
  getAllUncircledTrapSlots,
  getSelectableRolledDice,
  getCurrentLocation,
  getSequentialPathInfo,
  getWolfmanProgress,
  getResourceAvailable,
  getEffectiveEnemyDef,
  getEffectiveBossDef,
  areTrapsBlocked,
  isAllyActive,
  spendFocus,
  spendSong,
  useMonsterKid,
  usePumpUpTheJam,
  useSteelCage,
  acceptFeedback,
  resolveAbduct,
  resolveImaginingThings,
  resolveAskCrushOut,
  resolveDominate,
  resolveArcadeKid,
  resolveMallrat,
  resolveJingleBells,
  resolveTickTickBoom,
  resolveTechUpgrade,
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
import { ENEMIES } from '../src/content.js';

function dist(a, b) {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
}

function pickBestSpace(state, value, opts = {}) {
  const loc = getCurrentLocation(state);
  const spaces = getLegalSpaces(state, opts);
  if (!spaces.length) return null;

  const seq = getSequentialPathInfo(loc);
  const wp = loc.isShowdown ? getWolfmanProgress(state) : null;
  const effVal = opts.useCrossbow ? Math.min(6, value + 2) : value;
  const effBossDef = getEffectiveBossDef(state);

  let best = spaces[0];
  let bestScore = -1e9;

  for (const sp of spaces) {
    let sc = 0;
    const nbs = [
      [sp.r - 1, sp.c],
      [sp.r + 1, sp.c],
      [sp.r, sp.c - 1],
      [sp.r, sp.c + 1],
    ]
      .map(([r, c]) => (r >= 0 && r < loc.rows && c >= 0 && c < loc.cols ? loc.cells[r][c] : null))
      .filter(Boolean);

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

    if (loc.isShowdown && loc.bossCells.length) {
      const bDist = Math.min(...loc.bossCells.map((b) => dist(sp, b)));
      sc += 30 - bDist * 3;
      if (bDist === 1) {
        if (effVal >= effBossDef) sc += 160;
        if (state.boss.silverShavingsBase && !wp.uniqueNumbers.includes(effVal)) sc += 150;
      }
    }

    for (const n of nbs) {
      if (n.type === 'enemy') {
        const e = loc.enemies[n.enemyIdx];
        const def = getEffectiveEnemyDef(state, e.typeId);
        if (!e.defeated && effVal >= def) {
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

function playOneGame(options) {
  const s = createGame(options);
  let guard = 0;

  while (s.phase !== 'game_over') {
    if (++guard > 2500) {
      throw new Error(`Runaway loop on ${JSON.stringify(options)}, phase=${s.phase}, pending=${JSON.stringify(s.pending)}`);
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

    if (s.phase === 'resolve_damage') {
      const blocked = areTrapsBlocked(s);
      if (
        !blocked &&
        s.traps.strobe_lights &&
        s.traps.strobe_lights.built &&
        s.traps.strobe_lights.usesLeft > 0 &&
        s.pendingDamage.remaining >= 2
      ) {
        const hiEvil = s.dice
          .filter((d) => d.kind === 'evil' && !(s.strobeIgnoredEvilIds || []).includes(d.id))
          .sort((a, b) => b.value - a.value)[0];
        if (hiEvil) useStrobeLights(s, hiEvil.id);
      }
      if (
        !blocked &&
        s.traps.flare &&
        s.traps.flare.built &&
        s.traps.flare.usesLeft > 0 &&
        s.pendingDamage.remaining >= 1
      ) {
        const hiEvil = s.dice.filter((d) => d.kind === 'evil').sort((a, b) => b.value - a.value)[0];
        const loGood = s.dice.filter((d) => d.kind === 'good').sort((a, b) => a.value - b.value)[0];
        if (hiEvil && loGood && loGood.value < hiEvil.value) {
          useFlare(s, hiEvil.id, loGood.id);
        }
      }
      if (
        !blocked &&
        s.traps.marbles &&
        s.traps.marbles.built &&
        s.traps.marbles.usesLeft > 0 &&
        s.pendingDamage.remaining >= 2
      ) {
        const hiEvil = s.dice.filter((d) => d.kind === 'evil').sort((a, b) => b.value - a.value)[0];
        if (hiEvil && hiEvil.value >= 5) useMarbles(s, hiEvil.id);
      }
      if (
        !blocked &&
        s.traps.oil_slick &&
        s.traps.oil_slick.built &&
        s.traps.oil_slick.usesLeft > 0 &&
        s.pendingDamage.remaining >= 2 &&
        s.dice.some((d) => d.kind === 'evil' && d.value >= 4)
      ) {
        useOilSlick(s);
      }
      while (s.pendingDamage.remaining > 0) {
        const hp = getResourceAvailable(s.hero.tracks.health);
        if (!blocked && s.traps.smoke_bomb && s.traps.smoke_bomb.built && s.traps.smoke_bomb.usesLeft > 0 && (hp <= 4 || s.pendingDamage.remaining >= 2)) {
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

    if (s.pending.length > 0) {
      const top = s.pending[0];
      if (top.type === 'smoldering_cross_out') {
        const loc = getCurrentLocation(s);
        let picked = null;
        for (let r = loc.rows - 1; r >= 0 && !picked; r--) {
          for (let c = loc.cols - 1; c >= 0 && !picked; c--) {
            const cell = loc.cells[r][c];
            if (cell && cell.type === 'empty' && cell.value === null) picked = { r, c };
          }
        }
        if (!picked) throw new Error('No empty cell for Smoldering Crash');
        const res = useSmolderingCrossOut(s, picked.r, picked.c);
        if (!res.ok) throw new Error(res.error);
      } else if (top.type === 'tick_tick_boom_time') {
        const pick = top.locationIds[0];
        const res = resolveTickTickBoom(s, pick);
        if (!res.ok) throw new Error(res.error);
      } else if (top.type === 'jingle_bells_choice') {
        const pick = top.enemyIds.includes(s.bossId) ? s.bossId : top.enemyIds[0];
        const res = resolveJingleBells(s, pick);
        if (!res.ok) throw new Error(res.error);
      } else if (top.type === 'mallrat_choice') {
        const res = resolveMallrat(s, 'focus');
        if (!res.ok) throw new Error(res.error);
      } else if (top.type === 'tech_upgrade_choice') {
        const res = resolveTechUpgrade(s, top.trapIds[0]);
        if (!res.ok) throw new Error(res.error);
      } else if (top.type === 'once_bitten_sacrifice') {
        const pick = top.allyIds.find((id) => id !== 'reporter') || top.allyIds[0];
        const r = resolveOnceBitten(s, pick);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'abduct_ally') {
        const r = resolveAbduct(s, top.allyIds[0]);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'imagining_things_discard') {
        const lowIdx = s.dice.findIndex((d) => d.kind === 'good' && !d.used && !d.discarded && d.value <= 3);
        const r = resolveImaginingThings(s, lowIdx);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'ask_crush_out_reduce') {
        const goodIdx = s.dice.findIndex((d) => d.kind === 'good' && !d.used && !d.discarded);
        const r = resolveAskCrushOut(s, goodIdx);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'dracula_dominate') {
        const goodIdx = s.dice.findIndex((d) => d.kind === 'good' && !d.used && !d.discarded);
        const r = goodIdx >= 0 ? resolveDominate(s, { dieIndex: goodIdx }) : resolveDominate(s, { takeDamage: true });
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'arcade_kid_choice') {
        const r = resolveArcadeKid(s, getResourceAvailable(s.hero.tracks.health) <= 4 ? 'health' : 'focus');
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'feedback_offer') {
        const r = acceptFeedback(s);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'reporter_choice') {
        const pick = top.storyIds.includes('once_bitten') ? 'once_bitten' : top.storyIds[0];
        const r = resolveReporterChoice(s, pick);
        if (!r.ok) throw new Error(r.error);
      } else if (top.type === 'bear_trap_offer') {
        if (!areTrapsBlocked(s) && getLegalSpaces(s).length > 0) {
          const r = acceptBearTrap(s);
          if (!r.ok) throw new Error(r.error);
        } else {
          skipPending(s);
        }
      } else if (top.type === 'reward_choice') {
        if (!areTrapsBlocked(s) && !top.doubled && s.traps.steel_cage && s.traps.steel_cage.built && s.traps.steel_cage.usesLeft > 0) {
          useSteelCage(s);
        }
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
        const sp = pickBestSpace(s, top.value, { adjacentTo: top.adjacentTo || null });
        if (sp) {
          const r = markPendingDieInLocation(s, sp.r, sp.c);
          if (!r.ok) throw new Error(r.error);
        } else if (!top.noTrap && getLegalTrapSlots(s, top.value).length > 0) {
          const tSlots = getLegalTrapSlots(s, top.value);
          markPendingDieOnTrap(s, tSlots[0].trapId, tSlots[0].slotIndex);
        } else {
          skipPending(s);
        }
      }
      continue;
    }

    if (s.phase === 'roll') {
      const r = rollDice(s);
      if (!r.ok) throw new Error(r.error);
      continue;
    }

    if (s.phase === 'mark') {
      const loc = getCurrentLocation(s);
      const blocked = areTrapsBlocked(s);

      if (canAdvanceTime(s)) {
        if (
          !blocked &&
          loc.isShowdown &&
          loc.timeLeft <= 1 &&
          !s.extraTurn &&
          s.traps.final_countdown &&
          s.traps.final_countdown.built &&
          s.traps.final_countdown.usesLeft > 0 &&
          !s.finalCountdownQueued
        ) {
          activateFinalCountdown(s);
        }
        if (
          loc.isShowdown &&
          getResourceAvailable(s.hero.tracks.song) > 0 &&
          getLegalSpaces(s).length > 0
        ) {
          if (s.hero.abilityId === 'turn_it_up') {
            const usedIdxs = s.dice.map((d, i) => (d.used ? i : -1)).filter((i) => i >= 0).slice(0, 2);
            if (usedIdxs.length) {
              spendSong(s, usedIdxs);
              continue;
            }
          } else {
            const usedGood = s.dice.findIndex((d) => d.kind === 'good' && d.used);
            if (usedGood >= 0) {
              spendSong(s, usedGood);
              continue;
            }
          }
        }
        const useTripWire =
          !blocked &&
          loc.isShowdown &&
          loc.timeLeft <= 1 &&
          !s.extraTurn &&
          s.traps.trip_wire &&
          s.traps.trip_wire.built &&
          s.traps.trip_wire.usesLeft > 0;
        const useBonusTime = !useTripWire && loc.isShowdown && loc.timeLeft <= 1 && !s.extraTurn && s.bonusTime > 0;
        const r = advanceTime(s, { useTripWire, useBonusTime });
        if (!r.ok) throw new Error(r.error);
        continue;
      }

      // Use Power Ballads as soon as built to unlock remaining Health upgrades
      if (
        !blocked &&
        s.traps.power_ballads &&
        s.traps.power_ballads.built &&
        s.traps.power_ballads.usesLeft > 0 &&
        s.hero.tracks.health.groups.some((g) => !g.unlocked)
      ) {
        usePowerBallads(s, 'health');
        continue;
      }

      // Use Pump Up The Jam in Final Showdown when multiple low Good Dice exist
      if (
        !blocked &&
        loc.isShowdown &&
        s.traps.pump_up_the_jam &&
        s.traps.pump_up_the_jam.built &&
        s.traps.pump_up_the_jam.usesLeft > 0 &&
        s.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded && d.value <= 4).length >= 2
      ) {
        usePumpUpTheJam(s);
        continue;
      }

      // Use Monster Kid if an unused Good die is low (1-2) and an Evil die is 5-6 in Showdown
      if (
        loc.isShowdown &&
        isAllyActive(s, 'monster_kid') &&
        !s.monsterKidUsedThisTurn
      ) {
        const lowGood = s.dice.findIndex((d) => d.kind === 'good' && !d.used && !d.discarded && d.value <= 2);
        const hiEvil = s.dice.findIndex((d) => d.kind === 'evil' && d.value >= 5);
        if (lowGood >= 0 && hiEvil >= 0) {
          useMonsterKid(s, lowGood, hiEvil);
          continue;
        }
      }

      const selectable = getSelectableRolledDice(s);
      const dieIdx = selectable[0];
      const die = s.dice[dieIdx];

      if (die.kind === 'good' && !loc.isShowdown) {
        const tSlots = getLegalTrapSlots(s, die.value);
        if (tSlots.length && (die.value <= 3 || loc.allyRescued)) {
          const r = markDieOnTrap(s, dieIdx, tSlots[0].trapId, tSlots[0].slotIndex);
          if (!r.ok) throw new Error(r.error);
          continue;
        }
      }

      let useCrossbow = false;
      if (
        !blocked &&
        loc.isShowdown &&
        s.traps.crossbow &&
        s.traps.crossbow.built &&
        s.traps.crossbow.usesLeft > 0 &&
        die.value >= 3 &&
        die.value <= 4 &&
        getLegalSpaces(s, { useCrossbow: true }).length > 0
      ) {
        useCrossbow = true;
      }

      let useSilverBullet = false;
      if (
        !blocked &&
        !useCrossbow &&
        loc.isShowdown &&
        s.traps.silver_bullet &&
        s.traps.silver_bullet.built &&
        s.traps.silver_bullet.usesLeft > 0 &&
        die.value >= 5 &&
        getLegalSpaces(s, { useSilverBullet: true }).length > 0
      ) {
        useSilverBullet = true;
      }

      if (
        loc.isShowdown &&
        die.kind === 'good' &&
        die.value === 4 &&
        isAllyActive(s, 'jock') &&
        getResourceAvailable(s.hero.tracks.focus) > 0
      ) {
        spendFocus(s, dieIdx, 1);
      }

      const sp = pickBestSpace(s, die.value, { useCrossbow, useSilverBullet });
      if (sp) {
        const r = markDieInLocation(s, dieIdx, sp.r, sp.c, { useCrossbow, useSilverBullet });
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
  };
}

function runSuite(label, count, makeOpts) {
  let wins = 0;
  let winHealth = 0;
  let winSilver = 0;
  let lossHealth = 0;
  let lossTime = 0;
  let scoreSum = 0;
  let bestScore = 0;

  for (let i = 1; i <= count; i++) {
    const res = playOneGame(makeOpts(i * 9973));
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
    `[${label}] ${count} games: ${wins} wins (${((wins / count) * 100).toFixed(1)}%) — ` +
      `HP KO: ${winHealth}, Silver Shavings: ${winSilver} | ` +
      `Losses: ${lossHealth} health, ${lossTime} time | ` +
      `Avg win: ${wins ? (scoreSum / wins).toFixed(1) : 0}, Best: ${bestScore}`
  );
}

const perAdv = Number(process.argv[2]) || 500;
runSuite('Weird Guy vs Wolfman', perAdv, (seed) => ({ adventureId: 'weird_guy_wolfman', seed }));
runSuite('Rocker vs Alien Invader', perAdv, (seed) => ({ adventureId: 'rocker_alien_invader', seed }));
runSuite('Rebel vs Dracula', perAdv, (seed) => ({ adventureId: 'rebel_dracula', seed }));
runSuite("Lil' Sister vs Wolfman (Drive-In)", perAdv, (seed) => ({ adventureId: 'lil_sister_wolfman', seed }));
runSuite('Clerk vs Mecha-Doom', perAdv, (seed) => ({ adventureId: 'clerk_mecha_doom', seed }));
runSuite("Mix & Match (Clerk vs Wolfman @ Drive-In)", Math.min(200, perAdv), (seed) => ({
  customMix: true,
  heroId: 'clerk',
  locationIds: ['skate_rink', 'fair_diner', 'q_mart'],
  trapIds: ['jingle_bells', 'flare', 'zap_pool', 'power_ballads'],
  storyIds: ['tick_tick_boom', 'bully_brigade', 'smoldering_crash'],
  bossId: 'wolfman',
  showdownId: 'drive_in',
  seed,
}));
