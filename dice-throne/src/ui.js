/* ===== UI ===== */
const $app = document.getElementById('app');
const $modal = document.getElementById('modal');
const $toast = document.getElementById('toast');
let resolver = null, modalState = null, toastTimer = null;

HOOKS.render = render;
HOOKS.toast = toast;
HOOKS.ask = req => new Promise(res => { G.req = req; resolver = res; render(); });
function answer(v) { const r = resolver; resolver = null; G.req = { kind: 'wait' }; modalState = null; $modal.innerHTML = ''; render(); if (r) r(v); }

/* inked symbol art (original drawings) */
const INK = 'stroke="#0d0c0b" stroke-width="1.6" stroke-linejoin="round"';
const FLAME = 'M0 -11 C2 -6 8 -4 8 3 A8 8 0 0 1 -8 3 C-8 -1 -5 -3 -4 -7 C-2 -4 -1 -3 0 -2 C1 -5 1 -8 0 -11 Z';
function star(n, r1, r2) { const p = []; for (let k = 0; k < n * 2; k++) { const a = Math.PI * k / n - Math.PI / 2, r = k % 2 ? r2 : r1; p.push((Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1)); } return 'M' + p.join(' L') + ' Z'; }
const SYM_ART = {
  bullet: c => `<path d="M-3.6 -2.5 C-3.6 -8 -1.6 -10.6 0 -11 C1.6 -10.6 3.6 -8 3.6 -2.5 Z" fill="${c}" ${INK}/><rect x="-3.6" y="-2.5" width="7.2" height="10.5" fill="#c9a24a" ${INK}/><rect x="-4.8" y="8" width="9.6" height="2.8" fill="#8f7230" ${INK}/>`,
  dash: c => `<path d="M2.5 -11.5 L-7.5 1.5 L-1.2 1.5 L-3.5 11.5 L7.5 -2.5 L1.2 -2.5 Z" fill="${c}" ${INK}/>`,
  bullseye: c => `<circle r="10.5" fill="${c}" ${INK}/><circle r="6.6" fill="#f1ead9" ${INK}/><circle r="2.9" fill="${c}" ${INK}/>`,
  flame: c => `<path d="${FLAME}" fill="${c}" ${INK}/><path d="M0 -1 C2 1.5 4 3 4 5.2 A4 4 0 0 1 -4 5.2 C-4 3 -1.5 1.5 0 -1 Z" fill="#f0c070"/>`,
  blaze: c => `<path d="${star(8, 11.5, 5)}" fill="${c}" ${INK}/><circle r="3.4" fill="#f0c070" ${INK}/>`,
  fierySoul: c => `<circle r="10.5" fill="${c}" ${INK}/><g transform="scale(.6) translate(0 -1)"><path d="${FLAME}" fill="#f1ead9" stroke="#0d0c0b" stroke-width="2"/></g>`,
  meteor: c => `<path d="M-1 1 L11 -11 L7.5 -3.5 L12 -6.5 L4 6 Z" fill="#d98a3a" ${INK}/><circle cx="-3.5" cy="4" r="6.8" fill="${c}" ${INK}/><circle cx="-5.5" cy="2.5" r="1.6" fill="#2b2440"/><circle cx="-1.5" cy="6.5" r="1.2" fill="#2b2440"/>`
};
const symSvg = s => `<svg viewBox="-12.5 -12.5 25 25" aria-hidden="true">${SYM_ART[s](SYM[s].c)}</svg>`;
const EMBLEM = {
  gunslinger: `<svg viewBox="-24 -24 48 48" aria-hidden="true"><circle r="19" fill="none" stroke="#2e5c86" stroke-width="1.5" stroke-dasharray="3 3"/><path d="M-22 7 C-14 13 14 13 22 7 C15 4.5 11 4.5 9.5 3.5 L7.5 -9 C4 -13.5 -4 -13.5 -7.5 -9 L-9.5 3.5 C-11 4.5 -15 4.5 -22 7 Z" fill="#cfc4ad" stroke="#000" stroke-width="1.6"/><path d="M-9 -0.5 L9 -0.5 L9.5 3.5 L-9.5 3.5 Z" fill="#2e5c86" stroke="#000" stroke-width="1.2"/><path d="M0 -24 V-17 M0 17 V24 M-24 0 H-20 M20 0 H24" stroke="#cfc4ad" stroke-width="2"/></svg>`,
  pyromancer: `<svg viewBox="-24 -24 48 48" aria-hidden="true"><g transform="scale(1.9) translate(0 0.5)"><path d="${FLAME}" fill="#b8321a" stroke="#000" stroke-width="1"/></g><g transform="scale(1.25) translate(0 3)"><path d="${FLAME}" fill="#e0863a"/></g><g transform="scale(.7) translate(0 9)"><path d="${FLAME}" fill="#f3d08c"/></g></svg>`
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* theme: light by default, switchable */
function applyTheme(t) { document.documentElement.dataset.theme = t; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0f1012' : '#e9e2d2'; try { localStorage.setItem('dt-theme', t); } catch (e) {} }
(function () { let t = 'light'; try { t = localStorage.getItem('dt-theme') || localStorage.getItem('sg-theme') || 'light'; } catch (e) {} applyTheme(t); })();
function toggleTheme() { applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); render(); }

function toast(msg, tone) {
  $toast.innerHTML = '<span>' + esc(msg) + '</span>'; $toast.className = 'show ' + (tone || '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.className = '', 1500);
}

/* ---------- helpers ---------- */
function currentWin() {
  const r = G && G.req; if (!r) return null;
  if (r.kind === 'main') return 'main';
  if (r.kind === 'roll') return 'roll';
  if (r.kind === 'window') return r.win;
  return null;
}
const me = () => G.players[0];
function canPlay(c) { const w = currentWin(); return !!w && cardLegal(me(), c, w); }
function canSell() { return G.req.kind === 'main' || G.req.kind === 'discard'; }
function canLock() {
  const d = G.dice, r = G.req;
  if (!d || d.owner !== 0 || !d.rolled || d.rollsLeft <= 0) return false;
  return r.kind === 'roll' || (r.kind === 'window' && r.specials.some(s => s.id === 'roll'));
}
function dieSelectable(i) { return G.req.kind === 'die' && dieCandidates(me(), G.req).includes(i); }

/* ---------- views ---------- */
function header() {
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<header class="top"><h1>Dice Throne</h1><div class="hbtns">${G ? '' : '<a class="ghost" href="../">Games</a>'}
    <button class="ghost" data-act="log">Log</button>
    <button class="ghost" data-act="theme" aria-label="Switch theme">${dark ? 'Light' : 'Dark'}</button></div></header>`;
}
function chips(p) {
  const keys = statusKeys(p);
  if (!keys.length) return '<span class="none">No tokens</span>';
  return keys.map(k => `<button class="chip ${STATUS[k].polarity}" data-act="status" data-k="${k}">${esc(STATUS[k].name)}${p.status[k] > 1 ? ' ×' + p.status[k] : ''}</button>`).join('');
}
function playerPanel(p) {
  const pct = Math.min(100, p.hp / 50 * 100);
  const lim = p.limits.fireMastery ? ` · FM limit ${p.limits.fireMastery}` : '';
  return `<section class="pl ${p.isAI ? 'cpu' : 'you'} ${G.active === p.idx && !G.over ? 'on' : ''}"><div class="emb">${EMBLEM[p.heroId]}</div>
    <div class="plhead"><div><b>${p.isAI ? 'CPU' : 'You'}</b> <span class="hero">${esc(p.hero.name)}</span></div>
    <button class="ghost sm" data-act="board" data-p="${p.idx}">Abilities</button></div>
    <div class="hprow"><div class="hpbar"><i style="width:${pct}%"></i></div><span class="hp">${p.hp}</span></div>
    <div class="stats"><span>CP <b>${p.cp}</b></span><span>Hand <b>${p.hand.length}</b></span><span>Deck ${p.deck.length}${lim}</span></div>
    <div class="chips">${chips(p)}</div></section>`;
}
function dieView(p, v, i, d) {
  const s = SYM[symOf(p, v)];
  const locked = d.locked[i], sel = dieSelectable(i), lockable = canLock();
  const act = sel ? 'die' : lockable ? 'lock' : '';
  const blank = !d.rolled && !G.rollAnim;
  const ch = d.changed && d.changed[i];
  const chBadge = ch && !blank ? `<span class="was ${ch.by === 0 ? 'byyou' : 'bycpu'}">was ${SYM[symOf(p, ch.was)].g}${ch.was}</span>` : '';
  return `<button class="die ${locked ? 'locked' : ''} ${sel ? 'sel' : ''} ${ch && !blank ? 'chg ' + (ch.by === 0 ? 'byyou' : 'bycpu') : ''} ${G.rollAnim ? 'spin' : ''}" ${act ? `data-act="${act}" data-i="${i}"` : 'tabindex="-1"'} style="--c:${s.c}">
    ${blank ? '<span class="q">?</span>' : `<span class="n">${v}</span>${symSvg(symOf(p, v))}<span class="sn">${s.n}</span>`}
    ${locked ? '<span class="lk">kept</span>' : ''}${chBadge}</button>`;
}
function tableView() {
  const d = G.dice;
  let diceHtml = '<div class="dice empty">No dice rolled yet</div>', label = '', hint = '';
  if (d) {
    const owner = G.players[d.owner];
    diceHtml = `<div class="dice">${d.values.map((v, i) => dieView(owner, v, i, d)).join('')}</div>`;
    label = `${owner.isAI ? 'CPU' : 'Your'} ${d.purpose === 'offensive' ? 'attack' : 'defense'} roll${d.purpose === 'offensive' && d.rolled ? ` · rolls left ${d.rollsLeft}` : ''}`;
    if (d.purpose === 'offensive' && d.rolled) {
      const opts = abilityOptions(owner, d.values);
      hint = opts.length ? 'Matches: ' + opts.map(o => esc(o.abil.name)).join(', ') : 'No ability matches yet';
    }
    if (d.purpose === 'defensive' && d.rolled && !G.rollAnim) {
      hint = `<b>${esc(owner.board.defensive.name)} with these dice:</b> ${esc(previewDefense(owner, d.values).join(' · '))}`;
    }
    if (Object.keys(d.changed || {}).length && !G.rollAnim) hint += `<div class="chgnote">Marked dice were changed by a card.</div>`;
  }
  const last = G.log.slice(-3).map(l => `<div class="${l.cls}">${esc(l.msg)}</div>`).join('');
  return `<section class="felt">
    <div class="phase">Turn ${G.turn} · ${G.active === 0 ? 'Your turn' : "CPU's turn"} · ${esc(G.phase)}</div>
    <div class="dlabel">${label}</div>${diceHtml}<div class="hint">${hint}</div>${stackView()}
    <button class="last" data-act="log">${last}</button></section>`;
}
function stackView() {
  const ctx = G.ctx;
  if (ctx) {
    const A = ctx.attacker, D = ctx.defender, q = preview(ctx);
    const rows = [];
    const parts = [];
    if (ctx.normal) parts.push(`${ctx.normal}`);
    if (ctx.undef) parts.push(`${ctx.undef} undefendable`);
    if (ctx.mod) parts.push(`${ctx.mod} bonus`);
    rows.push(['Attack', parts.length ? parts.join(' + ') : '0']);
    if (ctx.collateral) rows.push(['Collateral', ctx.collateral]);
    if (ctx.prevent[D.idx]) rows.push(['Prevented', '−' + ctx.prevent[D.idx]]);
    if (ctx.preventHalf) rows.push(['Defense', 'prevents half']);
    if (ctx.dodged) rows.push(['Evasive', 'dodged the attack']);
    if (ctx.ultimate) rows.push(['Ultimate', "can't be reduced"]);
    if (ctx.toAttacker) rows.push([`Back at ${nm(A)}`, ctx.toAttacker - ctx.prevent[A.idx] > 0 ? ctx.toAttacker - ctx.prevent[A.idx] : 0]);
    return `<div class="stack"><div class="sh">${A.isAI ? 'CPU' : 'Your'} ${esc(ctx.abil.name)} <span>→ ${D.isAI ? 'CPU' : 'you'}</span></div>
      ${rows.map(r => `<div class="sr"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}
      <div class="sr tot"><span>${D.isAI ? 'CPU takes' : 'You take'}</span><b>${q.toD + q.col}</b></div></div>`;
  }
  if (G.announced && G.dice && G.dice.purpose === 'offensive') {
    const A = G.players[G.dice.owner], ch = G.announced;
    const valid = abilityOptions(A, G.dice.values).some(o => o.abil.id === ch.abil.id);
    const lines = valid ? previewEffects(effectsOf(ch, G.dice.values), A, other(A), symsOf(A, G.dice.values)) : ['dice no longer match'];
    return `<div class="stack"><div class="sh">${A.isAI ? 'CPU is' : "You're"} going for ${esc(ch.abil.name)}</div><div class="sl">${esc(lines.join(' · '))}</div></div>`;
  }
  return '';
}
function outcomeIf(vals) {
  const d = G.dice, o = G.players[d.owner];
  if (d.purpose === 'defensive') return previewDefense(o, vals).slice(0, 3).join(', ');
  const pa = previewAttack(o, vals);
  if (!pa) return `${o.isAI ? 'CPU' : 'you'}: no match`;
  const dmg = pa.lines.filter(l => /dmg/.test(l)).slice(0, 2).join(' + ');
  return `${o.isAI ? 'CPU: ' : ''}${pa.choice.abil.name}${dmg ? ' (' + dmg + ')' : ''}`;
}
function btn(label, act, extra = '', cls = '') { return `<button class="b ${cls}" data-act="${act}" ${extra}>${label}</button>`; }
function promptView() {
  const r = G.req; let text = '', b = '';
  const picks = (choices) => { r._choices = choices; return choices.map((c, i) => btn(esc(c.label), 'pick', `data-i="${i}"`, c.cls || '')).join(''); };
  switch (r.kind) {
    case 'main': text = `${r.title}: play upgrades and actions, or sell cards for 1 CP.`; b = btn(r.title === 'Main phase 1' ? 'Go to attack roll' : 'End turn', 'end', '', 'pri'); break;
    case 'roll': {
      const d = G.dice;
      text = !d.rolled ? 'Roll your five dice.' : d.rollsLeft > 0 ? 'Tap dice to keep them, then roll the rest or finish.' : 'No rolls left. Play a card or finish.';
      if (d.rollsLeft > 0) b += btn(d.rolled ? `Roll again (${d.rollsLeft})` : 'Roll dice', 'roll', '', 'pri');
      if (d.rolled) b += btn('Done rolling', 'done');
      break;
    }
    case 'ability': {
      text = r.title;
      const A = me();
      b = picks(r.options.map((o, i) => ({ label: `${o.abil.name} → ${previewEffects(effectsOf(o, G.dice.values), A, other(A), symsOf(A, G.dice.values)).join(', ')}`, value: i, cls: o.ultimate ? 'ult' : 'pri' })).concat([{ label: 'No attack', value: -1 }]));
      break;
    }
    case 'window': {
      text = r.title;
      b = r.specials.map(s => btn(esc(s.label), 'special', `data-id="${s.id}"`, 'pri')).join('') + btn('Pass', 'pass');
      break;
    }
    case 'die': text = r.title + ' — tap a highlighted die. ' + (G.dice ? 'Now: ' + outcomeIf(G.dice.values) : ''); if (r.allowSkip) b = btn('Stop', 'skip'); break;
    case 'value': {
      const p = G.players[G.dice.owner], cur = G.dice.values;
      text = `${r.title} Now: ${outcomeIf(cur)}`;
      b = picks([1, 2, 3, 4, 5, 6].map(v => { const n = cur.slice(); n[r.i] = v; return { label: `${v} ${SYM[symOf(p, v)].g} → ${outcomeIf(n)}`, value: v, cls: v === cur[r.i] ? 'dim' : '' }; }));
      break;
    }
    case 'delta': {
      const cur = G.dice.values;
      text = `${r.title} Now: ${outcomeIf(cur)}`;
      b = picks(r.opts.map(dl => { const n = cur.slice(); n[r.i] += dl; return { label: `${dl > 0 ? 'Raise to' : 'Lower to'} ${n[r.i]} → ${outcomeIf(n)}`, value: dl }; }));
      break;
    }
    case 'player': text = r.title; b = picks(r.options.map(i => ({ label: i === 0 ? 'You' : 'CPU', value: i }))); break;
    case 'status': { const t = G.players[r.player]; text = r.title; b = picks(statusKeys(t).map(k => ({ label: STATUS[k].name, value: k }))); break; }
    case 'number': { text = r.title; const arr = []; for (let n = r.min; n <= r.max; n++) arr.push({ label: String(n), value: n }); b = picks(arr); break; }
    case 'option': text = r.title; b = picks(r.options); break;
    case 'bonusReroll': { const p = G.players[r.owner]; text = r.title; b = picks(r.vals.map((v, i) => ({ label: `Re-roll ${SYM[symOf(p, v)].g} ${SYM[symOf(p, v)].n}`, value: i })).concat([{ label: 'Keep both', value: null }])); break; }
    case 'discard': text = r.title + '. Tap a card to sell it.'; break;
    default: text = G.over ? 'Game over.' : (G.active === 1 ? 'CPU is playing…' : '…'); if (G.over) b = btn('Play again', 'again', '', 'pri');
  }
  return `<section class="prompt"><p>${esc(text)}</p><div class="btns">${b}</div></section>`;
}
function abilLabelShort(o) {
  const a = o.abil;
  if (o.tier != null) { const fx = describeEffects(a.tiers[o.tier].effects); return `${a.name}: ${fx}`; }
  return a.name;
}
function cardMini(c) {
  const p = me(), cost = cardCost(p, c), play = canPlay(c);
  const sum = c.type === 'upgrade' ? `Level ${c.level} upgrade` : c.text;
  return `<button class="card t-${c.type} ${play ? 'can' : ''}" data-act="card" data-uid="${c.uid}">
    <span class="ct">${TYPE_LABEL[c.type]}<span class="cost">${cost} CP</span></span>
    <span class="cn">${esc(c.name)}</span><span class="cx">${esc(sum)}</span></button>`;
}
function handView() {
  const h = me().hand;
  return `<section class="handwrap"><div class="handhead">Your hand (${h.length})</div><div class="hand">${h.map(cardMini).join('') || '<span class="none">No cards</span>'}</div></section>`;
}
function render() {
  if (!G) { renderStart(); return; }
  const hs = document.querySelector('.hand'), sl = hs ? hs.scrollLeft : 0;
  $app.innerHTML = header() + playerPanel(G.players[1]) + tableView() + playerPanel(G.players[0]) + promptView() + handView();
  const h2 = document.querySelector('.hand'); if (h2) h2.scrollLeft = sl;
  if (G.over && !modalState) modalState = { type: 'over' };
  renderModal();
}

/* ---------- modals ---------- */
function renderModal() {
  if (!modalState || modalState.type === 'none') { $modal.innerHTML = ''; return; }
  let inner = '';
  const m = modalState;
  if (m.type === 'card') {
    const c = me().hand.find(x => x.uid === m.uid);
    if (!c) { modalState = null; $modal.innerHTML = ''; return; }
    const p = me(), cost = cardCost(p, c);
    let why = '';
    if (!canPlay(c)) why = p.cp < cost ? `Needs ${cost} CP.` : c.type === 'upgrade' && (p.levels[c.upgrades] || 1) >= c.level ? 'You already have this level or higher.' : 'Not playable right now.';
    inner = `<div class="sheet t-${c.type}"><div class="ct">${TYPE_LABEL[c.type]}${c.attackModifier ? ' · Attack modifier' : ''}<span class="cost">${cost} CP</span></div>
      <h2>${esc(c.name)}</h2>${cardText(c).map(l => `<p>${l.startsWith('<b>') ? l : esc(l)}</p>`).join('')}
      ${why ? `<p class="why">${why}</p>` : ''}
      <div class="btns">${canPlay(c) ? btn('Play', 'play', `data-uid="${c.uid}"`, 'pri') : ''}${canSell() ? btn('Sell for 1 CP', 'sell', `data-uid="${c.uid}"`) : ''}${btn('Close', 'close')}</div></div>`;
  }
  if (m.type === 'board') {
    const p = G.players[m.p], b = p.board;
    const ab = (a, tag) => `<div class="ab"><div class="abh"><b>${esc(a.name)}</b>${tag ? `<span class="tag">${tag}</span>` : ''}</div>${describeAbility(a).map(l => `<p>${esc(l)}</p>`).join('')}</div>`;
    const stats = Object.keys(p.hero.statusEffects).map(k => `<div class="ab"><div class="abh"><b>${esc(STATUS[k].name)}</b><span class="tag ${STATUS[k].polarity}">${STATUS[k].polarity}, limit ${limitOf(p, k)}</span></div><p>${esc(STATUS[k].text)}</p></div>`).join('');
    const faces = [1, 2, 3, 4, 5, 6].map(v => { const s = SYM[symOf(p, v)]; return `<span class="face">${v} ${symSvg(symOf(p, v))} ${s.n}</span>`; }).join('');
    inner = `<div class="sheet wide"><h2>${p.isAI ? 'CPU' : 'You'}: ${esc(p.hero.name)}</h2><div class="faces">${faces}</div>
      ${b.offensive.map(a => ab(a, p.levels[a.id] > 1 ? 'Level ' + p.levels[a.id] : '')).join('')}
      ${ab(b.ultimate, 'Ultimate · unstoppable')}${ab(b.defensive, 'Defense')}${b.passive ? ab(b.passive, 'Passive') : ''}
      <h3>Status effects</h3>${stats}<div class="btns">${btn('Close', 'close', '', 'pri')}</div></div>`;
  }
  if (m.type === 'log') {
    inner = `<div class="sheet wide"><h2>Game log</h2><div class="logl">${G.log.slice().reverse().map(l => `<div class="${l.cls}">${esc(l.msg)}</div>`).join('')}</div><div class="btns">${btn('Close', 'close', '', 'pri')}</div></div>`;
  }
  if (m.type === 'over') {
    const t = !G.winner ? 'Draw' : G.winner.idx === 0 ? 'You win!' : 'CPU wins';
    inner = `<div class="sheet"><h2>${t}</h2><p>After ${G.turn} turns. You ${G.players[0].hp} HP, CPU ${G.players[1].hp} HP.</p>
      <div class="btns">${btn('Play again', 'again', '', 'pri')}${btn('View board', 'close')}</div></div>`;
  }
  $modal.innerHTML = `<div class="scrim" data-act="close"></div>${inner}`;
}

/* ---------- start screen ---------- */
function renderStart() {
  const heroCard = (id, blurb) => {
    const h = HEROES[id];
    return `<div class="pick ${id[0]}"><div class="art">${EMBLEM[id]}</div><h2>${esc(h.name)}</h2><p>${blurb}</p><p class="cx">Complexity ${h.complexity} of 6</p>${btn('Play as ' + esc(h.name), 'start', `data-h="${id}"`, 'pri')}</div>`;
  };
  $app.innerHTML = header() + `<section class="intro"><h2>Choose your hero</h2><p>1v1 against the computer. The CPU takes the other hero. 50 health each; first to 0 loses.</p></section>
    <div class="picks">${heroCard('gunslinger', 'Steady damage and tricks. Bounty earns CP, Evasive dodges hits and Reload adds damage.')}
    ${heroCard('pyromancer', 'A glass cannon. Builds Fire Mastery to power huge hits, then adds Burn and Stun.')}</div>
    <p class="fine">Private build for personal play. Rules from the Dice Throne rulebook v2.3.2.</p>`;
  $modal.innerHTML = '';
}

/* ---------- events ---------- */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, r = G ? G.req : {};
  const findCard = () => G && me().hand.find(x => x.uid === el.dataset.uid);
  switch (a) {
    case 'theme': toggleTheme(); break;
    case 'start': newGame(el.dataset.h, el.dataset.h === 'gunslinger' ? 'pyromancer' : 'gunslinger').catch(e => console.error(e)); break;
    case 'again': G = null; modalState = null; render(); break;
    case 'log': if (G) { modalState = { type: 'log' }; renderModal(); } break;
    case 'board': modalState = { type: 'board', p: +el.dataset.p }; renderModal(); break;
    case 'status': toast(STATUS[el.dataset.k].text.slice(0, 140)); break;
    case 'close': modalState = G && G.over ? { type: 'none' } : null; $modal.innerHTML = ''; break;
    case 'card': modalState = { type: 'card', uid: el.dataset.uid }; renderModal(); break;
    case 'play': { const c = findCard(); if (c && canPlay(c)) answer({ type: 'card', card: c }); break; }
    case 'sell': { const c = findCard(); if (c && canSell()) answer({ type: 'sell', card: c }); break; }
    case 'end': if (r.kind === 'main') answer({ type: 'end' }); break;
    case 'roll': if (r.kind === 'roll') answer({ type: 'roll' }); break;
    case 'done': if (r.kind === 'roll') answer({ type: 'done' }); break;
    case 'pass': if (r.kind === 'window') answer({ type: 'pass' }); break;
    case 'special': if (r.kind === 'window') answer({ type: 'special', id: el.dataset.id }); break;
    case 'lock': if (canLock()) { const i = +el.dataset.i; G.dice.locked[i] = !G.dice.locked[i]; render(); } break;
    case 'die': if (dieSelectable(+el.dataset.i)) answer(+el.dataset.i); break;
    case 'skip': if (r.kind === 'die') answer(null); break;
    case 'pick': if (r._choices) { const c = r._choices[+el.dataset.i]; answer(r.kind === 'ability' ? c.value : c.value); } break;
  }
});
if (location.search.includes('selftest')) window.__dt = { HOOKS, getG: () => G };
render();
