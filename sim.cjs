// node sim.cjs [noise] [solo] : computer seekers play every hiding stop on every map.
const { MAPS } = require('./src/maps.js'), E = require('./src/engine.js');
let seed = 7; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const noise = +(process.argv[2] ?? E.SKILL.sharp), N = 40, LONG = 14; // play past the limit once, then read off every shorter limit
for (const map of MAPS) {
  const w = E.buildWorld(map);
  if (w.legs[0].includes(Infinity)) throw Error(map.id + ' is not connected');
  for (const seekers of [1, 2, 3]) {
    const rules = { ...E.RULES, bonus: process.argv[3] !== 'solo', seekers, turns: LONG }, spots = E.hidingSpots(w, rules), hist = Array(LONG + 2).fill(0), per = {}; let asks = 0, cards = 0;
    for (const h of spots) { per[h] = []; for (let k = 0; k < N; k++) {
      const r = E.newRound(w, rules, h, rnd);
      while (!r.over) { const q = E.chooseQuestion(w, r, rnd, noise); E.ask(w, r, q?.i, q?.q); E.hiderPlays(w, r, rnd); if (r.step !== 'move') throw Error('stuck at ' + r.step); if (!r.cand.includes(h)) throw Error('clues ruled out the hider'); for (let i = 0; i < seekers && !r.over; i++) if (!E.travel(w, r, rules, i, E.chooseMove(w, r, i, rnd, noise))) throw Error('illegal move'); }
      const t = r.over.found ? r.over.turn : LONG + 1; hist[t]++; per[h].push(t); cards += r.log.filter(l => l.type === 'card' || l.answer === 'Vetoed').length; asks += r.log.filter(l => l.type === 'ask').length; } }
    const tot = spots.length * N, surv = L => Math.round(100 * hist.slice(L + 1).reduce((a, b) => a + b, 0) / tot);
    const best = spots.map(h => [w.st[h].name, per[h].reduce((a, b) => a + b) / N]).sort((a, b) => b[1] - a[1]);
    console.log(map.id, seekers + ' seekers', spots.length + ' spots', 'max legs', Math.max(...w.legs[w.start]), 'asks', (asks / tot).toFixed(1), 'cards', (cards / tot).toFixed(1), 'recommended ' + E.turnsFor(map, seekers) + ': ' + surv(E.turnsFor(map, seekers)) + '% survive', 'by limit', [4, 5, 6, 7, 8, 9, 10, 11, 12].map(L => L + ':' + surv(L)).join(' '), '| best', best.slice(0, 4).map(b => b[0] + ' ' + b[1].toFixed(1)).join(', '), '| worst', best.slice(-2).map(b => b[0] + ' ' + b[1].toFixed(1)).join(', '));
  }
}
