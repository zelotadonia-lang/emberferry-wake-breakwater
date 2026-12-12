// Run state: seeded random, the branching river map, and a fresh run.
import { STARTER_DECK } from './data.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
export function shuffle(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// One crossing: 8 rows of rooms. Row 0 is always a fight, row 6 a rest,
// row 7 the boss. Edges run from each room to the nearest rooms ahead.
export function makeMap(rng, act) {
  const rows = [];
  const kinds = ['fight', 'fight', 'fight', 'event', 'shop', 'treasure', 'elite'];
  for (let r = 0; r < 8; r++) {
    const cols = r === 7 ? 1 : 3 + (rng() < 0.4 ? 1 : 0);
    const row = [];
    for (let c = 0; c < cols; c++) {
      let kind = 'fight';
      if (r === 7) kind = 'boss';
      else if (r === 6) kind = 'rest';
      else if (r > 0) kind = pick(rng, kinds.concat(r >= 3 ? ['elite', 'rest'] : []));
      row.push({ id: `${act}-${r}-${c}`, row: r, col: c, cols, kind, next: [], done: false });
    }
    rows.push(row);
  }
  for (let r = 0; r < 7; r++) {
    for (const node of rows[r]) {
      const ahead = rows[r + 1];
      const x = node.cols === 1 ? 0.5 : node.col / (node.cols - 1);
      const sorted = [...ahead].sort((a, b) =>
        Math.abs((a.cols === 1 ? 0.5 : a.col / (a.cols - 1)) - x) -
        Math.abs((b.cols === 1 ? 0.5 : b.col / (b.cols - 1)) - x));
      node.next = sorted.slice(0, ahead.length === 1 ? 1 : 1 + (rng() < 0.55 ? 1 : 0)).map((n) => n.id);
    }
    // every room ahead must be reachable from somewhere
    for (const node of rows[r + 1]) {
      if (!rows[r].some((n) => n.next.includes(node.id))) {
        pick(rng, rows[r]).next.push(node.id);
      }
    }
  }
  return rows;
}

export function newRun(seed) {
  const rng = makeRng(seed);
  return {
    seed, rng,
    act: 0, hp: 72, maxHp: 72, gold: 60,
    deck: STARTER_DECK.map((id) => ({ id, up: false })),
    relics: [], map: makeMap(rng, 0), at: null, visited: [],
    screen: 'title', combat: null, reward: null, shop: null,
    event: null, message: '', fightsWon: 0, cardsPlayed: 0, breakwaters: 0,
  };
}

export function reachable(run) {
  const flat = run.map.flat();
  if (!run.at) return run.map[0];
  const here = flat.find((n) => n.id === run.at);
  return flat.filter((n) => here.next.includes(n.id));
}
export const nodeById = (run, id) => run.map.flat().find((n) => n.id === id);
