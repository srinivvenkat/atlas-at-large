// node sim.cjs [sharp|relaxed|careless] [games] [map] [start stop, start stop] : the computer hunts for every hiding stop, to see how long
// rounds last and whether some stops are too good. Give stop names to compare places for the seeker to start.
const { MAPS } = require('./src/maps.js'), E = require('./src/engine.js');
const [skill = 'sharp', games = 60, id, starts] = process.argv.slice(2);
const RULES = { ...E.RULES, ...E.rulesFor(process.env.EDGE), ...JSON.parse(process.env.RULES || '{}') };
let seed = 7; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
function link(a, b) { const A = mean(a), B = mean(b); let p = 0, q = 0, r = 0; a.forEach((x, i) => { p += (x - A) * (b[i] - B); q += (x - A) ** 2; r += (b[i] - B) ** 2; }); return (p / Math.sqrt(q * r)).toFixed(2); } // correlation
for (const map of MAPS.filter(m => !id || m.id === id)) {
  const base = E.buildWorld(map); if (base.legs[0].includes(Infinity)) throw Error(map.id + ' is not connected');
  for (const name of starts ? starts.split(',').map(s => s.trim()) : [map.start]) {
    const w = { ...base, start: base.st.find(s => s.name === name).id }, all = []; let away = 0, dry = 0, turns = 0;
    const stops = E.hidingSpots(w, RULES).map(h => {
      const t = Array.from({ length: +games }, () => {
        const r = E.newRound(w, RULES, h, rnd), how = E.SKILL[skill]; let mind = r.cand;
        const learn = () => { mind = E.remember(w, r, mind, how, rnd); if (r.cand.some(c => !mind.includes(c))) throw Error('the computer lost a possible stop'); };
        while (!r.over) {
          if (r.turn > 500) throw Error('a round that never ends');
          const q = E.chooseQuestion(w, { ...r, cand: mind }, rnd, how); turns++; if (!q && r.cand.length > 1) dry++; E.ask(w, r, q?.i, q?.q); E.hiderPlays(w, r, rnd, RULES); if (q) learn();
          if (!r.cand.includes(r.hider)) throw Error('clues ruled out the hider');
          if (!E.travel(w, r, RULES, 0, E.chooseMove(w, { ...r, cand: mind }, 0, rnd, how), rnd)) throw Error('illegal move'); if (!r.over) learn();
          if (r.step === 'slip') { const s = E.chooseSlip(w, r, rnd); if (s.to !== r.hider) away++; if (!E.slip(w, r, RULES, s.to, s.hidden)) throw Error('illegal getaway'); learn(); }
        }
        return r.over.turn + r.over.bonus;
      });
      all.push(...t); return { name: w.st[h].name, legs: w.legs[w.start][h], links: w.links[h].size, density: w.st[h].density, turns: mean(t) };
    }).sort((a, b) => b.turns - a.turns);
    all.sort((a, b) => a - b); const by = (k, v) => { const a = stops.filter(s => s[k] === v).map(s => s.turns); return a.length ? mean(a).toFixed(1) : '-'; };
    console.log(`${map.name} from ${name}: found on turn ${mean(all).toFixed(1)} on average, 95% by turn ${all[all.length * .95 | 0]}, latest ${all.at(-1)}, getaways ${(away / all.length).toFixed(1)}, no useful question on ${(100 * dry / turns).toFixed(0)}% of turns
  by legs from the start: ${[2, 3, 4, 5, 6, 7].map(v => `${v}: ${by('legs', v)}`).join('  ')}   by density: ${[1, 2, 3, 4, 5].map(v => `${v}: ${by('density', v)}`).join('  ')}
  lasting longer goes with: distance ${link(stops.map(s => s.legs), stops.map(s => s.turns))}, density ${link(stops.map(s => s.density), stops.map(s => s.turns))}, links ${link(stops.map(s => s.links), stops.map(s => s.turns))}
  hardest to find: ${stops.slice(0, 6).map(s => `${s.name} ${s.turns.toFixed(1)} (${s.legs} legs, ${s.links} links)`).join(', ')}`);
  }
}
