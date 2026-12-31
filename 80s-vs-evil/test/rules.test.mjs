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
  useSteelCage,
  usePumpUpTheJam,
  acceptFeedback,
  resolveAbduct,
  resolveImaginingThings,
  resolveArcadeKid,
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

test('Mix & Match custom setup combines Hero, Locations, Traps, Stories, and Boss cleanly', () => {
  const s = createGame({
    customMix: true,
    heroId: 'rocker',
    locationIds: ['quickstop', 'biker_bar', 'records_reels_rocker'],
    trapIds: ['crossbow', 'oil_slick', 'bear_trap', 'pump_up_the_jam'],
    storyIds: ['grounded', 'once_bitten', 'homework_first'],
    bossId: 'wolfman',
    seed: 106,
  });
  assert.equal(s.hero.name, 'The Rocker');
  assert.equal(s.boss.name, 'Wolfman');
  assert.equal(s.showdownId, 'secret_lab');
  assert.deepEqual(s.locationOrder, ['quickstop', 'biker_bar', 'records_reels_rocker']);
  assert.deepEqual(s.trapOrder, ['crossbow', 'oil_slick', 'bear_trap', 'pump_up_the_jam']);
});

