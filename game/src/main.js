// Emberferry controller: screens, room flow, rewards, input, screenshot states.
import { CARDS, EVENTS, RELICS, RELIC_BY_ID } from './data.js';
import { makeMap, newRun, nodeById, pick, shuffle } from './state.js';
import { endTurn, needsTarget, playCard, relicFx, startCombat } from './combat.js';
import {
  combatScreen, deckModal, endScreen, eventScreen, helpModal, hud,
  mapScreen, restScreen, rewardScreen, shopScreen, titleScreen,
} from './render.js';
import { sfx, soundOn, toggleSound } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
let run = newRun(seed);
const ui = { targeting: null, modal: null, sound: soundOn, upgrading: false, removing: false };
const root = document.getElementById('app');
const status = document.getElementById('status');

function render() {
  let body = '';
  if (run.screen === 'title') body = titleScreen(run);
  else if (run.screen === 'map') body = mapScreen(run);
  else if (run.screen === 'combat') body = combatScreen(run, ui);
  else if (run.screen === 'reward') body = rewardScreen(run);
  else if (run.screen === 'shop') body = shopScreen(run);
  else if (run.screen === 'rest') body = restScreen(run, ui);
  else if (run.screen === 'event') body = eventScreen(run);
  else if (run.screen === 'won') body = endScreen(run, true);
  else if (run.screen === 'lost') body = endScreen(run, false);
  root.innerHTML = (run.screen === 'title' ? '' : hud(run, ui)) + body +
    (ui.modal === 'deck' ? deckModal(run) : ui.modal === 'help' ? helpModal() : '');
  status.textContent = `Emberferry. ${run.screen}. HP ${run.hp} of ${run.maxHp}. Fares ${run.gold}.`;
  if (run.combat) run.combat.floats = [];
}

function gainRelic(id) {
  if (!id || run.relics.includes(id)) return null;
  run.relics.push(id);
  const fx = RELIC_BY_ID[id].fx;
  if (fx.maxHp) { run.maxHp += fx.maxHp; run.hp += fx.maxHp; }
  if (fx.healNow) run.hp = Math.min(run.maxHp, run.hp + fx.healNow);
  if (fx.goldNow) run.gold += fx.goldNow;
  return id;
}
const randomRelic = () => {
  const pool = RELICS.filter((r) => !run.relics.includes(r.id));
  return pool.length ? pick(run.rng, pool).id : null;
};
function randomCards(n, upgradedChance = 0.12) {
  const pool = CARDS.filter((c) => c.rarity !== 'starter');
  const weighted = pool.flatMap((c) => Array(c.rarity === 'rare' ? 1 : c.rarity === 'uncommon' ? 3 : 5).fill(c));
  const chosen = [];
  while (chosen.length < n) {
    const c = pick(run.rng, weighted);
    if (!chosen.some((k) => k.id === c.id)) chosen.push({ id: c.id, up: run.rng() < upgradedChance });
  }
  return chosen;
}

function enterNode(id) {
  const node = nodeById(run, id);
  run.at = id;
  node.done = true;
  run.visited.push(id);
  ui.upgrading = false;
  run.message = '';
  if (node.kind === 'fight' || node.kind === 'elite' || node.kind === 'boss') {
    startCombat(run, node.kind);
    run.screen = 'combat';
  } else if (node.kind === 'rest') run.screen = 'rest';
  else if (node.kind === 'shop') {
    run.shop = {
      cards: randomCards(4).map((card) => ({ card, price: 45 + Math.floor(run.rng() * 45), sold: false })),
      relic: randomRelic(), relicSold: false, removed: false,
    };
    run.screen = 'shop';
  } else if (node.kind === 'treasure') {
    const relic = gainRelic(randomRelic());
    run.gold += 25;
    run.reward = { title: '🧳 A passenger boards', sub: 'They pay 25 Fares and take a seat by the lantern. Choose a card they brought:', relic, cards: randomCards(3 + relicFx(run, 'rewardExtra')) };
    run.screen = 'reward';
  } else {
    run.event = pick(run.rng, EVENTS);
    run.screen = 'event';
  }
  render();
}

function afterCombat() {
  const c = run.combat;
  if (!c.won) { run.screen = 'lost'; sfx.hurt(); render(); return; }
  run.fightsWon++;
  const gold = (c.kind === 'boss' ? 80 : c.kind === 'elite' ? 55 : 22 + Math.floor(run.rng() * 14)) + relicFx(run, 'goldBonus');
  run.gold += gold;
  run.hp = Math.min(run.maxHp, run.hp + relicFx(run, 'healAfter'));
  const relic = c.kind === 'fight' ? null : gainRelic(randomRelic());
  sfx.win();
  if (c.kind === 'boss' && run.act === 2) { run.screen = 'won'; render(); return; }
  if (c.kind === 'boss') {
    run.act++;
    run.map = makeMap(run.rng, run.act);
    run.at = null;
    run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * 0.35));
    run.reward = { title: '🌅 Crossing complete', sub: `+${gold} Fares. The next stretch of river is darker. Choose a card:`, relic, cards: randomCards(3 + relicFx(run, 'rewardExtra'), 0.3), toMap: true };
  } else {
    run.reward = {
      title: c.kind === 'elite' ? '☠ Elite sunk' : '⚔ The way is clear',
      sub: `+${gold} Fares${relic ? '. A passenger boards.' : ''} Choose a card for your deck:`,
      relic, cards: randomCards(3 + relicFx(run, 'rewardExtra')),
    };
  }
  run.combat = null;
  run.screen = 'reward';
  render();
}

function applyEventFx(fx) {
  const notes = [];
  if (fx.gold) { run.gold = Math.max(0, run.gold + fx.gold); notes.push(`${fx.gold > 0 ? '+' : ''}${fx.gold} Fares`); }
  if (fx.heal) { run.hp = Math.min(run.maxHp, run.hp + fx.heal); notes.push(`healed ${fx.heal}`); }
  if (fx.hurt) { run.hp -= fx.hurt; notes.push(`lost ${fx.hurt} HP`); }
  if (fx.maxHp) { run.maxHp += fx.maxHp; if (fx.maxHp > 0) run.hp += fx.maxHp; notes.push(`${fx.maxHp > 0 ? '+' : ''}${fx.maxHp} max HP`); }
  if (fx.relic) { const id = gainRelic(randomRelic()); if (id) notes.push(`${RELIC_BY_ID[id].name} boards`); }
  if (fx.card) { const [card] = randomCards(1); run.deck.push(card); notes.push('a card joins your deck'); }
  if (fx.upgrade) {
    const pool = run.deck.filter((c) => !c.up);
    if (pool.length) { pick(run.rng, pool).up = true; notes.push('a card is upgraded'); }
  }
  if (fx.remove && run.deck.length > 5) {
    run.deck.splice(Math.floor(run.rng() * run.deck.length), 1);
    notes.push('a card slips into the river');
  }
  if (run.hp <= 0) { run.hp = 0; run.screen = 'lost'; }
  return notes.length ? `Done: ${notes.join(', ')}.` : 'The river says nothing.';
}

function tryPlay(i, target = null) {
  const c = run.combat;
  if (!c || c.over) return;
  const card = c.hand[i];
  if (!card) return;
  if (needsTarget(card) && c.foes.length > 1 && target === null) {
    ui.targeting = ui.targeting === i ? null : i;
    render();
    return;
  }
  const before = run.breakwaters;
  if (playCard(run, i, target ?? 0)) {
    ui.targeting = null;
    if (run.breakwaters > before) sfx.breakwater(); else sfx.card();
    render();
    if (c.over) setTimeout(afterCombat, 650);
  } else render();
}

const actions = {
  start: () => { run.screen = 'map'; sfx.card(); render(); },
  restart: () => { run = newRun(Math.floor(Math.random() * 1e9)); run.screen = 'map'; render(); },
  node: (el) => enterNode(el.dataset.id),
  card: (el) => tryPlay(Number(el.dataset.i)),
  foe: (el) => { if (ui.targeting !== null) tryPlay(ui.targeting, Number(el.dataset.i)); },
  end: () => {
    const hpBefore = run.hp;
    endTurn(run);
    ui.targeting = null;
    if (run.hp < hpBefore) sfx.hurt(); else sfx.block();
    render();
    if (run.combat?.over) setTimeout(afterCombat, 650);
  },
  'reward-card': (el) => {
    run.deck.push(run.reward.cards[Number(el.dataset.i)]);
    sfx.coin();
    run.screen = 'map';
    render();
  },
  'skip-reward': () => { run.screen = 'map'; render(); },
  'buy-card': (el) => {
    const item = run.shop.cards[Number(el.dataset.i)];
    if (run.gold >= item.price && !item.sold) {
      run.gold -= item.price; item.sold = true; run.deck.push(item.card); sfx.coin();
    }
    render();
  },
  'buy-relic': () => {
    if (run.gold >= 90) { run.gold -= 90; gainRelic(run.shop.relic); run.shop.relicSold = true; sfx.coin(); }
    render();
  },
  'buy-remove': () => {
    if (run.gold >= 60 && run.deck.length > 5) {
      run.gold -= 60;
      run.deck.splice(Math.floor(run.rng() * run.deck.length), 1);
      run.shop.removed = true;
    }
    render();
  },
  leave: () => { ui.upgrading = false; run.screen = 'map'; render(); },
  'rest-heal': () => {
    run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * 0.3) + relicFx(run, 'restHeal'));
    run.screen = 'map'; render();
  },
  'rest-upgrade': () => { ui.upgrading = true; render(); },
  upgrade: (el) => { run.deck[Number(el.dataset.i)].up = true; ui.upgrading = false; run.screen = 'map'; sfx.coin(); render(); },
  event: (el) => { run.message = applyEventFx(run.event.choices[Number(el.dataset.i)].fx); render(); },
  deck: () => { ui.modal = ui.modal === 'deck' ? null : 'deck'; render(); },
  help: () => { ui.modal = 'help'; render(); },
  'close-modal': () => { ui.modal = null; render(); },
  map: () => { if (run.screen !== 'combat') { run.screen = 'map'; render(); } },
  sound: () => { ui.sound = toggleSound(); render(); },
};

root.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) fn(el);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') { ui.modal = null; ui.targeting = null; render(); return; }
  if (ev.key.toLowerCase() === 'd') return actions.deck();
  if (ev.key.toLowerCase() === 'm') return actions.map();
  if (run.screen !== 'combat') return;
  if (ev.key.toLowerCase() === 'e' || ev.key === ' ') { ev.preventDefault(); actions.end(); }
  const n = Number(ev.key);
  if (n >= 1 && n <= 9) tryPlay(n - 1);
});

// Screenshot states: ?shot=combat|map|title|reward&seed=1 builds a real,
// mid-run position through the same rules, so captures show the true game.
function shotSetup(kind) {
  run.relics = [];
  gainRelic('moth-lantern');
  gainRelic('widow-vex');
  gainRelic('iron-shod-pole');
  run.deck.push(
    { id: 'breakwater-rite', up: false }, { id: 'crosscurrent', up: true },
    { id: 'storm-lantern', up: false }, { id: 'following-sea', up: false },
    { id: 'harpoon-line', up: false }, { id: 'ticket-stub', up: false },
  );
  run.gold = 137;
  run.hp = 58;
  if (kind === 'title') { run.screen = 'title'; return; }
  if (kind === 'map') {
    run.map[0][1].done = true; run.at = run.map[0][1].id; run.screen = 'map'; return;
  }
  if (kind === 'reward') {
    run.reward = {
      title: '☠ Elite sunk', sub: '+63 Fares. A passenger boards. Choose a card for your deck:',
      relic: 'iron-shod-pole',
      cards: [{ id: 'floodgate', up: false }, { id: 'captains-ledger', up: false }, { id: 'ghost-passenger', up: true }, { id: 'last-crossing', up: false }],
    };
    run.screen = 'reward';
    return;
  }
  do { startCombat(run, 'fight'); } while (run.combat.foes.length < 2);
  // Two foes and a charged Wake make the cover show the whole system.
  run.combat.wake = 4;
  run.combat.hand = [
    { id: 'lantern-swing', up: false }, { id: 'crosscurrent', up: true },
    { id: 'breakwater-rite', up: false }, { id: 'knotwork', up: false },
    { id: 'ticket-stub', up: false }, { id: 'oar', up: true },
  ];
  run.screen = 'combat';
}

const shot = params.get('shot');
if (shot) shotSetup(shot);
render();
