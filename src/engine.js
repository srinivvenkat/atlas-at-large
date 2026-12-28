// Rules only: no drawing, no page. Runs in the browser and in Node.
// Each turn: the seeker may ask one question, the hider answers and may play one card,
// then the seeker travels one leg along any line (or stays). Every fourth turn the hider rolls a die and may slip
// one to three legs away, and the seeker learns only the direction. A round lasts until the hider is found.
// The difficulty can change how often the hider may slip away (see EDGE).
// The game has one seeker. The rules here work for several, moving as a team, which sim.cjs can try out.
// slip: the hider may move after every slip-th turn. again: used-up questions the seeker gets back when they do.
// no: extra cards the hider draws, and keeps, for answering No.
const RULES = { seekers: 1, minLegs: 2, bonus: true, slip: 4, again: 2, no: 0 };
// Who the rules favour. 'even' is the normal game.
const rulesFor = edge => ({ ...RULES, ...(Object.hasOwn(EDGE, edge) ? EDGE[edge] : {}) });
const EDGE = { hider: { slip: 3, no: 1 }, even: {}, seeker: { slip: 5, again: 3 } };

// How the computer seeks. It never sees more than a person would. noise: randomness added to every choice it weighs.
// miss: how often it forgets to cross off a stop an answer rules out,
// which fades after turn 15 so that rounds end. guess: it judges questions by rough shares, not exact counts.
const SKILL = { sharp: { noise: 0.05, miss: 0, guess: false }, relaxed: { noise: 2.4, miss: 0.2, guess: true }, careless: { noise: 2.4, miss: 0.4, guess: true } };
// The hider's deck. n: copies. ban: question group silenced for the next `turns` turns.
const CARDS = {
  veto: { name: 'Veto', kind: 'Power', n: 3, text: 'Refuse the question just asked. It still counts as used, and you draw nothing for it.' },
  bonus: { name: 'Bonus turn', kind: 'Power', n: 3, match: true, text: 'Keep this. If you are found while holding it, you count as found one turn later.' },
  ghost: { name: 'Hidden ticket', kind: 'Power', n: 2, text: 'Use this when you slip away. The seeker is not told which way you went.' },
  radar: { name: 'Jammed radar', kind: 'Curse', n: 2, ban: 'Radar', turns: 2, text: 'No radar questions for the next two turns.' },
  fog: { name: 'Thick fog', kind: 'Curse', n: 2, ban: 'Surroundings', turns: 2, text: 'No terrain, density or water questions for the next two turns.' },
  compass: { name: 'Broken compass', kind: 'Curse', n: 2, ban: 'Direction', turns: 2, text: 'No thermometer or compass questions for the next two turns.' },
  silence: { name: 'Radio silence', kind: 'Curse', n: 1, ban: 'all', turns: 1, text: 'No questions at all next turn.' },
  missed: { name: 'Missed connection', kind: 'Curse', n: 2, text: 'The seeker cannot move this turn.' }
};

function buildWorld(map) {
  const st = map.stations.map(([name, x, y, terrain, density], id) => ({ id, name, x, y, terrain, density, lines: [] }));
  // places: latitude and longitude of each stop, on a map of the whole world. Its left and right edges meet, so distances
  // follow the globe, and east is whichever way round is shorter.
  const flat = (a, b) => Math.hypot(st[a].x - st[b].x, st[a].y - st[b].y) / map.perKm, rad = Math.PI / 180;
  const round = (a, b) => { const [p, q] = map.places[a], [s, t] = map.places[b], h = Math.sin((s - p) * rad / 2) ** 2 + Math.cos(p * rad) * Math.cos(s * rad) * Math.sin((t - q) * rad / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const dist = map.places ? round : flat; // km
  const east = (a, b) => { const d = st[b].x - st[a].x, W = map.width; return !map.places ? d : d > W / 2 ? d - W : d < -W / 2 ? d + W : d; }; // how far b is to the right of a
  const links = st.map(() => new Map()); // neighbour id -> names of the lines that go there
  const join = (a, b, name) => { for (const [p, q] of [[a, b], [b, a]]) { if (!links[p].has(q)) links[p].set(q, new Set()); links[p].get(q).add(name); } };
  map.lines.forEach(l => l.links.forEach(([a, b]) => { const i = map.lines.findIndex(x => x.name === l.name); join(a, b, l.name); for (const x of [a, b]) if (!st[x].lines.includes(i)) st[x].lines.push(i); }));
  const legs = st.map((_, s) => {
    const d = Array(st.length).fill(Infinity); d[s] = 0;
    for (let q = [s]; q.length;) { const u = q.shift(); for (const v of links[u].keys()) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); } }
    return d;
  });
  const wet = st.filter(s => s.terrain === map.waterKey).map(s => s.id);
  const toWater = st.map(s => Math.min(...wet.map(c => dist(s.id, c))));
  return { map, st, dist, east, links, legs, toWater, questions: questionsFor(map), start: st.find(s => s.name === map.start).id };
}

const yn = b => b ? 'Yes' : 'No';
// answer(world, hider, seeker) is used both for the true answer and to rule stops out.
const radar = km => ({
  id: 'radar' + km, group: 'Radar', name: km + ' km', uses: 1, pay: 2, km,
  text: () => `Is the hider within ${km} km of me?`,
  yn: true, answer: (w, h, p) => yn(w.dist(h, p.at) <= km)
});
// pay 1: the hider draws a card for answering. pay 2: they draw two and keep one.
const questionsFor = map => [
  ...map.radar.map(radar),
  { id: 'terrain', group: 'Surroundings', name: 'Terrain', uses: 2, pay: 1, text: (w, p) => `Is the hider on the same terrain as me (${map.terrain[w.st[p.at].terrain]})?`,
    yn: true, answer: (w, h, p) => yn(w.st[h].terrain === w.st[p.at].terrain) },
  { id: 'density', group: 'Surroundings', name: 'Density', uses: 2, pay: 2, text: (w, p) => `Is the hider somewhere busier or quieter than here (density ${w.st[p.at].density})?`,
    answer: (w, h, p) => { const d = w.st[h].density - w.st[p.at].density; return d > 0 ? 'Busier' : d < 0 ? 'Quieter' : 'The same'; } },
  { id: 'water', group: 'Surroundings', name: 'Water', uses: 1, pay: 1, text: () => `Is the hider nearer to ${map.waterWord} than I am?`,
    ok: (w, p) => w.toWater[p.at] > 0, why: 'You are already at the water',
    yn: true, answer: (w, h, p) => yn(w.toWater[h] < w.toWater[p.at]) },
  { id: 'thermo', group: 'Direction', name: 'Thermometer', uses: 2, pay: 1, text: () => 'Did my last leg bring me closer to the hider?',
    ok: (w, p) => p.prev != null, why: 'Travel first',
    answer: (w, h, p) => w.dist(h, p.at) < w.dist(h, p.prev) ? 'Warmer' : 'Colder' },
  { id: 'ns', group: 'Direction', name: 'North or south', uses: 1, pay: 2, text: () => 'Is the hider north or south of me?',
    answer: (w, h, p) => w.st[h].y < w.st[p.at].y ? 'North' : 'South' },
  { id: 'ew', group: 'Direction', name: 'East or west', uses: 1, pay: 2, text: () => `Is the hider east or west of me${map.places ? ', whichever way round is shorter' : ''}?`,
    answer: (w, h, p) => w.east(p.at, h) < 0 ? 'West' : 'East' },
  ...map.lines.flatMap((l, i) => map.lines.findIndex(x => x.name === l.name) < i ? [] : [{ id: 'line' + i, count: 'line', line: i, group: 'Transit', name: l.name, uses: 2, pay: 1, text: () => `Is the hider on ${/^I-\d/.test(l.name) ? '' : 'the '}${l.name}?`,
    ok: (w, p) => w.st[p.at].lines.includes(i),
    yn: true, answer: (w, h) => yn(w.st[h].lines.includes(i)) }])
];

const hidingSpots = (w, rules) => w.st.filter(s => w.legs[w.start][s.id] >= rules.minLegs).map(s => s.id);

function shuffled(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// step runs ask -> reply (hider may veto) -> keep (choose a drawn card) -> card (hider may play one) -> move,
// and on every rules.slip-th turn -> slip (hider has rolled the die and may ride away)
function newRound(w, rules, hider, rnd = Math.random) {
  if (!hidingSpots(w, rules).includes(hider)) throw Error('Too close to the start');
  return {
    hider, trail: [hider], turn: 1, step: 'ask', pending: null, over: null,
    deck: shuffled(Object.entries(CARDS).filter(([, c]) => !c.match || rules.bonus).flatMap(([id, c]) => Array(c.n).fill(id)), rnd), hand: [], offer: [], bans: {}, stuck: 0,
    log: [], used: {}, again: 0, roll: 0, cand: hidingSpots(w, rules),
    pieces: Array.from({ length: rules.seekers }, () => ({ at: w.start, prev: null, moved: false }))
  };
}
// Every stop one leg away, with the lines that go there.
const moves = (w, r, p) => r.stuck === r.turn ? new Map() : w.links[p.at];
// The line questions share one allowance, so uses are counted under `count`.
const question = (w, id) => w.questions.find(q => q.id === id);
// again: questions the seeker may ask once more after using them up, earned each time the hider slips away.
const usesLeft = (r, q) => q.uses - (r.used[q.count || q.id] || 0), spare = (r, q) => usesLeft(r, q) > 0 || r.again > 0;
const cursed = (r, q) => Math.max(r.bans[q.group] || 0, r.bans.all || 0) >= r.turn;
const canAsk = (w, r, p, q) => !r.over && r.step === 'ask' && spare(r, q) && !cursed(r, q) && (!q.ok || q.ok(w, p));

// q null means the seeker asks nothing, so the hider earns nothing.
function ask(w, r, i, q) {
  if (r.over || r.step !== 'ask') return false;
  if (!q) { r.step = r.hand.some(c => playable(r, c)) ? 'card' : 'move'; return true; }
  if (!canAsk(w, r, r.pieces[i], q)) return false;
  const k = q.count || q.id; if (usesLeft(r, q) > 0) r.used[k] = (r.used[k] || 0) + 1; else r.again--; r.pending = { i, q: q.id }; r.step = 'reply';
  return true;
}
// Answers the waiting question, or refuses it with a Veto. Returns the answer.
function reply(w, r, veto, rules = RULES) {
  if (r.step !== 'reply' || (veto && !r.hand.includes('veto'))) return null;
  const { i } = r.pending, q = question(w, r.pending.q), p = r.pieces[i], a = veto ? 'Vetoed' : q.answer(w, r.hider, p);
  r.pending = null;
  const entry = { turn: r.turn, seeker: i, type: 'ask', q: q.id, name: q.group === 'Radar' ? 'Radar ' + q.name : q.name, at: p.at, text: q.text(w, p), answer: a, drew: 0 };
  r.log.push(entry);
  if (veto) { r.hand.splice(r.hand.indexOf('veto'), 1); r.step = 'move'; return a; } // a veto is this turn's card
  r.cand = r.cand.filter(c => q.answer(w, c, p) === a);
  r.offer = r.deck.splice(0, q.pay); entry.drew = r.offer.length;
  if (a === 'No') { const extra = r.deck.splice(0, rules.no); r.hand.push(...extra); entry.drew += extra.length; }
  if (r.offer.length > 1) r.step = 'keep'; else { r.hand.push(...r.offer.splice(0)); r.step = r.hand.some(c => playable(r, c)) ? 'card' : 'move'; }
  return a;
}
function keep(r, k) {
  if (r.step !== 'keep' || !r.offer[k]) return false;
  r.hand.push(r.offer[k]); r.offer = []; r.step = r.hand.some(c => playable(r, c)) ? 'card' : 'move';
  return true;
}
const playable = (r, id) => CARDS[id].kind === 'Curse';
// id null means hold everything back this turn.
function playCard(r, id) {
  if (r.step !== 'card') return false;
  if (id) {
    const c = CARDS[id], k = r.hand.indexOf(id);
    if (k < 0 || !playable(r, id)) return false;
    r.hand.splice(k, 1);
    if (c.ban) r.bans[c.ban] = Math.max(r.bans[c.ban] || 0, r.turn + c.turns);
    if (id === 'missed') r.stuck = r.turn;
    r.log.push({ turn: r.turn, type: 'card', card: id });
  }
  r.step = 'move';
  return true;
}
// to === the seeker's own stop means stay put.
function travel(w, r, rules, i, to, rnd = Math.random) {
  const p = r.pieces[i], stay = to === p.at;
  if (r.over || r.step !== 'move' || p.moved || !(stay || moves(w, r, p).has(to))) return false;
  r.log.push({ turn: r.turn, seeker: i, type: 'move', from: p.at, to });
  if (!stay) { p.prev = p.at; p.at = to; }
  p.moved = true;
  if (to === r.hider) { r.over = { turn: r.turn, bonus: r.hand.filter(c => c === 'bonus').length, left: r.cand.length }; return true; }
  r.cand = r.cand.filter(c => c !== to);
  if (r.pieces.every(x => x.moved)) {
    r.pieces.forEach(x => { x.moved = false; });
    if (rules.slip && r.turn % rules.slip === 0) { r.step = 'slip'; r.roll = 1 + Math.floor(rnd() * 6); } else { r.turn++; r.step = 'ask'; }
  }
  return true;
}

// Slipping away. The hider rolls a six-sided die, and half of it, rounded up, is how many legs
// they may ride at most: on any lines, but not through a seeker's stop.
// The seeker learns the compass direction from the old stop to the new one, and never the roll.
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const heading = (w, a, b) => DIRS[Math.round(Math.atan2(w.east(a, b), w.st[a].y - w.st[b].y) / (Math.PI / 4) + 8) % 8];
function reach(w, r, from, legs) {
  const seen = new Set([from, ...r.pieces.map(p => p.at)]), out = [];
  for (let ring = [from]; legs-- > 0;) { const next = []; for (const u of ring) for (const v of w.links[u].keys()) if (!seen.has(v)) { seen.add(v); next.push(v); } out.push(...next); ring = next; }
  return out;
}
const FAR = 3, legsOf = roll => Math.ceil(roll / 2), slips = (w, r) => reach(w, r, r.hider, legsOf(r.roll));
// The stops the hider could be at after a getaway, for someone who has not seen the roll.
// dir null: they stayed. dir '': they went somewhere unknown.
function after(w, r, dir) {
  if (dir === null) return r.cand;
  const out = new Set();
  for (const c of r.cand) for (const to of reach(w, r, c, FAR)) if (dir === '' || heading(w, c, to) === dir) out.add(to);
  return [...out].sort((a, b) => a - b);
}
// to === the hider's own stop means stay. hidden plays a Hidden ticket.
function slip(w, r, rules, to, hidden) {
  if (r.over || r.step !== 'slip') return false;
  const stay = to === r.hider; if (!stay && !slips(w, r).includes(to)) return false;
  if (hidden && (stay || !r.hand.includes('ghost'))) return false;
  const dir = stay ? null : hidden ? '' : heading(w, r.hider, to);
  if (hidden) r.hand.splice(r.hand.indexOf('ghost'), 1);
  r.cand = after(w, r, dir); r.hider = to; r.trail.push(to); r.roll = 0;
  if (!stay) r.again += rules.again;
  r.log.push({ turn: r.turn, type: 'slip', dir }); r.turn++; r.step = 'ask';
  return true;
}
// Computer hider: stay, or slip to where it should last longest: far from the seeker, with many stops still possible and ways out.
function chooseSlip(w, r, rnd = Math.random) {
  const near = s => Math.min(...r.pieces.map(p => w.legs[p.at][s])), worth = (s, cand) => 1.1 * near(s) + 1.0 * Math.log2(cand) - (near(s) === 1 ? 1.5 : 0) + 0.15 * Math.min(4, w.links[s].size) + rnd() * 0.3;
  const open = {}, left = dir => open[dir] ||= after(w, r, dir).length;
  let best = { to: r.hider, hidden: false, v: worth(r.hider, r.cand.length) + 0.4 };
  for (const to of slips(w, r)) {
    const v = worth(to, left(heading(w, r.hider, to))); if (v > best.v) best = { to, hidden: false, v };
    if (r.hand.includes('ghost')) { const h = worth(to, left('')) - 1; if (h > best.v) best = { to, hidden: true, v: h }; }
  }
  return best;
}

// Computer seekers weigh "how far are we from the possible stops" against "how many are left".
// They only see the clues a person would.
const spread = (w, cand, spots, weight, size = cand.length) => {
  if (!cand.length) return 0;
  let d = 0; for (const c of cand) d += Math.min(...spots.map(s => w.legs[s][c]));
  return d / cand.length + weight * Math.log2(Math.max(1, size));
};
// A share judged by eye: few, a quarter, half, three quarters or most.
const roughly = (share, rnd) => Math.min(0.9, Math.max(0.1, Math.round((share + (rnd() - 0.5) * 0.3) * 4) / 4));
// The computer seeker's own list of possible stops, kept apart from the exact one in r.cand that people see. Call it after
// every answer, move and getaway. It can hold stops that are really ruled out, but never lacks one that is still possible.
function remember(w, r, mind, { miss } = SKILL.sharp, rnd = Math.random) {
  const l = r.log.filter(x => x.type !== 'card').at(-1); if (!l) return mind;
  if (l.type === 'slip') return after(w, { ...r, cand: mind }, l.dir);
  if (l.type === 'move') return mind.filter(c => c !== l.to);
  const q = question(w, l.q), p = r.pieces[l.seeker], slack = miss * Math.min(1, 15 / r.turn) ** 2;
  return l.answer === 'Vetoed' ? mind : mind.filter(c => q.answer(w, c, p) === l.answer || rnd() < slack);
}
function chooseQuestion(w, r, rnd = Math.random, { noise, guess } = SKILL.sharp, weight = 1) {
  let best = null; const spots = r.pieces.map(p => p.at), n = r.cand.length;
  r.pieces.forEach((p, i) => { for (const q of w.questions) if (canAsk(w, r, p, q)) {
    const groups = {};
    for (const c of r.cand) (groups[q.answer(w, c, p)] ||= []).push(c);
    const g = Object.values(groups); if (g.length < 2) continue;
    const v = g.reduce((s, x) => { const part = guess ? roughly(x.length / n, rnd) : x.length / n; return s + part * spread(w, x, spots, weight, part * n); }, 0) + 0.12 * q.pay + rnd() * noise;
    if (!best || v < best.v) best = { v, i, q };
  } });
  return best;
}
function chooseMove(w, r, i, rnd = Math.random, { noise } = SKILL.sharp, weight = 1) {
  const p = r.pieces[i], n = r.cand.length, others = r.pieces.filter((_, k) => k !== i).map(x => x.at);
  let best = null;
  // With no clue to be had this turn, go and look: head for the nearest possible stop, so a search always ends.
  if (!r.log.some(l => l.turn === r.turn && l.type === 'ask')) {
    for (const to of moves(w, r, p).keys()) {
      const v = Math.min(...r.cand.map(c => w.legs[to][c])) + rnd() * Math.min(0.9, noise * 0.3);
      if (!best || v < best.v) best = { v, to };
    }
    return best ? best.to : p.at;
  }
  for (const to of [p.at, ...moves(w, r, p).keys()]) {
    const left = r.cand.filter(c => c !== to);
    const own = left.reduce((s, c) => s + w.legs[to][c], 0) / (left.length || 1);
    const v = left.length / n * (spread(w, left, [...others, to], weight) + 0.2 * own) + rnd() * noise * 0.6;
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
function hiderPlays(w, r, rnd = Math.random, rules = RULES) {
  if (r.step === 'reply') {
    const { i } = r.pending, q = question(w, r.pending.q), p = r.pieces[i], a = q.answer(w, r.hider, p), left = r.cand.filter(c => q.answer(w, c, p) === a).length;
    reply(w, r, r.hand.includes('veto') && r.cand.length > 1 && (left / r.cand.length < 0.4 || left <= 2), rules);
  }
  const near = r.pieces.map(p => w.legs[p.at][r.hider]), few = r.cand.length <= 8;
  const worth = { veto: 5, silence: 4.5, missed: 3.6, radar: 3, compass: 3, fog: 3, bonus: 4, ghost: 3.8 };
  if (r.step === 'keep') { const v = c => worth[c] - 1.5 * r.hand.filter(x => x === c).length + rnd() * 0.5; keep(r, v(r.offer[0]) >= v(r.offer[1]) ? 0 : 1); }
  if (r.step === 'card') {
    const threat = r.pieces.some(p => moves(w, r, p).has(r.hider)), live = g => w.questions.some(q => (g === 'all' || q.group === g) && spare(r, q)) && !(Math.max(r.bans[g] || 0, r.bans.all || 0) > r.turn);
    let id = null;
    if (r.hand.includes('missed') && (threat || (few && Math.min(...near) <= 2))) id = 'missed';
    else if (r.cand.length > 1) id = ['silence', 'radar', 'compass', 'fog'].find(c => r.hand.includes(c) && live(CARDS[c].ban)) || null;
    playCard(r, id);
  }
}
// Longest hidden wins (with bonus turns), then most stops still possible.
const rank = rs => [...rs].sort((a, b) => (b.turn + b.bonus) - (a.turn + a.bonus) || b.left - a.left);

if (typeof module !== 'undefined') module.exports = { question, RULES, EDGE, rulesFor, SKILL, buildWorld, hidingSpots, newRound, CARDS, cursed, reply, keep, playable, playCard, hiderPlays, moves, travel, slips, slip, after, chooseSlip, remember, ask, canAsk, usesLeft, spare, DIRS, legsOf, heading, chooseQuestion, chooseMove, chooseHide, rank };
