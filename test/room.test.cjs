// node test/room.test.cjs : plays whole online matches, checking turn order and that nothing secret leaves the hider.
const assert = require('node:assert/strict'), R = require('../src/room.js'), E = require('../src/engine.js'), { MAPS } = require('../src/maps.js');
const pick = a => a[Math.floor(Math.random() * a.length)], wire = x => JSON.parse(JSON.stringify(x));
let getaways = 0, games = 0, rounds = 0;
for (const map of MAPS) for (let g = 0; g < 60; g++) {
  let s = R.create('ABCDEF'), full = null; const n = 2, on = Array(n).fill(true), w = R.world(map.id), cfg = { map: map.id, edge: pick(Object.keys(E.EDGE)) };
  for (let i = 0; i < n; i++) assert.equal(R.join(s, 'tokentokentoken00' + i, 'Sam').i, i);
  assert.equal(new Set(s.players.map(p => p.name)).size, n);
  assert.ok(R.act(s, 1, { t: 'start' }, on)); assert.ok(R.act(s, 1, { t: 'cfg', cfg }, on)); assert.ok(R.act(s, 0, { t: 'cfg', cfg: { ...cfg, edge: 'toString' } }, on)); assert.equal(R.act(s, 0, { t: 'cfg', cfg }, on), null);
  assert.equal(R.act(s, 0, { t: 'start' }, on), null); assert.ok(R.join(s, 'strangerstranger0', 'X').error);
  for (let k = 0; k < 3000; k++) {
    s = wire(s); const h = s.order[s.at], sk = pick([...Array(n).keys()].filter(i => i !== h)), sent = wire(R.view(s, sk, on)), v = R.cleanView(sent), rules = E.rulesFor(s.cfg.edge);
    assert.ok(v); assert.deepEqual(v.cfg, cfg); assert.ok(!JSON.stringify(sent).includes('tokentoken'));
    if (s.phase === 'seek') { assert.equal(sent.r.hider, null); assert.equal(sent.r.roll, 0); assert.equal(v.r.again, full.again); assert.deepEqual(sent.r.trail, []); assert.ok(sent.r.hand.every(c => c === 'secret')); assert.deepEqual([sent.r.deck, sent.r.offer], [[], []]); assert.ok(full.cand.includes(full.hider)); assert.deepEqual(v.r.cand, full.cand); }
    if (s.phase === 'done' && s.last) break;
    const send = () => assert.equal(R.act(s, h, { t: 'round', r: wire(R.share(full)) }, on), null), go = (mine, m) => { assert.ok(R.play(w, full, mine, m, E.rulesFor(cfg.edge)), JSON.stringify(m)); full = wire(full); send(); };
    if (s.phase === 'hide') { full = E.newRound(w, rules, pick(E.hidingSpots(w, rules))); assert.ok(R.act(s, sk, { t: 'round', r: R.share(full) }, on)); assert.ok(R.act(s, h, { t: 'round', r: { ...R.share(full), step: '<b>' } }, on)); send(); rounds++; }
    else if (s.phase === 'done') assert.equal(R.act(s, sk, { t: 'next' }, on), null);
    else { const r = full;
      for (const [mine, m] of [[false, { t: 'reply', veto: false }], [true, { t: 'move', i: 0, to: r.pieces[0].at }], [false, { t: 'slip', to: r.hider }], [true, { t: 'card', id: 'x' }], [false, { t: 'move', i: 9, to: 1 }], [false, {}]]) assert.ok(!R.play(w, r, mine, m));
      if (r.step === 'ask') { const c = E.chooseQuestion(w, r); go(false, c ? { t: 'ask', i: c.i, q: c.q.id } : { t: 'ask', q: null }); }
      else if (r.step === 'reply') go(true, { t: 'reply', veto: Math.random() < .5 });
      else if (r.step === 'keep') go(true, { t: 'keep', k: pick([0, 1]) });
      else if (r.step === 'card') go(true, { t: 'card', id: pick([null, ...r.hand.filter(c => E.playable(r, c))]) });
      else if (r.step === 'slip') { const to = pick([r.hider, ...E.slips(w, r)]); getaways += to !== r.hider; go(true, { t: 'slip', to, hidden: to !== r.hider && r.hand.includes('ghost') }); }
      else { const i = r.pieces.findIndex(p => !p.moved); go(false, { t: 'move', i, to: E.chooseMove(w, r, i) }); } }
  }
  assert.ok(s.phase === 'done' && s.last); games++;
}
console.log(`${games} matches, ${rounds} rounds, ${getaways} getaways: all checks passed`);
