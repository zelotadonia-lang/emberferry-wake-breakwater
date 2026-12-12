// Combat rules: hand, energy, Wake and Breakwater, enemy intents.
import { CARD_BY_ID, FOES, ELITES, BOSSES, RELIC_BY_ID } from './data.js';
import { pick, shuffle } from './state.js';

export const WAKE_CAP = 6;
export const relicFx = (run, key) =>
  run.relics.reduce((sum, id) => sum + (RELIC_BY_ID[id]?.fx[key] || 0), 0);
export const wakeCap = (run) => WAKE_CAP + relicFx(run, 'wakeCap');

function makeFoe(run, tpl, scale) {
  const hp = Math.round(tpl.hp * scale);
  return {
    ...tpl, hp, maxHp: hp, block: 0, str: 0, vuln: relicFx(run, 'foeVuln'),
    weak: 0, moveIdx: Math.floor(run.rng() * tpl.moves.length),
  };
}

export function startCombat(run, kind) {
  const actScale = 1 + run.act * 0.28;
  let foes;
  if (kind === 'boss') foes = [makeFoe(run, BOSSES[run.act], 1)];
  else if (kind === 'elite') foes = [makeFoe(run, pick(run.rng, ELITES), actScale)];
  else {
    const n = run.rng() < 0.45 ? 2 : 1;
    foes = Array.from({ length: n }, () => makeFoe(run, pick(run.rng, FOES), actScale * (n === 2 ? 0.82 : 1)));
  }
  const c = {
    kind, foes, turn: 0, energy: 3, wake: relicFx(run, 'wake'),
    drawPile: shuffle(run.rng, run.deck), hand: [], discard: [], exhausted: [],
    block: relicFx(run, 'block'), str: relicFx(run, 'str'), dex: relicFx(run, 'dex'),
    weak: 0, powers: {}, playedThisTurn: 0, energyNext: 0, log: [], floats: [],
    over: false, won: false,
  };
  run.combat = c;
  log(c, kind === 'boss' ? `${foes[0].name} blocks the crossing.` : 'The river objects to your crossing.');
  beginTurn(run);
  return c;
}

export const log = (c, text) => { c.log.unshift(text); c.log = c.log.slice(0, 6); };
export const intentOf = (foe) => foe.moves[foe.moveIdx % foe.moves.length];

export function intentText(foe) {
  const [kind, v, n] = intentOf(foe);
  const dmg = Math.max(0, Math.floor((v + foe.str) * (foe.weak > 0 ? 0.75 : 1)));
  switch (kind) {
    case 'atk': return `⚔ ${dmg}`;
    case 'multi': return `⚔ ${dmg}×${n}`;
    case 'block': return `🛡 ${v}`;
    case 'buff': return `▲ +${v} Str`;
    case 'still': return `≈ calms Wake ${v}`;
    case 'hex': return `☾ Weak ${v}`;
    case 'drain': return `⚔ ${dmg} drain`;
    default: return kind;
  }
}

function drawCards(run, n) {
  const c = run.combat;
  for (let i = 0; i < n; i++) {
    if (c.hand.length >= 10) return;
    if (!c.drawPile.length) {
      if (!c.discard.length) return;
      c.drawPile = shuffle(run.rng, c.discard);
      c.discard = [];
      log(c, 'Discard shuffled back into the deck.');
    }
    c.hand.push(c.drawPile.pop());
  }
}

function beginTurn(run) {
  const c = run.combat;
  c.turn++;
  c.block = c.turn === 1 ? c.block : 0;
  c.energy = 3 + c.energyNext + (c.powers.energyTurn || 0);
  c.energyNext = 0;
  c.playedThisTurn = 0;
  if (c.turn === 1) c.energy += relicFx(run, 'energyFirst');
  if (c.turn === 2 && relicFx(run, 'wakeTurn2')) addWake(run, relicFx(run, 'wakeTurn2'));
  if (c.powers.blockTurn) c.block += c.powers.blockTurn;
  if (c.powers.energyTurn) c.str += 1;
  drawCards(run, 5 + (c.powers.drawTurn || 0) + (c.turn === 1 ? relicFx(run, 'drawFirst') : 0));
}

export function addWake(run, n) {
  const c = run.combat;
  if (n <= 0) { c.wake = Math.max(0, c.wake + n); return; }
  c.wake += n;
  if (c.wake >= wakeCap(run)) breakwater(run);
}

function breakwater(run) {
  const c = run.combat;
  const amount = c.wake;
  c.wake = 0;
  run.breakwaters++;
  const dmg = amount + (c.powers.breakDmg || 0) + relicFx(run, 'breakDmg');
  log(c, `BREAKWATER! The wake breaks: ${dmg} damage to all foes, +${amount} Block.`);
  c.block += amount;
  for (const foe of [...c.foes]) hurtFoe(run, foe, dmg, true);
  drawCards(run, 1 + (c.powers.breakDraw || 0) + relicFx(run, 'breakDraw'));
  checkEnd(run);
}

function hurtFoe(run, foe, raw, ignoreStr = false) {
  const c = run.combat;
  let dmg = raw + (ignoreStr ? 0 : c.str + relicFx(run, 'atkBonus'));
  if (c.weak > 0 && !ignoreStr) dmg = Math.floor(dmg * 0.75);
  if (foe.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const through = Math.max(0, dmg - foe.block);
  foe.block = Math.max(0, foe.block - dmg);
  foe.hp -= through;
  c.floats.push({ target: foe.id + foe.maxHp, text: through > 0 ? `-${through}` : 'blocked', cls: through > 0 ? 'dmg' : 'blk' });
  if (foe.hp <= 0) {
    c.foes = c.foes.filter((f) => f !== foe);
    log(c, `${foe.name} goes under.`);
  }
  return through;
}

function hurtPlayer(run, raw) {
  const c = run.combat;
  const through = Math.max(0, raw - c.block);
  c.block = Math.max(0, c.block - raw);
  run.hp -= through;
  c.floats.push({ target: 'player', text: through > 0 ? `-${through}` : 'blocked', cls: through > 0 ? 'hurt' : 'blk' });
  if (through > 0 && relicFx(run, 'wakeOnHurt')) addWake(run, relicFx(run, 'wakeOnHurt'));
  if (run.hp <= 0) {
    const ticket = run.relics.indexOf('last-ticket');
    if (ticket >= 0) {
      run.relics.splice(ticket, 1);
      run.hp = 1;
      log(c, 'The Last Ticket burns. You stay afloat at 1 HP.');
    } else {
      run.hp = 0;
      c.over = true;
      c.won = false;
    }
  }
}

export function cardFx(card) {
  const def = CARD_BY_ID[card.id];
  return card.up ? { ...def.fx, ...def.up } : def.fx;
}
export const cardName = (card) => CARD_BY_ID[card.id].name + (card.up ? '+' : '');
export const needsTarget = (card) => {
  const fx = cardFx(card);
  return (fx.d || fx.vuln || fx.weak || fx.spend) && !fx.all && !fx.spendAll;
};

export function playCard(run, handIdx, targetIdx = 0) {
  const c = run.combat;
  const card = c.hand[handIdx];
  if (!card || c.over) return false;
  const def = CARD_BY_ID[card.id];
  const fx = cardFx(card);
  if (def.cost > c.energy) { log(c, 'Not enough Energy.'); return false; }
  c.energy -= def.cost;
  c.hand.splice(handIdx, 1);
  c.playedThisTurn++;
  run.cardsPlayed++;
  const target = c.foes[Math.min(targetIdx, c.foes.length - 1)];
  let dealt = 0;
  if (fx.spend && target) { const w = c.wake; c.wake = 0; dealt += hurtFoe(run, target, fx.spend * w, true); }
  if (fx.spendAll) { const w = c.wake; c.wake = 0; for (const f of [...c.foes]) hurtFoe(run, f, fx.spendAll * w, true); }
  if (fx.spendBlock) { c.block += fx.spendBlock * c.wake; c.wake = 0; }
  if (fx.fareDmg && target) dealt += hurtFoe(run, target, Math.min(25, Math.floor(run.gold / fx.fareDmg)), true);
  if (fx.d) {
    const hits = fx.hits || 1;
    for (let h = 0; h < hits; h++) {
      if (fx.all) for (const f of [...c.foes]) dealt += hurtFoe(run, f, fx.d);
      else if (target && c.foes.includes(target)) dealt += hurtFoe(run, target, fx.d);
    }
    if (fx.wakeEcho && c.wake >= 4 && target && c.foes.includes(target)) dealt += hurtFoe(run, target, fx.wakeEcho);
  }
  if (fx.leechBlock) c.block += dealt;
  if (fx.vuln) {
    if (fx.all) c.foes.forEach((f) => { f.vuln += fx.vuln; });
    else if (target && c.foes.includes(target)) target.vuln += fx.vuln;
  }
  if (fx.weak) {
    if (fx.all) c.foes.forEach((f) => { f.weak += fx.weak; });
    else if (target && c.foes.includes(target)) target.weak += fx.weak;
  }
  if (fx.b) c.block += fx.b + c.dex;
  if (fx.e) c.energy += fx.e;
  if (fx.eNext) c.energyNext += fx.eNext;
  if (fx.gold) run.gold += fx.gold;
  if (fx.heal) run.hp = Math.min(run.maxHp, run.hp + fx.heal);
  if (fx.draw) drawCards(run, fx.draw);
  if (fx.drawPerWake) drawCards(run, Math.floor(c.wake / fx.drawPerWake));
  if (fx.power) {
    if (fx.power === 'str') c.str += fx.v;
    else if (fx.power === 'dex') c.dex += fx.v;
    else c.powers[fx.power] = (c.powers[fx.power] || 0) + fx.v;
  }
  // Wake comes last: the card you just played can be the one that breaks.
  let wakeGain = 1 + (fx.w || 0) + (c.powers.wakePerCard || 0);
  if (c.playedThisTurn % 3 === 0) wakeGain += relicFx(run, 'thirdWake');
  addWake(run, wakeGain);
  if (fx.exhaust || def.type === 'power') c.exhausted.push(card);
  else c.discard.push(card);
  checkEnd(run);
  return true;
}

function checkEnd(run) {
  const c = run.combat;
  if (c && !c.over && c.foes.length === 0) { c.over = true; c.won = true; }
}

export function endTurn(run) {
  const c = run.combat;
  if (!c || c.over) return;
  c.discard.push(...c.hand);
  c.hand = [];
  for (const foe of [...c.foes]) {
    const [kind, v, n] = intentOf(foe);
    const dmg = Math.max(0, Math.floor((v + foe.str) * (foe.weak > 0 ? 0.75 : 1)));
    if (kind === 'atk') hurtPlayer(run, dmg);
    else if (kind === 'multi') for (let i = 0; i < n && !c.over; i++) hurtPlayer(run, dmg);
    else if (kind === 'drain') { hurtPlayer(run, dmg); foe.hp = Math.min(foe.maxHp, foe.hp + Math.floor(dmg / 2)); }
    else if (kind === 'block') foe.block += v;
    else if (kind === 'buff') foe.str += v;
    else if (kind === 'still') { c.wake = Math.max(0, c.wake - v); log(c, `${foe.name} calms the water. Wake -${v}.`); }
    else if (kind === 'hex') { c.weak += v; log(c, `${foe.name} hexes you: Weak ${v}.`); }
    foe.moveIdx++;
    if (foe.vuln > 0) foe.vuln--;
    if (foe.weak > 0) foe.weak--;
    if (c.over) return;
  }
  if (c.weak > 0) c.weak--;
  beginTurn(run);
}
