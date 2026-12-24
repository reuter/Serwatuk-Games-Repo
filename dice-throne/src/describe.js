/* ===== Text descriptions of abilities and cards ===== */
function symLabel(s) { return SYM[s] ? `${SYM[s].g} ${SYM[s].n}` : s; }
function fmtF(f) {
  if (typeof f === 'number') return String(f);
  return String(f).split('+').map(t => {
    t = t.trim();
    const m = t.match(/^(\d+)\*(\w+)$/);
    if (!m) return t;
    const name = STATUS[m[2]] ? STATUS[m[2]].name : (SYM[m[2]] ? SYM[m[2]].n : m[2]);
    return `${m[1]} per ${name}`;
  }).join(' + ');
}
function describeReq(req) {
  if (!req) return '';
  if (req.straight) return req.straight === 4 ? 'Small straight' : 'Large straight';
  if (req.symbols) return Object.entries(req.symbols).map(([s, n]) => `${n}× ${symLabel(s)}`).join(' + ');
  return '';
}
const stName = k => STATUS[k] ? STATUS[k].name : k;
function describeOp(op) {
  switch (op.op) {
    case 'damage': {
      const kind = op.type === 'collateral' ? ' collateral' : op.undefendable ? ' undefendable' : '';
      return `Deal ${fmtF(op.amount)}${kind} dmg${op.targets === 'allOpponents' ? ' to all opponents' : ''}`;
    }
    case 'addDamage': return `Add ${fmtF(op.amount)} dmg`;
    case 'gainStatus': return `Gain ${fmtF(op.count == null ? 1 : op.count)} ${stName(op.status)}${op.when === 'upkeep' ? ' during your Upkeep' : ''}`;
    case 'inflictStatus': return `Inflict ${stName(op.status)}${op.targets === 'upToTwoOpponents' ? ' (up to two opponents)' : ''}`;
    case 'opposedRoll': return `You and the opponent each roll 1 die. If yours is ${op.winOn === 'gte' ? 'equal or higher' : 'higher'}: ${describeEffects(op.onWin)}. Otherwise: ${describeEffects(op.onLose)}`;
    case 'choose': return `choose: ${op.options.map(describeEffects).join(' OR ')}`;
    case 'preventDamage': return op.amount === 'ceil(incoming/2)' ? 'prevent half the dmg (rounded up)' : `Prevent ${op.amount} dmg`;
    case 'rollTable': return `Roll 1 die. ` + Object.entries(op.table).map(([s, e]) => `${SYM[s].g}: ${describeEffects(e)}`).join('; ');
    case 'bonusRoll': return `Roll ${op.dice} dice${op.optionalReroll ? ' (you may re-roll 1)' : ''}: ${describeEffects(op.effects)}`;
    case 'spendStatusForDamage': return `Remove up to ${op.max} ${stName(op.status)} and deal ${op.damagePer} undefendable dmg per token removed`;
    case 'raiseStackLimit': return `Raise your ${stName(op.status)} limit by ${op.amount}`;
    case 'if': return `With ${describeReq(op.cond)}: ${describeEffects(op.then)}`;
    case 'reloadRerollAllowed': return `When you spend Reload you may re-roll that die once${op.bonusDamageIfRerolled ? `; if you do, add ${op.bonusDamageIfRerolled} dmg` : ''}`;
    case 'rollAddDamage': return `Roll ${op.dice} dice; add dmg per Bullet`;
  }
  return '';
}
function describeEffects(effs) { return (effs || []).map(describeOp).filter(Boolean).join('. '); }
function describeAbility(a) {
  const lines = [];
  if (a.tiers) {
    a.tiers.forEach(t => lines.push(`${describeReq(t.req)}: ${describeEffects(t.effects)}`));
    if (a.always) lines.push(describeEffects(a.always) + ' (any tier)');
    if (a.bonus) a.bonus.forEach(b => lines.push(`On 4 of a kind (same number): ${describeEffects(b.then)}`));
  } else {
    if (a.defenseDice) lines.push(`Defense: roll ${a.defenseDice} ${a.defenseDice === 1 ? 'die' : 'dice'}`);
    else if (a.req) lines.push(describeReq(a.req));
    lines.push(describeEffects(a.effects));
  }
  if (a.note) lines.push(a.note);
  return lines.filter(Boolean);
}
const TYPE_LABEL = { upgrade: 'Hero upgrade', mainAction: 'Main phase', rollAction: 'Roll phase', instantAction: 'Instant' };
function cardText(c) {
  if (c.type !== 'upgrade') return [c.text];
  const out = [`Upgrades ${c.replaces[0].name.replace(/ I+$/, '')} to level ${c.level}.`];
  c.replaces.forEach(r => { out.push(`<b>${r.name}</b>`); describeAbility(r).forEach(l => out.push(l)); });
  return out;
}
