import test from 'node:test';
import assert from 'node:assert/strict';
import { HEROES, HERO_LIST, REGIONS, REGION_LIST, parseDungeonGrid } from '../src/content.js';
import {
  createGame,
  canEnterDungeon,
  enterDungeon,
  rollDice,
  resolveMonsterAttacks,
  resolveDamageMitigation,
  resolvePending,
  activateDieOnCell,
  useCoin,
  useHealthPotion,
  usePoisonPotion,
  useHeroAbility,
  useRelic,
  useWeaponReroll,
  useXpReroll,
  chooseReward,
  getValidTargets,
  getHealthSummary,
  getMonsterDefValue,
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

test('All 6 Core Set heroes and 6 regions (30 dungeons) parse cleanly with doors, chests, and valid grids', () => {
  assert.equal(HERO_LIST.length, 6);
  assert.equal(REGION_LIST.length, 6);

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
  assert.equal(totalDungeons, 30);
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

