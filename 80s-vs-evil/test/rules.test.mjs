import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  chooseLocation,
  rollStory,
  rollDice,
  useSmokeBomb,
  usePopularGirlHealth,
  confirmDamage,
  getLegalSpaces,
  getSequentialPathInfo,
  getSelectableRolledDice,
  spendStamina,
  spendFocus,
  spendSong,
  useMonsterKid,
  useOilSlick,
  useStrobeLights,
  useMarbles,
  useFlare,
  useZapPool,
  usePowerBallads,
  useClerkAbility,
  useGrandma,
  useCheerleader,
  useSmolderingCrossOut,
  useSteelCage,
  usePumpUpTheJam,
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
  getEffectiveEnemyDef,
  getEffectiveBossDef,
  areTrapsBlocked,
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
  canUndo,
  undo,
  calculateScore,
  getWolfmanProgress,
  getAvailablePlotIcons,
  getResourceAvailable,
  serializeState,
  deserializeState,
} from '../src/engine.js';

function setDice(state, goodVals, evilVals) {
  state.phase = 'mark';
  state.pending = [];
  state.pendingDamage = null;
  state.dice = [
    { id: 0, kind: 'good', value: goodVals[0], used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: goodVals[1], used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: goodVals[2], used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: evilVals[0], used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: evilVals[1], used: false, discarded: false, fromSong: false },
  ];
}

test('Setup initializes The Weird Guy tracks and 4 locations accurately', () => {
  const s = createGame({ seed: 42 });
  assert.equal(s.phase, 'choose_location');
  assert.equal(getResourceAvailable(s.hero.tracks.health), 6);
  assert.equal(getResourceAvailable(s.hero.tracks.stamina), 2);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 2);
  assert.equal(getResourceAvailable(s.hero.tracks.song), 1);

  assert.equal(s.locations.quickstop.timeLeft, 3);
  assert.equal(s.locations.quickstop.enemies.length, 2);
  assert.equal(s.locations.kxtv.enemies.length, 3);
  assert.equal(s.locations.records_reels.enemies.length, 3);
  assert.equal(s.locations.secret_lab.timeLeft, 7);
  assert.equal(s.locations.secret_lab.bossCells.length, 4);
  assert.equal(s.locations.secret_lab.enemies.length, 4);
});

test('Sequential path rescues Ally (no 1<->6 wrap), activates next turn, preserves unused Time', () => {
  const s = createGame({ seed: 1 });
  assert.equal(chooseLocation(s, 'quickstop').ok, true);
  // Quickstop Door is at (0,1). Ally (The Jock) is at (5,0).
  // Path: (1,1)=6 -> (2,1)=1 (INVALID wrap!) -> (3,1)=2 -> (4,1)=3 -> (5,1)=4 (adjacent to Ally at 5,0)
  setDice(s, [6, 1, 2], [3, 4]);
  assert.equal(markDieInLocation(s, 0, 1, 1).ok, true);
  assert.equal(markDieInLocation(s, 1, 2, 1).ok, true);
  assert.equal(markDieInLocation(s, 2, 3, 1).ok, true);
  assert.equal(markDieInLocation(s, 3, 4, 1).ok, true);
  assert.equal(markDieInLocation(s, 4, 5, 1).ok, true);

  // Because 6 -> 1 cannot wrap, Ally must NOT be rescued yet!
  assert.equal(s.locations.quickstop.allyRescued, false);
  assert.equal(getSequentialPathInfo(s.locations.quickstop).allyRescued, false);

  // Now advance time (2 Time left) and build a valid sequential path via col 2 -> col 1 -> (5,1)
  assert.equal(advanceTime(s).ok, true);
  assert.equal(s.locations.quickstop.timeLeft, 2);

  // Valid sequential path from Door (0,1): (0,2)=5 -> (1,2)=4 -> (2,2)=3 -> (3,2)=2 -> (3,1)=2 (already marked!) -> (4,1)=3 -> (5,1)=4 -> Ally(5,0)
  setDice(s, [5, 4, 3], [2, 2]);
  assert.equal(markDieInLocation(s, 0, 0, 2).ok, true);
  assert.equal(markDieInLocation(s, 1, 1, 2).ok, true);
  assert.equal(markDieInLocation(s, 2, 2, 2).ok, true);
  assert.equal(markDieInLocation(s, 3, 3, 2).ok, true);
  // Ally should now be rescued, but NOT active until after Advance Time!
  assert.equal(s.locations.quickstop.allyRescued, true);
  assert.equal(s.allies.jock.rescued, true);
  assert.equal(s.allies.jock.active, false);
  assert.equal(canAdvanceTime(s), false); // Still have 1 die left to mark!

  // Mark last die
  assert.equal(markDieInLocation(s, 4, 4, 0).ok, true);
  assert.equal(canAdvanceTime(s), true);
  assert.equal(advanceTime(s).ok, true);

  // Ally is now active, location completed with 1 unused Time (3 - 2 turns = 1)!
  assert.equal(s.allies.jock.active, true);
  assert.equal(s.locations.quickstop.completed, true);
  assert.equal(s.locations.quickstop.timeLeft, 1);
  assert.equal(s.phase, 'roll_story');
});

test('Upgrades collect on matching adjacent pair (non-adjacent spaces allowed)', () => {
  const s = createGame({ seed: 2 });
  chooseLocation(s, 'quickstop');
  // Health upgrade (+) is at (1,0). Adjacent empty spaces: (0,0) and (2,0) — not adjacent to each other!
  setDice(s, [3, 3, 4], [2, 5]);
  // Reach (0,0) from Door (0,1)
  assert.equal(markDieInLocation(s, 0, 0, 0).ok, true); // 3 next to +
  assert.equal(getResourceAvailable(s.hero.tracks.health), 6);
  // Reach (2,0) via (1,1) -> (2,1) -> (2,0)
  assert.equal(markDieInLocation(s, 2, 1, 1).ok, true);
  assert.equal(markDieInLocation(s, 3, 2, 1).ok, true);
  assert.equal(markDieInLocation(s, 1, 2, 0).ok, true); // second 3 next to +!
  assert.equal(s.locations.quickstop.cells[1][0].collected, true);
  assert.equal(getResourceAvailable(s.hero.tracks.health), 8); // 6 + 2 unlocked
  assert.equal(s.stats.upgradeGroupsUnlocked, 1);
});

test('Enemy defeat grants reward choice & Crossbow works on Good and Evil dice capped at 6', () => {
  const s = createGame({ seed: 3 });
  chooseLocation(s, 'quickstop');
  // Build Crossbow manually
  s.traps.crossbow.circled = [true, true, true];
  s.traps.crossbow.built = true;

  // Shadow Agent at (2,3) has DEF 5, LIFE 2, reward [3, 4].
  // Reach (2,2) adjacent to (2,3): Door (0,1) -> (0,2) -> (1,2) -> (2,2) -> (3,3)
  setDice(s, [2, 2, 5], [4, 4]);
  markDieInLocation(s, 0, 0, 2);
  markDieInLocation(s, 1, 1, 2);
  // Mark Good 5 at (2,2) -> 1 dmg to Shadow Agent (2,3)
  markDieInLocation(s, 2, 2, 2);
  assert.equal(s.locations.quickstop.enemies[0].damage, 1);
  // Mark Evil 4 at (1,1) (not adjacent to any enemy -> crossbow rejected!)
  assert.equal(markDieInLocation(s, 3, 1, 1, { useCrossbow: true }).ok, false);
  markDieInLocation(s, 3, 3, 2);
  // Now mark Evil 4 at (3,3) adjacent to Shadow Agent (2,3) WITH Crossbow -> 4+2=6 >= DEF 5 -> defeats Shadow Agent!
  assert.equal(markDieInLocation(s, 4, 3, 3, { useCrossbow: true }).ok, true);
  assert.equal(s.locations.quickstop.cells[3][3].value, 6);
  assert.equal(s.traps.crossbow.usesLeft, 1);
  assert.equal(s.locations.quickstop.enemies[0].defeated, true);
  assert.equal(s.stats.enemiesDefeated, 1);

  // Pending reward choice [3, 4]
  assert.equal(s.pending.length, 1);
  assert.equal(s.pending[0].type, 'reward_choice');
  assert.deepEqual(s.pending[0].values, [3, 4]);
  assert.equal(resolvePendingChoice(s, 4).ok, true);
  assert.equal(s.pending[0].type, 'free_die');
  assert.equal(s.pending[0].value, 4);
  // Use free 4 to circle a Trap number on Bear Trap (cost [3, 3, 4])!
  assert.equal(markPendingDieOnTrap(s, 'bear_trap', 2).ok, true);
  assert.equal(s.traps.bear_trap.circled[2], true);
  assert.equal(s.pending.length, 0);
});

test('Traps reject Evil Dice, Connect the Dots gives 2 & 3 on Trap completion', () => {
  const s = createGame({ seed: 4 });
  chooseLocation(s, 'quickstop');
  setDice(s, [1, 1, 2], [1, 2]);
  // Evil die rejected on Trap
  assert.equal(markDieOnTrap(s, 3, 'crossbow', 0).ok, false);
  // Good dice complete Crossbow [1, 1, 2]
  assert.equal(markDieOnTrap(s, 0, 'crossbow', 0).ok, true);
  assert.equal(markDieOnTrap(s, 1, 'crossbow', 1).ok, true);
  assert.equal(markDieOnTrap(s, 2, 'crossbow', 2).ok, true);
  assert.equal(s.traps.crossbow.built, true);
  // Connect the Dots queued free 2 and free 3!
  assert.equal(s.pending.length, 2);
  assert.equal(s.pending[0].value, 2);
  assert.equal(s.pending[1].value, 3);
  assert.equal(markPendingDieInLocation(s, 0, 0).ok, true); // marks 2
  assert.equal(markPendingDieInLocation(s, 1, 1).ok, true); // marks 3
  assert.equal(s.pending.length, 0);
});

test('Clean Your Room! enforces lowest-to-highest order and clears on enemy defeat', () => {
  const s = createGame({ seed: 5 });
  chooseLocation(s, 'records_reels');
  s.stories.clean_your_room.activated = true;
  setDice(s, [5, 2, 4], [6, 3]);
  // Only die index 1 (value 2) is selectable!
  assert.deepEqual(getSelectableRolledDice(s), [1]);
  assert.equal(markDieInLocation(s, 0, 0, 1).ok, false); // 5 blocked
  assert.equal(markDieInLocation(s, 1, 0, 1).ok, true); // 2 allowed
  assert.deepEqual(getSelectableRolledDice(s), [4]); // 3 is next lowest
  assert.equal(markDieInLocation(s, 4, 1, 1).ok, true); // 3
  assert.equal(markDieInLocation(s, 2, 2, 1).ok, true); // 4
  // Next lowest is 5 (index 0); mark at (2,0) adjacent to Furkill at (3,0) (DEF 4, LIFE 1)
  assert.equal(markDieInLocation(s, 0, 2, 0).ok, true);
  // Furkill defeated -> Clean Your Room cleared -> +1 Song, rewardEarned=true!
  assert.equal(s.stories.clean_your_room.cleared, true);
  assert.equal(s.stories.clean_your_room.rewardEarned, true);
  assert.equal(s.stats.songsCollected, 1);
  assert.equal(getResourceAvailable(s.hero.tracks.song), 2);
});

test("You're Grounded! blocks Song collection until Stamina clears it and grants 2 free Trap circles", () => {
  const s = createGame({ seed: 6 });
  chooseLocation(s, 'quickstop');
  s.stories.grounded.activated = true;
  // Stamina is at (3,0); Song is at (5,3)
  // Mark path down to Song (5,3) and surround with two 2s while Grounded
  s.locations.quickstop.cells[4][3].value = 2;
  s.locations.quickstop.cells[5][1].value = 1; // empty space adjacent to (5,2)
  setDice(s, [2, 4, 4], [1, 1]);
  assert.equal(markDieInLocation(s, 0, 5, 2).ok, true); // 2 next to Song (5,3), with (4,3)=2 -> blocked by Grounded!
  assert.equal(s.locations.quickstop.cells[5][3].collected, false);

  // Now collect Stamina at (3,0) by marking two 4s at (2,0) and (4,0)
  s.locations.quickstop.cells[1][1].value = 1;
  s.locations.quickstop.cells[2][1].value = 1;
  s.locations.quickstop.cells[3][1].value = 1;
  s.locations.quickstop.cells[4][1].value = 1;
  assert.equal(markDieInLocation(s, 1, 2, 0).ok, true); // 4
  assert.equal(markDieInLocation(s, 2, 4, 0).ok, true); // 4 -> collects Stamina -> clears Grounded!
  assert.equal(s.stories.grounded.cleared, true);
  assert.equal(s.stories.grounded.rewardEarned, true);
  // Song at (5,3) re-checked and collected now that Grounded cleared!
  assert.equal(s.locations.quickstop.cells[5][3].collected, true);
  assert.equal(s.stats.songsCollected, 1);

  // Pending reward: circle any 2 Trap numbers!
  assert.equal(s.pending[0].type, 'free_trap_circle');
  assert.equal(s.pending[0].remaining, 2);
  assert.equal(useFreeTrapCircle(s, 'final_countdown', 3).ok, true); // circle 6
  assert.equal(useFreeTrapCircle(s, 'final_countdown', 2).ok, true); // circle 5
  assert.equal(s.traps.final_countdown.circled[2], true);
  assert.equal(s.traps.final_countdown.circled[3], true);
  assert.equal(s.pending.length, 0);
});

test('Damage mitigation with Smoke Bomb and Popular Girl Song-as-Health, plus Undo', () => {
  const s = createGame({ seed: 7 });
  chooseLocation(s, 'quickstop');
  s.traps.smoke_bomb.built = true;
  s.traps.smoke_bomb.usesLeft = 3;
  s.allies.popular_girl = { rescued: true, active: true, crossedOut: false };

  // Simulate incoming 3 damage
  s.phase = 'resolve_damage';
  s.pendingDamage = { total: 3, remaining: 3, sources: [{ label: '2x Shadow Agent + Bad Luck', amount: 3 }], mitigated: [] };

  assert.equal(useSmokeBomb(s).ok, true);
  assert.equal(s.pendingDamage.remaining, 2);
  assert.equal(usePopularGirlHealth(s).ok, true);
  assert.equal(s.pendingDamage.remaining, 1);
  assert.equal(getResourceAvailable(s.hero.tracks.song), 0);

  // Undo restores Song!
  assert.equal(canUndo(s), true);
  assert.equal(undo(s).ok, true);
  assert.equal(s.pendingDamage.remaining, 2);
  assert.equal(getResourceAvailable(s.hero.tracks.song), 1);

  assert.equal(confirmDamage(s).ok, true);
  assert.equal(getResourceAvailable(s.hero.tracks.health), 4); // 6 - 2
  assert.equal(s.phase, 'mark');
});

test('Hero resources: Focus + Jock (+1), Popular Girl Song-as-Focus, Stamina reroll, Song reroll used die', () => {
  const s = createGame({ seed: 8 });
  chooseLocation(s, 'quickstop');
  s.allies.jock = { rescued: true, active: true, crossedOut: false };
  s.allies.popular_girl = { rescued: true, active: true, crossedOut: false };
  setDice(s, [4, 2, 6], [3, 5]);

  // Jock allows +1 with Focus
  assert.equal(spendFocus(s, 0, 1).ok, true);
  assert.equal(s.dice[0].value, 5);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 1);

  // Popular Girl allows spending Song as Focus (-2 on die 2: 6 -> 4)
  assert.equal(spendFocus(s, 2, -2, { useSong: true }).ok, true);
  assert.equal(s.dice[2].value, 4);
  assert.equal(getResourceAvailable(s.hero.tracks.song), 0);

  // Stamina rerolls unused Good Dice & clears undo
  assert.equal(spendStamina(s, [1]).ok, true);
  assert.equal(canUndo(s), false);
  assert.equal(getResourceAvailable(s.hero.tracks.stamina), 1);

  // Add a song and mark die 0, then roll it back with spendSong
  s.hero.tracks.song.bonus++;
  markDieInLocation(s, 0, 0, 0);
  assert.equal(s.dice[0].used, true);
  assert.equal(spendSong(s, 0).ok, true);
  assert.equal(s.dice[0].used, false);
  assert.equal(s.dice[0].fromSong, true);
});

test('Once Bitten & The Reporter resolve at start of Final Showdown; Wolfman Deadly & Silver Shavings win', () => {
  const s = createGame({ seed: 9 });
  // Fast-forward to end of 3rd starting location
  s.locations.quickstop.completed = true;
  s.locations.quickstop.visited = true;
  s.locations.quickstop.timeLeft = 1;
  s.locations.kxtv.completed = true;
  s.locations.kxtv.visited = true;
  s.locations.kxtv.timeLeft = 0;
  s.locationsCompleted = 2;
  s.allies.jock = { rescued: true, active: true, crossedOut: false };
  s.allies.reporter = { rescued: true, active: true, crossedOut: false };
  s.stories.once_bitten.activated = true; // Active & not cleared!

  chooseLocation(s, 'records_reels');
  s.locations.records_reels.timeLeft = 1;
  setDice(s, [1, 1, 1], [1, 1]);
  for (let i = 0; i < 5; i++) s.dice[i].used = true;
  assert.equal(advanceTime(s).ok, true);

  // Should be in Final Showdown setup with Once Bitten pending!
  assert.equal(s.currentLocationId, 'secret_lab');
  assert.equal(s.phase, 'showdown_setup');
  assert.equal(s.pending[0].type, 'once_bitten_sacrifice');

  // Sacrifice The Jock so The Reporter stays active!
  assert.equal(resolveOnceBitten(s, 'jock').ok, true);
  assert.equal(s.allies.jock.crossedOut, true);
  assert.equal(s.allies.jock.active, false);

  // Now The Reporter triggers! Pick Once Bitten reward [2, 4, 6]
  assert.equal(s.pending[0].type, 'reporter_choice');
  assert.equal(resolveReporterChoice(s, 'once_bitten').ok, true);
  assert.equal(s.stories.once_bitten.rewardEarned, true);
  assert.equal(s.pending.length, 3); // 2, 4, 6
  assert.equal(markPendingDieInLocation(s, 3, 0).ok, true); // 2 adjacent to Door (4,0)
  assert.equal(markPendingDieInLocation(s, 4, 1).ok, true); // 4 adjacent to Door (4,0)
  assert.equal(markPendingDieInLocation(s, 3, 1).ok, true); // 6
  assert.equal(s.phase, 'roll');
  assert.equal(s.locations.secret_lab.timeLeft, 7); // Setup didn't cost Time!

  // Now test Silver Shavings with 3 Plot Icons collected (requires 6 - 3 = 3 unique adjacent numbers!)
  s.plotIconsCollected = 3;
  // Connect a bridge to Wolfman (2x2 at rows 1..2, cols 12..13)
  for (let c = 1; c <= 11; c++) {
    if (s.locations.secret_lab.cells[3][c]?.type === 'empty') {
      s.locations.secret_lab.cells[3][c].value = 1;
    }
  }
  s.locations.secret_lab.cells[2][11].value = 1; // adjacent to Boss (2,12) -> unique #1: 1
  s.locations.secret_lab.cells[1][11].value = 2; // adjacent to Boss (1,12) -> unique #2: 2
  setDice(s, [3, 4, 5], [1, 2]);
  // Mark 3 at (3,12) adjacent to Boss (2,12) -> 3rd unique number -> VICTORY!
  assert.equal(markDieInLocation(s, 0, 3, 12).ok, true);
  assert.equal(s.phase, 'game_over');
  assert.equal(s.outcome, 'victory');
  assert.equal(s.boss.defeatMethod, 'silver_shavings');
  assert.equal(s.locations.secret_lab.timeLeft, 6); // 1 turn used -> 6 unused Time!

  // Verify Final Scoring:
  // Allies rescued: 2 (Jock still counts even though crossed out! + Reporter) = 20
  // Story rewards: 1 (Once Bitten via Reporter) = 5
  // Boss defeated: 20
  // Unused Time: 1 (quickstop) + 0 + 0 + 6 (secret_lab) = 7 * 3 = 21
  const score = calculateScore(s);
  assert.equal(score.total, 20 + 5 + 20 + 21);

  // Serialization round-trip
  const rt = deserializeState(serializeState(s));
  assert.equal(rt.outcome, 'victory');
  assert.equal(calculateScore(rt).total, score.total);
});

test('Final Countdown grants an extra turn without Evil effects or Time loss', () => {
  const s = createGame({ seed: 10 });
  chooseLocation(s, 'quickstop');
  s.traps.final_countdown.built = true;
  s.traps.final_countdown.usesLeft = 1;
  s.locations.quickstop.timeLeft = 1;
  setDice(s, [1, 2, 3], [4, 5]);
  for (let i = 0; i < 5; i++) s.dice[i].used = true;

  assert.equal(activateFinalCountdown(s).ok, true);
  assert.equal(advanceTime(s).ok, true);
  // Even though timeLeft dropped to 0, Final Countdown gives an extra turn BEFORE leaving!
  assert.equal(s.phase, 'roll');
  assert.equal(s.extraTurn, true);
  assert.equal(s.currentLocationId, 'quickstop');

  // Roll on extra turn: skips resolve_damage even if Evil Dice are 6-6!
  assert.equal(rollDice(s).ok, true);
  assert.equal(s.phase, 'mark');
  assert.equal(s.pendingDamage, null);
});

test('The Rocker adventure setup and Turn It Up rolls two used dice (Good or Evil)', () => {
  const s = createGame({ adventureId: 'rocker_alien_invader', seed: 101 });
  assert.equal(s.hero.name, 'The Rocker');
  assert.equal(s.boss.name, 'Alien Invader');
  assert.equal(s.boss.life, 7);
  assert.equal(s.locations.quickstop_rocker.enemies.length, 3);
  assert.equal(s.locations.biker_bar.enemies.length, 2);
  assert.equal(s.locations.records_reels_rocker.enemies.length, 3);
  assert.equal(s.locations.secret_lab_alien.enemies.length, 4);

  chooseLocation(s, 'quickstop_rocker');
  setDice(s, [4, 5, 6], [2, 3]);
  // Mark Good 4 and Evil 2
  assert.equal(markDieInLocation(s, 0, 0, 0).ok, true);
  assert.equal(markDieInLocation(s, 3, 1, 1).ok, true);
  // Turn It Up: spend 1 Song to roll BOTH used dice (1 Good + 1 Evil)!
  assert.equal(spendSong(s, [0, 3]).ok, true);
  assert.equal(s.dice[0].used, false);
  assert.equal(s.dice[3].used, false);
  assert.equal(getResourceAvailable(s.hero.tracks.song), 0);
});

test('Silver Bullet, Steel Cage, Oil Slick (Step 2 & 3), and Pump Up The Jam Traps', () => {
  const s = createGame({ adventureId: 'rocker_alien_invader', seed: 102 });
  chooseLocation(s, 'quickstop_rocker');
  s.traps.silver_bullet.built = true;
  s.traps.oil_slick.built = true;
  s.traps.steel_cage.built = true;
  s.traps.pump_up_the_jam.built = true;

  // Test Oil Slick in Step 2: Evil [4, 4] triggers 2x Alien Drone (4+) + Bad Luck = 3 dmg
  s.phase = 'resolve_damage';
  s.dice = [
    { id: 0, kind: 'good', value: 2, used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: 3, used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: 5, used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: 4, used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: 4, used: false, discarded: false, fromSong: false },
  ];
  s.pendingDamage = { total: 3, remaining: 3, mitigatedCount: 0, sources: [], mitigated: [], triggersAbduct: false };
  // Oil Slick lowers Evil [4, 4] -> [3, 3]: Alien Drones no longer trigger! Only Bad Luck (1 dmg) remains!
  assert.equal(useOilSlick(s).ok, true);
  assert.equal(s.dice[3].value, 3);
  assert.equal(s.dice[4].value, 3);
  assert.equal(s.pendingDamage.remaining, 1);
  assert.equal(confirmDamage(s).ok, true);

  // Test Pump Up The Jam: unused Good Dice [2, 3, 5] -> [4, 5, 6]
  assert.equal(usePumpUpTheJam(s).ok, true);
  assert.deepEqual(s.dice.slice(0, 3).map((d) => d.value), [4, 5, 6]);

  // Reach (1,0) adjacent to Alien Drone at (2,0) (DEF 3, LIFE 1, reward [1, 2])
  markDieInLocation(s, 0, 0, 0); // 4
  // Mark 5 at (1,0) WITH Silver Bullet -> defeats Alien Drone (2,0) AND queues Silver Bullet bonus 4 next to (1,0)!
  assert.equal(markDieInLocation(s, 1, 1, 0, { useSilverBullet: true }).ok, true);
  assert.equal(s.locations.quickstop_rocker.enemies[0].defeated, true);
  // Pending[0] is Silver Bullet free_die(4) adjacentTo (1,0), Pending[1] is Alien Drone reward_choice [1,2]!
  assert.equal(s.pending[0].source, 'Silver Bullet');
  assert.equal(s.pending[0].value, 4);
  // Only (1,1) is empty & adjacent to (1,0) (since (0,0) is marked and (2,0) is enemy)
  assert.equal(markPendingDieInLocation(s, 0, 2).ok, false); // not adjacent to (1,0)
  assert.equal(markPendingDieInLocation(s, 1, 1).ok, true); // marks 4 at (1,1)

  // Now Alien Drone reward_choice is on top! Apply Steel Cage for DOUBLE reward!
  assert.equal(s.pending[0].type, 'reward_choice');
  assert.equal(useSteelCage(s).ok, true);
  assert.equal(s.pending.length, 2);
  assert.equal(resolvePendingChoice(s, 2).ok, true);
  assert.equal(markPendingDieInLocation(s, 0, 2).ok, true);
  assert.equal(resolvePendingChoice(s, 1).ok, true);
  assert.equal(markPendingDieInLocation(s, 1, 2).ok, true);
  assert.equal(s.pending.length, 0);
});

test('The Arcade Kid & The Monster Kid ally abilities work accurately', () => {
  const s = createGame({ adventureId: 'rocker_alien_invader', seed: 103 });
  s.allies.arcade_kid = { rescued: true, active: true, crossedOut: false };
  s.allies.monster_kid = { rescued: true, active: true, crossedOut: false };
  chooseLocation(s, 'quickstop_rocker');
  setDice(s, [1, 4, 5], [6, 2]);

  // Monster Kid: discard Good 1 (idx 0) to duplicate Evil 6 (idx 3)
  assert.equal(useMonsterKid(s, 0, 3).ok, true);
  assert.equal(s.dice[0].discarded, true);
  assert.equal(s.dice.length, 6);
  assert.equal(s.dice[5].kind, 'evil');
  assert.equal(s.dice[5].value, 6);
  // Only once per turn
  assert.equal(useMonsterKid(s, 1, 3).ok, false);

  // Defeat first Alien Drone at (2,0) via (0,0) -> (1,0) -> triggers Arcade Kid upgrade choice!
  markDieInLocation(s, 1, 0, 0);
  markDieInLocation(s, 2, 1, 0); // defeats Alien Drone (2,0)
  // Resolve enemy reward first (skip), then Arcade Kid choice!
  skipPending(s);
  assert.equal(s.pending[0].type, 'arcade_kid_choice');
  assert.equal(resolveArcadeKid(s, 'focus').ok, true);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 4); // 2 + 2 unlocked
  assert.equal(s.stats.upgradeGroupsUnlocked, 1);

  // Defeating a 2nd enemy in the SAME location does NOT re-trigger Arcade Kid!
  s.locations.quickstop_rocker.cells[2][1].value = 1;
  markDieInLocation(s, 5, 3, 1); // 6 next to Alien Drone (3,0) -> defeats 2nd Drone
  skipPending(s); // skip enemy reward
  assert.equal(s.pending.length, 0);
});

test('Imagining Things & Homework First! stories enforce penalties and clear accurately', () => {
  const s = createGame({ adventureId: 'rocker_alien_invader', seed: 104 });
  chooseLocation(s, 'quickstop_rocker');
  s.stories.imagining_things.activated = true;
  s.stories.homework_first.activated = true;

  // Roll dice manually to trigger Imagining Things discard
  s.phase = 'roll';
  s.rng = 104;
  rollDice(s);
  if (s.phase === 'resolve_damage') confirmDamage(s);
  // Force a clear scenario for Imagining Things
  setDice(s, [2, 5, 6], [3, 4]);
  s.pending.unshift({ type: 'imagining_things_discard' });
  // Cannot skip Imagining Things or discard a 5!
  assert.equal(skipPending(s).ok, false);
  assert.equal(resolveImaginingThings(s, 1).ok, false);
  assert.equal(resolveImaginingThings(s, 0).ok, true);
  assert.equal(s.dice[0].discarded, true);

  // Homework First! blocks spending dice on Traps
  s.dice[1].value = 1; // matches Silver Bullet [1, 1, 2]
  assert.equal(markDieOnTrap(s, 1, 'silver_bullet', 0).ok, false);

  // Clear Homework First! by marking a sequence of 3 unique numbers: 3 -> 4 -> 5
  setDice(s, [3, 4, 5], [1, 1]);
  markDieInLocation(s, 0, 0, 0); // 3
  markDieInLocation(s, 1, 1, 0); // 4 (defeats Alien Drone at 2,0 -> queues reward)
  skipPending(s); // skip Alien Drone reward before marking next die
  assert.equal(s.stories.homework_first.cleared, false);
  markDieInLocation(s, 2, 1, 1); // 5 -> 3-4-5 sequence clears Homework First!
  assert.equal(s.stories.homework_first.cleared, true);
  assert.equal(s.stories.homework_first.rewardEarned, true);
  // Research reward [2, 4] queued!
  assert.equal(s.pending.some((p) => p.source === 'Research' && p.value === 2), true);
  assert.equal(s.pending.some((p) => p.source === 'Research' && p.value === 4), true);
});

test('Alien Invader Abduct crosses out Ally (keeping 10 pts) and Feedback deals Boss damage on Song spend', () => {
  const s = createGame({ adventureId: 'rocker_alien_invader', seed: 105 });
  // Jump straight to Final Showdown with 1 rescued Ally and 2 collected Plot Icons
  s.currentLocationId = 'secret_lab_alien';
  s.locations.secret_lab_alien.visited = true;
  s.allies.popular_girl = { rescued: true, active: true, crossedOut: false };
  s.plotIconsCollected = 2;

  // Step 2: Evil doubles [4, 4] triggers Alien Invader (4+) + Bad Luck + Abduct!
  s.phase = 'resolve_damage';
  s.dice = [
    { id: 0, kind: 'good', value: 5, used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: 6, used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: 3, used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: 4, used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: 4, used: false, discarded: false, fromSong: false },
  ];
  s.pendingDamage = { total: 2, remaining: 2, mitigatedCount: 0, sources: [], mitigated: [], triggersAbduct: true };
  assert.equal(confirmDamage(s).ok, true);
  assert.equal(s.pending[0].type, 'abduct_ally');
  assert.equal(resolveAbduct(s, 'popular_girl').ok, true);
  assert.equal(s.allies.popular_girl.crossedOut, true);
  assert.equal(s.allies.popular_girl.active, false);

  // Mark one die, then spend Song -> triggers Feedback offer!
  s.boss.damage = 6; // 1 HP left!
  markDieInLocation(s, 0, 3, 0);
  assert.equal(spendSong(s, [0]).ok, true);
  assert.equal(s.pending[0].type, 'feedback_offer');
  assert.equal(acceptFeedback(s).ok, true);
  assert.equal(getAvailablePlotIcons(s), 1);
  assert.equal(s.phase, 'game_over');
  assert.equal(s.outcome, 'victory');
  // Abducted Ally still scores 10 pts (Rules p.6)!
  const sc = calculateScore(s);
  assert.equal(sc.items.find((i) => i.label === 'Allies rescued').pts, 10);
});

test('Mix & Match custom setup combines Hero, Boss, Traps, and bundled Location Set cleanly', () => {
  // Rebel and Dracula separated: Lil' Sister vs Dracula at Gymnasium (Brooks, Pharmacy, Q-Mart + Rebel Stories)
  const s = createGame({
    customMix: true,
    heroId: 'lil_sister',
    bossId: 'dracula',
    locationSetId: 'gymnasium',
    trapSetId: 'clerk_traps',
    seed: 106,
  });
  assert.equal(s.hero.name, "The Lil' Sister");
  assert.equal(s.boss.name, 'Dracula');
  assert.equal(s.showdownId, 'gymnasium');
  assert.deepEqual(s.locationOrder, ['the_brooks', 'pharmacy', 'q_mart']);
  assert.equal(s.locations.the_brooks.allyId, 'weird_guy_ally');
  assert.equal(s.locations.pharmacy.allyId, 'cop');
  assert.equal(s.locations.q_mart.allyId, 'brain');
  assert.deepEqual(s.storyOrder, ['ask_crush_out', 'once_bitten', 'home_before_dark']);
  assert.deepEqual(s.trapOrder, ['silver_bullet', 'flare', 'steel_cage', 'pump_up_the_jam']);

  // Any Hero against any Boss at any other Location Set (Rebel vs Wolfman at Power Plant)
  const s2 = createGame({
    customMix: true,
    heroId: 'rebel',
    bossId: 'wolfman',
    locationSetId: 'power_plant',
    trapSetId: 'weird_guy_traps',
    seed: 107,
  });
  assert.equal(s2.hero.name, 'The Rebel');
  assert.equal(s2.boss.name, 'Wolfman');
  assert.equal(s2.showdownId, 'power_plant');
  assert.deepEqual(s2.locationOrder, ['fair_diner', 'mechanic', 'furniture_store']);
  assert.deepEqual(s2.storyOrder, ['tick_tick_boom', 'hack_alien_ship', 'smoldering_crash']);
});

test('The Rebel Rule Breaker (1<->6), The Brain (2x Focus), The Cop (+1), and Weird Guy Ally', () => {
  const s = createGame({ adventureId: 'rebel_dracula', seed: 201 });
  assert.equal(s.hero.name, 'The Rebel');
  assert.equal(s.boss.name, 'Dracula');
  assert.equal(s.boss.def, 6);
  assert.equal(s.boss.dmg, 2);
  assert.equal(s.boss.life, 7);
  assert.equal(s.locations.gymnasium.cells[1][2].type, 'blocked');
  assert.equal(s.locations.gymnasium.cells[3][2].type, 'blocked');

  s.allies.brain = { rescued: true, active: true, crossedOut: false };
  s.allies.cop = { rescued: true, active: true, crossedOut: false };
  s.allies.weird_guy_ally = { rescued: true, active: true, crossedOut: false };
  chooseLocation(s, 'the_brooks');
  setDice(s, [1, 6, 5], [2, 3]);

  // Rule Breaker + The Brain: spend 1 Focus to flip 1 -> 6, then free 2nd Focus flips 6 -> 1!
  assert.equal(spendFocus(s, 0, 5).ok, true);
  assert.equal(s.dice[0].value, 6);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 1);
  assert.equal(s.freeFocusCharges, 1);
  assert.equal(spendFocus(s, 1, -5).ok, true);
  assert.equal(s.dice[1].value, 1);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 1); // 2nd Focus was free via The Brain!
  assert.equal(s.freeFocusCharges, 0);

  // The Cop: +1 next to an enemy (once per turn). Bully is at (2,1) in The Brooks!
  // Mark (1,1) adjacent to Door (0,1) AND Bully (2,1) with Good 5 + The Cop -> 6!
  assert.equal(markDieInLocation(s, 2, 1, 1, { useCop: true }).ok, true);
  assert.equal(s.locations.the_brooks.cells[1][1].value, 6);
  assert.equal(s.copUsedThisTurn, true);
  // Second Cop use in same turn rejected
  assert.equal(markDieInLocation(s, 4, 1, 2, { useCop: true }).ok, false);

  // Weird Guy Ally: completing Can Swing [1,1,2] grants free 2 and 3!
  s.traps.can_swing.circled = [true, true, false];
  s.dice[0].value = 2;
  assert.equal(markDieOnTrap(s, 0, 'can_swing', 2).ok, true);
  assert.equal(s.traps.can_swing.built, true);
  assert.equal(s.pending.length, 2);
  assert.equal(s.pending[0].value, 2);
  assert.equal(s.pending[1].value, 3);
});

test('Can Swing (skips blocked cell), Strobe Lights, Trip Wire, and New Wave Traps', () => {
  const s = createGame({ adventureId: 'rebel_dracula', seed: 202 });
  // Put player in Gymnasium to test skipping over blocked obstacle '#' at (1,2) & (3,2)
  s.currentLocationId = 'gymnasium';
  s.locations.gymnasium.visited = true;
  s.traps.can_swing.built = true;
  s.traps.strobe_lights.built = true;
  s.traps.trip_wire.built = true;
  s.traps.new_wave.built = true;

  // Strobe Lights in Step 2: Evil [5, 5] triggers 2x Ghoul (2 dmg) + Dracula (2 dmg) + Bad Luck (1 dmg) = 5 dmg!
  // Muting one Evil 5 drops it to 1x Ghoul (1) + Dracula (2) = 3 dmg (no Bad Luck!)
  s.phase = 'resolve_damage';
  s.dice = [
    { id: 0, kind: 'good', value: 3, used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: 5, used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: 6, used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: 5, used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: 5, used: false, discarded: false, fromSong: false },
  ];
  s.pendingDamage = { total: 5, remaining: 5, mitigatedCount: 0, sources: [], mitigated: [], triggersAbduct: false };
  assert.equal(useStrobeLights(s, 3).ok, true);
  assert.equal(s.pendingDamage.remaining, 3);
  assert.equal(confirmDamage(s).ok, true);

  // Mark (1,0) adjacent to Door (2,0), then (1,1) -> blocked '#' is at (1,2) -> (1,3) is adjacent to Ghoul at (2,3)!
  s.locations.gymnasium.cells[1][0].value = 1;
  s.locations.gymnasium.cells[1][1].value = 1;
  // Can Swing skips blocked (1,2) from (1,1) to mark (1,3) adjacent to Ghoul (2,3)!
  assert.equal(markDieInLocation(s, 1, 1, 3, { useCanSwing: true }).ok, true);
  assert.equal(s.locations.gymnasium.cells[1][3].value, 5);
  assert.equal(s.locations.gymnasium.enemies[1].damage, 1);

  // New Wave: mark Good 3 at (3,0) adjacent to Door (2,0) -> fills empty spaces in col 0 (only (3,0) since (1,0) is 1, (0,0)=S, (2,0)=D, (4,0)=F)
  // Better: mark Good 3 at (2,1) -> fills empty spaces in col 1: (0,1), (3,1), (4,1) with 3s!
  assert.equal(markDieInLocation(s, 0, 2, 1, { useNewWave: true }).ok, true);
  assert.equal(s.locations.gymnasium.cells[0][1].value, 3);
  assert.equal(s.locations.gymnasium.cells[2][1].value, 3);
  assert.equal(s.locations.gymnasium.cells[3][1].value, 3);
  assert.equal(s.locations.gymnasium.cells[4][1].value, 3);

  // Trip Wire: spend Trip Wire instead of crossing out Location Time!
  for (const d of s.dice) d.used = true;
  assert.equal(s.locations.gymnasium.timeLeft, 7);
  assert.equal(advanceTime(s, { useTripWire: true }).ok, true);
  assert.equal(s.locations.gymnasium.timeLeft, 7);
  assert.equal(s.traps.trip_wire.usesLeft, 0);
});

test('Dracula Dominate triggers in Boss columns until all 3 Plot Icons are collected', () => {
  const s = createGame({ adventureId: 'rebel_dracula', seed: 203 });
  s.currentLocationId = 'gymnasium';
  s.locations.gymnasium.visited = true;
  // Build path to column 10 (Dracula's left column: Boss cells are rows 1..2, cols 10..11)
  for (let c = 1; c <= 9; c++) {
    if (s.locations.gymnasium.cells[3][c]?.type === 'empty') {
      s.locations.gymnasium.cells[3][c].value = 1;
    }
  }
  setDice(s, [6, 4, 2], [6, 1]);

  // Mark 6 at (3,10) (in Dracula's column 10, adjacent to Boss (2,10)) with < 3 Plot Icons -> 1 Boss dmg + Dominate!
  assert.equal(markDieInLocation(s, 0, 3, 10).ok, true);
  assert.equal(s.boss.damage, 1);
  assert.equal(s.pending[0].type, 'dracula_dominate');
  // Discard unused Good 2 (idx 2) to satisfy Dominate
  assert.equal(resolveDominate(s, { dieIndex: 2 }).ok, true);
  assert.equal(s.dice[2].discarded, true);
  assert.equal(s.pending.length, 0);

  // Now collect all 3 Plot Icons -> marking in Dracula's column 11 does NOT trigger Dominate!
  s.plotIconsCollected = 3;
  assert.equal(markDieInLocation(s, 3, 3, 11).ok, true);
  assert.equal(s.boss.damage, 2);
  assert.equal(s.pending.length, 0);
});

test('Ask Crush Out & Home Before Dark stories (bonus Time spending & scoring)', () => {
  const s = createGame({ adventureId: 'rebel_dracula', seed: 204 });
  chooseLocation(s, 'the_brooks');
  s.stories.ask_crush_out.activated = true;
  s.stories.home_before_dark.activated = true;

  // Ask Crush Out reduces 1 Good Die by 2 at start of Step 3
  setDice(s, [5, 3, 4], [2, 1]);
  s.pending.unshift({ type: 'ask_crush_out_reduce' });
  assert.equal(skipPending(s).ok, false);
  assert.equal(resolveAskCrushOut(s, 0).ok, true);
  assert.equal(s.dice[0].value, 3); // 5 - 2 = 3

  // Rescue Weird Guy Ally in The Brooks on Turn 1 -> clears Ask Crush Out (+2 bonus Stamina)
  // AND finishing with 2 Time left clears Home Before Dark (+3 bonus Time icons)!
  s.locations.the_brooks.cells[1][1].value = 3;
  s.locations.the_brooks.cells[1][2].value = 3;
  s.locations.the_brooks.cells[2][2].value = 3;
  s.locations.the_brooks.cells[3][2].value = 3;
  s.locations.the_brooks.cells[3][3].value = 3;
  s.locations.the_brooks.cells[4][3].value = 3; // adjacent to Ally (5,3)
  assert.equal(markDieInLocation(s, 0, 0, 2).ok, true); // connects Door (0,1) -> (0,2)=3 -> (1,2)=3 -> ... -> Ally!
  assert.equal(s.stories.ask_crush_out.cleared, true);
  assert.equal(s.stories.ask_crush_out.rewardEarned, true);
  assert.equal(getResourceAvailable(s.hero.tracks.stamina), 4); // 2 + 2 bonus!

  for (const d of s.dice) d.used = true;
  assert.equal(advanceTime(s).ok, true);
  assert.equal(s.locations.the_brooks.timeLeft, 2);
  assert.equal(s.stories.home_before_dark.cleared, true);
  assert.equal(s.stories.home_before_dark.rewardEarned, true);
  assert.equal(s.bonusTime, 3);

  // Unused bonus Time counts in calculateScore (+3 pts each)!
  s.outcome = 'victory';
  s.boss.defeated = true;
  const sc = calculateScore(s);
  const timeRow = sc.items.find((i) => i.label === 'Unused Time icons');
  // 2 (brooks) + 3 (pharmacy) + 3 (q_mart) + 7 (gymnasium) + 3 (bonusTime) = 18
  assert.equal(timeRow.count, 18);
});

test("The Lil' Sister setup (Drive-In), Never Believe Me, and BMX Kid jump", () => {
  const s = createGame({ adventureId: 'lil_sister_wolfman', seed: 301 });
  assert.equal(s.heroId, 'lil_sister');
  assert.equal(s.bossId, 'wolfman');
  assert.equal(s.showdownId, 'drive_in');
  assert.equal(s.locations.drive_in.cols, 16);
  assert.equal(s.locations.drive_in.rows, 5);
  assert.equal(s.locations.skate_rink.enemies.length, 3);
  assert.equal(s.locations.fitness_gym.enemies.length, 3);
  assert.equal(s.locations.police_station.enemies.length, 2);

  assert.equal(chooseLocation(s, 'skate_rink').ok, true);
  // Bad Luck alone should NOT trigger You Guys Never Believe Me
  s.phase = 'resolve_damage';
  s.dice = [
    { id: 0, kind: 'good', value: 2, used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: 3, used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: 4, used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: 2, used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: 2, used: false, discarded: false, fromSong: false },
  ];
  s.pendingDamage = {
    total: 1,
    remaining: 1,
    mitigatedCount: 0,
    sources: [{ label: 'Bad Luck (Evil 2-2)', amount: 1, isEnemy: false }],
    mitigated: [],
    triggersAbduct: false,
  };
  assert.equal(confirmDamage(s).ok, true);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 2); // unchanged!

  // Now enemy damage triggers You Guys Never Believe Me (+1 Focus once per Location!)
  s.phase = 'resolve_damage';
  s.pendingDamage = {
    total: 1,
    remaining: 1,
    mitigatedCount: 0,
    sources: [{ label: 'Bully', amount: 1, isEnemy: true }],
    mitigated: [],
    triggersAbduct: false,
  };
  assert.equal(confirmDamage(s).ok, true);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 3); // +1 bonus Focus!

  // Second enemy damage in same Location does NOT trigger again
  s.phase = 'resolve_damage';
  s.pendingDamage = {
    total: 1,
    remaining: 1,
    mitigatedCount: 0,
    sources: [{ label: 'Bully', amount: 1, isEnemy: true }],
    mitigated: [],
    triggersAbduct: false,
  };
  assert.equal(confirmDamage(s).ok, true);
  assert.equal(getResourceAvailable(s.hero.tracks.focus), 3);

  // The BMX Kid: jump over 1 square orthogonally (even empty or blocked, no enemy adjacency needed)
  s.allies.bmx_kid = { rescued: true, active: true, crossedOut: false };
  // In Skate Rink, Door is at (0,0), (1,0) is empty, (2,0) is Bully; (0,1) is empty, (0,2) is Health;
  // Mark (1,0)=2, then jump over (1,1) to (1,2) (NOT adjacent to any enemy!)
  setDice(s, [2, 4, 5], [1, 3]);
  assert.equal(markDieInLocation(s, 0, 1, 0).ok, true);
  assert.equal(markDieInLocation(s, 1, 1, 2, { useBmxKid: true }).ok, true);
  assert.equal(s.locations.skate_rink.cells[1][2].value, 4);
  assert.equal(s.bmxKidUsedThisTurn, true);
  // Cannot jump twice in same turn
  assert.equal(markDieInLocation(s, 2, 3, 2, { useBmxKid: true }).ok, false);
});

test('Jingle Bells, Marbles, Zap Pool, Power Ballads, and Bully Brigade', () => {
  const s = createGame({ adventureId: 'lil_sister_wolfman', seed: 302 });
  chooseLocation(s, 'police_station');
  s.stories.bully_brigade.activated = true;
  // Shadow Agent base DEF 5 -> +1 from Bully Brigade = 6 (capped at 6)
  assert.equal(getEffectiveEnemyDef(s, 'shadow_agent'), 6);

  // Build Jingle Bells [1,1,2,2] and target Shadow Agent -> DEF drops permanently by 1 (6 -> 5)
  s.traps.jingle_bells.circled = [true, true, true, false];
  setDice(s, [2, 4, 5], [5, 1]);
  assert.equal(markDieOnTrap(s, 0, 'jingle_bells', 3).ok, true);
  assert.equal(s.traps.jingle_bells.built, true);
  assert.equal(s.pending[0].type, 'jingle_bells_choice');
  assert.equal(resolveJingleBells(s, 'shadow_agent').ok, true);
  assert.equal(getEffectiveEnemyDef(s, 'shadow_agent'), 5);

  // Marbles rerolls Evil Die during Step 2
  s.traps.marbles.built = true;
  s.phase = 'resolve_damage';
  s.pendingDamage = {
    total: 1,
    remaining: 1,
    mitigatedCount: 0,
    sources: [{ label: 'Shadow Agent', amount: 1, isEnemy: true }],
    mitigated: [],
    triggersAbduct: false,
  };
  assert.equal(useMarbles(s, 3).ok, true);
  assert.equal(s.traps.marbles.usesLeft, 2);
  assert.equal(confirmDamage(s).ok, true);

  // Power Ballads unlocks all remaining upgrade groups for Stamina (+2 pts each!)
  s.traps.power_ballads.built = true;
  assert.equal(usePowerBallads(s, 'stamina').ok, true);
  assert.equal(s.traps.power_ballads.usesLeft, 0);
  assert.equal(getResourceAvailable(s.hero.tracks.stamina), 12); // all 6 groups of 2 unlocked!
  assert.equal(s.stats.upgradeGroupsUnlocked, 5);

  // Zap Pool spends 1 Stamina to mark a copy of any Good Die rolled this turn (even used!)
  s.traps.zap_pool.built = true;
  assert.equal(useZapPool(s, 1).ok, true); // copies Good die 1 (val 4)
  assert.equal(getResourceAvailable(s.hero.tracks.stamina), 11);
  assert.equal(s.pending[0].type, 'free_die');
  assert.equal(s.pending[0].value, 4);
  assert.equal(skipPending(s).ok, true);

  // Clear Bully Brigade by defeating all enemies in Police Station (2 Shadow Agents) -> +2 Health!
  const hpBefore = getResourceAvailable(s.hero.tracks.health);
  s.locations.police_station.enemies[0].defeated = true;
  // Shadow Agent #1 is at (2,1); Door is (0,0), mark (1,0) then (1,1)=5 (dmg 1/2) then (2,0)=5 (defeats!)
  s.locations.police_station.cells[1][0].value = 2;
  s.locations.police_station.cells[1][1].value = 5;
  s.locations.police_station.enemies[1].damage = 1;
  assert.equal(markDieInLocation(s, 2, 2, 0).ok, true);
  assert.equal(s.stories.bully_brigade.cleared, true);
  assert.equal(s.stories.bully_brigade.rewardEarned, true);
  assert.equal(getResourceAvailable(s.hero.tracks.health), hpBefore + 2);
});

test('The Clerk setup (Power Plant), hero & ally abilities, and Flare trap', () => {
  const s = createGame({ adventureId: 'clerk_mecha_doom', seed: 401 });
  assert.equal(s.heroId, 'clerk');
  assert.equal(s.bossId, 'mecha_doom');
  assert.equal(s.showdownId, 'power_plant');
  assert.equal(s.locations.fair_diner.enemies.length, 3);
  assert.equal(s.locations.mechanic.enemies.length, 3);
  assert.equal(s.locations.furniture_store.enemies.length, 4);
  assert.equal(s.locations.power_plant.cols, 16);

  chooseLocation(s, 'mechanic');
  s.traps.flare.built = true;

  // Flare changes Evil Die to match Good Die in Step 2 before enemies strike
  s.phase = 'resolve_damage';
  s.dice = [
    { id: 0, kind: 'good', value: 2, used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: 4, used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: 6, used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: 6, used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: 6, used: false, discarded: false, fromSong: false },
  ];
  // 2x Spiderbot (5+, 0.5*2=1) + Bad Luck (6-6, 1) = 2 dmg
  s.pendingDamage = { total: 2, remaining: 2, mitigatedCount: 0, sources: [], mitigated: [], triggersAbduct: false };
  assert.equal(useFlare(s, 3, 0).ok, true); // Evil 6 -> Good 2 => 1x Spiderbot (floor 0.5 = 0) & no doubles!
  assert.equal(s.dice[3].value, 2);
  assert.equal(s.pendingDamage.remaining, 0);
  assert.equal(confirmDamage(s).ok, true);

  // The Clerk: change unused Good Die to match an Evil Die (Good 2 -> Evil 6)
  assert.equal(useClerkAbility(s, 0, 4).ok, true);
  assert.equal(s.dice[0].value, 6);
  assert.equal(s.clerkUsedThisTurn, true);
  assert.equal(useClerkAbility(s, 1, 4).ok, false); // once per turn

  // The Cheerleader: change unused Good Die to '3'
  s.allies.cheerleader = { rescued: true, active: true, crossedOut: false };
  assert.equal(useCheerleader(s, 1).ok, true);
  assert.equal(s.dice[1].value, 3);
  assert.equal(s.cheerleaderUsedThisTurn, true);

  // The Grandma: reroll unused Good Dice once per turn (free!)
  s.allies.grandma = { rescued: true, active: true, crossedOut: false };
  assert.equal(useGrandma(s, [0, 2]).ok, true);
  assert.equal(s.grandmaUsedThisTurn, true);
  assert.equal(useGrandma(s, [0]).ok, false);

  // The Mallrat: rescuing grants immediate Stamina/Focus/Song upgrade choice!
  const s2 = createGame({ adventureId: 'clerk_mecha_doom', seed: 402 });
  chooseLocation(s2, 'fair_diner');
  // Fair Diner: Door (0,3), Ally (Mallrat) at (5,0)
  // Build sequential path from (0,3) -> (0,2)=2 -> (0,1)=2 -> (1,1)=2 -> (2,1)=2 -> (3,1)=2 -> (4,1)=2 -> (5,1)=2
  const fd = s2.locations.fair_diner;
  fd.cells[0][2].value = 2;
  fd.cells[0][1].value = 2;
  fd.cells[1][1].value = 2;
  fd.cells[2][1].value = 2;
  fd.cells[3][1].value = 2;
  fd.cells[4][1].value = 2;
  setDice(s2, [2, 3, 4], [1, 2]);
  assert.equal(markDieInLocation(s2, 0, 5, 1).ok, true);
  assert.equal(fd.allyRescued, true);
  assert.equal(s2.pending[0].type, 'mallrat_choice');
  assert.equal(resolveMallrat(s2, 'song').ok, true);
  assert.equal(getResourceAvailable(s2.hero.tracks.song), 2);
  assert.equal(s2.stats.songsCollected, 1);
});

test('Spiderbot half-damage (round down) and Mecha-Doom Weakspot & Reconfigure', () => {
  const s = createGame({ adventureId: 'clerk_mecha_doom', seed: 403 });
  chooseLocation(s, 'furniture_store'); // 4 Spiderbots (TRG 5+, DMG 1/2 round down)
  // Force roll with 1 Evil 5+ -> 1 Spiderbot activation -> floor(0.5) = 0 damage!
  s.phase = 'resolve_damage';
  s.traps.flare.built = true;
  s.dice = [
    { id: 0, kind: 'good', value: 1, used: false, discarded: false, fromSong: false },
    { id: 1, kind: 'good', value: 2, used: false, discarded: false, fromSong: false },
    { id: 2, kind: 'good', value: 3, used: false, discarded: false, fromSong: false },
    { id: 3, kind: 'evil', value: 5, used: false, discarded: false, fromSong: false },
    { id: 4, kind: 'evil', value: 6, used: false, discarded: false, fromSong: false },
  ];
  s.pendingDamage = { total: 1, remaining: 1, mitigatedCount: 0, sources: [], mitigated: [], triggersAbduct: false };
  // Use Flare on Evil 6 -> 1: now only 1 Evil 5+ remains -> floor(1 * 0.5) = 0 dmg!
  assert.equal(useFlare(s, 4, 0).ok, true);
  assert.equal(s.pendingDamage.remaining, 0);

  // Now test Mecha-Doom Weakspot & Reconfigure in Power Plant
  s.currentLocationId = 'power_plant';
  s.locations.power_plant.visited = true;
  s.phase = 'mark';
  s.pendingDamage = null;
  // Base DEF 8 -> 3 Plot Icons reduces DEF to 5!
  assert.equal(getEffectiveBossDef(s), 8);
  s.plotIconsCollected = 3;
  assert.equal(getEffectiveBossDef(s), 5);

  // Connect path to (1,11) adjacent to Mecha-Doom (1,12)
  const pp = s.locations.power_plant;
  for (let c = 1; c <= 10; c++) {
    if (pp.cells[2][c]?.type === 'empty') pp.cells[2][c].value = 1;
  }
  pp.cells[2][11].value = 1;
  setDice(s, [6, 6, 6], [1, 2]);
  // First mark adjacent to Mecha-Doom at (1,11) triggers Reconfigure (rerolls die, clears undo, marks flag)
  assert.equal(markDieInLocation(s, 0, 1, 11).ok, true);
  assert.equal(s.mechaReconfigureUsedThisTurn, true);
  assert.equal(canUndo(s), false);
  const reconfiguredVal = pp.cells[1][11].value;
  assert.equal(s.boss.damage, reconfiguredVal >= 5 ? 1 : 0);

  // Second mark adjacent to Mecha-Doom this turn at (0,12) does NOT reconfigure -> guaranteed 6 hits DEF 5!
  pp.cells[0][11].value = 1;
  const dmgBefore = s.boss.damage;
  assert.equal(markDieInLocation(s, 1, 0, 12).ok, true);
  assert.equal(pp.cells[0][12].value, 6);
  assert.equal(s.boss.damage, dmgBefore + 1);
});

test('Clerk Stories: Tick. Tick. Boom!, Hack Alien Ship, and Smoldering Crash', () => {
  const s = createGame({ adventureId: 'clerk_mecha_doom', seed: 404 });

  // 1. Smoldering Crash: activates -> entering next location forces crossing out 4 empty spaces -> completing clears (+1 Plot Icon!)
  s.stories.smoldering_crash.activated = true;
  s.stories.smoldering_crash.pendingCrossOut = true;
  assert.equal(chooseLocation(s, 'mechanic').ok, true);
  assert.equal(s.pending[0].type, 'smoldering_cross_out');
  assert.equal(s.pending[0].remaining, 4);
  // Cannot roll dice until 4 spaces are crossed out, and cannot skip
  assert.equal(rollDice(s).ok, false);
  assert.equal(skipPending(s).ok, false);
  assert.equal(useSmolderingCrossOut(s, 0, 1).ok, true);
  assert.equal(useSmolderingCrossOut(s, 0, 2).ok, true);
  assert.equal(useSmolderingCrossOut(s, 2, 0).ok, true);
  assert.equal(useSmolderingCrossOut(s, 2, 1).ok, true);
  assert.equal(s.pending.length, 0);
  assert.equal(s.locations.mechanic.cells[0][1].type, 'blocked');

  // 2. Tick. Tick. Boom!: marking a 6 prompts to cross out 1 Time at an unfinished location
  // (Marking 6 at (1,0) also defeats adjacent Spiderbot at (1,1), pushing reward_choice then tick_tick_boom_time)
  s.stories.tick_tick_boom.activated = true;
  setDice(s, [6, 2, 4], [2, 1]);
  assert.equal(markDieInLocation(s, 0, 1, 0).ok, true);
  assert.equal(s.pending[0].type, 'reward_choice');
  assert.equal(skipPending(s).ok, true);
  assert.equal(s.pending[0].type, 'tick_tick_boom_time');
  assert.equal(resolveTickTickBoom(s, 'furniture_store').ok, true);
  assert.equal(s.locations.furniture_store.timeLeft, 2);

  // 3. Hack Alien Ship: blocks Trap activation in Final Showdown until 3 even numbers marked in a turn -> Tech upgrade (+1 checkbox!)
  s.currentLocationId = 'power_plant';
  s.locations.power_plant.visited = true;
  s.stories.hack_alien_ship.activated = true;
  s.traps.pump_up_the_jam.built = true;
  s.evenMarkedThisTurn = 0;
  setDice(s, [2, 4, 2], [1, 3]);
  assert.equal(areTrapsBlocked(s), true);
  assert.equal(usePumpUpTheJam(s).ok, false); // blocked by Hack Alien Ship!
  // Mark 3 even numbers: (1,1)=2, (1,2)=4, (1,3)=2
  assert.equal(markDieInLocation(s, 0, 1, 1).ok, true);
  assert.equal(markDieInLocation(s, 1, 1, 2).ok, true);
  assert.equal(markDieInLocation(s, 2, 1, 3).ok, true);
  assert.equal(s.stories.hack_alien_ship.cleared, true);
  assert.equal(areTrapsBlocked(s), false);
  assert.equal(s.pending[0].type, 'tech_upgrade_choice');
  const usesBefore = s.traps.pump_up_the_jam.usesMax;
  assert.equal(resolveTechUpgrade(s, 'pump_up_the_jam').ok, true);
  assert.equal(s.traps.pump_up_the_jam.usesMax, usesBefore + 1);
  assert.equal(s.traps.pump_up_the_jam.usesLeft, usesBefore + 1);

  // Completing Smoldering Crash target location ('mechanic') awards +1 Plot Icon!
  s.currentLocationId = 'mechanic';
  s.locations.mechanic.timeLeft = 1;
  s.phase = 'mark';
  s.pending = [];
  for (const d of s.dice) d.used = true;
  assert.equal(advanceTime(s).ok, true);
  assert.equal(s.stories.smoldering_crash.cleared, true);
  assert.equal(s.plotIconsCollected, 1);
});



