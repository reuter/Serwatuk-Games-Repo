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
  useHeroAbility,
  useRelic,
  useWeaponReroll,
  useWeaponSplit,
  useXpReroll,
  chooseReward,
  getValidTargets,
  getHealthSummary,
  getMonsterDefValue,
  getFairyEligibleItems,
  hasComboDiceInPool,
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

test('All 12 heroes and 12 regions (60 dungeons) parse cleanly with doors, chests, and valid grids', () => {
  assert.equal(HERO_LIST.length, 12);
  assert.equal(REGION_LIST.length, 12);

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
  assert.equal(totalDungeons, 60);
});

test('Mix & Match: any of the 6 heroes can pair with any of the 6 regions', () => {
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


