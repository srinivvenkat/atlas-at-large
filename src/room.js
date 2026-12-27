// One online match. The host's device runs the room: who is in it, whose turn it is to hide, the results.
// The round itself, with the hiding place, the deck and the cards, stays on the hider's own device,
// which sends everyone else only the public part. No network code here, so it can be tested alone.
const ROOM = (() => {
  const E = typeof require === 'function' && typeof module !== 'undefined' ? { ...require('./engine.js'), ...require('./maps.js') }
    : { RULES, CARDS, turnsFor, buildWorld, hidingSpots, newRound, question, ask, reply, keep, playCard, travel, rank, MAPS };
  const worlds = {}, world = id => worlds[id] ||= E.buildWorld(E.MAPS.find(m => m.id === id));
  const MAX = 6, NO = 'That move is not allowed right now.', int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

  const create = code => ({ code, cfg: { map: 'london', seekers: 2, turns: null }, phase: 'lobby', players: [], first: 0, order: [], at: 0, game: 0, results: [], last: false, r: null });
  const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
  const turnsOf = s => s.cfg.turns ?? E.turnsFor(world(s.cfg.map).map, s.cfg.seekers);
  const rulesOf = (cfg, turns) => ({ ...E.RULES, seekers: cfg.seekers, turns, bonus: true });
  const hider = s => s.order[s.at];

  // Returns { i } or { error }. A returning token gets its old seat back, even mid-match.
  function join(s, token, name) {
    if (typeof token !== 'string' || !/^\w{16,64}$/.test(token)) return { error: 'Could not join that game.' };
    let i = s.players.findIndex(p => p.token === token);
    if (i < 0) {
      if (s.phase !== 'lobby') return { error: 'That game has already started.' };
      if (s.players.length >= MAX) return { error: 'That game is full.' };
      i = s.players.push({ token, name: '' }) - 1;
    }
    const n = text(name, 18) || s.players[i].name || 'Player ' + (i + 1);
    s.players[i].name = s.players.some((p, k) => k !== i && p.name === n) ? `${n.slice(0, 15)} ${i + 1}` : n;
    return { i };
  }
  function leave(s, i) { if (s.phase === 'lobby' && i > 0) s.players.splice(i, 1); }
  function begin(s) { const n = s.players.length; Object.assign(s, { phase: 'hide', order: Array.from({ length: n }, (_, k) => (s.first + k) % n), at: 0, results: [], last: false, r: null }); s.game++; }

  // Room business from player i. online: which seats are connected. Returns an error to show, or null.
  function act(s, i, m, online = []) {
    switch (m.t) {
      case 'cfg': {
        const c = m.cfg || {};
        if (s.phase !== 'lobby' || i !== 0 || !E.MAPS.some(x => x.id === c.map) || !int(c.seekers, 1, 3) || !(c.turns === null || int(c.turns, 3, 15))) return NO;
        s.cfg = { map: c.map, seekers: c.seekers, turns: c.turns }; return null;
      }
      case 'start':
        if (s.phase !== 'lobby' || i !== 0) return NO;
        if (s.players.length < 2) return 'You need at least two players.';
        s.first = 0; begin(s); return null;
      case 'lobby': // back out, when the match is over or someone has dropped
        if (s.phase === 'lobby') return null;
        if (!(s.phase === 'done' && s.last) && s.players.every((_, k) => online[k])) return NO;
        Object.assign(s, { phase: 'lobby', r: null, results: [], order: [], at: 0 }); s.players = s.players.filter((_, k) => k === 0 || k === i || online[k]); return null;
      case 'next': if (s.phase !== 'done' || s.last) return NO; s.at++; s.phase = 'hide'; s.r = null; return null;
      case 'again': if (s.phase !== 'done' || !s.last) return NO; s.first = (s.first + 1) % s.players.length; begin(s); return null;
      case 'round': { // the hider's device reports the public state of the round
        if (hider(s) !== i || !['hide', 'seek'].includes(s.phase)) return NO;
        const r = clean(world(s.cfg.map), m.r, s.cfg.seekers); if (!r) return NO;
        s.r = r; s.phase = 'seek';
        if (r.over) { const o = r.over; s.results.push({ i, found: o.found, turn: o.turn, bonus: o.bonus, left: o.left, at: r.hider }); s.phase = 'done'; s.last = !o.found || s.at === s.order.length - 1; }
        return null;
      }
    }
    return NO;
  }
  const view = (s, i, online = []) => ({ t: 'state', code: s.code, me: i, cfg: s.cfg, turns: turnsOf(s), phase: s.phase, turnOf: hider(s) ?? null, last: s.last, round: s.game + '-' + s.at,
    results: s.results, nextUp: s.order[s.at + 1] ?? null, players: s.players.map((p, k) => ({ name: p.name, online: !!online[k] })), r: s.r });

  /* on the hider's device */
  // Applies one move to the full round. mine: it comes from the hider. Returns true if it was legal.
  function play(w, r, rules, mine, m) {
    let ok = false;
    if (mine) ok = m.t === 'reply' ? E.reply(w, r, !!m.veto) !== null : m.t === 'keep' ? int(m.k, 0, 1) && E.keep(r, m.k) : m.t === 'card' && (m.id === null || r.hand.includes(m.id)) && E.playCard(r, m.id, m.target);
    else if (m.t === 'ask') { const q = E.question(w, m.q); ok = m.q === null ? E.ask(w, r, 0, null) : !!q && int(m.i, 0, r.pieces.length - 1) && E.ask(w, r, m.i, q); }
    else if (m.t === 'move') ok = int(m.i, 0, r.pieces.length - 1) && int(m.to, 0, w.st.length - 1) && E.travel(w, r, rules, m.i, m.to);
    if (ok && r.step === 'reply' && !r.hand.includes('veto')) E.reply(w, r, false); // nothing to decide
    return !!ok;
  }
  // What may leave the hider's device: no hiding place, no deck, no cards, until the round is over.
  const share = r => ({ ...r, deck: [], offer: [], hider: r.over ? r.hider : null, hand: r.over ? r.hand : r.hand.map(() => 'secret') });

  /* on every device: rebuild what arrived from known values only, so a bad message cannot break or script the page */
  function clean(w, r, seekers) {
    try {
      const N = w.st.length - 1, n = (v, lo = 0, hi = 99) => { if (!int(v, lo, hi)) throw Error('bad number'); return v; }, card = c => { if (!Object.hasOwn(E.CARDS, c)) throw Error('bad card'); return c; };
      const qid = q => { if (!E.question(w, q)) throw Error('bad question'); return q; }, seat = i => n(i, 0, seekers - 1), arr = (a, max) => { if (!Array.isArray(a) || a.length > max) throw Error('bad list'); return a; };
      if (!['ask', 'reply', 'keep', 'card', 'move'].includes(r.step) || arr(r.pieces, 3).length !== seekers) return null;
      const o = r.over && { found: !!r.over.found, turn: n(r.over.turn), bonus: n(r.over.bonus), left: n(r.over.left) };
      return {
        turn: n(r.turn), step: r.step, over: o, strike: n(r.strike), hider: o ? n(r.hider, 0, N) : null, deck: [], offer: [],
        pending: r.pending ? { i: seat(r.pending.i), q: qid(r.pending.q) } : null, cand: arr(r.cand, N + 1).map(c => n(c, 0, N)),
        hand: arr(r.hand, 30).map(c => c === 'secret' && !o ? c : card(c)),
        used: Object.fromEntries(Object.entries(r.used).map(([q, v]) => [qid(q), n(v)])),
        bans: Object.fromEntries(Object.entries(r.bans).filter(([g]) => ['all', 'Radar', 'Surroundings', 'Direction'].includes(g)).map(([g, v]) => [g, n(v)])),
        pieces: r.pieces.map(p => ({ at: n(p.at, 0, N), prev: p.prev === null ? null : n(p.prev, 0, N), tickets: { line: n(p.tickets.line), fast: n(p.tickets.fast) }, moved: !!p.moved, stuck: n(p.stuck) })),
        log: arr(r.log, 200).map(l => l.type === 'ask' ? { type: 'ask', turn: n(l.turn), seeker: seat(l.seeker), q: qid(l.q), name: text(l.name, 40), at: n(l.at, 0, N), text: text(l.text, 160), answer: text(l.answer, 20), drew: n(l.drew) }
          : l.type === 'card' ? { type: 'card', turn: n(l.turn), card: card(l.card), target: l.target == null ? null : seat(l.target) }
          : { type: 'move', turn: n(l.turn), seeker: seat(l.seeker), from: n(l.from, 0, N), to: n(l.to, 0, N), mode: ['local', 'line', 'fast'].includes(l.mode) ? l.mode : 'stay' })
      };
    } catch { return null; }
  }
  function cleanView(m) {
    try {
      const P = m.players.length; if (!int(P, 1, MAX) || !int(m.me, 0, P - 1) || !E.MAPS.some(x => x.id === m.cfg.map) || !int(m.cfg.seekers, 1, 3) || !int(m.turns, 3, 15) || !/^[A-Z]{6}$/.test(m.code)) return null;
      const seat = v => v === null ? null : int(v, 0, P - 1) ? v : null, w = world(m.cfg.map), r = m.r && clean(w, m.r, m.cfg.seekers);
      if (!['lobby', 'hide', 'seek', 'done'].includes(m.phase) || (m.r && !r) || (['seek', 'done'].includes(m.phase) && !r) || (m.phase !== 'lobby' && seat(m.turnOf) === null)) return null;
      return { code: m.code, me: m.me, phase: m.phase, turns: m.turns, turnOf: seat(m.turnOf), nextUp: seat(m.nextUp), last: !!m.last, round: text(m.round, 20), cfg: { map: m.cfg.map, seekers: m.cfg.seekers, turns: int(m.cfg.turns, 3, 15) ? m.cfg.turns : null },
        players: m.players.map(p => ({ name: text(p.name, 18), online: !!p.online })), r,
        results: m.results.slice(0, MAX).map(x => ({ i: seat(x.i) ?? 0, found: !!x.found, turn: +x.turn || 0, bonus: +x.bonus || 0, left: +x.left || 0, stop: w.st[x.at].name })) };
    } catch { return null; }
  }
  return { create, join, leave, act, view, play, share, clean, cleanView, world, rulesOf, MAX };
})();
if (typeof module !== 'undefined') module.exports = ROOM;
