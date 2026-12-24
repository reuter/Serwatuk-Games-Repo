// Plays 100 CPU-vs-CPU games headless to catch rule-engine errors: node dice-throne/src/selftest.js
const fs = require('fs'), vm = require('vm');
const HEROES = { gunslinger: JSON.parse(fs.readFileSync(__dirname + '/gunslinger.json')), pyromancer: JSON.parse(fs.readFileSync(__dirname + '/pyromancer.json')) };
const code = fs.readFileSync(__dirname + '/describe.js', 'utf8') + '\n' + fs.readFileSync(__dirname + '/engine.js', 'utf8') +
  '\n;globalThis.__api={newGame,HOOKS,getG:()=>G};';
const ctx = { HEROES, console, setTimeout, Math, JSON, Promise };
vm.createContext(ctx);
vm.runInContext(code.replace(/^'use strict';/, ''), ctx);
const api = ctx.__api;
api.HOOKS.delay = 0;
(async () => {
  const res = { 0: 0, 1: 0, draw: 0 }; let turns = 0, plays = 0;
  for (let g = 0; g < 100; g++) {
    const a = g % 2 ? 'gunslinger' : 'pyromancer', b = g % 2 ? 'pyromancer' : 'gunslinger';
    await api.newGame(a, b, true);
    const G = api.getG();
    turns += G.turn;
    plays += G.log.filter(l => l.cls === 'card').length;
    const w = G.winner; res[w ? G.players[w.idx].heroId : 'draw'] = (res[w ? G.players[w.idx].heroId : 'draw'] || 0) + 1;
    if (G.turn > 200) { console.log('runaway'); break; }
  }
  console.log(res, 'avg turns', turns / 100, 'avg cards', plays / 100);
  console.log(api.getG().log.slice(-25).map(l => l.msg).join('\n'));
})().catch(e => { console.error('ERR', e); });
