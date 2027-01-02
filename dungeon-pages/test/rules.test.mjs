import test from 'node:test';
import assert from 'node:assert/strict';
import { HEROES, HERO_LIST, REGIONS, REGION_LIST, parseDungeonGrid } from '../src/content.js';
import {
  createGame,
  migrateState,
  canEnterDungeon,
  enterDungeon,
  rollDice,
  resolveMonsterAttacks,
  resolveDamageMitigation,
  resolvePending,
  activateDieOnCell,
  useCoin,
  useHealthPotion,
  useIntellectPotion,
  usePoisonPotion,
  useSpeedPotion,
  useStrengthPotion,
  useHeroAbility,
  useRelic,
  useWeaponReroll,
  useWeaponSplit,
  useXpReroll,
  chooseReward,
  getValidTargets,
  getEffectiveWeaponRange,
  getHealthSummary,
  getMonsterDefValue,
  getFairyEligibleItems,
  getForceMarkTargets,
  getWyrmEggTargets,
  getLuckyHelmTargets,
  getAdjacentToMarkedTargets,
  getChalkTargets,
  getCursedOrbColumns,
  getSwarmingNestTargets,
  getCompletedColumns,
  hasComboDiceInPool,
  hasDoublesInPool,
  evaluateDungeonPath,
  previewMonsterAttacks,
  previewPlacement,
  undo,
  canUndo,
} from '../src/engine.js';

function seqRng(vals) {
  let i = 0;
  return () => vals[i++ % vals.length];
}

test('All 24 heroes and 24 regions (120 dungeons) parse cleanly with doors, chests, and valid grids', () => {
  assert.equal(HERO_LIST.length, 24);
  assert.equal(REGION_LIST.length, 24);

  for (const hId of HERO_LIST) {
    const h = HEROES[hId];
    assert.equal(h.weapons.length, 4, `${hId} should have 4 weapons`);
    assert.equal(h.relics.length, 4, `${hId} should have 4 relics`);
    assert.equal(h.xpBonuses.length, 5, `${hId} should have 5 XP bonuses`);
    assert.ok(h.healthGroups.length >= 6, `${hId} health groups`);
  }

  let totalDungeons = 0;
  for (const rId of REGION_LIST) {
    const r = REGIONS[rId];
    assert.equal(r.dungeons.length, 5, `${rId} should have 4 minor + 1 boss`);
    assert.equal(r.dungeons.filter((d) => d.isBoss).length, 1);
    for (const d of r.dungeons) {
      totalDungeons++;
      const parsed = parseDungeonGrid(d, r);
      assert.equal(parsed.height, 6, `${d.id} height`);
      assert.ok(parsed.door, `${d.id} must have a Door`);
      assert.ok(parsed.chest, `${d.id} must have a Treasure Chest`);
      if (d.isBoss) {
        const bosses = parsed.monsters.filter((m) => m.slot === 'boss');
        assert.ok(bosses.length >= 1, `${d.id} must have at least 1 boss`);
      }
    }
  }
  assert.equal(totalDungeons, 120);
});

test('Mix & Match: any of the 24 heroes can pair with any of the 24 regions (576 combos)', () => {
  for (const hId of HERO_LIST) {
    for (const rId of REGION_LIST) {
      const s = createGame(hId, rId);
      assert.equal(s.heroId, hId);
      assert.equal(s.regionId, rId);
      assert.equal(s.phase, 'select_dungeon');
      const region = REGIONS[rId];
      // Minor dungeons selectable, boss locked
      for (const d of region.dungeons) {
        assert.equal(canEnterDungeon(s, d.id), !d.isBoss);
      }
    }
  }
});

test('Wandering Monsters trigger on natural Evil doubles (not Good doubles, not single Evil die)', () => {
  // Single Evil Die (The Cave): doubles impossible even if Good == Evil
  let s = createGame('zafinn', 'highmount');
  s = enterDungeon(s, 'the_cave');
  const hp0 = getHealthSummary(s).remaining;
  s = rollDice(s, seqRng([2, 2])); // Good=2, Evil=2 (Guardian triggers on 5+)
  assert.equal(s.turn.wanderingTriggered, false);
  assert.equal(getHealthSummary(s).remaining, hp0);
  assert.equal(s.phase, 'explore');

  // Two Evil Dice (The Crypt): natural doubles on Evil -> 1 damage
  let s2 = createGame('zafinn', 'highmount');
  s2 = enterDungeon(s2, 'the_crypt');
  const hp2 = getHealthSummary(s2).remaining;
  s2 = rollDice(s2, seqRng([1, 2, 2])); // Good=1, Evil=2,2
  assert.equal(s2.turn.wanderingTriggered, true);
  assert.equal(getHealthSummary(s2).remaining, hp2 - 1);
});

test('Coins can modify dice to avoid Monster Attacks before resolving Monster Phase', () => {
  let s = createGame('zafinn', 'highmount');
  s.items.coin = 2;
  s = enterDungeon(s, 'the_cave'); // 1 Guardian (trigger 5+)
  const hp0 = getHealthSummary(s).remaining;
  s = rollDice(s, seqRng([3, 5])); // Good=3, Evil=5 -> Guardian threatens 1 DMG
  assert.equal(s.phase, 'monster_phase');
  assert.equal(previewMonsterAttacks(s).totalDamage, 1);

  // Spend 1 coin to lower Evil 5 -> 4
  s = useCoin(s, 'e0', -1);
  assert.equal(previewMonsterAttacks(s).totalDamage, 0);

  s = resolveMonsterAttacks(s);
  assert.equal(getHealthSummary(s).remaining, hp0);
  assert.equal(s.phase, 'explore');
});

test('Range rules: Orthogonal, Straight Line, Diagonal corner-squeeze blocking, and Trap blocking', () => {
  // Red Eagle Inn: Door at (0,1), Wall at (0,3) and (1,3), Cursed Fog trap at (2,3)
  let s = createGame('zafinn', 'highmount');
  s.weapons.push('lightning_bolt'); // Range 2 straight_line
  s = enterDungeon(s, 'red_eagle_inn');
  s = rollDice(s, seqRng([3, 2]));

  // Oak Staff (Range 1 ortho) from Door (0,1): can hit (0,0), (0,2), (1,1)
  const oakTargets = getValidTargets(s, 'oak_staff', 3).map((t) => `${t.r},${t.c}`).sort();
  assert.deepEqual(oakTargets, ['0,0', '0,2', '1,1']);

  // Lightning Bolt (Range 2 straight_line) from Door (0,1): (0,0), (0,2), (1,1), (2,1).
  // Cannot reach (0,3) (wall) or (1,2) (coin, and also not straight line!)
  const boltTargets = getValidTargets(s, 'lightning_bolt', 3).map((t) => `${t.r},${t.c}`).sort();
  assert.deepEqual(boltTargets, ['0,0', '0,2', '1,1', '2,1']);

  // Diagonal corner-squeeze test (Rules p.6):
  // The Crypt has walls at (2,1), (2,2), (2,3) and Guardian at (3,1).
  // Mark (1,1) and test Sygrid's Knuckle Blades (Range 1 ortho+diag):
  // From (1,1), stepping diagonally SE to (2,2) is wall; stepping SW to (2,0) has flank (1,0)=empty and (2,1)=wall -> ALLOWED!
  let s2 = createGame('sygrid', 'highmount');
  s2.weapons.push('knuckle_blades');
  s2 = enterDungeon(s2, 'the_crypt'); // Door (1,0)
  s2 = rollDice(s2, seqRng([4, 1, 2]));
  // Place at (1,1)
  s2 = activateDieOnCell(s2, 'g0', 'bear_claw', 1, 1);
  // Now test diagonal squeeze when BOTH flanks are blockers:
  // Put wall at (1,2) and (2,1) in a synthetic test on dungeon cells
  s2.dungeon.cells[1][2].type = 'wall'; // flank 1
  // (2,1) is already wall (flank 2). Make (2,2) empty to see if (1,1) -> (2,2) is blocked!
  s2.dungeon.cells[2][2].type = 'empty';
  const diagTargets = getValidTargets(s2, 'knuckle_blades', 2);
  // Wait: (2,2) could also be reached from Door (1,0)? No, distance from (1,0) to (2,2) is 2.
  // From (1,1), flanks for (2,2) are (1,2)=wall AND (2,1)=wall -> BLOCKED!
  assert.equal(diagTargets.some((t) => t.r === 2 && t.c === 2), false, 'Diagonal squeeze between two walls must be blocked');

  // If one flank becomes non-blocker (e.g., item collected or empty), diagonal step is ALLOWED!
  s2.dungeon.cells[1][2].type = 'empty';
  const diagTargetsOpen = getValidTargets(s2, 'knuckle_blades', 2);
  assert.equal(diagTargetsOpen.some((t) => t.r === 2 && t.c === 2), true, 'Diagonal step allowed when one flank is clear');
});

test('Item collection via adjacent matching pair persists across dungeons, and Health Potion unlocks groups in order', () => {
  let s = createGame('zafinn', 'highmount');
  s = enterDungeon(s, 'the_cave');
  // Coin at (2,4): neighbors (1,4) and (2,5)
  s = rollDice(s, seqRng([4, 4]));
  // Mark (0,4) -> (1,4) -> (2,4) is coin -> mark (2,5)
  s.dungeon.cells[0][4].mark = 4;
  s = activateDieOnCell(s, 'g0', 'oak_staff', 1, 4); // 4 next to coin (2,4)
  assert.equal(s.items.coin, 0);
  s.dungeon.cells[1][5].mark = 4;
  s = activateDieOnCell(s, 'e0', 'oak_staff', 2, 5); // second 4 next to coin (2,4)!
  assert.equal(s.items.coin, 1);

  // Health Potion unlock order: starts with 9 (group 0); next is group 1 (+3)
  s.items.health_potion = 1;
  assert.equal(getHealthSummary(s).unlockedTotal, 9);
  s = useHealthPotion(s);
  assert.equal(getHealthSummary(s).unlockedTotal, 12);
  assert.equal(s.items.health_potion, 0);
});

test('Steadfast Orc DEF increases from 4+ to 5+ when only 1 Orc remains', () => {
  let s = createGame('zafinn', 'highmount');
  s = enterDungeon(s, 'the_sewers'); // 3 Steadfast Orcs
  const orcs = s.dungeon.monsters.filter((m) => m.defId === 'steadfast_orc');
  assert.equal(orcs.length, 3);
  assert.equal(getMonsterDefValue(s, orcs[0]), 4);

  orcs[0].defeated = true;
  orcs[1].defeated = true;
  assert.equal(getMonsterDefValue(s, orcs[2]), 5);

  // With Tactics (-1 DEF), drops to 4
  s.tactics = true;
  assert.equal(getMonsterDefValue(s, orcs[2]), 4);
});

test('Sequential path completion awards Column + Monster XP, unlocks XP bonuses, and offers Weapon/Relic reward', () => {
  let s = createGame('zafinn', 'highmount');
  s = enterDungeon(s, 'the_cave'); // Door (0,3), Chest (5,3)
  // Fill col 3 (rows 1,2,3,4) sequentially: 3, 4, 4, 5 — Wait: col 3 only has white cells at rows 1,2,3,4!
  s = rollDice(s, seqRng([5, 3]));
  s.dungeon.cells[1][3].mark = 3;
  s.dungeon.cells[2][3].mark = 4;
  s.dungeon.cells[3][3].mark = 4;
  // Also defeat Guardian at (1,1) (+1 XP)
  s.dungeon.monsters[0].defeated = true;

  // Preview placing 5 at (4,3) -> completes sequentially!
  const prev = previewPlacement(s, 4, 3, 5);
  assert.equal(prev.completes, true);
  assert.equal(prev.sequential, true);

  s = activateDieOnCell(s, 'g0', 'oak_staff', 4, 3);
  // Col 3 completed (1 XP) + Guardian defeated (1 XP) = 2 XP!
  // Let's verify XP and completion
  assert.equal(s.xp, 2);
  assert.equal(s.completedDungeons.the_cave.sequential, true);
  // With 2 XP, no weapon/relic meets >= 6 XP yet, so goes straight to select_dungeon
  assert.equal(s.phase, 'select_dungeon');

  // Now simulate completing a second dungeon reaching 8+ XP -> unlocks +1 Good Die & reward choice!
  s.xp = 6;
  s = enterDungeon(s, 'red_eagle_inn'); // Door (0,1), Chest (0,5)
  s = rollDice(s, seqRng([4, 3]));
  // Make sequential path along row 2 & col 4 to (0,4): (0,2)=3, (1,2) is coin, so (1,1)=3, (2,1)=3, (2,2)=4, (2,3)=4 (trap), (2,4)=4, (1,4)=4, (0,4)=4
  // Easier: (0,2)=3, (1,1)=3, (2,1)=3, (2,2)=4, (2,3)=4, (2,4)=4, (1,4)=4 -> place 4 at (0,4)
  s.dungeon.cells[1][1].mark = 3;
  s.dungeon.cells[2][1].mark = 3;
  s.dungeon.cells[2][2].mark = 4;
  s.dungeon.cells[2][3].mark = 4;
  s.dungeon.cells[2][4].mark = 4;
  s.dungeon.cells[1][4].mark = 4;
  // Also fill remaining col 4 white cells: (3,4), (4,4), (5,4) so col 4 is complete (+1 XP) and col 2 complete (+1 XP)
  s.dungeon.cells[3][4].mark = 4;
  s.dungeon.cells[4][4].mark = 4;
  s.dungeon.cells[5][4].mark = 4;
  s.dungeon.monsters[0].defeated = true; // Steadfast Orc +2 XP

  s = activateDieOnCell(s, 'g0', 'oak_staff', 0, 4);
  assert.equal(s.xp, 10); // 6 + 2 (col 3 & col 4) + 2 (Orc) = 10 XP -> unlocks 8XP (+1 Good Die)
  assert.equal(s.goodDiceCount, 2);
  assert.equal(s.phase, 'reward_choice');

  s = chooseReward(s, 'weapon', 'lightning_bolt');
  assert.ok(s.weapons.includes('lightning_bolt'));
  assert.equal(s.phase, 'select_dungeon');
});

test('Boss Dungeon: reaching Treasure Chest before defeating Boss causes Defeat; defeating Boss then reaching Chest wins!', () => {
  // Reachport Boss: King Tritus at (4,12), Chest at (5,7), Door at (0,3)
  let s = createGame('mira', 'reachport');
  for (const d of REGIONS.reachport.dungeons.filter((x) => !x.isBoss)) {
    s.completedDungeons[d.id] = { sequential: true, xpEarned: 5 };
  }
  s = enterDungeon(s, 'submerged_palace');
  s = rollDice(s, seqRng([4, 1, 2, 3])); // 2 living Corrupt Merfolk boost Evil [1,2,3] -> [3,4,5], triggering Merfolk attacks!
  assert.equal(s.phase, 'monster_phase');
  s = resolveMonsterAttacks(s);
  assert.equal(s.phase, 'explore');
  // Create path from Door (0,3) to (5,6) next to Chest (5,7)
  s.dungeon.cells[0][4].mark = 4;
  s.dungeon.cells[1][4].mark = 4;
  s.dungeon.cells[1][5].mark = 4;
  s.dungeon.cells[2][5].mark = 4;
  s.dungeon.cells[3][5].mark = 4;
  s.dungeon.cells[4][5].mark = 4;
  s.dungeon.cells[5][5].mark = 4;

  // Early exit while King Tritus is alive -> defeat
  const earlyLoss = activateDieOnCell(s, 'g0', 'dagger_mira', 5, 6);
  assert.equal(earlyLoss.phase, 'defeat');

  // Defeat King Tritus first -> victory!
  const winReady = JSON.parse(JSON.stringify(s));
  winReady.dungeon.monsters.find((m) => m.slot === 'boss').defeated = true;
  const winState = activateDieOnCell(winReady, 'g0', 'dagger_mira', 5, 6);
  assert.equal(winState.phase, 'victory');
});

test('Special Boss Mechanics: Everdark Chasms/Levers, Thorne Stairs, Reachport Tunnels, Iron Peaks Plates/Chutes', () => {
  // 1. Everdark Castle: Lever bridges a Chasm
  let s1 = createGame('sygrid', 'cliffdrop');
  for (const d of REGIONS.cliffdrop.dungeons.filter((x) => !x.isBoss)) s1.completedDungeons[d.id] = { sequential: true, xpEarned: 5 };
  s1 = enterDungeon(s1, 'everdark_castle'); // Door (0,0), Lever at (0,2), Chasm at (0,5)
  s1 = rollDice(s1, seqRng([3, 1, 2]));
  s1.dungeon.cells[0][1].mark = 3; // left of Lever (0,2)
  s1.dungeon.cells[1][1].mark = 3;
  s1.dungeon.cells[1][2].mark = 3; // below Lever (0,2) -> wait, activate via engine!
  s1.dungeon.cells[1][2].mark = null;
  s1 = activateDieOnCell(s1, 'g0', 'bear_claw', 1, 2); // second 3 next to Lever (0,2)!
  assert.equal(s1.turn.pending[0]?.type, 'lever_bridge');
  s1 = resolvePending(s1, { r: 0, c: 5 }); // bridge chasm (0,5)
  assert.equal(s1.dungeon.cells[0][5].bridged, true);

  // 2. Thorne Tower: Stairs connect (0,6) and (5,0) for targeting and pathfinding
  let s2 = createGame('amador', 'thorne');
  for (const d of REGIONS.thorne.dungeons.filter((x) => !x.isBoss)) s2.completedDungeons[d.id] = { sequential: true, xpEarned: 5 };
  s2 = enterDungeon(s2, 'thorne_tower'); // Door (0,3), Stairs at (0,6) and (5,0), Chest at (2,10)
  s2.dungeon.cells[0][5].mark = 3; // adjacent to Stairs (0,6)
  s2.dungeon.cells[5][1].type = 'empty'; // pretend unlocked
  s2.dungeon.cells[5][1].mark = 3; // adjacent to Stairs (5,0)
  // Verify Stairs (5,0) and (0,6) connect marked neighbors for pathfinding
  s2.dungeon.cells[0][2].mark = 3; // adjacent to Door (0,3)
  s2.dungeon.cells[1][2].mark = 3;
  s2.dungeon.cells[2][2].mark = 3;
  s2.dungeon.cells[3][2].mark = 3;
  s2.dungeon.cells[4][2].mark = 3;
  s2.dungeon.cells[5][2].mark = 3;
  // Path from Door (0,3) -> (0,2)..(5,2) -> (5,1)[Stairs (5,0)] ==> (0,5)[Stairs (0,6)] -> to Chest (2,10)!
  s2.dungeon.cells[1][5].mark = 3;
  s2.dungeon.cells[1][6].mark = 3;
  s2.dungeon.cells[1][7].mark = 3;
  s2.dungeon.cells[1][8].mark = 3;
  s2.dungeon.cells[1][9].mark = 3;
  s2.dungeon.cells[1][10].mark = 3; // adjacent to Chest (2,10)
  const stPath = evaluateDungeonPath(s2.dungeon);
  assert.equal(stPath.connected, true);
  assert.equal(stPath.sequential, true);

  // 3. Iron Peaks Nightshade Keep: Pressure Plate forces sealing a Rock Chute with X
  let s3 = createGame('flynn', 'iron_peaks');
  for (const d of REGIONS.iron_peaks.dungeons.filter((x) => !x.isBoss)) s3.completedDungeons[d.id] = { sequential: true, xpEarned: 5 };
  s3 = enterDungeon(s3, 'nightshade_keep'); // Door (0,6), Pressure Plate at (2,5), Rock Chute at (1,4)
  s3 = rollDice(s3, seqRng([4, 2, 3, 2]));
  s3.dungeon.cells[0][5].mark = 4;
  s3.dungeon.cells[1][5].mark = 4;
  s3 = activateDieOnCell(s3, 'g0', 'dagger_flynn', 2, 5); // Pressure Plate!
  assert.equal(s3.turn.pending[0]?.type, 'pressure_plate');
  s3 = resolvePending(s3, { r: 1, c: 4 });
  assert.equal(s3.dungeon.cells[1][4].blockedX, true);
});

test('Hero abilities, Relics, Undo (resets on roll), and Thera Shade-protection rule', () => {
  // Flynn Finesse flips Good Die without sacrificing
  let s = createGame('flynn', 'iron_peaks');
  s = enterDungeon(s, 'overgrown_shop');
  s = rollDice(s, seqRng([1, 2]));
  assert.equal(canUndo(s), false);
  s = useHeroAbility(s, { targetDieId: 'g0' });
  assert.equal(s.dice.find((d) => d.id === 'g0').val, 6);
  assert.equal(canUndo(s), true);
  s = undo(s);
  assert.equal(s.dice.find((d) => d.id === 'g0').val, 1);

  // Thera, Fallen Knight*: cannot mark adjacent to Thera while Horror Shades live
  let s2 = createGame('gloria', 'hellenburg');
  for (const d of REGIONS.hellenburg.dungeons.filter((x) => !x.isBoss)) s2.completedDungeons[d.id] = { sequential: true, xpEarned: 5 };
  s2 = enterDungeon(s2, 'citadel_of_the_deceiver'); // Thera at (2,6), adjacent empty cells (1,6), (2,5), (2,7)
  s2 = rollDice(s2, seqRng([6, 1, 2, 2]));
  s2.dungeon.cells[1][5].mark = 6; // next to (1,6) and (2,5)
  const blockedTargets = getValidTargets(s2, 'sickle', 6);
  assert.equal(blockedTargets.some((t) => t.r === 1 && t.c === 6), false, 'Cannot mark adjacent to Thera while Shades alive');
  // Defeat all Horror Shades -> now allowed!
  for (const m of s2.dungeon.monsters.filter((x) => x.defId === 'horror_shade')) m.defeated = true;
  const openTargets = getValidTargets(s2, 'sickle', 6);
  assert.equal(openTargets.some((t) => t.r === 1 && t.c === 6), true, 'Allowed to mark adjacent to Thera after all Shades defeated');
});

test('Sacrifice hero abilities cannot target the sacrificed die itself', () => {
  // Zafinn Beam of Energy: Good [3], Evil [2]
  let z = createGame('zafinn', 'highmount');
  z = enterDungeon(z, 'the_cave');
  z = rollDice(z, seqRng([3, 2]));
  assert.equal(useHeroAbility(z, { sacrificeDieId: 'g0', targetDieId: 'g0' }), z, 'Cannot double the sacrificed die');
  const zOk = useHeroAbility(z, { sacrificeDieId: 'g0', targetDieId: 'e0' });
  assert.equal(zOk.dice.find((d) => d.id === 'g0').status, 'sacrificed');
  assert.equal(zOk.dice.find((d) => d.id === 'e0').val, 4);

  // Sygrid Channeled Rage: Good [2], Evil [3]
  let sy = createGame('sygrid', 'highmount');
  sy = enterDungeon(sy, 'the_cave');
  sy = rollDice(sy, seqRng([2, 3]));
  assert.equal(useHeroAbility(sy, { sacrificeDieId: 'g0', targetDieId: 'g0', delta: 2 }), sy);
  const syOk = useHeroAbility(sy, { sacrificeDieId: 'g0', targetDieId: 'e0', delta: 2 });
  assert.equal(syOk.dice.find((d) => d.id === 'e0').val, 5);

  // Amador Beacon of Light: Good [2], Evil [3]
  let am = createGame('amador', 'highmount');
  am = enterDungeon(am, 'the_cave');
  am = rollDice(am, seqRng([2, 3]));
  assert.equal(useHeroAbility(am, { sacrificeDieId: 'g0', targetDieId: 'g0' }), am);
  const amOk = useHeroAbility(am, { sacrificeDieId: 'g0', targetDieId: 'e0' });
  assert.equal(amOk.dice.find((d) => d.id === 'e0').val, 5);

  // Gloria Blade and Claw: Good [2], Evil [3]
  let gl = createGame('gloria', 'highmount');
  gl = enterDungeon(gl, 'the_cave');
  gl = rollDice(gl, seqRng([2, 3]));
  assert.equal(useHeroAbility(gl, { sacrificeDieId: 'g0', upDieId: 'g0' }), gl);
  assert.equal(useHeroAbility(gl, { sacrificeDieId: 'g0', downDieId: 'g0' }), gl);
  const glOk = useHeroAbility(gl, { sacrificeDieId: 'g0', upDieId: 'e0' });
  assert.equal(glOk.dice.find((d) => d.id === 'e0').val, 4);
});

test('Batch 1: Intellect Potion, migrateState, Drok Ground Shake, Break 5+, and Frost Giant Hand', () => {
  // Backwards-compatible state migration
  const legacy = { version: 1, heroId: 'zafinn', regionId: 'highmount', items: { coin: 2 }, turn: {}, dungeon: {} };
  migrateState(legacy);
  assert.equal(legacy.items.intellect_potion, 0);
  assert.equal(legacy.breakMinVal, null);
  assert.deepEqual(legacy.dungeon.crushedCols, []);

  // Intellect Potion grants +2 XP immediately and triggers XP milestone
  let d = createGame('drok_outcast', 'bordertown');
  d.xp = 28;
  d.items.intellect_potion = 1;
  d = useIntellectPotion(d);
  assert.equal(d.xp, 30);
  assert.equal(d.items.intellect_potion, 0);
  assert.equal(d.breakMinVal, 5, 'Drok 30 XP unlocks permanent Break 5+');

  // Permanent Break 5+ lets starter weapon mark walls with 5+
  d = enterDungeon(d, 'logger_cabin'); // Door (0,0), Wall (1,2), etc.
  d.dungeon.cells[0][1].type = 'wall';
  d = rollDice(d, seqRng([5, 1, 2])); // Good=5, Evil=1,2 -> pauses in monster_phase for Ground Shake!
  assert.equal(d.phase, 'monster_phase');

  // Drok Ground Shake rerolls selected Evil Dice in monster_phase
  d = useHeroAbility(d, { dieIds: ['e0', 'e1'] }, seqRng([2, 3]));
  assert.equal(d.turn.groundShakeUsed, true);
  assert.equal(d.dice.find((x) => x.id === 'e0').val, 2);
  assert.equal(d.dice.find((x) => x.id === 'e1').val, 3);
  d = resolveMonsterAttacks(d);
  assert.equal(d.phase, 'explore');
  const breakTargets = getValidTargets(d, 'sharpened_giant_tooth', 5);
  assert.equal(breakTargets.some((t) => t.r === 0 && t.c === 1), true, 'Break 5+ allows marking adjacent wall');

  // Frost Giant Hand reduces Evil Dice rolled next turn by 1
  d.relics.frost_giant_hand.unlocked = true;
  d = useRelic(d, 'frost_giant_hand');
  assert.equal(d.nextTurnEvilDiceMod, -1);
  d.phase = 'pre_roll';
  d = rollDice(d, seqRng([4, 2])); // Logger Cabin normally rolls 2 Evil Dice, now rolls 1!
  assert.equal(d.dice.filter((x) => x.kind === 'evil').length, 1);
  assert.equal(d.nextTurnEvilDiceMod, 0);
});

test('Batch 1: Smoke Amulet, Spiked Whips Split, Rescued Fairy, Scroll of Final Strike, Gabriel Timepiece, Love Letter, Destiny Mirror', () => {
  // Smoke Amulet cancels Wandering Monster & discards all Evil Dice
  let a = createGame('amador_steam', 'havington');
  a.relics.smoke_amulet.unlocked = true;
  a = enterDungeon(a, 'forest_cave'); // 2 Evil Dice
  const hp0 = getHealthSummary(a).remaining;
  a = rollDice(a, seqRng([3, 4, 4])); // Evil doubles 4,4 -> Wandering Monster
  assert.equal(a.turn.pending[0]?.type, 'damage_mitigate');
  a = resolvePending(a, { type: 'use_relic', relicId: 'smoke_amulet' });
  assert.equal(getHealthSummary(a).remaining, hp0);
  assert.equal(a.dice.filter((d) => d.kind === 'evil' && d.status === 'unused').length, 0);
  assert.equal(a.phase, 'explore');

  // Spiked Whips Split splits an even die into two equal marks
  let sy = createGame('sygrid_vengeful', 'hogglebottom');
  sy.weapons.push('spiked_whips');
  sy = enterDungeon(sy, 'the_herbmonger');
  sy = rollDice(sy, seqRng([6, 2]));
  sy = useWeaponSplit(sy, 'spiked_whips', 'g0');
  assert.equal(sy.turn.pending[0]?.type, 'repeat_mark');
  assert.equal(sy.turn.pending[0]?.val, 3);
  assert.equal(sy.turn.pending[0]?.remaining, 2);

  // Gloria Virtuous: Heirloom Shield + Rescued Fairy + Scroll of Final Strike
  let gl = createGame('gloria_virtuous', 'whittleberry');
  gl.relics.rescued_fairy.unlocked = true;
  gl.relics.scroll_of_final_strike.unlocked = true;
  gl.relics.heirloom_shield.unlocked = true;
  gl = enterDungeon(gl, 'butchers_shop'); // Door (0,0), hp item at (0,5)
  const glHp0 = getHealthSummary(gl).remaining;
  gl = rollDice(gl, seqRng([3, 6])); // Evil 6 triggers Werewolves AND enables Heirloom Shield!
  gl = resolveMonsterAttacks(gl);
  assert.equal(gl.turn.pending[0]?.type, 'damage_mitigate');
  gl = resolvePending(gl, { type: 'use_relic', relicId: 'heirloom_shield' });
  assert.equal(getHealthSummary(gl).remaining, glHp0, 'Heirloom Shield blocks all damage when 6 is in pool');
  assert.equal(gl.phase, 'explore');
  gl.dungeon.cells[0][4].mark = 3; // 1 marked space adjacent to hp at (0,5)
  const fairyItems = getFairyEligibleItems(gl);
  assert.equal(fairyItems.length, 1);
  gl = useRelic(gl, 'rescued_fairy', { itemId: fairyItems[0].id });
  assert.equal(gl.items.health_potion, 1);
  assert.equal(gl.dungeon.itemsCollectedHere, 1);

  // Use Good [3] first so only 1 die remains -> Scroll of Final Strike doubles last die!
  gl.dice.find((d) => d.id === 'e0').status = 'used'; // leave g0=3 as last die
  gl = activateDieOnCell(gl, 'g0', 'tempo_strike', 0, 1, { finalStrike: true });
  assert.equal(gl.dungeon.cells[0][1].mark, 6);

  // Zafinn Mischievous: Gabriel's Timepiece marks Good Dice twice (optional 2nd mark)
  let zf = createGame('zafinn_mischievous', 'shan_tomb');
  zf.relics.gabriels_timepiece.unlocked = true;
  zf = enterDungeon(zf, 'armoury');
  zf = rollDice(zf, seqRng([4, 2]));
  zf = useRelic(zf, 'gabriels_timepiece');
  zf = activateDieOnCell(zf, 'g0', 'dagger_zafinn', 0, 1);
  assert.equal(zf.turn.pending[0]?.type, 'repeat_mark');
  assert.equal(zf.turn.pending[0]?.val, 4);

  // Mira Brush: Love Letter ignores non-boss abilities (Corrupt Rats) & Destiny Mirror flips Evil Die
  let mr = createGame('mira_brush', 'havington');
  mr.relics.love_letter.unlocked = true;
  mr.relics.destiny_mirror.unlocked = true;
  mr = enterDungeon(mr, 'decaying_stable'); // Corrupt Rats (trigger 5+)
  mr = rollDice(mr, seqRng([2, 4])); // Evil 4 > Good 2 -> Corrupt Rats would boost 4->5 and trigger!
  assert.equal(previewMonsterAttacks(mr).corruptRatsWillBoost, true);
  assert.equal(previewMonsterAttacks(mr).totalDamage, 3); // 3 Corrupt Rats trigger on 5+
  mr = useRelic(mr, 'love_letter');
  assert.equal(previewMonsterAttacks(mr).corruptRatsWillBoost, false);
  assert.equal(previewMonsterAttacks(mr).totalDamage, 0);
  mr = useRelic(mr, 'destiny_mirror', { dieId: 'e0' });
  assert.equal(mr.dice.find((d) => d.id === 'e0').val, 3); // 7 - 4 = 3
});

test('Batch 1 Bosses & Traps: Gareth + Snap Trap, Splatter Plant + Horror Vampire, Steadfast Cultist, Crushing Wall + Combo Lock, Vhor gi Shan, Eye of Abyss + Odd Statue', () => {
  // 1. Whittleberry: Gareth & Snap Traps
  let w = createGame('gloria_virtuous', 'whittleberry');
  for (const d of REGIONS.whittleberry.dungeons.filter((x) => !x.isBoss)) w.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  w = enterDungeon(w, 'gareths_hunting_lodge'); // Snap Traps at (1,7), (1,11), (4,1), (5,7); Gareth at (3,9)
  w = rollDice(w, seqRng([5, 6, 2, 1]));
  w = resolveMonsterAttacks(w);
  w.dungeon.cells[4][0].mark = 5; // adjacent to Snap Trap (4,1)
  // Preview marking Snap Trap with 5 -> lethal!
  assert.equal(previewPlacement(w, 4, 1, 5).snapTrapLethal, true);
  const dead = activateDieOnCell(w, 'g0', 'tempo_strike', 4, 1);
  assert.equal(dead.phase, 'defeat');

  // Disarm all 4 Snap Traps with 6 -> defeats Gareth!
  w.dungeon.cells[1][7].mark = 6;
  w.dungeon.cells[1][11].mark = 6;
  w.dungeon.cells[5][7].mark = 6;
  const disarmed = activateDieOnCell(w, 'e0', 'tempo_strike', 4, 1, {}, seqRng([3]));
  assert.equal(disarmed.dungeon.monsters.find((m) => m.defId === 'gareth').defeated, true);
  assert.equal(disarmed.turn.pending[0]?.type, 'snap_trap_mark');
  assert.equal(disarmed.turn.pending[0]?.val, 3);

  // 2. Shan Tomb Boss: Combination Lock (4,5) + Crushing Wall + Vhor gi Shan Cursed Rune scaling
  let sh = createGame('zafinn_mischievous', 'shan_tomb');
  sh.unmarkedCursedRunesPast = 2; // 2 left behind from minor dungeons
  for (const d of REGIONS.shan_tomb.dungeons.filter((x) => !x.isBoss)) sh.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  sh = enterDungeon(sh, 'tomb_of_vhor_gi_shan'); // 1 unmarked Cursed Rune here -> Vhor DMG = 1 + 2 + 1 = 4!
  sh = rollDice(sh, seqRng([4, 5, 2, 1]));
  assert.equal(previewMonsterAttacks(sh).attackers.find((a) => a.defId === 'vhor_gi_shan')?.dmg, 4);
  assert.equal(hasComboDiceInPool(sh, [4, 5]), true);
  assert.equal(hasComboDiceInPool(sh, [2, 3]), false);

  // Crushing Wall: mark col 0, finish all dice -> col 0 crushes, wipes mark, deals 1 DMG!
  sh = resolveMonsterAttacks(sh);
  const hpBeforeCrush = getHealthSummary(sh).remaining;
  sh.dungeon.cells[0][0].mark = 2;
  sh.dice.forEach((d, idx) => {
    if (idx > 0) d.status = 'used';
  });
  sh = activateDieOnCell(sh, 'g0', 'dagger_zafinn', 0, 5); // Door is (0,6), adjacent (0,5)
  assert.equal(sh.dungeon.crushedCols.includes(0), true);
  assert.equal(sh.dungeon.cells[0][0].crushed, true);
  assert.equal(sh.dungeon.cells[0][0].mark, null);
  assert.equal(getHealthSummary(sh).remaining, hpBeforeCrush - 1);

  // 3. Abyssal Plane: Odd Statue & Eye of the Abyss XP drain
  let ab = createGame('mira_brush', 'abyssal_plane');
  ab.xp = 3;
  ab = enterDungeon(ab, 'hollow_obelisk'); // Odd Statue at (3,3)
  ab = rollDice(ab, seqRng([3, 1, 2]));
  ab.dungeon.cells[3][4].mark = 3;
  const abEven = activateDieOnCell(ab, 'g0', 'sickle_mira', 3, 3, {}, seqRng([4])); // Even -> +2 XP!
  assert.equal(abEven.xp, 5);
  const abOdd = activateDieOnCell(ab, 'g0', 'sickle_mira', 3, 3, {}, seqRng([3])); // Odd -> -1 XP!
  assert.equal(abOdd.xp, 2);

  // Eye of the Abyss drains d6 XP when marked adjacent; defeat if XP < roll
  let boss = createGame('mira_brush', 'abyssal_plane');
  boss.xp = 2;
  for (const d of REGIONS.abyssal_plane.dungeons.filter((x) => !x.isBoss)) boss.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  boss = enterDungeon(boss, 'immense_fortress'); // Eye of Abyss 2x2 at (2,10)-(3,11)
  boss.dungeon.cells[2][9].mark = 4; // adjacent to Eye!
  boss = rollDice(boss, seqRng([3, 5, 1, 2])); // Evil 5 triggers Eye!
  const bossLoss = resolveMonsterAttacks(boss, seqRng([5])); // Roll 5 > 2 XP -> defeat!
  assert.equal(bossLoss.phase, 'defeat');
});

test('Batch 2 Items & Hero Abilities: Speed Potion, Strength Potion (Break 5+), Two of a Kind, Cursed Musket', () => {
  // 1. Speed Potion marks 1, 2, or 3 anywhere in the dungeon without spending a die
  let s = createGame('flynn_red_glove', 'capital_city');
  s.items.speed_potion = 1;
  s = enterDungeon(s, 'drum_and_lyre');
  s = rollDice(s, seqRng([4, 2]));
  s = useSpeedPotion(s, 3, 4, 2);
  assert.equal(s.items.speed_potion, 0);
  assert.equal(s.dungeon.cells[3][4].mark, 2);

  // 2. Strength Potion grants Break 5+ for the current dungeon (lets 5 or 6 break a wall)
  let st = createGame('krete_kreeg_renowned', 'capital_city');
  st.items.strength_potion = 1;
  st = enterDungeon(st, 'drum_and_lyre');
  st = rollDice(st, seqRng([5, 1]));
  st = useStrengthPotion(st);
  assert.equal(st.items.strength_potion, 0);
  assert.equal(st.dungeon.strengthBreak, true);
  // Put a wall orthogonally adjacent to door (2,0) -> (2,1)
  st.dungeon.cells[2][1].type = 'wall';
  const tgts5 = getValidTargets(st, st.selectedWeaponId, 5);
  assert.equal(tgts5.some((t) => t.r === 2 && t.c === 1), true);
  const tgts4 = getValidTargets(st, st.selectedWeaponId, 4);
  assert.equal(tgts4.some((t) => t.r === 2 && t.c === 1), false);

  // 3. Krete & Kreeg Two of a Kind: natural doubles allow changing another die to match (1/turn)
  let kk = createGame('krete_kreeg_renowned', 'capital_city');
  kk = enterDungeon(kk, 'drum_and_lyre'); // 2 evil dice
  kk = rollDice(kk, seqRng([3, 3, 5])); // Good=3, Evil=3,5 -> natural doubles on 3!
  assert.deepEqual(kk.turn.naturalDoublesVals, [3]);
  kk = useHeroAbility(kk, { matchVal: 3, targetDieId: 'e1' });
  assert.equal(kk.dice.find((d) => d.id === 'e1').val, 3);
  assert.equal(kk.turn.twoOfAKindUsed, true);

  // 4. Cursed Musket (Amador Woodward): marks die value - 1 (min 1)
  let sy = createGame('amador_woodward', 'capital_city');
  sy.weapons.push('cursed_musket');
  sy = enterDungeon(sy, 'hidden_bazaar'); // door (1,0), 1 evil die
  sy = rollDice(sy, seqRng([5, 2]));
  sy = activateDieOnCell(sy, 'g0', 'cursed_musket', 1, 1); // adjacent to door (1,0)
  assert.equal(sy.dungeon.cells[1][1].mark, 4); // 5 - 1 = 4
});

test('Batch 2 Relics: Spyglass, Lutes, Liars Lyre, Lucky Helm, Ring of Repeat, Wand of Shrinking, Old Boots, Heavy Platemail, Scarlet Tunic, Chalk, Wyrm Egg, Heirloom Shield (4)', () => {
  // 1. Festario's Spyglass: ignore 1 wall when counting range this turn
  let sp = createGame('flynn_red_glove', 'capital_city');
  sp.relics.festarios_spyglass.unlocked = true;
  sp.rangeBonus = 1; // effective range 2 on Leather Gauntlet (ortho)
  sp = enterDungeon(sp, 'drum_and_lyre'); // door at (2,0)
  sp.dungeon.cells[2][1].type = 'wall'; // blocks straight line to (2,2)
  sp = rollDice(sp, seqRng([4, 2, 1]));
  assert.equal(getValidTargets(sp, sp.selectedWeaponId, 4).some((t) => t.r === 2 && t.c === 2), false);
  sp = useRelic(sp, 'festarios_spyglass');
  assert.equal(sp.turn.ignoreOneWall, true);
  assert.equal(getValidTargets(sp, sp.selectedWeaponId, 4).some((t) => t.r === 2 && t.c === 2), true);

  // 2. Heartstring Lute (Flynn) & Lute (Krete & Kreeg): 4s in pool silence monsters during Monster Phase
  let hl = createGame('flynn_red_glove', 'capital_city');
  hl.relics.heartstring_lute.unlocked = true;
  for (const d of REGIONS.capital_city.dungeons.filter((x) => !x.isBoss)) hl.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  hl = enterDungeon(hl, 'opera_house'); // Stunning Bats (4+) & The Maestro (5+)
  hl = rollDice(hl, seqRng([4, 4, 5, 2])); // Two 4s in pool!
  assert.ok(previewMonsterAttacks(hl).totalDamage > 0);
  hl = useRelic(hl, 'heartstring_lute'); // Silences 2 monsters (including boss!)
  assert.equal(hl.turn.luteNullifyAll, 2);

  // 3. Liar's Lyre (Flynn) swaps Good & Evil die values
  let ll = createGame('flynn_red_glove', 'capital_city');
  ll.relics.liars_lyre.unlocked = true;
  ll = enterDungeon(ll, 'drum_and_lyre');
  ll = rollDice(ll, seqRng([2, 6, 1]));
  ll = useRelic(ll, 'liars_lyre', { goodDieId: 'g0', evilDieId: 'e0' });
  assert.equal(ll.dice.find((d) => d.id === 'g0').val, 6);
  assert.equal(ll.dice.find((d) => d.id === 'e0').val, 2);

  // 4. Wand of Shrinking (Amador, -1) & Ring of Repeat (Krete & Kreeg, reroll matching dice)
  let ws = createGame('amador_woodward', 'capital_city');
  ws.relics.wand_of_shrinking.unlocked = true;
  ws = enterDungeon(ws, 'drum_and_lyre');
  ws = rollDice(ws, seqRng([4, 2, 1]));
  ws = useRelic(ws, 'wand_of_shrinking', { dieId: 'g0' });
  assert.equal(ws.dice.find((d) => d.id === 'g0').val, 3);

  let rr = createGame('krete_kreeg_renowned', 'capital_city');
  rr.relics.ring_of_repeat.unlocked = true;
  rr = enterDungeon(rr, 'hidden_bazaar'); // 1 good + 1 evil
  rr = rollDice(rr, seqRng([4, 4])); // matching 4s
  rr = useRelic(rr, 'ring_of_repeat', {}, seqRng([6, 1]));
  assert.deepEqual(rr.dice.map((d) => d.val), [6, 1]);

  // 5. Heirloom Shield (reqVal: 4 on Zafinn Elemental) + Heavy Platemail (Amador: ignore all damage this turn)
  let hs = createGame('zafinn_elemental', 'capital_city');
  hs.relics.heirloom_shield_zafinn_e.unlocked = true;
  hs = enterDungeon(hs, 'hidden_bazaar');
  hs = rollDice(hs, seqRng([4, 2]));
  hs = useRelic(hs, 'heirloom_shield_zafinn_e');
  assert.equal(hs.turn.heirloomShieldActive, true);

  let hpRel = createGame('amador_woodward', 'capital_city');
  hpRel.relics.heavy_platemail.unlocked = true;
  hpRel = enterDungeon(hpRel, 'hidden_bazaar');
  hpRel = rollDice(hpRel, seqRng([2, 5])); // Stunning Bats trigger 4+
  const hpStart = getHealthSummary(hpRel).remaining;
  hpRel = useRelic(hpRel, 'heavy_platemail');
  hpRel = resolveMonsterAttacks(hpRel);
  assert.equal(getHealthSummary(hpRel).remaining, hpStart);

  // 6. Scarlet Tunic (Zafinn Elemental): blocks 1 DMG per even die in active pool
  let st = createGame('zafinn_elemental', 'capital_city');
  st.relics.scarlet_tunic.unlocked = true;
  st = enterDungeon(st, 'hidden_bazaar'); // Stunning Bats (4+, 1 DMG)
  st = rollDice(st, seqRng([2, 6])); // 2 even dice in pool, 6 triggers Stunning Bats -> Scarlet Tunic blocks 2 DMG!
  const stHp0 = getHealthSummary(st).remaining;
  st = resolveMonsterAttacks(st);
  assert.equal(st.turn.pending[0]?.type, 'damage_mitigate');
  st = resolvePending(st, { type: 'use_relic', relicId: 'scarlet_tunic' });
  assert.equal(getHealthSummary(st).remaining, stHp0);

  // 7. Old Boots (Amador: mark 2 adjacent to marked) & Lucky Helm (Krete & Kreeg: mark next to item when attacked)
  let ob = createGame('amador_woodward', 'capital_city');
  ob.relics.old_boots.unlocked = true;
  ob = enterDungeon(ob, 'hidden_bazaar');
  ob = rollDice(ob, seqRng([3, 2]));
  ob.dungeon.cells[1][1].mark = 3;
  const obTgts = getAdjacentToMarkedTargets(ob, false);
  assert.ok(obTgts.length > 0);
  ob = useRelic(ob, 'old_boots', obTgts[0]);
  assert.equal(ob.dungeon.cells[obTgts[0].r][obTgts[0].c].mark, 2);

  let lh = createGame('krete_kreeg_renowned', 'capital_city');
  lh.relics.lucky_helm.unlocked = true;
  lh = enterDungeon(lh, 'hidden_bazaar'); // has items
  lh = rollDice(lh, seqRng([5, 5])); // Stunning Bats attack -> attackedThisTurn = true
  lh = resolveMonsterAttacks(lh);
  assert.equal(lh.turn.attackedThisTurn, true);
  const lhTgts = getLuckyHelmTargets(lh, lh.dice[0]);
  assert.ok(lhTgts.length > 0);
  lh = useRelic(lh, 'lucky_helm', { dieId: 'g0', r: lhTgts[0].r, c: lhTgts[0].c });
  assert.equal(lh.dungeon.cells[lhTgts[0].r][lhTgts[0].c].mark, 5);

  // 8. Chalk (Zafinn Elemental) makes a marked space wildcard for sequential paths; Wyrm Egg (Sygrid Banished) marks Free wildcard spaces
  let ch = createGame('zafinn_elemental', 'capital_city');
  ch.relics.chalk.unlocked = true;
  ch = enterDungeon(ch, 'caravans_end'); // door (0,0), chest (5,5)
  ch = rollDice(ch, seqRng([1, 2, 3]));
  // Build a non-sequential path along row 0 -> col 5 with a gap: 1 -> 6 -> 1
  ch.dungeon.cells[0][1].mark = 1;
  ch.dungeon.cells[0][2].mark = 6; // breaks sequence unless wild!
  ch.dungeon.cells[0][3].mark = 1;
  ch.dungeon.cells[0][4].mark = 2;
  ch.dungeon.cells[0][5].mark = 3;
  ch.dungeon.cells[1][5].mark = 4;
  ch.dungeon.cells[2][5].mark = 5;
  ch.dungeon.cells[3][5].mark = 5;
  ch.dungeon.cells[4][5].mark = 5;
  assert.equal(evaluateDungeonPath(ch.dungeon).sequential, false);
  assert.ok(getChalkTargets(ch).some((t) => t.r === 0 && t.c === 2));
  ch = useRelic(ch, 'chalk', { r: 0, c: 2 });
  assert.equal(ch.dungeon.cells[0][2].wild, true);
  assert.equal(evaluateDungeonPath(ch.dungeon).sequential, true);

  let we = createGame('sygrid_banished', 'capital_city');
  we.relics.wyrm_egg.unlocked = true;
  we.completedDungeons.drum_and_lyre = { sequential: true, xpEarned: 4 };
  we = enterDungeon(we, 'caravans_end');
  we = rollDice(we, seqRng([2, 1, 3]));
  we = useRelic(we, 'wyrm_egg');
  assert.equal(we.turn.pending[0]?.type, 'wyrm_egg');
  assert.equal(we.turn.pending[0]?.remaining, 1);
  const weTgts = getWyrmEggTargets(we);
  assert.ok(weTgts.length > 0);
  we = resolvePending(we, weTgts[0]);
  assert.equal(we.dungeon.cells[weTgts[0].r][weTgts[0].c].free, true);
  assert.equal(we.dungeon.cells[weTgts[0].r][weTgts[0].c].wild, true);
});

test('Batch 2 Monsters, Bosses & Traps: Echo Chamber, Maestro, Lightning Orb, Berserk Rats, Corrupt Dragon, Shallow Grave, Hin Vaka, Powderkeg, Faz Dinder, Arena Final Score, Sliding Wall, Poison Serpent + Koraviss, Twin Steadfast Dragons', () => {
  // 1. Capital City: Echo Chamber chains directional marks; Stunning Bats reduce range on Good doubles; Maestro DMG = unique dice & Coin mitigates -2
  let cc = createGame('flynn_red_glove', 'capital_city');
  cc.goodDiceCount = 2;
  cc.rangeBonus = 1; // base range 2 on Leather Gauntlet
  cc = enterDungeon(cc, 'hidden_bazaar'); // Echo Chamber (0,3,'D') -> chains down column 3; Stunning Bats alive
  cc = rollDice(cc, seqRng([3, 3, 2])); // Good natural doubles (3,3) -> Stunning Bats reduce range by 1!
  assert.equal(getEffectiveWeaponRange(cc, HEROES.flynn_red_glove.weapons[0]), 1);
  cc.dungeon.cells[0][4].mark = 3;
  cc = activateDieOnCell(cc, 'g0', cc.selectedWeaponId, 0, 3); // < 4 triggers Echo Chamber Down!
  assert.equal(cc.dungeon.cells[0][3].mark, 3);
  assert.equal(cc.dungeon.cells[1][3].mark, 3);

  let op = createGame('flynn_red_glove', 'capital_city');
  op.items.coin = 1;
  for (const d of REGIONS.capital_city.dungeons.filter((x) => !x.isBoss)) op.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  op = enterDungeon(op, 'opera_house');
  op = rollDice(op, seqRng([1, 2, 5, 6])); // 4 unique dice -> Maestro DMG = 4
  assert.equal(previewMonsterAttacks(op).attackers.find((a) => a.defId === 'the_maestro')?.dmg, 4);
  op = resolveMonsterAttacks(op);
  assert.equal(op.turn.pending[0]?.type, 'damage_mitigate');
  assert.equal(op.turn.pending[0]?.maestroDmg, 4);
  op = resolvePending(op, { type: 'maestro_coin' }); // Spend 1 Coin -> -2 Maestro DMG!
  assert.equal(op.items.coin, 0);
  assert.equal(op.turn.pending[0]?.maestroDmg, 2);

  // 2. Stormshield: Berserk Rats (+1 DMG when Evil sum > Good sum), Lightning Orb rerolls on <5, Corrupt Dragon boosts traps to 5+
  let ss = createGame('krete_kreeg_renowned', 'stormshield');
  ss = enterDungeon(ss, 'mole_fancier'); // Berserk Rats (trigger 4+, base 1 DMG)
  ss = rollDice(ss, seqRng([1, 4, 2])); // Evil sum 6 > Good sum 1 -> 2 DMG each!
  const brAtk = previewMonsterAttacks(ss).attackers.filter((a) => a.defId === 'berserk_rats');
  assert.equal(brAtk[0].dmg, 2);

  let lo = createGame('krete_kreeg_renowned', 'stormshield');
  lo = enterDungeon(lo, 'outer_ramparts'); // Lightning Orb at (2,0)
  lo = rollDice(lo, seqRng([3, 2]));
  lo.dungeon.cells[3][0].mark = 3;
  lo = activateDieOnCell(lo, 'g0', lo.selectedWeaponId, 2, 0, {}, seqRng([6])); // < 5 rerolls to 6!
  assert.equal(lo.dungeon.cells[2][0].mark, 6);

  // 3. Hungry Isles: Shallow Grave blocks Evil Dice; Teracrab is 2x2; Hin Vaka requires unused 6 sacrifice
  let hi = createGame('amador_woodward', 'the_hungry_isles');
  hi = enterDungeon(hi, 'isolated_hut');
  assert.equal(hi.dungeon.monsters[0].cells.length, 4); // 2x2 Teracrab!

  let sg = createGame('amador_woodward', 'the_hungry_isles');
  sg = enterDungeon(sg, 'tree_home'); // Shallow Grave at (2,5)
  sg = rollDice(sg, seqRng([3, 3, 2]));
  sg.dungeon.cells[2][4].mark = 3;
  assert.equal(getValidTargets(sg, sg.selectedWeaponId, 3, { dieKind: 'good', dieId: 'g0' }).some((t) => t.r === 2 && t.c === 5), true);
  assert.equal(getValidTargets(sg, sg.selectedWeaponId, 3, { dieKind: 'evil', dieId: 'e0' }).some((t) => t.r === 2 && t.c === 5), false);

  let hv = createGame('amador_woodward', 'the_hungry_isles');
  for (const d of REGIONS.the_hungry_isles.dungeons.filter((x) => !x.isBoss)) hv.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  hv = enterDungeon(hv, 'hungry_crypt'); // Hin Vaka at (4,5)
  hv = rollDice(hv, seqRng([5, 2, 3, 6])); // e2 is 6!
  hv = resolveMonsterAttacks(hv);
  hv.dungeon.cells[4][3].mark = 5; // adjacent to (4,4) which is adjacent to Hin Vaka (4,5)
  // Without another 6 -> cannot mark (4,4) with e2 itself; WITH e2=6 unused, g0(5) CAN mark (4,4) and sacrifices e2!
  assert.equal(getValidTargets(hv, hv.selectedWeaponId, 6, { dieKind: 'evil', dieId: 'e2' }).some((t) => t.r === 4 && t.c === 4), false);
  assert.equal(getValidTargets(hv, hv.selectedWeaponId, 5, { dieKind: 'good', dieId: 'g0' }).some((t) => t.r === 4 && t.c === 4), true);
  hv = activateDieOnCell(hv, 'g0', hv.selectedWeaponId, 4, 4);
  assert.equal(hv.dice.find((d) => d.id === 'e2').status, 'sacrificed');

  // 4. Bakorio Province: Powderkeg (1 DMG on odd), Linemen Goblin (force_mark 1 diag), Arena Final Score (Even >= Odd -> +1 XP/even green, Odd > Even -> defeat)
  let pk = createGame('zafinn_elemental', 'bakorio_province');
  pk = enterDungeon(pk, 'stitchers_shop'); // Powderkeg at (2,3)
  pk = rollDice(pk, seqRng([3, 2, 1]));
  const pkHp0 = getHealthSummary(pk).remaining;
  pk.dungeon.cells[2][2].mark = 3;
  pk = activateDieOnCell(pk, 'g0', pk.selectedWeaponId, 2, 3); // odd 3 -> 1 DMG!
  assert.equal(getHealthSummary(pk).remaining, pkHp0 - 1);

  let ar = createGame('zafinn_elemental', 'bakorio_province');
  for (const d of REGIONS.bakorio_province.dungeons.filter((x) => !x.isBoss)) ar.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  ar = enterDungeon(ar, 'arena_of_the_people');
  assert.equal(ar.dungeon.finalScore, true);
  // Defeat Faz Dinder and fill a sequential path from door (2,0) to chest (2,10) with even numbers on green spaces
  for (const m of ar.dungeon.monsters) { m.hp = 0; m.defeated = true; }
  ar = rollDice(ar, seqRng([2, 2, 2, 2]));
  for (let c = 1; c <= 8; c++) {
    if (ar.dungeon.cells[2][c].type === 'empty' || ar.dungeon.cells[2][c].type === 'trap') {
      ar.dungeon.cells[2][c].mark = 2;
    }
  }
  // Ensure continuous path around monster at (2,4): route (2,1)-(2,2)-(2,3)-(1,3)-(1,4)-(1,5)-(2,5)-(2,6)-(2,7)-(2,8) -> finish at (2,9)
  ar.dungeon.cells[1][3].mark = 2;
  ar.dungeon.cells[1][4].mark = 2;
  ar.dungeon.cells[1][5].mark = 2;
  ar.dungeon.cells[2][4].mark = null;
  // Verify defeat when Odd green spaces outnumber Even green spaces
  const arOdd = structuredClone(ar);
  for (let r = 0; r < arOdd.dungeon.height; r++) {
    for (let c = 0; c < arOdd.dungeon.width; c++) {
      if (arOdd.dungeon.cells[r][c].green) arOdd.dungeon.cells[r][c].mark = 3; // odd!
    }
  }
  const arLost = activateDieOnCell(arOdd, 'g0', arOdd.selectedWeaponId, 2, 9);
  assert.equal(arLost.phase, 'defeat');

  // Verify victory & bonus XP when Even green spaces >= Odd green spaces
  const arEven = structuredClone(ar);
  for (let r = 0; r < arEven.dungeon.height; r++) {
    for (let c = 0; c < arEven.dungeon.width; c++) {
      if (arEven.dungeon.cells[r][c].green) arEven.dungeon.cells[r][c].mark = 2; // even!
    }
  }
  const arWon = activateDieOnCell(arEven, 'g0', arEven.selectedWeaponId, 2, 9);
  assert.equal(arWon.phase, 'victory');
  assert.ok(arWon.xp >= 7, 'Should include +1 XP per even green space');

  // 5. Lariss: Sliding Wall turns adjacent open space into X wall; Poison Serpent poisons unearned + & boosts Koraviss DMG
  let lr = createGame('sygrid_banished', 'lariss');
  lr = enterDungeon(lr, 'portal_guild'); // Sliding Wall at (1,2), open empty cell at (1,1)
  lr = rollDice(lr, seqRng([2, 1, 3]));
  lr.dungeon.cells[1][3].mark = 2;
  lr = activateDieOnCell(lr, 'g0', lr.selectedWeaponId, 1, 2); // < 4 triggers sliding_wall!
  assert.equal(lr.turn.pending[0]?.type, 'sliding_wall');
  lr = resolvePending(lr, { r: 1, c: 1 });
  assert.equal(lr.dungeon.cells[1][1].type, 'wall');
  assert.equal(lr.dungeon.cells[1][1].slidWall, true);

  let ps = createGame('sygrid_banished', 'lariss');
  ps = enterDungeon(ps, 'gheriks_stage'); // 2 Poison Serpents (4+, 1 DMG)
  ps = rollDice(ps, seqRng([2, 5, 1]));
  ps = resolveMonsterAttacks(ps);
  assert.equal(ps.poisonedHpCount, 2);
  ps.phase = 'select_dungeon';
  ps.dungeon = null;
  for (const d of REGIONS.lariss.dungeons.filter((x) => !x.isBoss)) ps.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  ps = enterDungeon(ps, 'stronghold_of_the_serpent_lord'); // Koraviss base 2 DMG + 2 poisoned = 4 DMG
  ps = rollDice(ps, seqRng([2, 5, 1, 3]));
  assert.equal(previewMonsterAttacks(ps).attackers.find((a) => a.defId === 'koraviss')?.dmg, 4);

  // 6. Filgan Forest: Twin 2x2 Steadfast Dragons in Oldwood Palace
  let ff = createGame('gloria_daredevil', 'filgan_forest');
  for (const d of REGIONS.filgan_forest.dungeons.filter((x) => !x.isBoss)) ff.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  ff = enterDungeon(ff, 'oldwood_palace');
  const dragons = ff.dungeon.monsters.filter((m) => m.defId === 'steadfast_dragons');
  assert.equal(dragons.length, 2);
  assert.equal(dragons[0].cells.length, 4);
  assert.equal(dragons[1].cells.length, 4);
});

test('Year-Long Batch 3 Heroes & Relics: Valensi Undead Army, Cursed Orb, Blood Chalice, Great Ale, Ring of Trickery, Scroll of Plenty', () => {
  // 1. Valensi: Undead Army (+X where X = completed cols + 1, 4 boxes) + Cursed Orb + Blood Chalice
  let v = createGame('valensi_abyss', 'highmount');
  assert.equal(v.undeadArmyLeft, 4);
  v.relics.cursed_orb.unlocked = true;
  v.relics.blood_chalice.unlocked = true;
  v = enterDungeon(v, 'the_cave'); // 1 Guardian
  // Cursed Orb: take 2 DMG to dot an incomplete column
  const hp0 = getHealthSummary(v).remaining;
  const orbCols = getCursedOrbColumns(v);
  assert.ok(orbCols.length > 0);
  v = useRelic(v, 'cursed_orb', { col: orbCols[0] });
  assert.equal(getHealthSummary(v).remaining, hp0 - 2);
  assert.ok(getCompletedColumns(v.dungeon).includes(orbCols[0]), 'Cursed Orb column counts as completed');

  // With 1 completed dungeon, Undead Army allows up to +2 (completedDungeons + 1)
  v.completedDungeons.the_barrow = { sequential: true, xpEarned: 4 };
  v = rollDice(v, seqRng([2, 1])); // Good=2, Evil=1
  const tgts = getValidTargets(v, v.selectedWeaponId, 4, { dieKind: 'good', dieId: 'g0', undeadArmyBonus: 2 });
  assert.ok(tgts.length > 0);
  v = activateDieOnCell(v, 'g0', v.selectedWeaponId, tgts[0].r, tgts[0].c, { undeadArmyBonus: 2 });
  assert.equal(v.dungeon.cells[tgts[0].r][tgts[0].c].mark, 4);
  assert.equal(v.undeadArmyLeft, 3);

  // Blood Chalice: defeating the last monster in a dungeon auto-grants +1 Health Potion once per dungeon
  const hpPot0 = v.items.health_potion;
  const mon = v.dungeon.monsters[0];
  mon.hp = 1;
  const adjMon = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: mon.cells[0].r + dr, c: mon.cells[0].c + dc }))
    .find((p) => {
      const c = v.dungeon.cells[p.r]?.[p.c];
      return c && (c.type === 'empty' || c.type === 'trap') && c.mark === null;
    });
  assert.ok(adjMon);
  v.dice[1].val = 6;
  v.dungeon.cells[adjMon.r][adjMon.c].mark = null;
  const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: adjMon.r + dr, c: adjMon.c + dc }))
    .find((p) => v.dungeon.cells[p.r]?.[p.c]?.type === 'empty');
  if (nb) v.dungeon.cells[nb.r][nb.c].mark = 5;
  v = activateDieOnCell(v, 'e0', v.selectedWeaponId, adjMon.r, adjMon.c);
  assert.equal(v.dungeon.monsters[0].defeated, true);
  assert.equal(v.items.health_potion, hpPot0 + 1);
  assert.equal(v.dungeon.bloodChaliceUsed, true);

  // 2. Drok (Wk 16): 28 HP & Great Ale (boost_all and set_one)
  let dr = createGame('drok_adventurous', 'highmount');
  assert.equal(HEROES.drok_adventurous.healthGroups.reduce((a, b) => a + b, 0), 28);
  dr.goodDiceCount = 2;
  dr.relics.great_ale.unlocked = true;
  dr = enterDungeon(dr, 'the_cave');
  dr = rollDice(dr, seqRng([2, 4, 1])); // Good=2,4, Evil=1
  const drAll = useRelic(dr, 'great_ale', { mode: 'boost_all' });
  assert.equal(drAll.dice.find((d) => d.id === 'g0').val, 3);
  assert.equal(drAll.dice.find((d) => d.id === 'g1').val, 5);
  const drSet = useRelic(dr, 'great_ale', { mode: 'set_one', dieId: 'g0', val: 6 });
  assert.equal(drSet.dice.find((d) => d.id === 'g0').val, 6);

  // 3. Krete & Kreeg (Wk 17): Ring of Trickery rerolls an Evil die
  let kk = createGame('krete_kreeg_questing', 'highmount');
  kk.relics.ring_of_trickery.unlocked = true;
  kk = enterDungeon(kk, 'the_cave');
  kk = rollDice(kk, seqRng([3, 6])); // Evil=6 (Guardian triggers)
  assert.equal(kk.phase, 'monster_phase');
  kk = useRelic(kk, 'ring_of_trickery', { dieId: 'e0' }, seqRng([2]));
  assert.equal(kk.dice.find((d) => d.id === 'e0').val, 2);

  // 4. Zafinn (Wk 18): Scroll of Plenty on last die repeats value on all orthogonally adjacent open spaces
  let zf = createGame('zafinn_brash', 'highmount');
  zf.relics.scroll_of_plenty.unlocked = true;
  zf = enterDungeon(zf, 'the_cave');
  zf = rollDice(zf, seqRng([4, 2])); // Good=4, Evil=2
  zf.dice[1].status = 'used'; // only g0 left (last die!)
  const zTgts = getValidTargets(zf, zf.selectedWeaponId, 4, { dieKind: 'good', dieId: 'g0', scrollOfPlenty: true });
  const zAdjOpen = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: zTgts[0].r + dr, c: zTgts[0].c + dc }))
    .filter((p) => {
      const c = zf.dungeon.cells[p.r]?.[p.c];
      return c && (c.type === 'empty' || c.type === 'trap') && c.mark === null;
    });
  assert.ok(zAdjOpen.length > 0);
  zf = activateDieOnCell(zf, 'g0', zf.selectedWeaponId, zTgts[0].r, zTgts[0].c, { scrollOfPlenty: true });
  for (const p of zAdjOpen) {
    assert.equal(zf.dungeon.cells[p.r][p.c].mark, 4, 'Scroll of Plenty repeats [4] on adjacent open spaces');
  }
});

test('Year-Long Batch 3 Regions (Weeks 13-18): traps, monsters, and 3x3/4x4/5x5 bosses', () => {
  // 1. Tearburn Fields: Swinging Log fills adjacent open cells with [1]; Stealing Shade crosses out Coin on [3]; 4x4 Shade King heals on [3]
  let tb = createGame('valensi_abyss', 'tearburn_fields');
  for (const d of REGIONS.tearburn_fields.dungeons.filter((x) => !x.isBoss)) tb.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  tb = enterDungeon(tb, 'tearburn_battlefield');
  const sk = tb.dungeon.monsters.find((m) => m.defId === 'shade_king');
  assert.ok(sk);
  assert.equal(sk.cells.length, 16, 'Shade King is 4x4 (16 cells)');
  sk.hp = 5; // below max 7
  tb = rollDice(tb, seqRng([3, 1, 2, 1])); // Good=3, Evil=1,2,1
  const adjSk = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .flatMap(([dr, dc]) => sk.cells.map((mc) => ({ r: mc.r + dr, c: mc.c + dc })))
    .find((p) => {
      const c = tb.dungeon.cells[p.r]?.[p.c];
      return c && c.type === 'empty' && c.mark === null;
    });
  assert.ok(adjSk);
  tb.dungeon.cells[adjSk.r][adjSk.c - 1] && (tb.dungeon.cells[adjSk.r][adjSk.c - 1].mark = 3);
  const tbHealed = activateDieOnCell(tb, 'g0', tb.selectedWeaponId, adjSk.r, adjSk.c);
  const skAfter = tbHealed.dungeon.monsters.find((m) => m.defId === 'shade_king');
  assert.equal(skAfter.hp, 6, 'Shade King heals +1 HP when [3] marked adjacent');

  // Swinging Log on minor dungeon (find first minor dungeon with a trap)
  const trapDng = REGIONS.tearburn_fields.dungeons.find((d) => !d.isBoss && d.rows.some((row) => row.includes('t')));
  let sl = createGame('valensi_abyss', 'tearburn_fields');
  sl = enterDungeon(sl, trapDng.id);
  let trapCell = null;
  for (let r = 0; r < sl.dungeon.height; r++) {
    for (let c = 0; c < sl.dungeon.width; c++) {
      if (sl.dungeon.cells[r][c].type === 'trap') { trapCell = { r, c }; break; }
    }
    if (trapCell) break;
  }
  assert.ok(trapCell);
  sl = rollDice(sl, seqRng([2, 1, 2])); // 2 < Disarm 5 -> triggers Swinging Log
  const openAdjToTrap = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: trapCell.r + dr, c: trapCell.c + dc }))
    .filter((p) => {
      const c = sl.dungeon.cells[p.r]?.[p.c];
      return c && c.type === 'empty' && c.mark === null;
    });
  assert.ok(openAdjToTrap.length > 0);
  sl.dungeon.cells[openAdjToTrap[0].r][openAdjToTrap[0].c].mark = 2;
  const openBefore = openAdjToTrap.slice(1);
  sl = activateDieOnCell(sl, 'g0', sl.selectedWeaponId, trapCell.r, trapCell.c);
  for (const p of openBefore) {
    assert.equal(sl.dungeon.cells[p.r][p.c].mark, 1, 'Swinging Log marks adjacent open spaces with [1]');
  }

  // Stealing Shade: marking [3] adjacent crosses out 1 Coin
  const shadeDng = REGIONS.tearburn_fields.dungeons.find((d) => !d.isBoss && d.rows.some((row) => row.includes('2')));
  let ss = createGame('valensi_abyss', 'tearburn_fields');
  ss.items.coin = 2;
  ss = enterDungeon(ss, shadeDng.id);
  const shade = ss.dungeon.monsters.find((m) => m.defId === 'stealing_shade');
  assert.ok(shade);
  const adjShade = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: shade.cells[0].r + dr, c: shade.cells[0].c + dc }))
    .find((p) => ss.dungeon.cells[p.r]?.[p.c]?.type === 'empty');
  assert.ok(adjShade);
  ss = rollDice(ss, seqRng([3, 1, 2]));
  const adjReach = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: adjShade.r + dr, c: adjShade.c + dc }))
    .find((p) => ss.dungeon.cells[p.r]?.[p.c]?.type === 'empty');
  if (adjReach) ss.dungeon.cells[adjReach.r][adjReach.c].mark = 3;
  ss = activateDieOnCell(ss, 'g0', ss.selectedWeaponId, adjShade.r, adjShade.c);
  assert.equal(ss.items.coin, 1, 'Stealing Shade removes 1 Coin when [3] marked adjacent');

  // 2. Sunset Quarter: Stone Gargoyle DEF drops per completed col; Knollrise Mansion Sleeping Serpents & Vilsa LaPree
  const sgDng = REGIONS.sunset_quarter.dungeons.find((d) => !d.isBoss && d.rows.some((row) => row.includes('2')));
  let sgRun = createGame('mira_lawless', 'sunset_quarter');
  sgRun = enterDungeon(sgRun, sgDng.id);
  const sg = sgRun.dungeon.monsters.find((m) => m.defId === 'stone_gargoyle');
  assert.ok(sg);
  assert.equal(getMonsterDefValue(sgRun, sg), 6);
  sgRun.dungeon.bonusCompletedCols.push(0, 1);
  assert.equal(getMonsterDefValue(sgRun, sg), 4, 'Stone Gargoyle DEF reduced by completed columns');

  let sq = createGame('mira_lawless', 'sunset_quarter');
  for (const d of REGIONS.sunset_quarter.dungeons.filter((x) => !x.isBoss)) sq.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  sq = enterDungeon(sq, 'knollrise_mansion');
  assert.equal(sq.dungeon.sleepingSerpents, true);
  const serpents = sq.dungeon.monsters.filter((m) => m.defId === 'serpent_sunset');
  assert.ok(serpents.length > 0 && serpents.every((m) => m.sleeping === true));
  sq = rollDice(sq, seqRng([2, 4, 1, 2])); // Evil 4 triggers Vilsa & serpents, but sleeping serpents must NOT attack!
  const prevSq = previewMonsterAttacks(sq);
  assert.equal(prevSq.attackers.some((a) => a.defId === 'serpent_sunset'), false, 'Sleeping Serpents do not attack');

  // 3. Aqira: 3x3 Corrupt Whelk (+1 Evil Dice when roll total > 20) & Berserk Piranha (+1 DMG when trap marked)
  let aq = createGame('flynn_blue_glove', 'aqira');
  for (const d of REGIONS.aqira.dungeons.filter((x) => !x.isBoss)) aq.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  aq = enterDungeon(aq, 'ruined_palace');
  const whelk = aq.dungeon.monsters.find((m) => m.defId === 'corrupt_whelk');
  assert.ok(whelk);
  assert.equal(whelk.cells.length, 9, 'Corrupt Whelk is 3x3 (9 cells)');
  aq.goodDiceCount = 2;
  aq = rollDice(aq, seqRng([6, 6, 5, 4, 2])); // total = 23 > 20 -> Evil dice +1!
  assert.equal(aq.turn.corruptWhelkApplied, true);
  assert.equal(aq.dice.find((d) => d.id === 'e0').val, 6);
  assert.equal(aq.dice.find((d) => d.id === 'e1').val, 5);
  assert.equal(aq.dice.find((d) => d.id === 'e2').val, 3);

  // 4. Chundar Village: Swarming Nest spawns [H] Hornet
  const nestDng = REGIONS.chundar_village.dungeons.find((d) => !d.isBoss && d.rows.some((row) => row.includes('2')));
  let cv = createGame('drok_adventurous', 'chundar_village');
  cv = enterDungeon(cv, nestDng.id);
  const nest = cv.dungeon.monsters.find((m) => m.defId === 'swarming_nest');
  assert.ok(nest);
  cv = rollDice(cv, seqRng([4, 2, 1])); // Swarming Nest pauses in monster_phase so Love Letter etc. can react
  assert.equal(cv.phase, 'monster_phase');
  cv = resolveMonsterAttacks(cv);
  assert.equal(cv.turn.pending[0]?.type, 'swarming_nest');
  const spawnTgts = getSwarmingNestTargets(cv);
  assert.ok(spawnTgts.length > 0);
  const monBefore = cv.dungeon.monsters.length;
  cv = resolvePending(cv, spawnTgts[0]);
  assert.equal(cv.dungeon.monsters.length, monBefore + 1);
  assert.equal(cv.dungeon.cells[spawnTgts[0].r][spawnTgts[0].c].type, 'monster');

  // 5. Belgor Mountain: Twin Griffins require doubles in dice pool
  let bm = createGame('krete_kreeg_questing', 'belgor_mountain');
  for (const d of REGIONS.belgor_mountain.dungeons.filter((x) => !x.isBoss)) bm.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  bm = enterDungeon(bm, 'mountain_cave');
  const griffins = bm.dungeon.monsters.filter((m) => m.defId === 'twin_griffins');
  assert.equal(griffins.length, 2, 'Twin Griffins has 2 separate boss monsters');
  bm = rollDice(bm, seqRng([1, 2, 3, 4])); // all distinct -> no doubles!
  bm = resolveMonsterAttacks(bm);
  assert.equal(hasDoublesInPool(bm), false);
  const adjGrif = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: griffins[0].cells[0].r + dr, c: griffins[0].cells[0].c + dc }))
    .find((p) => bm.dungeon.cells[p.r]?.[p.c]?.type === 'empty');
  assert.ok(adjGrif);
  const grifReach = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dr, dc]) => ({ r: adjGrif.r + dr, c: adjGrif.c + dc }))
    .find((p) => bm.dungeon.cells[p.r]?.[p.c]?.type === 'empty');
  if (grifReach) bm.dungeon.cells[grifReach.r][grifReach.c].mark = 2;
  const noDblTargets = getValidTargets(bm, bm.selectedWeaponId, 4, { dieKind: 'evil', dieId: 'e2' });
  assert.equal(noDblTargets.some((t) => t.r === adjGrif.r && t.c === adjGrif.c), false, 'Cannot mark adjacent to Twin Griffins without doubles');
  bm.dice[0].val = 2; // Now 2 & 2 doubles exist!
  assert.equal(hasDoublesInPool(bm), true);
  const withDblTargets = getValidTargets(bm, bm.selectedWeaponId, 4, { dieKind: 'evil', dieId: 'e2' });
  assert.equal(withDblTargets.some((t) => t.r === adjGrif.r && t.c === adjGrif.c), true, 'Can mark adjacent to Twin Griffins with doubles');

  // 6. Thatchwood: 5x5 Dire Golem (4 DMG after trap triggered), Rockslide undisarmable, Horror Bats (Good doubles -> 1 DMG)
  let tw = createGame('zafinn_brash', 'thatchwood');
  for (const d of REGIONS.thatchwood.dungeons.filter((x) => !x.isBoss)) tw.completedDungeons[d.id] = { sequential: true, xpEarned: 4 };
  tw = enterDungeon(tw, 'grumderge_keeper');
  const golem = tw.dungeon.monsters.find((m) => m.defId === 'dire_golem');
  assert.ok(golem);
  assert.equal(golem.cells.length, 25, 'Dire Golem is 5x5 (25 cells)');
  tw.goodDiceCount = 2;
  tw = rollDice(tw, seqRng([3, 3, 4, 1, 2])); // Good doubles 3,3 -> Horror Bats deals 1 DMG; Evil 4 -> Dire Golem 2 DMG
  assert.equal(previewMonsterAttacks(tw).attackers.find((a) => a.defId === 'dire_golem')?.dmg, 2);
  tw.dungeon.trapTriggeredHere = true;
  assert.equal(previewMonsterAttacks(tw).attackers.find((a) => a.defId === 'dire_golem')?.dmg, 4, 'Dire Golem deals 4 DMG once a Rockslide trap was triggered');
  assert.equal(REGIONS.thatchwood.trap.undisarmable, true);
});




