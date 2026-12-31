// Screens and the solo game loop. The game itself lives in engine.js; this file only ever shows seat 0's view.
import { CARDS, KINDS, CHARS, ROLES, ROLE_SETS, kindOf } from './cards.js';
import { newGame, act, legal, viewFor, wins, distance, rangeOf, canSid, countsAsBang, countsAsMissed, aliveCount, weaponOf } from './engine.js';
import { decide } from './bots.js';
import { cardArt, suitIcon, SUIT_NAME, roleIcon, portrait, scene } from './art.js';

const VERSION = '0.1.0';
const ME = 0, $ = (q, el = document) => el.querySelector(q), root = $('#root'), dlg = $('#dlg');
const store = {
  get(k, d) { try { const x = localStorage.getItem('bang-' + k); return x === null ? d : JSON.parse(x); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bang-' + k, JSON.stringify(v)); } catch (e) { /* private mode: play on without saving */ } },
  del(k) { try { localStorage.removeItem('bang-' + k); } catch (e) { /* fine */ } },
};
const prefs = { players: 5, level: 'medium', role: 'any', extras: true, pickTwo: false, speed: 'normal', ...store.get('prefs', {}) };
const savePrefs = () => store.set('prefs', prefs);
const PACE = { slow: 1900, normal: 1150, fast: 450 };

let S = null;      // the full game (solo keeps it in this browser)
let shown = null;  // the view on screen, which trails S while events play out
let seen = 0;      // last event shown
let sel = null;    // selected card id
let mode = null;   // null | 'sid' | 'store' (Uncle Will)
let multi = new Set();
let target = null; // chosen player for Panic! / Cat Balou
let news = '', last = null, run = 0, busy = false, hurry = null, skipping = false;

const tidy = (x) => x.replace(/!(<\/b>)?\.(?=$|[\s<])/g, '!$1');
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cname = (i) => CHARS[S.players[i].char]?.name || 'Player';
const who = (i) => (i === ME ? 'you' : cname(i));
const Who = (i) => (i === ME ? 'You' : cname(i));
const vb = (i, you, they) => (i === ME ? you : they);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const KN = (c) => KINDS[kindOf(c)].name;
const rankName = (c) => ({ J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace' }[CARDS[c].rank] || CARDS[c].rank) + ' of ' + SUIT_NAME[CARDS[c].suit];

/* ---------- pieces ---------- */
function cardHTML(c, { cls = '', tag = 'button', attr = '' } = {}) {
  const k = kindOf(c), K = KINDS[k];
  return `<${tag} class="card ${K.blue ? 'blue' : ''} ${cls}" ${tag === 'button' ? `type="button" data-card="${c}" aria-label="${K.name}, ${rankName(c)}"` : ''} ${attr}><span class="t${K.name.length > 11 ? ' long' : ''}">${K.name}</span>${cardArt(k)}<span class="v">${CARDS[c].rank}${suitIcon(CARDS[c].suit)}</span>${K.range ? `<span class="r">${K.range}</span>` : ''}</${tag}>`;
}
const hpHTML = (p) => `<span class="hp" role="img" aria-label="${p.hp} of ${p.max} life">${Array.from({ length: p.max }, (_, i) => `<i class="${i < p.hp ? '' : 'off'}"></i>`).join('')}</span>`;
const gearHTML = (p) => `<span class="gear">${p.table.map((c) => `<b class="${['jail', 'dynamite'].includes(kindOf(c)) ? 'bad' : ''}" title="${KN(c)}">${cardArt(kindOf(c))}</b>`).join('')}</span>`;

/* ---------- home ---------- */
function home() {
  run++; S = null; busy = false;
  const saved = store.get('solo', null);
  const seg = (name, items) => `<div class="seg">${items.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${String(prefs[name]) === String(v) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  root.innerHTML = `<main class="app home"><div class="poster">${scene()}<h1>Bang!</h1></div><form class="form">
    ${saved ? '<button type="button" class="btn go" id="resume">Continue your game</button>' : ''}
    <fieldset class="field"><legend>Players, including you</legend>${seg('players', [[4, 4], [5, 5], [6, 6], [7, 7]])}<span class="hint" id="mix"></span></fieldset>
    <fieldset class="field"><legend>Computer players</legend>${seg('level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['mixed', 'Mixed']])}</fieldset>
    <fieldset class="field"><legend>Your role</legend>${seg('role', [['any', 'Any'], ['sheriff', 'Sheriff'], ['deputy', 'Deputy'], ['outlaw', 'Outlaw'], ['renegade', 'Rene&shy;gade']])}</fieldset>
    <label class="check"><input type="checkbox" name="pickTwo" ${prefs.pickTwo ? 'checked' : ''}><span>Choose from 2 characters<small>Otherwise you’re dealt one at random.</small></span></label>
    <label class="check"><input type="checkbox" name="extras" ${prefs.extras ? 'checked' : ''}><span>Include the 3 extra characters<small>Claus “The Saint”, Johnny Kisch and Uncle Will.</small></span></label>
    <button class="btn ${saved ? '' : 'go'}" id="deal">${saved ? 'Start a new game' : 'Deal me in'}</button>
    <div class="links"><button type="button" class="btn" id="how">How to play</button><button type="button" class="btn" id="opt">Settings</button></div>
    <p class="fine">A fan-made game for personal play. Not affiliated with the publisher. Version ${VERSION}.</p></form></main>`;
  const form = $('form'), sync = () => {
    const d = new FormData(form);
    prefs.players = +d.get('players'); prefs.level = d.get('level'); prefs.role = d.get('role'); prefs.pickTwo = d.has('pickTwo'); prefs.extras = d.has('extras');
    const dep = $('input[value=deputy]');
    dep.disabled = prefs.players === 4; dep.parentNode.style.opacity = dep.disabled ? 0.4 : 1;
    if (prefs.players === 4 && prefs.role === 'deputy') { prefs.role = 'any'; $('input[name=role][value=any]').checked = true; }
    const n = {}; ROLE_SETS[prefs.players].forEach((r) => { n[r] = (n[r] || 0) + 1; });
    $('#mix').textContent = `1 Sheriff, ${n.deputy ? plural(n.deputy, 'Deputy').replace('Deputys', 'Deputies') + ', ' : ''}${plural(n.outlaw, 'Outlaw')} and 1 Renegade.`;
    savePrefs();
  };
  form.oninput = sync; sync();
  form.onsubmit = (e) => { e.preventDefault(); start(); };
  $('#how').onclick = help; $('#opt').onclick = settings;
  if (saved) $('#resume').onclick = () => { S = saved; begin(); };
}
function start() {
  const L = ['easy', 'medium', 'hard'];
  const seats = Array.from({ length: prefs.players }, (_, i) => (i === ME ? { name: 'You', role: prefs.role === 'any' ? undefined : prefs.role } : { name: '', bot: prefs.level === 'mixed' ? L[Math.floor(Math.random() * 3)] : prefs.level }));
  S = newGame(seats, { extras: prefs.extras, pickTwo: prefs.pickTwo, autoPass: true });
  save(); begin();
}

/* ---------- game screen ---------- */
// Where each opponent sits, clockwise from the left of the player: [column, row].
const SEATS = { 3: [[1, 2], [2, 1], [3, 2]], 4: [[1, 2], [1, 1], [3, 1], [3, 2]], 5: [[1, 3], [1, 2], [2, 1], [3, 2], [3, 3]], 6: [[1, 3], [1, 2], [1, 1], [3, 1], [3, 2], [3, 3]] };
const DIAL = { 3: '2/2', 4: '2/1/span 2', 5: '2/2/span 2', 6: '2/1/span 3' };
function begin() {
  run++; busy = false; skipping = false; reset(); last = null;
  shown = viewFor(S, ME); seen = S.prompt?.type === 'pick' ? 0 : S.seq;
  news = '';
  const n = S.players.length - 1, [col, row, span] = DIAL[n].split('/');
  root.innerHTML = `<main class="app game"><header class="bar"><h1>Bang!</h1><button id="logB">Log</button><button id="howB">Rules</button><button id="menB">Menu</button></header>
    <div class="table"><div class="dialbox" style="grid-column:${row ? col : 2};grid-row:${row}${span ? '/' + span : ''}"><div class="dial"><div class="needle"></div><div class="last"></div></div><div class="piles"></div></div>
    ${SEATS[n].map(([c, r], i) => `<button class="tile" data-seat="${i + 1}" style="grid-column:${c};grid-row:${r}"></button>`).join('')}<svg class="shots"></svg></div>
    <button class="news" aria-live="polite"></button><button class="me"></button><section class="panel"></section><section class="hand" id="hand" aria-label="Your hand"></section></main>`;
  $('#logB').onclick = showLog; $('#howB').onclick = help; $('#menB').onclick = menu;
  $('.table').onclick = (e) => { const t = e.target.closest('.tile'); if (t) tapSeat(+t.dataset.seat); };
  $('.me').onclick = () => about(ME);
  $('.news').onclick = () => { if (hurry) hurry(); else showLog(); };
  $('#hand').onclick = (e) => { const c = e.target.closest('.card'); if (c) tapCard(+c.dataset.card); };
  $('.panel').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) panelTap(b); };
  if (S.prompt?.type === 'pick') return pickChar();
  if (dlg.open) dlg.close();
  render(); loop();
}
const reset = () => { sel = null; mode = null; target = null; multi = new Set(); };
function save() { if (S && !S.winner) store.set('solo', S); else store.del('solo'); }

function pickChar() {
  const p = S.players[ME];
  sheet(p.role === 'sheriff' ? 'You’re the Sheriff' : `You’re ${/^[ao]/i.test(ROLES[p.role].name) ? 'an' : p.role === 'renegade' ? 'the' : 'a'} ${ROLES[p.role].name}`,
    `<p>${ROLES[p.role].goal}</p><p><b>Choose your character.</b></p>${p.choices.map((c) => `<button class="choice" data-c="${c}">${portrait(c)}<span><b>${CHARS[c].name}</b><br>${plural(CHARS[c].hp + (p.role === 'sheriff' ? 1 : 0), 'life').replace('lifes', 'lives')}. ${CHARS[c].text}</span></button>`).join('')}`, { close: false });
  dlg.querySelectorAll('.choice').forEach((b) => { b.onclick = () => {
    act(S, ME, { a: 'pick', char: b.dataset.c });
    while (S.prompt?.type === 'pick') { const i = S.prompt.seats[0]; act(S, i, decide(viewFor(S, i), S.players[i].bot, Math.random, 0)); }
    dlg.close(); save(); begin();
  }; });
}

function render() {
  if (!S || !$('.game')) return;
  const v = shown, q = v.prompt, live = !busy && q && q.seats.includes(ME);
  const can = live ? targets() : null;
  document.querySelectorAll('.tile').forEach((el) => {
    const i = +el.dataset.seat, p = v.players[i];
    el.className = 'tile' + (v.turn === i && p.alive ? ' turn' : '') + (q && !busy && q.seats.includes(i) && v.turn !== i ? ' asked' : '') + (!p.alive ? ' out' : '') + (can ? (can.has(i) ? ' can' : ' cant') : '');
    el.setAttribute('aria-label', `${cname(i)}, ${p.role ? ROLES[p.role].name : 'role unknown'}, ${p.alive ? `${p.hp} life, ${p.hand.length} cards` : 'knocked out'}`);
    el.innerHTML = `${portrait(p.char)}<span class="meta">${roleIcon(p.role)}${p.alive ? `<span class="cards"><span class="cardback"></span>${p.hand.length}</span>${hpHTML(p)}` : `<span>Out</span>`}</span><span class="nm">${cname(i)}</span>${p.alive ? `${gearHTML(p)}${v.players[ME].alive ? `<span class="dist">${distance(v, ME, i)} away</span>` : ''}` : `<span class="nm">${ROLES[p.role].name}</span>`}`;
  });
  const p = v.players[ME];
  $('.me').innerHTML = `${portrait(p.char)}<span class="who">${cname(ME)}<small>${roleIcon(p.role)}${ROLES[p.role].name}${p.alive ? `, range ${rangeOf(p)}` : ', out'}</small></span><span class="side">${hpHTML(p)}${gearHTML(p)}</span>`;
  $('.last').innerHTML = last !== null ? cardHTML(last, { tag: 'div', cls: 'mini' }) : '';
  $('.piles').innerHTML = `<span>${v.deck} in deck</span>`;
  $('.news').textContent = news || 'Tap here for the full log.';
  point(v.turn);
  hand(v, live); panel(v, live);
  $('.game').classList.toggle('picking', !!$('.pick'));
  if (p.char === 'willy' || v.players[ME].table.some((c) => kindOf(c) === 'volcanic')) { const x = $('.panel p'); if (x) x.innerHTML = x.innerHTML.replace(' One per turn.', ' No limit for you.'); }
}
function point(i) {
  const d = $('.dial'); if (!d) return;
  const a = d.getBoundingClientRect(), t = (i === ME ? $('.me') : $(`.tile[data-seat="${i}"]`))?.getBoundingClientRect();
  if (!t) return;
  let deg = i === ME ? 180 : Math.atan2(t.left + t.width / 2 - a.left - a.width / 2, a.top + a.height / 2 - t.top - t.height / 2) * 180 / Math.PI;
  const h = $('.dial .needle'), was = parseFloat(h.dataset.a || 0);
  deg = was + ((((deg - was) % 360) + 540) % 360) - 180;
  h.dataset.a = deg; h.style.setProperty('--a', deg + 'deg');
}
function hand(v, live) {
  const p = v.players[ME], el = $('#hand'), q = v.prompt;
  if (!p.hand.length) { el.innerHTML = `<span class="empty">${p.alive ? 'No cards in hand' : ''}</span>`; return; }
  const usable = live ? usableCards() : null;
  el.classList.toggle('lap', p.hand.length > 5);
  el.classList.toggle('many', mode === 'sid' || q?.type === 'discard');
  const x = el.scrollLeft, room = el.clientWidth - 24, gap = Math.max(36 - 76, Math.min(7, (room - 76) / (p.hand.length - 1 || 1) - 76));
  el.innerHTML = p.hand.map((c, i) => cardHTML(c, { cls: (sel === c || multi.has(c) ? 'sel' : '') + (usable && !usable.has(c) ? ' no' : ''), attr: `style="${i ? `margin-left:${gap}px` : ''}" aria-pressed="${sel === c || multi.has(c)}"` })).join('');
  el.scrollLeft = x;
}
/** Cards worth tapping now. */
function usableCards() {
  const q = shown.prompt;
  if (q.type === 'discard' || mode) return new Set(shown.players[ME].hand);
  return new Set(legal(shown, ME).filter((m) => m.card !== undefined && !m.as).map((m) => m.card));
}
const movesFor = (c) => legal(shown, ME).filter((m) => m.card === c && !m.as);
function targets() {
  const q = shown.prompt;
  if (q.type === 'jesse') return new Set(legal(shown, ME).filter((m) => m.a === 'from').map((m) => m.target));
  if (q.type !== 'play' || sel === null || mode) return null;
  const t = movesFor(sel).filter((m) => m.target !== undefined).map((m) => m.target);
  return t.length ? new Set(t) : null;
}
function whyNot(c) {
  const v = shown, p = v.players[ME], k = kindOf(c);
  if (countsAsBang(p, c)) {
    if (v.bangs && !legal(v, ME).some((m) => m.card === c)) return p.table.some((x) => kindOf(x) === 'volcanic') || p.char === 'willy' ? `Nobody is within range ${rangeOf(p)}.` : 'You’ve already played a BANG! this turn.';
    return `Nobody is within range ${rangeOf(p)}. A better weapon or an Appaloosa would help.`;
  }
  if (k === 'missed') return 'Save this for when somebody shoots at you.';
  if (k === 'beer') return aliveCount(v) <= 2 ? 'Beer has no effect with 2 players left.' : 'You’re already at full life.';
  if (k === 'panic') return 'Nobody at distance 1 has a card to take.';
  if (k === 'cat') return 'Nobody has a card to lose.';
  if (k === 'jail') return 'There’s nobody you can jail right now.';
  if (KINDS[k].blue) return 'You already have one of these in play.';
  return 'You can’t play this right now.';
}

function panel(v, live) {
  const el = $('.panel'), q = v.prompt, p = v.players[ME];
  const B = (txt, d, go) => `<button class="btn ${go ? 'go' : ''}" ${d}>${txt}</button>`;
  const say = (t, btns = '') => { el.innerHTML = `<p>${tidy(t)}</p>${btns ? `<div class="row">${btns}</div>` : ''}`; };
  if (v.winner) return say(resultLine(), B('See the results', 'data-do="end"', 1) + B('New game', 'data-do="home"'));
  if (!p.alive) return say('You’re out. You can keep watching, or jump to the end.', skipping ? '' : B('Skip to the end', 'data-do="skip"'));
  if (!live) {
    const s = q?.seats?.[0];
    if (q?.type === 'store') return void (el.innerHTML = `<p>${Who(s)} ${vb(s, 'choose', 'is choosing')} from the General Store.</p>`);
    return say(v.turn === ME ? 'Playing it out…' : `${cname(v.turn)}’s turn.`);
  }
  const by = q.src !== undefined ? cname(q.src) : '';
  const kinds = [...new Set(legal(v, ME).filter((m) => m.a === 'card').map((m) => kindOf(m.card)))].sort((a, b) => (a === 'bang') - (b === 'bang'));
  const reacts = (as) => kinds.map((k, i) => B(k === as ? `Play ${KINDS[k].name}` : `Use ${KINDS[k].name} as ${KINDS[as].name}`, `data-k="${k}"`, i === 0)).join('');
  switch (q.type) {
    case 'shot': return say(`<b>${q.gat ? `${by} fires the Gatling.` : `${by} is shooting at you.`}</b>${q.need > 1 ? ` You need ${q.need} Missed! cards.` : ''} You have ${plural(p.hp, 'life').replace('lifes', 'lives')}.`, reacts('missed') + B('Take the hit', 'data-do="pass"'));
    case 'indians': return say(`<b>${by} played Indians!</b> Discard a BANG! or lose 1 life.`, reacts('bang') + B('Take the hit', 'data-do="pass"'));
    case 'duel': return say(`<b>Duel with ${by}.</b> Discard a BANG! or lose 1 life.`, reacts('bang') + B('Give in', 'data-do="pass"'));
    case 'dying': if (!mode) return say('<b>That would knock you out!</b>', (kinds.length ? B('Drink a Beer', 'data-k="beer"', 1) : '') + (canSid(v, ME) ? B('Discard 2 to heal', 'data-do="sid"', !kinds.length) : '') + B('Accept your fate', 'data-do="pass"')); break;
    case 'discard': return say(`You can keep ${plural(p.hp, 'card')}. Choose ${q.n} to discard.`, B(`Discard ${multi.size} of ${q.n}`, `data-do="discard" ${multi.size === q.n ? '' : 'disabled'}`, 1));
    case 'jesse': return say('Draw your first card from the deck, or tap a player to take one of theirs.', B('Draw from the deck', 'data-do="deck"', 1));
    case 'pedro': { const c = v.discard[v.discard.length - 1]; return say(`The top of the discard pile is ${KN(c)}, ${rankName(c)}. Take it as your first card?`, B(`Take ${KN(c)}`, 'data-do="pile"', 1) + B('Draw from the deck', 'data-do="deck"')); }
    case 'kit': case 'claus': case 'lucky': case 'store': {
      const t = { kit: ['Tap the card to put back. You keep the other two.', 'Put it back'], claus: [`Choose a card to give ${q.type === 'claus' ? cname(q.to) : ''}. ${q.left > 1 ? `${q.left - 1} more to give after this.` : 'You keep the rest.'}`, 'Give this card'], store: ['General Store: take one card.', 'Take it'], lucky: [`Choose your flip. ${q.why === 'dynamite' ? 'Avoid Spades 2 to 9.' : 'You want a Heart.'}`, 'Use this flip'] }[q.type];
      el.innerHTML = `<p>${sel !== null && q.cards.includes(sel) ? tidy(`<b>${KN(sel)}.</b> ${KINDS[kindOf(sel)].text}`) : t[0]}</p>${q.type === 'claus' ? '' : `<div class="pick">${q.cards.map((c) => cardHTML(c, { cls: 'mini' + (sel === c ? ' sel' : ''), attr: 'data-pick' })).join('')}</div>`}<div class="row">${B(t[1], `data-do="card" ${sel !== null && q.cards.includes(sel) ? '' : 'disabled'}`, 1)}</div>`;
      return;
    }
  }
  if (mode === 'sid') return say('Choose 2 cards to discard for 1 life.', B(`Discard ${multi.size} of 2`, `data-do="sidgo" ${multi.size === 2 ? '' : 'disabled'}`, 1) + B('Cancel', 'data-do="cancel"'));
  if (mode === 'store') return say(sel === null ? 'Choose any card to play as a General Store.' : `Play ${KN(sel)} as a General Store?`, B('Open the store', `data-do="willgo" ${sel === null ? 'disabled' : ''}`, 1) + B('Cancel', 'data-do="cancel"'));
  if (sel !== null) {
    const ms = movesFor(sel), K = KINDS[kindOf(sel)], head = `<b>${K.name}.</b> `;
    if (!ms.length) return say(head + whyNot(sel), B('End turn', 'data-do="end"'));
    if (target !== null) {
      const T = v.players[target], mt = ms.filter((m) => m.target === target);
      return say(`${kindOf(sel) === 'panic' ? 'Take' : 'Discard'} which of ${cname(target)}’s cards?`, mt.map((m) => B(m.take === 'hand' ? `From hand (${T.hand.length})` : KN(m.take), `data-take="${m.take}"`, m.take === 'hand')).join('') + B('Back', 'data-do="back"'));
    }
    if (ms.some((m) => m.target !== undefined)) return say(`${head}${countsAsBang(p, sel) && kindOf(sel) === 'missed' ? 'You can shoot with this.' : K.text}<br><b>Tap a player outlined in red.</b>`);
    return say(head + K.text, B(K.blue ? 'Put it in play' : 'Play it', 'data-do="play"', 1));
  }
  const any = legal(v, ME).some((m) => m.a === 'play');
  say(any ? 'Your turn. Tap a card to see what it does.' : 'Your turn. Nothing left to play.', B('End turn', 'data-do="end"', !any) + (canSid(v, ME) ? B('Discard 2 to heal', 'data-do="sid"') : '') + (p.char === 'will' && !v.willUsed && p.hand.length ? B('General Store', 'data-do="will"') : ''));
}

/* ---------- input ---------- */
const mine = () => S && !busy && shown.prompt && shown.prompt.seats.includes(ME);
function tapCard(c) {
  if (!mine()) return;
  const q = shown.prompt;
  if (q.type === 'discard' || mode === 'sid') {
    const cap = mode === 'sid' ? 2 : q.n;
    if (multi.has(c)) multi.delete(c); else { if (multi.size >= cap) multi.delete([...multi][0]); multi.add(c); }
  } else if (q.type === 'play' || (q.type === 'claus' && q.cards.includes(c))) { sel = sel === c ? null : c; target = null; } else if (['shot', 'indians', 'duel', 'dying'].includes(q.type)) return usableCards().has(c) ? go({ a: 'card', card: c }) : undefined;
  render();
}
function tapSeat(i) {
  const t = mine() ? targets() : null;
  if (!t || !t.has(i)) return about(i);
  if (shown.prompt.type === 'jesse') return go({ a: 'from', target: i });
  const ms = movesFor(sel).filter((m) => m.target === i);
  if (ms.length === 1) return go(ms[0]);
  target = i; render();
}
function panelTap(b) {
  const d = b.dataset;
  if (d.do === 'home') return home();
  if (d.do === 'skip') { skipping = true; if (hurry) hurry(); render(); return; }
  if (S.winner) return ending();
  if (!mine()) return;
  if (d.pick !== undefined) { sel = +d.card; return render(); }
  if (d.k) return go({ a: 'card', card: shown.players[ME].hand.find((c) => kindOf(c) === d.k) });
  if (d.take) return go({ a: 'play', card: sel, target, take: d.take === 'hand' ? 'hand' : +d.take });
  switch (d.do) {
    case 'end': case 'pass': case 'deck': case 'pile': return go({ a: d.do });
    case 'play': return go({ a: 'play', card: sel });
    case 'card': return go({ a: 'card', card: sel });
    case 'discard': case 'sidgo': return go({ a: d.do === 'discard' ? 'discard' : 'sid', cards: [...multi] });
    case 'willgo': return go({ a: 'play', card: sel, as: 'store' });
    case 'sid': reset(); mode = 'sid'; break;
    case 'will': { const c = sel; reset(); mode = 'store'; sel = c; break; }
    case 'cancel': reset(); break;
    case 'back': target = null;
  }
  render();
}
async function go(m) {
  const id = run;
  try { act(S, ME, m); } catch (e) { news = e.message + '.'; return render(); }
  reset(); save();
  await playEvents(id);
  if (id === run) loop();
}

/* ---------- the loop: bots take their turns one decision at a time ---------- */
const wait = (ms) => new Promise((ok) => { if (skipping || ms <= 0) return ok(); const t = setTimeout(done, ms); function done() { clearTimeout(t); hurry = null; ok(); } hurry = done; });
async function loop() {
  const id = run;
  while (id === run && !S.winner && !S.prompt.seats.includes(ME)) {
    const i = S.prompt.seats[0], v = viewFor(S, i);
    await new Promise((r) => setTimeout(r, skipping ? 0 : 30));
    if (id !== run) return;
    act(S, i, decide(v, S.players[i].bot, Math.random, skipping ? 0 : 320));
    save();
    await playEvents(id);
  }
  if (id !== run) return;
  render();
  if (S.winner) { save(); setTimeout(() => id === run && ending(), skipping ? 0 : 900); }
}
async function playEvents(id) {
  busy = true;
  const next = viewFor(S, ME), evs = next.log.filter((e) => e.i >= seen);
  seen = next.seq;
  shown = { ...shown, prompt: null, players: shown.players.map((p) => ({ ...p, hand: p.hand.slice(), table: p.table.slice() })) };
  if (!skipping) {
    render();
    for (const e of evs) {
      const text = tidy(say(e));
      if (!text) continue;
      const p = e.seat !== undefined ? shown.players[e.seat] : null;
      // Move the counters along with the story instead of all at once.
      if (e.t === 'turn') shown.turn = e.seat;
      if (e.t === 'hit') p.hp = e.hp;
      if (e.t === 'heal') p.hp = Math.min(p.max, p.hp + e.n);
      if ((e.t === 'play' || e.t === 'react') && e.seat !== ME) p.hand.pop();
      if ((e.t === 'play' || e.t === 'react') && e.seat === ME) p.hand = p.hand.filter((c) => c !== e.card);
      if (e.t === 'draw' && e.seat !== ME) p.hand.push(...Array(e.n).fill(null));
      if (e.t === 'out') { p.alive = false; p.role = e.role; }
      if (e.card !== undefined && ['play', 'react', 'flip', 'show', 'lost'].includes(e.t)) last = e.card;
      news = text;
      render(); fx(e);
      const base = PACE[prefs.speed];
      await wait(e.t === 'turn' ? base * 0.55 : ['draw', 'heal', 'discard'].includes(e.t) ? base * 0.7 : ['out', 'boom'].includes(e.t) ? base * 1.6 : base);
      if (id !== run) return;
    }
  }
  shown = next; busy = false;
  $('.shots').innerHTML = '';
  render();
}
function spot(i) {
  const t = $('.table').getBoundingClientRect(), r = (i === ME ? $('.me') : $(`.tile[data-seat="${i}"]`)).getBoundingClientRect();
  return [r.left + r.width / 2 - t.left, i === ME ? t.height - 4 : r.top + r.height / 2 - t.top];
}
function fx(e) {
  const sh = $('.shots'); sh.innerHTML = '';
  const line = (a, b, soft) => { const [x, y] = spot(a), [u, w] = spot(b); sh.innerHTML += `<path class="${soft ? 'soft' : ''}" pathLength="1" d="M${x} ${y}L${u} ${w}"/>`; };
  if (e.t === 'play' && e.target !== undefined) line(e.seat, e.target, e.as === 'panic' || e.as === 'cat');
  if (e.t === 'play' && (e.as === 'gatling' || e.as === 'indians')) shown.players.forEach((p, i) => { if (p.alive && i !== e.seat) line(e.seat, i); });
  if (e.t === 'gift') line(e.seat, e.to, true);
  if (e.t === 'pass') line(e.seat, e.to);
  if (e.t === 'hit') { const el = e.seat === ME ? $('.me') : $(`.tile[data-seat="${e.seat}"]`); el.classList.add('hurt'); if (e.seat === ME && navigator.vibrate) try { navigator.vibrate(60); } catch (x) { /* not allowed */ } }
}

/** One event in words. Returns '' for things not worth stopping for. */
function say(e) {
  const a = e.seat, A = a !== undefined ? Who(a) : '', c = e.card, own = (i) => (i === ME ? 'your' : cname(i) + '’s');
  const mineC = e.cards && e.cards.length ? e.cards.map(KN).join(', ') : null;
  switch (e.t) {
    case 'turn': return a === ME ? 'Your turn.' : `${A}’s turn.`;
    case 'draw': {
      const why = { reward: ' as a reward', suzy: ' (empty hand)', bart: ' for the hit', black: ' extra' }[e.why] || '';
      return `${A} ${vb(a, 'draw', 'draws')} ${mineC && a === ME ? mineC : plural(e.n, 'card')}${why}.`;
    }
    case 'play': {
      const T = e.target !== undefined ? who(e.target) : '', as = e.as !== kindOf(c) ? ` with ${KN(c)}` : '';
      switch (e.as) {
        case 'bang': return `${A} ${vb(a, 'shoot', 'shoots')} at ${T}${as}.`;
        case 'duel': return `${A} ${vb(a, 'challenge', 'challenges')} ${T} to a Duel.`;
        case 'jail': return `${A} ${vb(a, 'put', 'puts')} ${T} in Jail.`;
        case 'panic': return e.take !== undefined ? `${A} ${vb(a, 'grab', 'grabs')} ${own(e.target)} ${KN(e.take)} with Panic!` : `${A} ${vb(a, 'play', 'plays')} Panic! on ${T}.`;
        case 'cat': return `${A} ${vb(a, 'play', 'plays')} Cat Balou on ${T}.`;
        case 'gatling': return `${A} ${vb(a, 'fire', 'fires')} the Gatling at everyone!`;
        case 'store': return `${A} ${vb(a, 'open', 'opens')} the General Store${as}.`;
        case 'beer': return `${A} ${vb(a, 'drink', 'drinks')} a Beer.`;
        case 'saloon': return `${A} ${vb(a, 'buy', 'buys')} a round at the Saloon.`;
      }
      return `${A} ${vb(a, 'play', 'plays')} ${KN(c)}.`;
    }
    case 'react': return e.as === 'beer' ? `${A} ${vb(a, 'gulp', 'gulps')} down a Beer just in time.` : `${A} ${vb(a, 'answer', 'answers')} with ${KN(c)}.`;
    case 'flip': return `${A} ${vb(a, 'flip', 'flips')} the ${rankName(c)} for the ${KINDS[e.why].name}.`;
    case 'barrel': return `The Barrel stops ${a === ME ? 'a shot at you' : 'it'}!`;
    case 'dodge': return `${A} ${vb(a, 'dodge', 'dodges')} the shot.`;
    case 'hit': return `${A} ${vb(a, 'lose', 'loses')} ${plural(e.n, 'life').replace('lifes', 'lives')}.`;
    case 'boom': return `The Dynamite blows up on ${who(a)}!`;
    case 'pass': return `The Dynamite moves on to ${who(e.to)}.`;
    case 'free': return `${A} ${vb(a, 'walk', 'walks')} free from Jail.`;
    case 'jailed': return `${A} ${vb(a, 'stay', 'stays')} in Jail and ${vb(a, 'miss', 'misses')} the turn.`;
    case 'show': return `${A} ${vb(a, 'show', 'shows')} the ${rankName(c)}${e.red ? ' and ' + vb(a, 'draw', 'draws') + ' again' : ''}.`;
    case 'steal': return `${A} ${vb(a, 'take', 'takes')} ${mineC ? KN(e.cards[0]) : 'a card'} from ${own(e.from)} hand.`;
    case 'lost': return `${A} ${vb(a, 'lose', 'loses')} ${KN(c)}.`;
    case 'pile': return `${A} ${vb(a, 'take', 'takes')} ${KN(c)} from the discard pile.`;
    case 'took': return `${A} ${vb(a, 'take', 'takes')} ${KN(c)}.`;
    case 'gift': return `${A} ${vb(a, 'give', 'gives')} ${who(e.to)} ${mineC ? KN(e.cards[0]) : 'a card'}.`;
    case 'loot': return `${A} ${vb(a, 'take', 'takes')} all of ${own(e.from)} cards.`;
    case 'sid': return `${A} ${vb(a, 'discard', 'discards')} 2 cards to heal.`;
    case 'discard': return `${A} ${vb(a, 'discard', 'discards')} ${e.list.map(KN).join(', ')}.`;
    case 'johnny': return `${own(e.from).replace(/^y/, 'Y')} ${KN(c)} is discarded.`;
    case 'out': return `${A} ${vb(a, 'are', 'is')} out! ${a === ME ? 'You were' : 'That was'} ${e.role === 'outlaw' ? 'an' : e.role === 'deputy' ? 'a' : 'the'} ${ROLES[e.role].name}.`;
    case 'penalty': return `The Sheriff shot a Deputy and ${vb(a, 'you lose', 'loses')} every card.`;
    case 'shuffle': return 'The discard pile is shuffled into a new deck.';
    case 'win': return { law: 'The law wins!', outlaw: 'The Outlaws win!', renegade: 'The Renegade wins!' }[e.who];
  }
  return '';
}

/* ---------- sheets ---------- */
function sheet(title, body, { close = true } = {}) {
  dlg.innerHTML = `<div class="dh"><h2>${title}</h2>${close ? '<button aria-label="Close" data-x>×</button>' : ''}</div><div class="db">${body}</div>`;
  dlg.oncancel = (e) => { if (!close) e.preventDefault(); };
  dlg.onclick = (e) => { if (close && (e.target === dlg || e.target.closest('[data-x]'))) dlg.close(); };
  if (!dlg.open) dlg.showModal();
  $('.db', dlg).scrollTop = 0;
}
const cardItem = (c) => `<div class="item">${cardArt(kindOf(c))}<span><b>${KN(c)}</b><small>${KINDS[kindOf(c)].text}</small></span></div>`;
function about(i) {
  const v = shown, p = v.players[i], me = v.players[ME], C = CHARS[p.char];
  let far = '';
  if (i !== ME && p.alive && me.alive) { const d = distance(v, ME, i), b = distance(v, i, ME); far = `<p>${d <= rangeOf(me) ? 'You can reach them' : 'Out of your reach'} (${d} away, your range is ${rangeOf(me)}). ${b <= rangeOf(p) ? 'They can reach you' : 'They can’t reach you'} (${b} away, their range is ${rangeOf(p)}).</p>`; }
  sheet(C.name, `<div class="item">${portrait(p.char)}<span>${C.text}</span></div><div class="item">${roleIcon(p.role)}<span><b>${p.role ? ROLES[p.role].name : 'Role unknown'}</b><small>${p.role ? ROLES[p.role].goal : 'Watch who they shoot at.'}</small></span></div>${p.alive ? `<p>${p.hp} of ${p.max} life, ${plural(p.hand.length, 'card')} in hand.</p>` : '<p>Knocked out.</p>'}${far}${p.table.length ? `<h3>In play</h3>${p.table.map(cardItem).join('')}` : ''}`);
}
function showLog() {
  const ev = shown.log.filter((e) => e.i < seen).map((e) => [e, tidy(say(e))]).filter((x) => x[1]);
  // Newest turn first, but each turn reads top to bottom.
  const turns = []; ev.forEach((x) => { if (x[0].t === 'turn' || !turns.length) turns.push([]); turns[turns.length - 1].push(x); });
  sheet('Log', `<ul class="logl">${turns.reverse().map((t) => t.map(([e, s]) => `<li class="${e.t === 'turn' ? 't' : ''}">${esc(s)}</li>`).join('')).join('')}</ul>`);
}
function help() {
  sheet('How to play', `<p>Everyone has a secret role. Only the Sheriff is known from the start.</p>
    ${Object.keys(ROLES).map((r) => `<div class="item">${roleIcon(r)}<span><b>${ROLES[r].name}</b><small>${ROLES[r].goal}</small></span></div>`).join('')}
    <h3>Your turn</h3><ul><li>Draw 2 cards.</li><li>Play as many as you like, but only one BANG!.</li><li>Discard until you hold no more cards than you have life.</li></ul>
    <h3>Distance</h3><p>Count seats around the table, the shorter way. Knocked-out players don’t count. You can shoot as far as your weapon’s range, which is 1 with no weapon in play.</p>
    <h3>Knocking players out</h3><ul><li>Knock out an Outlaw: draw 3 cards.</li><li>If the Sheriff knocks out a Deputy, the Sheriff loses every card.</li><li>If the Sheriff falls, the Outlaws win, unless the Renegade is the only one left.</li></ul>
    <h3>Good to know</h3><ul><li>The pointer in the middle shows whose turn it is.</li><li>If you have no way to respond, the game moves on for you. Barrels flip by themselves.</li><li>Tap any player to read their ability and cards. Tap the dark message bar to hurry things along.</li></ul>
    <h3>Cards</h3>${Object.keys(KINDS).map((k) => `<div class="item">${cardArt(k)}<span><b>${KINDS[k].name}${KINDS[k].blue ? ' (stays in play)' : ''}</b><small>${KINDS[k].text}</small></span></div>`).join('')}
    <h3>Characters</h3>${Object.keys(CHARS).map((c) => `<div class="item">${portrait(c)}<span><b>${CHARS[c].name}, ${CHARS[c].hp} life</b><small>${CHARS[c].text}</small></span></div>`).join('')}`);
}
function settings() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const seg = (name, cur, items) => `<div class="seg">${items.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${v === cur ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  sheet('Settings', `<fieldset class="field"><legend>Game speed</legend>${seg('speed', prefs.speed, [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']])}</fieldset><fieldset class="field"><legend>Look</legend>${seg('look', dark ? 'dark' : 'light', [['light', 'Light'], ['dark', 'Dark']])}</fieldset>`);
  dlg.querySelectorAll('input').forEach((x) => { x.onchange = () => {
    if (x.name === 'speed') { prefs.speed = x.value; savePrefs(); } else { document.documentElement.dataset.theme = x.value; theme(); try { localStorage.setItem('bang-theme', x.value); } catch (e) { /* fine */ } }
  }; });
}
function theme() { $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); }
function menu() {
  sheet('Menu', '<button class="btn" id="m1">Settings</button><button class="btn" id="m2">Leave the table</button><p class="hint">Your game is saved on this device. You can pick it up again from the start screen.</p>');
  $('#m1').onclick = settings; $('#m2').onclick = () => { dlg.close(); home(); };
}
function resultLine() {
  const won = wins(S.players[ME].role, S.winner);
  return `<b>${won ? 'You win!' : 'You lose.'}</b> ${{ law: 'The Outlaws and Renegade are gone.', outlaw: 'The Sheriff is down.', renegade: 'The Renegade is the last one standing.' }[S.winner]}`;
}
function ending() {
  const won = wins(S.players[ME].role, S.winner);
  sheet(won ? 'You win!' : 'You lose', `<p>${resultLine().replace(/<b>.*<\/b> /, '')}</p><div class="ends">${S.players.map((p, i) => { const d = p.alive ? '' : 'dead'; return `<span class="${d}">${portrait(p.char)}</span><span class="${d}">${i === ME ? 'You, ' : ''}${cname(i)}</span><span class="rl ${d}">${roleIcon(p.role)}${ROLES[p.role].name}</span>`; }).join('')}</div><button class="btn go" id="e1">Play again</button><button class="btn" id="e2">Change the setup</button>`);
  $('#e1').onclick = () => { dlg.close(); start(); }; $('#e2').onclick = () => { dlg.close(); home(); };
}

addEventListener('resize', () => S && S.prompt?.type !== 'pick' && render());
theme(); home();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.BANG_PREVIEW) navigator.serviceWorker.register('sw.js').catch(() => {});
