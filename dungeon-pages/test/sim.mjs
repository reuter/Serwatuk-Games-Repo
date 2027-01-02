// Fuzz / headless game simulator for Dungeon Pages (Core Set + Year-Long Batches).
// Plays N games across all Hero×Region pairs with a tactical heuristic bot
// to exercise full runs (minor dungeons, sequential XP, weapons, relics, bosses, victories).
// Run: node dungeon-pages/test/sim.mjs 500

import { HERO_LIST, REGION_LIST, HEROES, REGIONS } from '../src/content.js';
import {
  createGame,
  canEnterDungeon,
  enterDungeon,
  rollDice,
  resolveMonsterAttacks,
  resolvePending,
  activateDieOnCell,
  useHealthPotion,
  useIntellectPotion,
  useStrengthPotion,
  useCoin,
  chooseReward,
  getValidTargets,
  getHealthSummary,
  getOpenRockChutes,
  getUnbridgedChasms,
  getOpenUnderwaterCells,
  getForceMarkTargets,
  getWyrmEggTargets,
  getSwarmingNestTargets,
  getMonstersAdjacentToCell,
  getMonsterDefValue,
  previewMonsterAttacks,
  previewPlacement,
  concedeDungeon,
  DIRS_ORTHO,
  isCellNormallyMarkable,
  getCell,
} from '../src/engine.js';

const GAMES = Number(process.argv[2] || 500);

let seed = 0x9e3779b9;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function rngDie() {
  return Math.floor(rand() * 6) + 1;
}

let wins = 0;
let losses = 0;
let totalTurns = 0;
let maxXp = 0;
let totalDungeonsCleared = 0;

for (let g = 0; g < GAMES; g++) {
  const heroId = HERO_LIST[g % HERO_LIST.length];
  const regionId = REGION_LIST[Math.floor(g / HERO_LIST.length) % REGION_LIST.length];
  let s = createGame(heroId, regionId);
  const region = REGIONS[regionId];

  let safety = 0;
  while (s.phase !== 'victory' && s.phase !== 'defeat') {
    if (++safety > 4000) {
      throw new Error(`Runaway loop in game ${g} (${heroId} vs ${regionId}) phase=${s.phase} pending=${JSON.stringify(s.turn.pending)}`);
    }

    // Pop health potions when low on HP, and pop intellect/strength potions immediately
    const hp = getHealthSummary(s);
    if (s.items.health_potion > 0 && hp.nextLockedIdx !== -1 && hp.remaining <= 5) {
      const nextS = useHealthPotion(s);
      if (nextS !== s) {
        s = nextS;
        continue;
      }
    }
    if ((s.items.intellect_potion || 0) > 0) {
      const nextS = useIntellectPotion(s);
      if (nextS !== s) {
        s = nextS;
        continue;
      }
    }
    if ((s.items.strength_potion || 0) > 0 && s.dungeon && !s.dungeon.strengthBreak && s.turn.pending.length === 0) {
      const nextS = useStrengthPotion(s);
      if (nextS !== s) {
        s = nextS;
        continue;
      }
    }

    if (s.phase === 'select_dungeon') {
      const open = region.dungeons.filter((d) => canEnterDungeon(s, d.id));
      open.sort((a, b) => a.evilDice - b.evilDice);
      s = enterDungeon(s, open[0].id);
      continue;
    }

    if (s.phase === 'reward_choice') {
      const hero = HEROES[heroId];
      // Prefer weapons first, then relics
      const w = hero.weapons.filter((x) => !s.weapons.includes(x.id) && x.xp <= s.xp).sort((a, b) => b.xp - a.xp)[0];
      const r = hero.relics.filter((x) => !s.relics[x.id]?.unlocked && x.xp <= s.xp).sort((a, b) => b.xp - a.xp)[0];
      if (w) s = chooseReward(s, 'weapon', w.id);
      else if (r) s = chooseReward(s, 'relic', r.id);
      else s = chooseReward(s, 'skip');
      continue;
    }

    if (s.turn.pending.length > 0) {
      const p = s.turn.pending[0];
      if (p.type === 'damage_mitigate') {
        if (p.maestroDmg > 0 && s.items.coin > 0) {
          s = resolvePending(s, { type: 'maestro_coin' }, rngDie);
        } else {
          s = resolvePending(s, { type: 'accept' }, rngDie);
        }
      } else if (p.type === 'poison_dart') {
        const u = s.dice.find((d) => d.status === 'unused');
        s = resolvePending(s, u ? { choice: 'discard', dieId: u.id } : { choice: 'damage' }, rngDie);
      } else if (p.type === 'spike_pit') {
        if (p.rolledVal === 3 && s.items.coin > 0) {
          s = useCoin(s, 'spike_pit', -1);
        } else {
          s = resolvePending(s, { choice: 'confirm' }, rngDie);
        }
      } else if (p.type === 'underwater') {
        const ug = s.dice.find((d) => d.kind === 'good' && d.status === 'unused');
        s = resolvePending(s, ug ? { choice: 'reduce_good', dieId: ug.id } : { choice: 'damage' }, rngDie);
      } else if (p.type === 'shifting_tiles' || p.type === 'splatter_plant') {
        const adj = DIRS_ORTHO.map(([dr, dc]) => ({ r: p.originR + dr, c: p.originC + dc })).filter((c) =>
          isCellNormallyMarkable(s, c.r, c.c)
        );
        s = resolvePending(s, adj[0], rngDie);
      } else if (p.type === 'sliding_wall') {
        const adj = DIRS_ORTHO.map(([dr, dc]) => ({ r: p.originR + dr, c: p.originC + dc })).filter((c) => {
          const cell = getCell(s.dungeon, c.r, c.c);
          return cell && cell.type === 'empty' && cell.mark === null && !cell.crushed;
        });
        s = resolvePending(s, adj[0], rngDie);
      } else if (p.type === 'force_mark') {
        const tgts = getForceMarkTargets(s, p.monsterId, p.val);
        s = resolvePending(s, tgts.length ? tgts[0] : { r: -1, c: -1 }, rngDie);
      } else if (p.type === 'wyrm_egg') {
        const tgts = getWyrmEggTargets(s);
        s = resolvePending(s, tgts.length ? tgts[0] : { choice: 'skip' }, rngDie);
      } else if (p.type === 'snap_trap_mark') {
        const adj = DIRS_ORTHO.map(([dr, dc]) => ({ r: p.garethR + dr, c: p.garethC + dc })).filter((c) =>
          isCellNormallyMarkable(s, c.r, c.c)
        );
        s = resolvePending(s, adj.length ? adj[0] : { choice: 'damage' }, rngDie);
      } else if (p.type === 'pressure_plate' || p.type === 'vodan_chute') {
        const chutes = getOpenRockChutes(s.dungeon);
        s = resolvePending(s, chutes[0], rngDie);
      } else if (p.type === 'lever_bridge') {
        const chasms = getUnbridgedChasms(s.dungeon);
        s = resolvePending(s, chasms[0], rngDie);
      } else if (p.type === 'area_follow') {
        const adj = DIRS_ORTHO.map(([dr, dc]) => ({ r: p.originR + dr, c: p.originC + dc })).filter((c) =>
          isCellNormallyMarkable(s, c.r, c.c)
        );
        s = resolvePending(s, adj.length ? adj[0] : { choice: 'skip' }, rngDie);
      } else if (p.type === 'repeat_mark') {
        const wId = p.lockWeaponId || s.selectedWeaponId;
        const tgts = getValidTargets(s, wId, p.val);
        s = resolvePending(s, tgts.length ? { ...tgts[0], weaponId: wId } : { choice: 'skip' }, rngDie);
      } else if (p.type === 'frozen_guardian_discard') {
        const ug = s.dice.find((d) => d.kind === 'good' && d.status === 'unused');
        s = resolvePending(s, { dieId: ug.id }, rngDie);
      } else if (p.type === 'king_tritus') {
        const ug = s.dice.find((d) => d.kind === 'good' && d.status === 'unused');
        const uws = getOpenUnderwaterCells(s);
        if (ug && uws.length > 0) {
          s = resolvePending(s, { choice: 'spend_good', dieId: ug.id, r: uws[0].r, c: uws[0].c }, rngDie);
        } else {
          s = resolvePending(s, { choice: 'damage' }, rngDie);
        }
      } else if (p.type === 'swarming_nest') {
        const tgts = getSwarmingNestTargets(s);
        s = resolvePending(s, tgts.length ? tgts[0] : { r: -1, c: -1 }, rngDie);
      } else if (p.type === 'frozen_orc_discard') {
        const u = s.dice.find((d) => d.status === 'unused');
        s = resolvePending(s, { dieId: u.id }, rngDie);
      } else if (p.type === 'iron_crest' || p.type === 'jade_crest' || p.type === 'scarlet_crest' || p.type === 'ivory_crest') {
        s = resolvePending(s, { choice: 'skip' }, rngDie);
      } else {
        throw new Error(`Unhandled pending type: ${p.type}`);
      }
      continue;
    }

    if (s.phase === 'pre_roll') {
      totalTurns++;
      s = rollDice(s, rngDie);
      continue;
    }

    if (s.phase === 'monster_phase') {
      // Spend coins if 1 coin saves >= 1 damage
      if (s.items.coin > 0) {
        const baseDmg = previewMonsterAttacks(s).totalDamage;
        let saved = false;
        if (baseDmg > 0) {
          for (const d of s.dice.filter((x) => x.kind === 'evil' && x.status === 'unused' && x.val > 1)) {
            const testS = useCoin(s, d.id, -1);
            if (previewMonsterAttacks(testS).totalDamage < baseDmg) {
              s = testS;
              saved = true;
              break;
            }
          }
        }
        if (saved) continue;
      }
      s = resolveMonsterAttacks(s, rngDie);
      continue;
    }

    if (s.phase === 'explore') {
      const unused = s.dice.filter((d) => d.status === 'unused');
      if (unused.length === 0) throw new Error('Explore phase with 0 unused dice');

      const aliveBosses = s.dungeon.isBoss ? s.dungeon.monsters.filter((m) => !m.defeated && m.slot === 'boss') : [];
      const aliveMonsters = s.dungeon.monsters.filter((m) => !m.defeated);

      let best = null;
      let bestScore = -1e9;

      for (const d of unused) {
        for (const wId of s.weapons) {
          const optList = [{}];
          if (s.items.key > 0) optList.push({ key: true });
          if (s.items.teleport_potion > 0) optList.push({ teleport: true });
          for (const opts of optList) {
            const tgts = getValidTargets(s, wId, d.val, { ...opts, dieKind: d.kind, dieId: d.id });
            for (const t of tgts) {
              const prev = previewPlacement(s, t.r, t.c, d.val);
              let score = 0;
              if (prev.snapTrapLethal) score -= 90000;
              else if (prev.bossIncomplete) score -= 50000;
              else if (prev.completes && prev.sequential) score += 2000;
              else if (prev.completes) score += 120;

              // Disarm Snap Traps with 6!
              const cell = s.dungeon.cells[t.r][t.c];
              if (cell.type === 'trap' && (region.trap.baseId || region.trap.id) === 'snap_trap' && d.val >= 6) {
                score += 600;
              }

              // Attack adjacent monsters!
              const adjMons = getMonstersAdjacentToCell(s.dungeon, t.r, t.c);
              for (const m of adjMons) {
                if (d.val >= getMonsterDefValue(s, m)) {
                  score += m.slot === 'boss' ? 400 : 180;
                }
              }

              // Prefer sequential neighbors
              let seqNb = false;
              for (const [dr, dc] of DIRS_ORTHO) {
                const nb = getCell(s.dungeon, t.r + dr, t.c + dc);
                if (nb && nb.mark !== null && (nb.wild || Math.abs(nb.mark - d.val) <= 1)) seqNb = true;
              }
              if (seqNb) score += 35;

              // Move toward boss if boss alive, else toward chest
              const goal = aliveBosses.length > 0 ? aliveBosses[0].cells[0] : (aliveMonsters.length > 0 ? aliveMonsters[0].cells[0] : s.dungeon.chest);
              const dist = Math.abs(t.r - goal.r) + Math.abs(t.c - goal.c);
              score -= dist * 4;

              if (cell.type === 'trap' && d.val < region.trap.disarm) score -= 45;
              score += rand() * 2;
              if (score > bestScore) {
                bestScore = score;
                best = { dieId: d.id, wId, r: t.r, c: t.c, opts };
              }
            }
          }
        }
      }

      if (best) {
        s = activateDieOnCell(s, best.dieId, best.wId, best.r, best.c, best.opts, rngDie);
      } else {
        s = concedeDungeon(s);
      }
    }
  }

  totalDungeonsCleared += Object.keys(s.completedDungeons).length;
  if (s.phase === 'victory') wins++;
  else losses++;
  if (s.xp > maxXp) maxXp = s.xp;
}

console.log(
  `Simulated ${GAMES} games across all ${HERO_LIST.length * REGION_LIST.length} Hero×Region pairs: ${wins} wins, ${losses} losses (${((wins / GAMES) * 100).toFixed(1)}% win rate), avg ${(totalDungeonsCleared / GAMES).toFixed(2)} dungeons cleared, avg ${(totalTurns / GAMES).toFixed(1)} turns/game, max XP ${maxXp}.`
);
