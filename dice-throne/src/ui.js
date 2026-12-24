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

/* CPU pace: slow / normal / fast, remembered on this device */
const SPEEDS = { slow: { label: 'Slow', m: 2.2 }, normal: { label: 'Normal', m: 1.4 }, fast: { label: 'Fast', m: 0.6 } };
let speedKey = 'normal';
try { speedKey = SPEEDS[localStorage.getItem('dt-speed')] ? localStorage.getItem('dt-speed') : 'normal'; } catch (e) {}
HOOKS.speed = SPEEDS[speedKey].m;
function cycleSpeed() { const k = Object.keys(SPEEDS); speedKey = k[(k.indexOf(speedKey) + 1) % k.length]; HOOKS.speed = SPEEDS[speedKey].m; try { localStorage.setItem('dt-speed', speedKey); } catch (e) {} toast('CPU speed: ' + SPEEDS[speedKey].label); render(); }

/* theme: light by default, switchable */
function applyTheme(t) { document.documentElement.dataset.theme = t; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0f1012' : '#e9e2d2'; try { localStorage.setItem('dt-theme', t); } catch (e) {} }
(function () { let t = 'light'; try { t = localStorage.getItem('dt-theme') || localStorage.getItem('sg-theme') || 'light'; } catch (e) {} applyTheme(t); })();
function toggleTheme() { applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); render(); }

function toast(msg, tone) {
  const shape = msg.length <= 14 ? 'burst' : 'cap';
  $toast.innerHTML = '<span>' + esc(msg) + '</span>'; $toast.className = 'show ' + shape + ' ' + (tone || '');
  const ms = (1300 + msg.length * 35) * Math.max(0.8, HOOKS.speed || 1);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.className = '', ms);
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
function dieSelectable(i) {
  const r = G.req;
  if (r.kind === 'die') return dieCandidates(me(), r).includes(i);
  if (r.kind === 'pdie') return dieCandidates(me(), { filter: r.step.filter, exclude: r.exclude }).includes(i);
  return false;
}
const shownVals = () => G.planning ? G.planning.vals : G.dice.values;
function announcedFor(d) { return G.announced && d && d.purpose === 'offensive' && G.announced && G.players[d.owner] ? G.announced : null; }

/* ---------- views ---------- */
function header() {
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<header class="top"><h1>Dice Throne</h1><div class="hbtns">${G ? '' : '<a class="ghost" href="../">Games</a>'}
    <button class="ghost" data-act="speed" aria-label="CPU speed">${SPEEDS[speedKey].label}</button>
    <button class="ghost" data-act="log">Log</button>
    <button class="ghost" data-act="theme" aria-label="Switch theme">${dark ? 'Light' : 'Dark'}</button></div></header>`;
}
function chips(p) {
  const keys = statusKeys(p);
  if (!keys.length) return '<span class="none">No tokens</span>';
  return keys.map(k => `<button class="chip ${STATUS[k].polarity}" data-act="status" data-k="${k}">${esc(STATUS[k].name)}${p.status[k] > 1 ? ' ×' + p.status[k] : ''}</button>`).join('');
}
function abilityById(p, id) { const b = p.board; return b.offensive.find(a => a.id === id) || (b.defensive.id === id ? b.defensive : null) || (b.passive && b.passive.id === id ? b.passive : null); }
function upgradesLine(p) {
  const ups = Object.entries(p.levels).filter(([, l]) => l > 1).map(([id, l]) => { const a = abilityById(p, id); return a ? a.name : id + ' ' + l; });
  return ups.length ? `<button class="upl" data-act="board" data-p="${p.idx}"><em>Upgrades</em>${ups.map(n => `<span>${esc(n)}</span>`).join('')}</button>` : '';
}
function playerPanel(p) {
  const pct = Math.min(100, p.hp / 50 * 100);
  const lim = p.limits.fireMastery ? ` · FM limit ${p.limits.fireMastery}` : '';
  return `<section class="pl ${p.isAI ? 'cpu' : 'you'} ${G.active === p.idx && !G.over ? 'on' : ''}"><div class="emb">${EMBLEM[p.heroId]}</div>
    <div class="plhead"><div><b>${p.isAI ? 'CPU' : 'You'}</b> <span class="hero">${esc(p.hero.name)}</span></div>
    <button class="ghost sm" data-act="board" data-p="${p.idx}">${p.isAI ? 'CPU board' : 'My board'}</button></div>
    <div class="hprow"><div class="hpbar"><i style="width:${pct}%"></i></div><span class="hp">${p.hp}</span></div>
    ${upgradesLine(p)}<div class="stats"><span>CP <b>${p.cp}</b></span><span>Hand <b>${p.hand.length}</b></span><span>Deck ${p.deck.length}${lim}</span></div>
    <div class="chips">${chips(p)}</div></section>`;
}
const miniSym = (p, v) => `<i class="ms">${symSvg(symOf(p, v))}</i>`;
function miniDie(p, v, ch) { return `<span class="md ${ch ? (ch.by === 0 ? 'byyou' : 'bycpu') : ''}">${symSvg(symOf(p, v))}<b>${v}</b></span>`; }
function sideView() {
  const r = G.sideRoll;
  if (!r || r.turn !== G.turn) return '';
  const o = G.players[r.owner];
  const dice = r.vals.map(v => `<span class="sd">${symSvg(symOf(o, v))}<b>${v}</b></span>`).join('');
  const dice2 = r.vals2 ? `<i>vs</i>` + r.vals2.map(v => `<span class="sd">${symSvg(symOf(G.players[r.owner2], v))}<b>${v}</b></span>`).join('') : '';
  return `<div class="side"><em>${esc(r.label)}</em><div class="sdr">${dice}${dice2}</div><b class="sn2">${esc(r.note || '')}</b></div>`;
}
function changesView() {
  const L = G.diceLog || [];
  if (!L.length) return '';
  const rows = L.slice(-6).map(x => {
    const o = G.players[x.owner], who = x.by === 0 ? 'You' : 'CPU';
    const whose = x.owner === 0 ? 'your' : "CPU's";
    return `<li class="${x.by === 0 ? 'byyou' : 'bycpu'}"><b>${who}</b>${x.card ? ' · ' + esc(x.card) : ''}: ${whose} ${x.purpose === 'defensive' ? 'defense' : 'attack'} die ${x.i + 1} ${miniDie(o, x.from)} → ${miniDie(o, x.to)}${x.how === 're-roll' ? ' (re-roll)' : ''}</li>`;
  }).join('');
  return `<div class="chlog"><em>Dice changes this attack</em><ol>${rows}</ol></div>`;
}
function dieView(p, v, i, d, keys) {
  const pl = G.planning;
  if (pl) v = pl.vals[i];
  const s = SYM[symOf(p, v)];
  const locked = d.locked[i], sel = dieSelectable(i), lockable = canLock();
  const act = sel ? 'die' : lockable ? 'lock' : '';
  const blank = !d.rolled && !G.rollAnim;
  const ch = !pl && d.changed && d.changed[i];
  const pm = pl && pl.marks[i];
  let badge = ch && !blank ? `<span class="was ${ch.by === 0 ? 'byyou' : 'bycpu'}">was ${miniSym(p, ch.was)}${ch.was}</span>` : '';
  if (pm && pm.was != null) badge = `<span class="was plan">was ${miniSym(p, pm.was)}${pm.was}</span>`;
  const key = keys && keys.includes(i);
  const cls = ['die', locked && !pl ? 'locked' : '', sel ? 'sel' : '', ch && !blank ? 'chg ' + (ch.by === 0 ? 'byyou' : 'bycpu') : '',
    pm ? 'planned' : '', pm && pm.pending ? 'pending' : '', ch && Date.now() - (ch.t || 0) < 1400 ? 'flash' : '', G.rollAnim ? 'spin' : ''].join(' ');
  const face = blank ? '<span class="q">?</span>' : pm && pm.reroll ? `<span class="n">${v}</span><span class="q">?</span><span class="sn">re-roll</span>` : `<span class="n">${v}</span>${symSvg(symOf(p, v))}<span class="sn">${s.n}</span>`;
  return `<button class="${cls}" ${act ? `data-act="${act}" data-i="${i}"` : 'tabindex="-1"'} style="--c:${s.c}">
    ${face}${locked && !pl ? '<span class="lk">kept</span>' : key ? '<span class="lk key">key</span>' : ''}${badge}</button>`;
}
function tableView() {
  const d = G.dice;
  let diceHtml = '<div class="dice empty">No dice rolled yet</div>', label = '', hint = '';
  if (d) {
    const owner = G.players[d.owner];
    const ann = announcedFor(d);
    const keys = ann && d.rolled ? keyDice(owner, shownVals(), ann) : null;
    diceHtml = `<div class="dice">${d.values.map((v, i) => dieView(owner, v, i, d, keys)).join('')}</div>`;
    const strip = [1, 2, 3, 4, 5, 6].map(v => `<span>${v}${symSvg(symOf(owner, v))}</span>`).join('');
    diceHtml += sideView();
    diceHtml += `<div class="fstrip"><em>${owner.isAI ? 'CPU' : 'Your'} faces</em>${strip}</div>`;
    label = `${owner.isAI ? 'CPU' : 'Your'} ${d.purpose === 'offensive' ? 'attack' : 'defense'} roll${d.purpose === 'offensive' && d.rolled ? ` · rolls left ${d.rollsLeft}` : ''}`;
    if (d.purpose === 'offensive' && d.rolled) {
      const opts = abilityOptions(owner, shownVals());
      hint = opts.length ? 'Matches: ' + opts.map(o => esc(o.abil.name)).join(', ') : 'No ability matches yet';
    }
    if (d.purpose === 'defensive' && d.rolled && !G.rollAnim) {
      hint = `<b>${esc(owner.board.defensive.name)} with these dice:</b> ${esc(previewDefense(owner, shownVals()).join(' · '))}`;
    }
    if (G.planning) hint += `<div class="chgnote">Preview only: nothing changes until you confirm.</div>`;

  }
  const last = G.log.slice(-3).map(l => `<div class="${l.cls}">${esc(l.msg)}</div>`).join('');
  return `<section class="felt">
    <div class="phase">Turn ${G.turn} · ${G.active === 0 ? 'Your turn' : "CPU's turn"} · ${esc(G.phase)}</div>
    <div class="dlabel">${label}</div>${diceHtml}<div class="hint">${hint}</div>${cpuPlayView()}${stackView()}${changesView()}
    <button class="last" data-act="log">${last}</button></section>`;
}
function cpuPlayView() {
  const cp = G.cpuPlay;
  if (!cp || cp.turn !== G.turn) return '';
  return `<div class="cpuplay t-${cp.card.type}"><div class="ct">CPU played · ${TYPE_LABEL[cp.card.type]}<span class="cost">${cp.card.cost} CP</span></div><div class="cpb"><b>${esc(cp.card.name)}</b> ${esc(cp.text)}</div></div>`;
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
    const ad = G.attackDice && G.dice && G.dice.purpose === 'defensive' ? `<div class="sr"><span>Attack dice</span><b class="mdrow">${G.attackDice.values.map((v, i) => miniDie(A, v, G.attackDice.changed[i])).join('')}</b></div>` : '';
    return `<div class="stack"><div class="sh">${A.isAI ? 'CPU' : 'Your'} ${esc(ctx.abil.name)} <span>→ ${D.isAI ? 'CPU' : 'you'}</span></div>${ad}
      ${rows.map(r => `<div class="sr"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}
      <div class="sr tot"><span>${D.isAI ? 'CPU takes' : 'You take'}</span><b>${q.toD + q.col}</b></div></div>`;
  }
  if (G.announced && G.dice && G.dice.purpose === 'offensive') {
    const A = G.players[G.dice.owner], ch = G.announced, vals = shownVals();
    const req = ch.tier != null ? ch.abil.tiers[ch.tier].req : ch.abil.req;
    const ok = reqMet(req, vals, A);
    const keys = ok ? keyDice(A, vals, ch) : [];
    const lines = ok ? previewEffects(effectsOf(ch, vals), A, other(A), symsOf(A, vals)) : [];
    const pa = !ok ? previewAttack(A, vals) : null;
    return `<div class="stack"><div class="sh">${A.isAI ? 'CPU is' : "You're"} going for ${esc(ch.abil.name)}</div>
      <div class="sr"><span>Needs</span><b>${esc(describeReq(req))}</b></div>
      ${ok ? `<div class="sr"><span>Key dice</span><b>${keys.length ? keys.map(i => i + 1).join(', ') : 'none: any one change keeps it'}</b></div>
      <div class="sl">${esc(lines.join(' · '))}</div>` : `<div class="sr tot"><span>${G.planning ? 'Your change breaks it' : 'Broken'}</span><b>${pa ? 'falls back to ' + esc(pa.choice.abil.name) : 'no attack'}</b></div>`}</div>`;
  }
  return '';
}
function outcomeIf(vals) {
  const d = G.dice, o = G.players[d.owner];
  if (d.purpose === 'defensive') return previewDefense(o, vals).slice(0, 3).join(', ');
  const ann = announcedFor(d);
  if (ann && o.isAI) {
    const req = ann.tier != null ? ann.abil.tiers[ann.tier].req : ann.abil.req;
    if (reqMet(req, vals, o)) { const dmg = previewEffects(effectsOf(ann, vals), o, other(o), symsOf(o, vals)).filter(l => /dmg/.test(l)).join(' + '); return `CPU keeps ${ann.abil.name}${dmg ? ' (' + dmg + ')' : ''}`; }
    const alt = previewAttack(o, vals);
    return `breaks ${ann.abil.name}` + (alt ? `; CPU could switch to ${alt.choice.abil.name}` : '; CPU has no attack');
  }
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
      const rel = relevantCards(me(), r.win);
      b = r.specials.map(s => btn(esc(s.label), 'special', `data-id="${s.id}"`, 'pri')).join('')
        + rel.map(c => btn(`Play ${esc(c.name)} · ${cardCost(me(), c)} CP`, 'play', `data-uid="${c.uid}"`, 'pri')).join('')
        + btn('Pass', 'pass');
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
    case 'discard': text = r.title + '. Tap a card, then Sell.'; break;
    case 'pdie': {
      text = `${r.card.name}: ${r.step.title}. Tap a highlighted die. Now: ${outcomeIf(shownVals())}`;
      b = btn('Back', 'pback') + btn('Cancel', 'pcancel');
      if (!r.canBack) b = btn('Cancel', 'pcancel');
      break;
    }
    case 'pvalue': case 'pdelta': {
      const vals = shownVals(), i = r.i, p = G.players[G.dice.owner];
      text = `${r.card.name}: set die ${i + 1} to… Now: ${outcomeIf(vals)}`;
      const opts = r.kind === 'pvalue' ? [1, 2, 3, 4, 5, 6].filter(v => v !== vals[i]) : r.opts.map(dl => vals[i] + dl);
      b = picks(opts.map(v => { const n = vals.slice(); n[i] = v; return { label: `${v} ${SYM[symOf(p, v)].g} → ${outcomeIf(n)}`, value: r.kind === 'pvalue' ? v : v - vals[i] }; }));
      b += btn('Back', 'pback') + btn('Cancel', 'pcancel');
      break;
    }
    case 'pconfirm': {
      const cost = cardCost(me(), r.card);
      text = `${r.card.name}. Before: ${outcomeIf(G.dice.values)}. After: ${r.reroll ? 'die ' + (r.reroll + 0) + ' is re-rolled at random' : outcomeIf(shownVals())}.`;
      b = btn(`Play it${cost ? ' (' + cost + ' CP)' : ''}`, 'pok', '', 'pri') + btn('Back', 'pback') + btn('Cancel', 'pcancel');
      break;
    }
    default: text = G.over ? 'Game over.' : (G.active === 1 ? 'CPU is playing…' : '…'); if (G.over) b = btn('Play again', 'again', '', 'pri');
  }
  return `<section class="prompt"><p>${esc(text)}</p><div class="btns">${b}</div></section>`;
}
function abilLabelShort(o) {
  const a = o.abil;
  if (o.tier != null) { const fx = describeEffects(a.tiers[o.tier].effects); return `${a.name}: ${fx}`; }
  return a.name;
}
function cardMini(c, i, n, sel) {
  const p = me(), cost = cardCost(p, c), play = canPlay(c);
  const sum = c.type === 'upgrade' ? `Level ${c.level} upgrade` : c.text;
  const mid = (n - 1) / 2, off = n > 1 ? i - mid : 0;
  const spread = n > 1 ? Math.min(5, 18 / (n - 1)) : 0;
  const t = n > 1 ? i / (n - 1) : 0.5;
  const lift = sel ? -30 : 0;
  const style = `left:calc((100% - var(--cw)) * ${t.toFixed(3)});z-index:${sel ? 50 : i + 1};transform:translateY(${(Math.abs(off) ** 2 * 1.6 + lift).toFixed(1)}px) rotate(${sel ? 0 : (off * spread).toFixed(1)}deg)`;
  return `<button class="card t-${c.type} ${play ? 'can' : ''} ${sel ? 'picked' : ''}" data-act="hcard" data-uid="${c.uid}" style="${style}">
    <span class="ct">${TYPE_LABEL[c.type]}<span class="cost">${cost} CP</span></span>
    <span class="cn">${esc(c.name)}</span><span class="cx">${esc(sum)}</span></button>`;
}
let handSel = null;
function selBar() {
  const c = me().hand.find(x => x.uid === handSel);
  if (!c) { handSel = null; return ''; }
  const p = me(), cost = cardCost(p, c);
  let why = '';
  if (!canPlay(c)) why = p.cp < cost ? `Needs ${cost} CP` : c.type === 'upgrade' && (p.levels[c.upgrades] || 1) >= c.level ? 'Already at this level' : 'Not playable right now';
  return `<div class="selbar t-${c.type}"><div class="sbt"><b>${esc(c.name)}</b><span>${TYPE_LABEL[c.type]} · ${cost} CP${why ? ' · ' + why : ''}</span></div>
    <div class="btns">${canPlay(c) ? btn('Play', 'play', `data-uid="${c.uid}"`, 'pri') : ''}${canSell() ? btn('Sell +1 CP', 'sell', `data-uid="${c.uid}"`) : ''}${btn('Details', 'card', `data-uid="${c.uid}"`)}</div></div>`;
}
function handView() {
  const h = me().hand, n = h.length;
  const fan = n ? `<div class="fan" style="width:min(100%, ${n * 92 + 40}px)">${h.map((c, i) => cardMini(c, i, n, c.uid === handSel)).join('')}</div>` : '<span class="none">No cards</span>';
  return `<section class="handwrap"><div class="handhead">Your hand (${n}) <em>Tap a card to pick it · hold to read it</em></div>${selBar()}<div class="fanwrap">${fan}</div></section>`;
}
/* press and hold a card to peek at it; slide across the fan to look through the hand */
const $peek = document.createElement('div'); $peek.id = 'peek'; document.body.appendChild($peek);
let holdTimer = null, peeking = false, suppressClick = false;
function showPeek(uid) {
  const c = G && me().hand.find(x => x.uid === uid); if (!c) return;
  const cost = cardCost(me(), c);
  $peek.innerHTML = `<div class="pk t-${c.type}"><div class="ct">${TYPE_LABEL[c.type]}${c.attackModifier ? ' · Attack modifier' : ''}<span class="cost">${cost} CP</span></div>
    <h2>${esc(c.name)}</h2>${cardText(c).map(l => `<p>${l.startsWith('<b>') ? l : esc(l)}</p>`).join('')}</div>`;
  $peek.className = 'show';
}
function hidePeek() { $peek.className = ''; peeking = false; }
document.addEventListener('pointerdown', ev => {
  const el = ev.target.closest('.fan .card'); if (!el) return;
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => { peeking = true; suppressClick = true; showPeek(el.dataset.uid); }, 330);
});
document.addEventListener('pointermove', ev => {
  if (!peeking) return;
  const el = document.elementFromPoint(ev.clientX, ev.clientY);
  const card = el && el.closest('.fan .card');
  if (card) showPeek(card.dataset.uid);
});
const endHold = () => { clearTimeout(holdTimer); if (peeking) hidePeek(); };
document.addEventListener('pointerup', endHold);
document.addEventListener('pointercancel', endHold);
document.addEventListener('contextmenu', ev => { if (ev.target.closest('.fan')) ev.preventDefault(); });
const STEPS = [
  { k: 'Upkeep', l: 'Upkeep' }, { k: 'Income', l: 'Income' }, { k: 'Main phase 1', l: 'Main 1' },
  { k: 'Offensive roll', l: 'Attack' }, { k: 'Defensive roll', l: 'Defense' }, { k: 'Main phase 2', l: 'Main 2' }, { k: 'Discard', l: 'Discard' }
];
function trackerView() {
  const ph = G.phase === 'Damage' ? 'Defensive roll' : G.phase;
  const cur = STEPS.findIndex(s => s.k === ph);
  const who = G.active === 0 ? 'Your turn' : 'CPU turn';
  const sub = G.phase === 'Damage' ? 'Damage' : '';
  return `<nav class="tracker ${G.active === 0 ? 'you' : 'cpu'}" aria-label="Turn phases"><div class="tw"><b>${who}</b><span>Turn ${G.turn}${sub ? ' · ' + sub : ''}</span></div>
    <ol>${STEPS.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}" ${i === cur ? 'aria-current="step"' : ''}>${s.l}</li>`).join('')}</ol></nav>`;
}
function render() {
  if (!G) { renderStart(); return; }
  $app.innerHTML = header() + trackerView() + playerPanel(G.players[1]) + tableView() + playerPanel(G.players[0]) + promptView() + handView();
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
    const ab = (a, tag) => `<div class="ab ${tag && /Level/.test(tag) ? 'upg' : ''}"><div class="abh"><b>${esc(a.name)}</b>${tag ? `<span class="tag">${tag}</span>` : ''}</div>${describeAbility(a).map(l => `<p>${esc(l)}</p>`).join('')}</div>`;
    const stats = Object.keys(p.hero.statusEffects).map(k => `<div class="ab"><div class="abh"><b>${esc(STATUS[k].name)}</b><span class="tag ${STATUS[k].polarity}">${STATUS[k].polarity}, limit ${limitOf(p, k)}</span></div><p>${esc(STATUS[k].text)}</p></div>`).join('');
    const faces = [1, 2, 3, 4, 5, 6].map(v => { const s = SYM[symOf(p, v)]; return `<span class="face">${v} ${symSvg(symOf(p, v))} ${s.n}</span>`; }).join('');
    const ups = Object.entries(p.levels).filter(([, l]) => l > 1).map(([id]) => abilityById(p, id)).filter(Boolean).map(a => a.name);
    inner = `<div class="sheet wide"><h2>${p.isAI ? 'CPU' : 'You'}: ${esc(p.hero.name)}</h2><div class="faces">${faces}</div>
      <p class="upsum">${ups.length ? '<b>Upgraded:</b> ' + esc(ups.join(', ')) : 'No upgrades played yet.'} CP ${p.cp} · ${p.hand.length} cards in hand.</p>
      ${b.offensive.map(a => ab(a, p.levels[a.id] > 1 ? 'Level ' + p.levels[a.id] : !(a.id in p.levels) ? 'Level 2 (added by upgrade)' : '')).join('')}
      ${ab(b.ultimate, 'Ultimate · unstoppable')}${ab(b.defensive, p.levels[b.defensive.id] > 1 ? 'Defense · Level ' + p.levels[b.defensive.id] : 'Defense')}${b.passive ? ab(b.passive, p.levels[b.passive.id] > 1 ? 'Passive · Level ' + p.levels[b.passive.id] : 'Passive') : ''}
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
    case 'speed': cycleSpeed(); break;
    case 'start': newGame(el.dataset.h, el.dataset.h === 'gunslinger' ? 'pyromancer' : 'gunslinger').catch(e => console.error(e)); break;
    case 'again': G = null; modalState = null; render(); break;
    case 'log': if (G) { modalState = { type: 'log' }; renderModal(); } break;
    case 'board': modalState = { type: 'board', p: +el.dataset.p }; renderModal(); break;
    case 'status': toast(STATUS[el.dataset.k].text.slice(0, 140)); break;
    case 'close': modalState = G && G.over ? { type: 'none' } : null; $modal.innerHTML = ''; break;
    case 'card': modalState = { type: 'card', uid: el.dataset.uid }; renderModal(); break;
    case 'hcard': if (suppressClick) { suppressClick = false; break; } handSel = handSel === el.dataset.uid ? null : el.dataset.uid; render(); break;
    case 'play': { const c = findCard(); if (c && canPlay(c)) { handSel = null; answer({ type: 'card', card: c }); } break; }
    case 'sell': { const c = findCard(); if (c && canSell()) { handSel = null; answer({ type: 'sell', card: c }); } break; }
    case 'end': if (r.kind === 'main') answer({ type: 'end' }); break;
    case 'roll': if (r.kind === 'roll') answer({ type: 'roll' }); break;
    case 'done': if (r.kind === 'roll') answer({ type: 'done' }); break;
    case 'pass': if (r.kind === 'window') answer({ type: 'pass' }); break;
    case 'special': if (r.kind === 'window') answer({ type: 'special', id: el.dataset.id }); break;
    case 'lock': if (canLock()) { const i = +el.dataset.i; G.dice.locked[i] = !G.dice.locked[i]; render(); } break;
    case 'die': if (dieSelectable(+el.dataset.i)) answer(+el.dataset.i); break;
    case 'noop': break;
    case 'skip': if (r.kind === 'die') answer(null); break;
    case 'pback': if (/^p/.test(r.kind)) answer('back'); break;
    case 'pcancel': if (/^p/.test(r.kind)) answer('cancel'); break;
    case 'pok': if (r.kind === 'pconfirm') answer('ok'); break;
    case 'pick': if (r._choices) { const c = r._choices[+el.dataset.i]; answer(r.kind === 'ability' ? c.value : c.value); } break;
  }
});
HOOKS.plan = async (p, c) => {
  const op = c.effects[0], steps = [];
  if (op.op === 'setDie') for (let k = 0; k < op.count; k++) { steps.push({ t: 'die', filter: op.dice, title: op.count > 1 ? `pick die ${k + 1} of ${op.count} to change` : 'pick a die to change' }); if (op.value == null) steps.push({ t: 'value' }); }
  if (op.op === 'nudgeDie') steps.push({ t: 'die', filter: 'any', title: 'pick a die to raise or lower by 1' }, { t: 'delta' });
  if (op.op === 'copyDie') steps.push({ t: 'die', filter: 'own', title: 'pick the die to change' }, { t: 'die', filter: 'own', title: 'pick the die to copy', src: true });
  if (op.op === 'forceReroll') steps.push({ t: 'die', filter: 'opp', title: "pick one of the CPU's dice to re-roll" });
  if (op.op === 'rerollDice') steps.push({ t: 'die', filter: 'own', title: 'pick the first die to re-roll' });
  const picks = [];
  const build = () => {
    const vals = G.dice.values.slice(), marks = {}; let k = 0, reroll = null, lastDie = null;
    for (const st of steps) {
      if (k >= picks.length) break;
      const v = picks[k++];
      if (st.t === 'die') {
        if (st.src) { const t = lastDie; marks[t] = { was: G.dice.values[t] }; vals[t] = vals[v]; }
        else if (op.op === 'forceReroll' || op.op === 'rerollDice') { marks[v] = { reroll: true }; reroll = v + 1; }
        else if (op.op === 'setDie' && op.value != null) { marks[v] = { was: G.dice.values[v] }; vals[v] = op.value; }
        else { marks[v] = { pending: true }; lastDie = v; }
        lastDie = st.src ? lastDie : v;
      } else if (st.t === 'value') { marks[lastDie] = { was: G.dice.values[lastDie] }; vals[lastDie] = v; }
      else if (st.t === 'delta') { marks[lastDie] = { was: G.dice.values[lastDie] }; vals[lastDie] += v; }
    }
    return { vals, marks, reroll, lastDie };
  };
  for (let guard = 0; guard < 40; guard++) {
    const pv = build();
    G.planning = { card: c, vals: pv.vals, marks: pv.marks };
    let r;
    if (picks.length === steps.length) r = await HOOKS.ask({ kind: 'pconfirm', card: c, reroll: pv.reroll });
    else {
      const st = steps[picks.length];
      if (st.t === 'die') {
        const exclude = [];
        if (op.op === 'setDie') for (let k = 0; k < picks.length; k += op.value == null ? 2 : 1) exclude.push(picks[k]);
        if (st.src) exclude.push(pv.lastDie);
        r = await HOOKS.ask({ kind: 'pdie', card: c, step: st, exclude, canBack: picks.length > 0 });
      } else if (st.t === 'value') r = await HOOKS.ask({ kind: 'pvalue', card: c, i: pv.lastDie });
      else {
        const v = G.dice.values[pv.lastDie], opts = []; if (v < 6) opts.push(1); if (v > 1) opts.push(-1);
        r = await HOOKS.ask({ kind: 'pdelta', card: c, i: pv.lastDie, opts });
      }
    }
    if (r === 'cancel') { G.planning = null; render(); return null; }
    if (r === 'back') { picks.pop(); continue; }
    if (r === 'ok') { G.planning = null; return picks.slice(); }
    picks.push(r);
  }
  G.planning = null; return null;
};
if (location.search.includes('selftest')) window.__dt = { HOOKS, getG: () => G };
render();
