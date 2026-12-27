// Rules only: no drawing, no page. Runs in the browser and in Node.
// Each turn: the team may ask one question, the hider answers and may play one card,
// then every seeker travels one leg (or stays).
const RULES = { seekers: 2, tickets: { line: 5, fast: 2 }, minLegs: 2, bonus: true };

// Turn limits set from simulated games (node sim.cjs); players can change them.
const turnsFor = (map, seekers) => map.turns + (seekers === 1 ? 2 : seekers === 3 ? -1 : 0);
// How sloppy the computer seekers are: random noise added to every choice they weigh.
const SKILL = { sharp: 0.05, relaxed: 2.4 };
// The hider's deck. n: copies. ban: question group silenced for the next `turns` turns.
const CARDS = {
  veto: { name: 'Veto', kind: 'Power', n: 3, text: 'Refuse the question just asked. It still counts as used, and you draw nothing for it.' },
  bonus: { name: 'Bonus turn', kind: 'Power', n: 3, match: true, text: 'Keep this. If you are found while holding it, you count as found one turn later.' },
  radar: { name: 'Jammed radar', kind: 'Curse', n: 2, ban: 'Radar', turns: 2, text: 'No radar questions for the next two turns.' },
  fog: { name: 'Thick fog', kind: 'Curse', n: 2, ban: 'Surroundings', turns: 2, text: 'No terrain, density or water questions for the next two turns.' },
  compass: { name: 'Broken compass', kind: 'Curse', n: 2, ban: 'Direction', turns: 2, text: 'No thermometer or compass questions for the next two turns.' },
  silence: { name: 'Radio silence', kind: 'Curse', n: 1, ban: 'all', turns: 1, text: 'No questions at all next turn.' },
  strike: { name: 'Rail strike', kind: 'Curse', n: 2, move: true, text: 'This turn, seekers can only make local hops.' },
  missed: { name: 'Missed connection', kind: 'Curse', n: 2, move: true, target: true, text: 'Pick one seeker. They cannot move this turn.' }
};
const MODES = ['local', 'line', 'fast']; // cheapest first

function buildWorld(map) {
  const st = map.stations.map(([name, x, y, terrain, density], id) => ({ id, name, x, y, terrain, density, lines: [] }));
  const dist = (a, b) => Math.hypot(st[a].x - st[b].x, st[a].y - st[b].y) / map.perKm; // km
  const links = st.map(() => new Map()); // neighbour id -> Set of modes
  const join = (a, b, mode) => { for (const [p, q] of [[a, b], [b, a]]) { if (!links[p].has(q)) links[p].set(q, new Set()); links[p].get(q).add(mode); } };
  map.lines.forEach((l, i) => l.links.forEach(([a, b]) => { join(a, b, l.mode); for (const x of [a, b]) if (!st[x].lines.includes(i)) st[x].lines.push(i); }));
  map.local.forEach(([a, b]) => join(a, b, 'local'));
  const legs = st.map((_, s) => {
    const d = Array(st.length).fill(Infinity); d[s] = 0;
    for (let q = [s]; q.length;) { const u = q.shift(); for (const v of links[u].keys()) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); } }
    return d;
  });
  const wet = st.filter(s => s.terrain === map.waterKey).map(s => s.id);
  const toWater = st.map(s => Math.min(...wet.map(c => dist(s.id, c))));
  return { map, st, dist, links, legs, toWater, questions: questionsFor(map), start: st.find(s => s.name === map.start).id };
}

const yn = b => b ? 'Yes' : 'No';
// answer(world, hider, seeker) is used both for the true answer and to rule stops out.
const radar = km => ({
  id: 'radar' + km, group: 'Radar', name: km + ' km', uses: 1, pay: 2, km,
  text: () => `Is the hider within ${km} km of me?`,
  answer: (w, h, p) => yn(w.dist(h, p.at) <= km)
});
// pay 1: the hider draws a card for answering. pay 2: they draw two and keep one.
const questionsFor = map => [
  ...map.radar.map(radar),
  { id: 'terrain', group: 'Surroundings', name: 'Terrain', uses: 2, pay: 1, text: (w, p) => `Is the hider on the same terrain as me (${map.terrain[w.st[p.at].terrain]})?`,
    answer: (w, h, p) => yn(w.st[h].terrain === w.st[p.at].terrain) },
  { id: 'density', group: 'Surroundings', name: 'Density', uses: 2, pay: 2, text: (w, p) => `Is the hider somewhere busier or quieter than here (density ${w.st[p.at].density})?`,
    answer: (w, h, p) => { const d = w.st[h].density - w.st[p.at].density; return d > 0 ? 'Busier' : d < 0 ? 'Quieter' : 'The same'; } },
  { id: 'water', group: 'Surroundings', name: 'Water', uses: 1, pay: 1, text: () => `Is the hider nearer to ${map.waterWord} than I am?`,
    ok: (w, p) => w.toWater[p.at] > 0, why: 'You are already at the water',
    answer: (w, h, p) => yn(w.toWater[h] < w.toWater[p.at]) },
  { id: 'thermo', group: 'Direction', name: 'Thermometer', uses: 2, pay: 1, text: () => 'Did my last leg bring me closer to the hider?',
    ok: (w, p) => p.prev != null, why: 'Travel first',
    answer: (w, h, p) => w.dist(h, p.at) < w.dist(h, p.prev) ? 'Warmer' : 'Colder' },
  { id: 'ns', group: 'Direction', name: 'North or south', uses: 1, pay: 2, text: () => 'Is the hider north or south of me?',
    answer: (w, h, p) => w.st[h].y < w.st[p.at].y ? 'North' : 'South' },
  { id: 'ew', group: 'Direction', name: 'East or west', uses: 1, pay: 2, text: () => 'Is the hider east or west of me?',
    answer: (w, h, p) => w.st[h].x < w.st[p.at].x ? 'West' : 'East' },
  { id: 'line', group: 'Transit', name: 'Same line', uses: 1, pay: 1, text: () => 'Is the hider on a line that also stops here?',
    ok: (w, p) => w.st[p.at].lines.length > 0, why: 'No line stops here',
    answer: (w, h, p) => yn(w.st[h].lines.some(l => w.st[p.at].lines.includes(l))) }
];

const hidingSpots = (w, rules) => w.st.filter(s => w.legs[w.start][s.id] >= rules.minLegs).map(s => s.id);

function shuffled(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// step runs ask -> reply (hider may veto) -> keep (choose a drawn card) -> card (hider may play one) -> move
function newRound(w, rules, hider, rnd = Math.random) {
  if (!hidingSpots(w, rules).includes(hider)) throw Error('Too close to the start');
  return {
    hider, turn: 1, step: 'ask', pending: null, over: null,
    deck: shuffled(Object.entries(CARDS).filter(([, c]) => !c.match || rules.bonus).flatMap(([id, c]) => Array(c.n).fill(id)), rnd), hand: [], offer: [], bans: {}, strike: 0,
    log: [], used: {}, cand: hidingSpots(w, rules),
    pieces: Array.from({ length: rules.seekers }, () => ({ at: w.start, prev: null, tickets: { ...rules.tickets }, moved: false, stuck: 0 }))
  };
}
// Every stop one leg away, by the cheapest way that is still paid for.
function moves(w, r, p) {
  const out = new Map(); if (p.stuck === r.turn) return out;
  for (const [to, modes] of w.links[p.at]) {
    const mode = MODES.find(m => modes.has(m) && (m === 'local' || (p.tickets[m] > 0 && r.strike !== r.turn)));
    if (mode) out.set(to, mode);
  }
  return out;
}
const question = (w, id) => w.questions.find(q => q.id === id);
const usesLeft = (r, q) => q.uses - (r.used[q.id] || 0);
const cursed = (r, q) => Math.max(r.bans[q.group] || 0, r.bans.all || 0) >= r.turn;
const canAsk = (w, r, p, q) => !r.over && r.step === 'ask' && usesLeft(r, q) > 0 && !cursed(r, q) && (!q.ok || q.ok(w, p));

// q null means the team asks nothing, so the hider earns nothing.
function ask(w, r, i, q) {
  if (r.over || r.step !== 'ask') return false;
  if (!q) { r.step = r.hand.some(c => playable(r, c)) ? 'card' : 'move'; return true; }
  if (!canAsk(w, r, r.pieces[i], q)) return false;
  r.used[q.id] = (r.used[q.id] || 0) + 1; r.pending = { i, q: q.id }; r.step = 'reply';
  return true;
}
// Answers the waiting question, or refuses it with a Veto. Returns the answer.
function reply(w, r, veto) {
  if (r.step !== 'reply' || (veto && !r.hand.includes('veto'))) return null;
  const { i } = r.pending, q = question(w, r.pending.q), p = r.pieces[i], a = veto ? 'Vetoed' : q.answer(w, r.hider, p);
  r.pending = null;
  const entry = { turn: r.turn, seeker: i, type: 'ask', q: q.id, name: q.group === 'Radar' ? 'Radar ' + q.name : q.name, at: p.at, text: q.text(w, p), answer: a, drew: 0 };
  r.log.push(entry);
  if (veto) { r.hand.splice(r.hand.indexOf('veto'), 1); r.step = 'move'; return a; } // a veto is this turn's card
  r.cand = r.cand.filter(c => q.answer(w, c, p) === a);
  r.offer = r.deck.splice(0, q.pay); entry.drew = r.offer.length;
  if (r.offer.length > 1) r.step = 'keep'; else { r.hand.push(...r.offer.splice(0)); r.step = r.hand.some(c => playable(r, c)) ? 'card' : 'move'; }
  return a;
}
function keep(r, k) {
  if (r.step !== 'keep' || !r.offer[k]) return false;
  r.hand.push(r.offer[k]); r.offer = []; r.step = r.hand.some(c => playable(r, c)) ? 'card' : 'move';
  return true;
}
const playable = (r, id) => CARDS[id].kind === 'Curse';
// id null means hold everything back this turn. target is a seeker, for Missed connection.
function playCard(r, id, target) {
  if (r.step !== 'card') return false;
  if (id) {
    const c = CARDS[id], k = r.hand.indexOf(id);
    if (k < 0 || !playable(r, id) || (c.target && !r.pieces[target])) return false;
    r.hand.splice(k, 1);
    if (c.ban) r.bans[c.ban] = Math.max(r.bans[c.ban] || 0, r.turn + c.turns);
    if (id === 'strike') r.strike = r.turn;
    if (id === 'missed') r.pieces[target].stuck = r.turn;
    r.log.push({ turn: r.turn, type: 'card', card: id, target: c.target ? target : null });
  }
  r.step = 'move';
  return true;
}
// to === the seeker's own stop means stay put.
function travel(w, r, rules, i, to) {
  const p = r.pieces[i], stay = to === p.at, mode = stay ? 'stay' : moves(w, r, p).get(to);
  if (r.over || r.step !== 'move' || p.moved || !mode) return false;
  if (mode === 'line' || mode === 'fast') p.tickets[mode]--;
  r.log.push({ turn: r.turn, seeker: i, type: 'move', from: p.at, to, mode });
  if (!stay) { p.prev = p.at; p.at = to; }
  p.moved = true;
  if (to === r.hider) { r.over = { found: true, turn: r.turn, bonus: r.hand.filter(c => c === 'bonus').length, left: r.cand.length }; return true; }
  r.cand = r.cand.filter(c => c !== to);
  if (r.pieces.every(x => x.moved)) {
    if (r.turn === rules.turns) r.over = { found: false, turn: rules.turns, bonus: 0, left: r.cand.length };
    else { r.turn++; r.step = 'ask'; r.pieces.forEach(x => { x.moved = false; }); }
  }
  return true;
}

// Computer seekers weigh "how far are we from the possible stops" against "how many are left".
// They only see the clues a person would.
const spread = (w, cand, spots, weight) => {
  if (!cand.length) return 0;
  let d = 0; for (const c of cand) d += Math.min(...spots.map(s => w.legs[s][c]));
  return d / cand.length + weight * Math.log2(cand.length);
};
function chooseQuestion(w, r, rnd = Math.random, noise = SKILL.sharp, weight = 1) {
  let best = null; const spots = r.pieces.map(p => p.at), n = r.cand.length;
  r.pieces.forEach((p, i) => { for (const q of w.questions) if (canAsk(w, r, p, q)) {
    const groups = {};
    for (const c of r.cand) (groups[q.answer(w, c, p)] ||= []).push(c);
    const g = Object.values(groups); if (g.length < 2) continue;
    const v = g.reduce((s, x) => s + x.length / n * spread(w, x, spots, weight), 0) + 0.12 * q.pay + rnd() * noise;
    if (!best || v < best.v) best = { v, i, q };
  } });
  return best;
}
function chooseMove(w, r, i, rnd = Math.random, noise = SKILL.sharp, weight = 1) {
  const p = r.pieces[i], n = r.cand.length, others = r.pieces.filter((_, k) => k !== i).map(x => x.at);
  let best = null;
  for (const [to, mode] of [[p.at, 'stay'], ...moves(w, r, p)]) {
    const left = r.cand.filter(c => c !== to);
    const own = left.reduce((s, c) => s + w.legs[to][c], 0) / (left.length || 1);
    const v = left.length / n * (spread(w, left, [...others, to], weight) + 0.2 * own) + (mode === 'fast' ? 0.1 : mode === 'line' ? 0.04 : 0) + rnd() * noise * 0.6;
    if (!best || v < best.v) best = { v, to };
  }
  return best.to;
}
// Computer hider: any legal stop, leaning towards ones further from the start.
function chooseHide(w, rules, rnd = Math.random) {
  const s = hidingSpots(w, rules), wt = s.map(x => w.legs[w.start][x] - 1);
  let t = rnd() * wt.reduce((a, b) => a + b, 0);
  return s.find((_, k) => (t -= wt[k]) < 0) ?? s[s.length - 1];
}
// Computer hider: plays the card turn. It knows what the seekers have been told, so it can judge what hurts them.
function hiderPlays(w, r, rnd = Math.random) {
  if (r.step === 'reply') {
    const { i } = r.pending, q = question(w, r.pending.q), p = r.pieces[i], a = q.answer(w, r.hider, p), left = r.cand.filter(c => q.answer(w, c, p) === a).length;
    reply(w, r, r.hand.includes('veto') && r.cand.length > 1 && (left / r.cand.length < 0.4 || left <= 2));
  }
  const near = r.pieces.map(p => w.legs[p.at][r.hider]), few = r.cand.length <= 8;
  const worth = { veto: 5, silence: 4.5, missed: 3.6, strike: 3.4, radar: 3, compass: 3, fog: 3, bonus: 4 };
  if (r.step === 'keep') { const v = c => worth[c] - 1.5 * r.hand.filter(x => x === c).length + rnd() * 0.5; keep(r, v(r.offer[0]) >= v(r.offer[1]) ? 0 : 1); }
  if (r.step === 'card') {
    const reach = i => moves(w, r, r.pieces[i]).get(r.hider), live = g => w.questions.some(q => (g === 'all' || q.group === g) && usesLeft(r, q) > 0) && !(Math.max(r.bans[g] || 0, r.bans.all || 0) > r.turn);
    const threat = r.pieces.map((_, i) => i).filter(reach);
    let id = null, target;
    if (r.hand.includes('missed') && (threat.length === 1 || (few && Math.min(...near) <= 2))) { id = 'missed'; target = threat[0] ?? near.indexOf(Math.min(...near)); }
    else if (r.hand.includes('strike') && (threat.some(i => reach(i) !== 'local') || (few && Math.min(...near) > 1))) id = 'strike';
    else if (r.cand.length > 1) id = ['silence', 'radar', 'compass', 'fog'].find(c => r.hand.includes(c) && live(CARDS[c].ban)) || null;
    playCard(r, id, target);
  }
}
// Lasting every turn wins outright; otherwise longest hidden (with bonus turns), then most stops still possible.
const rank = rs => [...rs].sort((a, b) => (a.found - b.found) || (b.turn + b.bonus) - (a.turn + a.bonus) || b.left - a.left);

if (typeof module !== 'undefined') module.exports = { question, RULES, SKILL, turnsFor, MODES, buildWorld, hidingSpots, newRound, CARDS, cursed, reply, keep, playable, playCard, hiderPlays, moves, travel, ask, canAsk, usesLeft, chooseQuestion, chooseMove, chooseHide, rank };
