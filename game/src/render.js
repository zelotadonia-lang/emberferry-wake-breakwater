// Rendering: every screen as HTML over a painted dusk river scene.
import { ACTS, CARD_BY_ID, CARDS, RELICS, RELIC_BY_ID, FOES, ELITES, BOSSES, EVENTS } from './data.js';
import { cardName, intentText, wakeCap } from './combat.js';
import { reachable } from './state.js';

export const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const ICONS = {
  oar: '🛶', tarp: '⛺', lantern: '🏮', rope: '🪢', ticket: '🎟', bucket: '🪣', pole: '🎋',
  sand: '🧱', wind: '🌬', boot: '🥾', knot: '🪢', hook: '🪝', blanket: '🧣', spark: '✨',
  manifest: '📜', coin: '🪙', shove: '✋', coat: '🧥', ember: '🔥', wave: '🌊', bell: '🔔',
  harpoon: '🔱', table: '🌗', keel: '⚓', arms: '💪', vest: '🦺', current: '🌀', panic: '😱',
  still: '🫧', smoke: '💨', tin: '🥫', eye: '👁', gate: '🚪', ferry: '⛴', ghost: '👻',
  anchor: '⚓', whistle: '📣', market: '🏮', alley: '🏘', pin: '📌', sail: '⛵', flare: '🎆', path: '🛤',
};
export const cardIcon = (def) => ICONS[def.art] || '🃏';

export function cardHtml(card, opts = {}) {
  const def = CARD_BY_ID[card.id];
  const cls = ['card', def.type, def.rarity, opts.cls || ''].join(' ');
  const attrs = opts.attrs || '';
  return `<button class="${cls}" ${attrs} ${opts.disabled ? 'disabled' : ''} aria-label="${esc(cardName(card))}, cost ${def.cost}. ${esc(def.text)}">
    <span class="cost">${def.cost}</span>
    <span class="card-name">${esc(cardName(card))}</span>
    <span class="card-art">${cardIcon(def)}</span>
    <span class="card-type">${def.type} · ${def.rarity}</span>
    <span class="card-text">${esc(def.text)}</span>
    ${opts.key ? `<span class="card-key">${opts.key}</span>` : ''}
  </button>`;
}

function scene(run) {
  const act = ACTS[run.act];
  return `<div class="scene" style="--sky1:${act.sky[0]};--sky2:${act.sky[1]};--sky3:${act.sky[2]};--water:${act.water}">
    <div class="sun"></div><div class="skyline"></div><div class="river"></div>
    <div class="lanterns">${'<i></i>'.repeat(14)}</div>
  </div>`;
}

export function hud(run, ui) {
  const c = run.combat;
  return `<header class="hud">
    <div class="brand">🏮 EMBERFERRY</div>
    <div class="hud-stats">
      <span title="Hull / HP">❤ ${run.hp}/${run.maxHp}</span>
      <span title="Fares">🪙 ${run.gold}</span>
      <span>${esc(ACTS[run.act].name.split('—')[0])}</span>
      <button data-act="deck" title="View deck (D)">🂠 Deck ${run.deck.length}</button>
      <button data-act="map" title="View map (M)">🗺 Map</button>
      <button data-act="sound" title="Toggle sound">${ui.sound ? '🔊' : '🔇'}</button>
      <button data-act="help" title="How to play">?</button>
    </div>
    ${c && run.screen === 'combat' ? `<div class="piles"><span>Draw ${c.drawPile.length}</span><span>Discard ${c.discard.length}</span><span>Exhaust ${c.exhausted.length}</span></div>` : ''}
    <div class="relics">${run.relics.map((id) => `<span class="relic" title="${esc(RELIC_BY_ID[id].name)}: ${esc(RELIC_BY_ID[id].text)}">🧳 ${esc(RELIC_BY_ID[id].name)}</span>`).join('') || '<span class="relic dim">No passengers yet</span>'}</div>
  </header>`;
}

export function titleScreen(run) {
  return `${scene(run)}<main class="title-screen">
    <p class="kicker">Siltmouth, the last dusk of the flood</p>
    <h1>EMBERFERRY</h1>
    <p class="tagline">Every card you play raises the <b>Wake</b>. At Wake ${wakeCap(run)} it breaks:
    <b>BREAKWATER</b> — damage to every foe, Block for you, a card drawn.
    Ferry your passengers across three crossings before the river collects.</p>
    <div class="title-stats">
      <span>${CARDS.length} cards · ${CARDS.length * 2} forms</span><span>${RELICS.length} passengers</span>
      <span>${FOES.length + ELITES.length} foes · ${BOSSES.length} bosses</span><span>${EVENTS.length} events</span>
      <span>3 crossings × 8 rows of rooms</span>
    </div>
    <button class="big-btn" data-act="start">⛴ Push off — start the crossing</button>
    <p class="controls">Mouse: click a card, then a foe. Keys: 1–9 play · E end turn · D deck · M map.
    Read enemy intents above their heads before you commit.</p>
  </main>`;
}

const NODE_ICON = { fight: '⚔', elite: '☠', boss: '👑', event: '?', shop: '🪙', rest: '🔥', treasure: '🧳' };
const NODE_LABEL = { fight: 'Fight', elite: 'Elite', boss: 'Boss', event: 'Event', shop: 'Market', rest: 'Rest', treasure: 'Passenger' };

export function mapScreen(run) {
  const open = new Set(reachable(run).map((n) => n.id));
  const W = 880, H = 438;
  const pos = (n) => [90 + (n.cols === 1 ? 0.5 : n.col / (n.cols - 1)) * (W - 180), H - 40 - n.row * ((H - 90) / 7)];
  let lines = '';
  for (const n of run.map.flat()) {
    const [x1, y1] = pos(n);
    for (const id of n.next) {
      const m = run.map.flat().find((k) => k.id === id);
      const [x2, y2] = pos(m);
      lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${n.done && m.done ? 'sailed' : ''}"/>`;
    }
  }
  const nodes = run.map.flat().map((n) => {
    const [x, y] = pos(n);
    const state = n.id === run.at ? 'here' : n.done ? 'done' : open.has(n.id) ? 'open' : 'locked';
    return `<button class="node ${n.kind} ${state}" style="left:${x}px;top:${y}px"
      ${state === 'open' ? `data-act="node" data-id="${n.id}"` : 'disabled'}
      title="${NODE_LABEL[n.kind]}">${NODE_ICON[n.kind]}<small>${NODE_LABEL[n.kind]}</small></button>`;
  }).join('');
  return `${scene(run)}<main class="panel-screen">
    <h2>${esc(ACTS[run.act].name)}</h2>
    <p class="sub">Choose the next room. Elites guard passengers. The boss waits at the far bank.</p>
    <div class="map" style="width:${W}px;height:${H}px"><svg viewBox="0 0 ${W} ${H}">${lines}</svg>${nodes}</div>
  </main>`;
}

function foeFigure(foe) {
  return `<svg class="foe-art" viewBox="0 0 120 110" aria-hidden="true">
    <ellipse cx="60" cy="102" rx="42" ry="7" fill="rgba(0,0,0,.35)"/>
    <path d="M60 8 C84 22 96 46 92 74 C89 94 76 104 60 104 C44 104 31 94 28 74 C24 46 36 22 60 8Z"
      fill="hsl(${foe.hue} 45% 32%)" stroke="hsl(${foe.hue} 70% 62%)" stroke-width="3"/>
    <path d="M34 44 Q60 30 86 44" fill="none" stroke="hsl(${foe.hue} 80% 70%)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="47" cy="58" r="5" fill="#ffe9a8"/><circle cx="73" cy="58" r="5" fill="#ffe9a8"/>
    <path d="M46 80 Q60 72 74 80" fill="none" stroke="#ffe9a8" stroke-width="3" stroke-linecap="round"/>
    <path d="M28 74 Q10 84 16 98 M92 74 Q110 84 104 98" fill="none" stroke="hsl(${foe.hue} 60% 50%)" stroke-width="6" stroke-linecap="round"/>
  </svg>`;
}

export function combatScreen(run, ui) {
  const c = run.combat;
  const cap = wakeCap(run);
  const foes = c.foes.map((foe, i) => `
    <button class="foe ${ui.targeting !== null ? 'targetable' : ''}" data-act="foe" data-i="${i}"
      aria-label="${esc(foe.name)}, ${foe.hp} HP, intends ${esc(intentText(foe))}">
      <span class="intent" title="Intent: what it does when you end your turn">${esc(intentText(foe))}</span>
      ${foeFigure(foe)}
      <span class="foe-name">${esc(foe.name)}</span>
      <span class="hpbar"><i style="width:${Math.max(0, (foe.hp / foe.maxHp) * 100)}%"></i><b>${foe.hp}/${foe.maxHp}${foe.block ? ` 🛡${foe.block}` : ''}</b></span>
      <span class="foe-status">${foe.vuln ? `Vulnerable ${foe.vuln} ` : ''}${foe.weak ? `Weak ${foe.weak} ` : ''}${foe.str ? `Str +${foe.str}` : ''}</span>
      <span class="foe-line">${esc(foe.line)}</span>
      ${c.floats.filter((f) => f.target === foe.id + foe.maxHp).map((f) => `<span class="float ${f.cls}">${f.text}</span>`).join('')}
    </button>`).join('');
  const hand = c.hand.map((card, i) => {
    const def = CARD_BY_ID[card.id];
    return cardHtml(card, {
      key: i + 1, disabled: def.cost > c.energy,
      cls: `${ui.targeting === i ? 'selected' : ''} ${def.cost > c.energy ? 'cant' : ''}`,
      attrs: `data-act="card" data-i="${i}" style="--tilt:${(i - (c.hand.length - 1) / 2) * 2.4}deg;--lift:${Math.abs(i - (c.hand.length - 1) / 2) * 4}px"`,
    });
  }).join('');
  return `${scene(run)}<main class="combat">
    <section class="battlefield">
      <div class="ferry-side">
        <div class="ferry">⛴<span class="ferry-lantern">🏮</span></div>
        <div class="player-plate">
          <b>The Ferryman</b>
          <span>❤ ${run.hp}/${run.maxHp} ${c.block ? `· 🛡 ${c.block}` : ''}${c.str ? ` · Str +${c.str}` : ''}${c.dex ? ` · Dex +${c.dex}` : ''}${c.weak ? ` · Weak ${c.weak}` : ''}</span>
          ${c.floats.filter((f) => f.target === 'player').map((f) => `<span class="float ${f.cls}">${f.text}</span>`).join('')}
        </div>
        <div class="wake" title="Wake: cards raise it. At ${cap} it breaks into Breakwater.">
          <span class="wake-label">≈ WAKE ${c.wake}/${cap}</span>
          <span class="wake-track">${Array.from({ length: cap }, (_, i) => `<i class="${i < c.wake ? 'on' : ''}"></i>`).join('')}</span>
          <small>at ${cap}: BREAKWATER</small>
        </div>
      </div>
      <div class="foes">${foes}</div>
      <aside class="log">${c.log.map((l) => `<p>${esc(l)}</p>`).join('')}</aside>
    </section>
    <section class="hand-row">
      <div class="energy" title="Energy"><b>${c.energy}</b><small>ENERGY</small></div>
      <div class="hand">${hand || '<p class="empty-hand">Hand empty — end the turn.</p>'}</div>
      <button class="end-turn" data-act="end" ${c.over ? 'disabled' : ''}>End Turn ⏵<small>foes act on their intents</small></button>
    </section>
    ${ui.targeting !== null ? '<p class="target-hint">Choose a foe for that card — or click the card again to put it back.</p>' : ''}
  </main>`;
}

export function rewardScreen(run) {
  const r = run.reward;
  return `${scene(run)}<main class="panel-screen">
    <h2>${esc(r.title)}</h2>
    <p class="sub">${esc(r.sub)}</p>
    ${r.relic ? `<div class="relic-card">🧳 <b>${esc(RELIC_BY_ID[r.relic].name)}</b> — ${esc(RELIC_BY_ID[r.relic].text)}</div>` : ''}
    <div class="choice-row">${r.cards.map((card, i) => cardHtml(card, { attrs: `data-act="reward-card" data-i="${i}"` })).join('')}</div>
    <button class="big-btn ghost" data-act="skip-reward">Take no card — row on</button>
  </main>`;
}

export function shopScreen(run) {
  const s = run.shop;
  return `${scene(run)}<main class="panel-screen">
    <h2>🏮 The Dusk Market</h2>
    <p class="sub">You carry 🪙 ${run.gold} Fares. The trader rows alongside, unbothered by the flood.</p>
    <div class="choice-row">${s.cards.map((item, i) => item.sold
      ? '<div class="sold">sold</div>'
      : `<div class="shop-item">${cardHtml(item.card, { attrs: `data-act="buy-card" data-i="${i}"`, disabled: run.gold < item.price })}<span class="price">🪙 ${item.price}</span></div>`).join('')}
    </div>
    <div class="shop-services">
      ${s.relic && !s.relicSold ? `<button class="big-btn" data-act="buy-relic" ${run.gold < 90 ? 'disabled' : ''}>🧳 ${esc(RELIC_BY_ID[s.relic].name)} — ${esc(RELIC_BY_ID[s.relic].text)} · 🪙 90</button>` : ''}
      ${!s.removed ? `<button class="big-btn ghost" data-act="buy-remove" ${run.gold < 60 ? 'disabled' : ''}>✂ Remove a card from your deck · 🪙 60</button>` : ''}
      <button class="big-btn ghost" data-act="leave">Row on ⏵</button>
    </div>
  </main>`;
}

export function restScreen(run, ui) {
  if (ui.upgrading) {
    return `${scene(run)}<main class="panel-screen"><h2>🔥 Mend by lantern-light</h2>
      <p class="sub">Choose a card to upgrade for the rest of the run.</p>
      <div class="deck-grid">${run.deck.map((card, i) => card.up
        ? cardHtml(card, { disabled: true })
        : cardHtml(card, { attrs: `data-act="upgrade" data-i="${i}"` })).join('')}</div>
      <button class="big-btn ghost" data-act="leave">Not now</button></main>`;
  }
  const heal = Math.round(run.maxHp * 0.3);
  return `${scene(run)}<main class="panel-screen">
    <h2>🔥 A quiet mooring</h2>
    <p class="sub">The passengers sleep. The river, for once, waits.</p>
    <div class="choice-row">
      <button class="choice-card" data-act="rest-heal"><span>🍲</span><b>Rest</b><small>Heal ${heal} HP</small></button>
      <button class="choice-card" data-act="rest-upgrade"><span>🏮</span><b>Mend</b><small>Upgrade a card</small></button>
    </div>
  </main>`;
}

export function eventScreen(run) {
  const ev = run.event;
  return `${scene(run)}<main class="panel-screen">
    <h2>${esc(ev.title)}</h2>
    <p class="sub event-body">${esc(ev.body)}</p>
    ${run.message ? `<p class="event-result">${esc(run.message)}</p>
      <button class="big-btn" data-act="leave">Row on ⏵</button>`
    : `<div class="choice-row">${ev.choices.map((ch, i) =>
        `<button class="choice-card wide" data-act="event" data-i="${i}"><b>${esc(ch.label)}</b></button>`).join('')}</div>`}
  </main>`;
}

export function endScreen(run, won) {
  return `${scene(run)}<main class="title-screen">
    <p class="kicker">${won ? 'The far bank, before full dark' : 'The river keeps what it catches'}</p>
    <h1 class="end-title">${won ? 'CROSSED' : 'UNDER'}</h1>
    <p class="tagline">${won
      ? 'Every passenger steps ashore dry-shod. The lantern goes out on its own, politely.'
      : 'The ferry settles into the silt. Somewhere, a bell rings under the water.'}</p>
    <div class="title-stats">
      <span>${run.fightsWon} fights won</span><span>${run.cardsPlayed} cards played</span>
      <span>${run.breakwaters} Breakwaters</span><span>${run.relics.length} passengers</span>
      <span>deck of ${run.deck.length}</span>
    </div>
    <button class="big-btn" data-act="restart">⛴ Another crossing</button>
  </main>`;
}

export function deckModal(run) {
  return `<div class="modal" data-act="close-modal"><div class="modal-box">
    <h2>Your deck — ${run.deck.length} cards</h2>
    <div class="deck-grid">${run.deck.map((card) => cardHtml(card, {})).join('')}</div>
    <button class="big-btn ghost" data-act="close-modal">Close (D)</button>
  </div></div>`;
}

export function helpModal() {
  return `<div class="modal" data-act="close-modal"><div class="modal-box help">
    <h2>How the crossing works</h2>
    <p><b>Wake:</b> every card you play raises Wake (most cards say by how much; playing a card always counts toward the swell via its own text). At Wake 6, <b>Breakwater</b> fires at once: damage to all foes equal to the Wake, Block for you, draw a card.</p>
    <p><b>Intents:</b> the badge above each foe is exactly what it does when you end your turn. Block before the big number lands.</p>
    <p><b>Vulnerable</b> foes take half again as much damage. <b>Weak</b> cuts attack damage by a quarter. Block vanishes at the start of your turn.</p>
    <p><b>Rooms:</b> pick your route on the map. Elites and bosses carry passengers (relics). Rest to heal or upgrade a card. Three crossings, then the Last Ferryman.</p>
    <button class="big-btn ghost" data-act="close-modal">Close</button>
  </div></div>`;
}
