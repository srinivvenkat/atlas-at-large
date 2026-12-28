// Setup, turns and screens.
{
const $ = s => document.querySelector(s), worlds = {}, world = id => worlds[id] ||= buildWorld(MAPS.find(m => m.id === id));
const RED = '#d93a2b';
const HELP = { Radar: 'Is the hider within a set distance?', Terrain: 'Same kind of terrain as here?', Density: 'Busier or quieter than here?', Water: 'Nearer to the water than I am?', Thermometer: 'Did my last leg bring me closer?', 'North or south, east or west': 'Which way from here?', Line: 'Is the hider on this line? Pick any line that stops here.' };
$('#chelp').innerHTML = Object.values(CARDS).map(c => `<li><b>${c.name}:</b> ${c.text}${c.match ? ' Only in Both and Group games.' : ''}</li>`).join('');
$('#qhelp').innerHTML = Object.entries(HELP).map(([a, b]) => `<li><b>${a}:</b> ${b}</li>`).join('');

/* setup */
const PLAY = { seek: ['Seek', 'Find the computer'], hide: ['Hide', 'The computer looks for you'], both: ['Both', 'One round each'], group: ['Two players', 'Pass one device back and forth'], online: ['Online', 'Invite a friend with a code or a link'] };
const SOLO = { seek: [['Computer', false], ['You', true]], hide: [['You', true], ['Computer', false]], both: [['Computer', false], ['You', true]] };
// Playing the computer, a level tilts the rules for or against you and sets how well the computer seeks. Two people pick the tilt itself.
const LEVELS = { easy: { name: 'Easy', skill: 'careless', text: 'The computer makes plenty of mistakes when it seeks.' }, normal: { name: 'Normal', skill: 'relaxed', text: 'The computer makes some mistakes when it seeks.' }, hard: { name: 'Hard', skill: 'sharp', text: 'The computer seeks as well as it can.' } };
const EDGES = { hider: 'Help the hider', even: 'Even', seeker: 'Help the seeker' };
const NTH = { 3: 'third', 4: 'fourth', 5: 'fifth' }, COUNT = { 2: 'two', 3: 'three' };
const edgeOf = (level, youHide) => level === 'normal' ? 'even' : (level === 'easy') === youHide ? 'hider' : 'seeker';
const edgeText = edge => { const x = rulesFor(edge); return `The hider can slip away after every ${NTH[x.slip]} turn${x.no ? ', and draws an extra card for each No' : ''}${x.again > RULES.again ? `, and the seeker then gets ${COUNT[x.again]} used-up questions back instead of ${COUNT[RULES.again]}` : ''}.`; };
const levelText = () => cfg.mode === 'group' ? edgeText(cfg.edge) : cfg.mode === 'both' ? `${cfg.level === 'normal' ? 'The rules are the same in both rounds.' : `The rules lean ${cfg.level === 'easy' ? 'your way' : 'against you'} in both rounds.`} ${LEVELS[cfg.level].text}` : `${edgeText(edgeOf(cfg.level, cfg.mode === 'hide'))}${cfg.mode === 'hide' ? ' ' + LEVELS[cfg.level].text : ''}`;
const options = (list, on) => Object.entries(list).map(([k, v]) => `<option value="${k}"${k === on ? ' selected' : ''}>${v.name || v}</option>`).join('');
let cfg = { nick: '', mode: 'seek', map: 'london', level: 'normal', edge: 'even', players: [{ name: 'Player 1' }, { name: 'Player 2' }] };
try { const c = JSON.parse(localStorage.getItem('atlas-at-large')); if (c && MAPS.some(m => m.id === c.map) && c.players?.length === 2) cfg = { ...cfg, ...c }; if (!PLAY[cfg.mode]) cfg.mode = 'seek'; if (c?.skill === 'sharp' && !c.level) cfg.level = 'hard'; delete cfg.skill; if (!LEVELS[cfg.level]) cfg.level = 'normal'; if (!EDGE[cfg.edge]) cfg.edge = 'even'; } catch { /* storage is optional */ }
const save = () => { try { localStorage.setItem('atlas-at-large', JSON.stringify(cfg)); } catch { /* storage is optional */ } };
$('#maps').innerHTML = MAPS.map(m => `<button class="mapcard" data-map="${m.id}"><svg viewBox="0 0 ${m.width} ${m.height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${baseSvg(world(m.id), 'land-' + m.id, false)}${linesSvg(world(m.id), linkList(world(m.id)))}</svg><div><b>${m.name}</b><small>${m.kind}, ${m.size}</small></div></button>`).join('');
function drawSetup() {
  document.querySelectorAll('.mapcard').forEach(b => b.setAttribute('aria-pressed', b.dataset.map === cfg.map));
  $('#modes').innerHTML = Object.entries(PLAY).map(([k, [a, b]]) => `<button data-mode="${k}" aria-pressed="${cfg.mode === k}"><b>${a}</b><small>${b}</small></button>`).join('');
  $('#group').hidden = cfg.mode !== 'group'; $('#levelRow').hidden = cfg.mode === 'online'; $('#online').hidden = cfg.mode !== 'online';
  const back = Net.saved(); $('#rejoin').hidden = !back; if (back) $('#rejoin').textContent = `Back to game ${back.code}`;
  $('#start').textContent = cfg.mode === 'online' ? 'Create a game' : 'Start';
  $('#players').innerHTML = cfg.players.map((p, i) => `<div class="player"><b>${i + 1}</b><input id="name${i}" data-i="${i}" maxlength="18" aria-label="Name of player ${i + 1}" value="${esc(p.name)}"></div>`).join('');
  $('#level').innerHTML = cfg.mode === 'group' ? options(EDGES, cfg.edge) : options(LEVELS, cfg.level); $('#levelText').textContent = levelText();
  save();
}
$('#setup').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mode) cfg.mode = b.dataset.mode;
  else if (b.dataset.map) cfg.map = b.dataset.map;
  else if (b.id === 'start') return cfg.mode === 'online' ? online('host', { map: cfg.map, edge: cfg.edge }) : startMatch();
  else if (b.id === 'join') return joinOnline($('#code').value); else if (b.id === 'rejoin') return online('resume'); else return;
  drawSetup();
});
$('#players').addEventListener('input', e => { cfg.players[e.target.dataset.i].name = e.target.value; save(); });
$('#level').addEventListener('change', e => { cfg[cfg.mode === 'group' ? 'edge' : 'level'] = e.target.value; $('#levelText').textContent = levelText(); save(); });
document.addEventListener('click', e => { if (e.target.closest('[data-rules]')) $('#rules').showModal(); });
$('#closeRules').onclick = () => $('#rules').close();

/* match */
let G = null, view = null;
const is = (i, you, other) => (G.net ? i === G.me : cfg.mode !== 'group' && G.players[i].human) ? you : other; // wording for the solo modes
const name = i => G.players[i].name.trim() || 'Player ' + (i + 1);
function startMatch() {
  const w = world(cfg.map);
  G = { w, solo: cfg.mode === 'seek' || cfg.mode === 'hide', players: SOLO[cfg.mode]?.map(([name, human]) => ({ name, human })) || cfg.players.map(p => ({ ...p, human: true })), skill: SKILL[LEVELS[cfg.level].skill], turnOf: 0, results: [], auto: true, id: Math.random() };
  $('#setup').hidden = true; $('#game').hidden = false;
  view?.destroy(); view = new MapView($('#map'), w, pick); G.frame = '';
  startRound();
}
function startRound() {
  Object.assign(G, { resume: null, getaway: false, phase: 'hide', r: null, sel: null, q: null, tab: null, active: 0, marks: new Set(), hurry: false }); $('#info').hidden = true;
  const hider = G.players[G.turnOf], seeker = G.players[1 - G.turnOf];
  G.watch = !seeker.human; G.rules = { ...rulesFor(cfg.mode === 'group' ? cfg.edge : edgeOf(cfg.level, hider.human)), bonus: !G.solo };
  if (!hider.human) return begin(chooseHide(G.w, G.rules));
  if (!G.watch) return pass(`${name(G.turnOf)} hides next`, `${name(1 - G.turnOf)}, look away.`, `I'm ${name(G.turnOf)}`, draw);
  draw();
}
function begin(stop) {
  G.r = newRound(G.w, G.rules, stop); G.phase = 'seek'; G.sel = null;
  $('#info').hidden = true; document.activeElement?.blur(); // leave no trace of the hiding place for the seeker
  if (G.players[G.turnOf].human && !G.watch) return pass(`Hand over to ${name(1 - G.turnOf)}`, `${name(G.turnOf)} is hidden.`, 'Start seeking', draw);
  draw(); if (G.watch) computerTurn();
}
function pass(title, text, button, then) {
  $('#info').hidden = true;
  const p = $('#pass'); p.innerHTML = `<h1>${esc(title)}</h1><p>${esc(text)}</p><button class="go">${esc(button)}</button>`; p.hidden = false;
  p.querySelector('button').onclick = () => { p.hidden = true; then(); }; p.querySelector('button').focus();
}
// The hider's part of a turn: resolves once the answer is given and any card is played.
function hiderTurn() { return new Promise(f => { G.resume = f; hiderStep(); }); }
function hiderStep() {
  const { r, w } = G;
  if (!G.players[G.turnOf].human || G.hurry) hiderPlays(w, r, Math.random, G.rules);
  else if (r.step === 'reply' && !r.hand.includes('veto')) reply(w, r, false, G.rules);
  if (r.step !== 'reply') G.q = null;
  draw();
  if (r.step === 'move') { const f = G.resume; G.resume = null; f?.(); }
}
async function computerTurn() {
  const id = G.id, r = G.r, w = G.w, wait = ms => new Promise(f => setTimeout(f, G.hurry ? 0 : ms)), gone = () => G.id !== id || G.r !== r;
  let mind = r.cand; const learn = () => { mind = remember(w, r, mind, G.skill); }, seen = () => ({ ...r, cand: mind }); // what the computer believes; the map stays exact
  await wait(900);
  while (!r.over && !gone()) {
    const c = chooseQuestion(w, seen(), Math.random, G.skill), n = r.log.length;
    if (c) { G.active = c.i; ask(w, r, c.i, c.q); G.q = c.q; draw(); await wait(1100); if (gone()) return; } else ask(w, r, 0, null);
    await hiderTurn(); if (gone()) return;
    if (r.log.length > n) { learn(); await wait(1700); } if (gone()) return;
    travel(w, r, G.rules, 0, chooseMove(w, seen(), 0, Math.random, G.skill)); learn(); draw(); await wait(1000); if (gone()) return;
    if (r.step === 'slip') { G.sel = null; await new Promise(f => { G.resume = f; G.hurry ? slipAway() : draw(); }); if (gone()) return; learn(); await wait(900); if (gone()) return; }
  }
  if (!gone()) finish();
}
function finish() {
  const o = G.r.over;
  if (!G.results.some(x => x.i === G.turnOf)) G.results.push({ i: G.turnOf, turn: o.turn, bonus: o.bonus, left: o.left, stop: G.w.st[G.r.hider].name });
  if (G.solo) { // keep a personal best
    const all = records(), k = recordKey(), old = +all[k] || 0, better = !old || (cfg.mode === 'seek' ? o.turn < old : o.turn > old);
    G.record = !old ? '' : better ? `A new best. It was turn ${old}.` : `Your best is turn ${old}.`; if (better) Net.store('atlas-best-2', { ...all, [k]: o.turn });
  }
  G.phase = 'done'; $('#info').hidden = true; G.q = null; G.sel = null; G.last = G.solo || G.turnOf === G.players.length - 1; draw();
}
// The hider's chance to ride one leg. stop null lets the computer choose; hidden uses a Hidden ticket.
function slipAway(stop = null, hidden = false) {
  const { r, w } = G, s = stop === null ? chooseSlip(w, r) : { to: stop, hidden };
  if (!slip(w, r, G.rules, s.to, s.hidden)) return;
  G.sel = null; G.getaway = false; const f = G.resume; G.resume = null;
  if (G.watch) { draw(); return f?.(); }
  G.active = 0; $('#info').hidden = true; if (G.players[G.turnOf].human) return pass(`Hand back to ${name(1 - G.turnOf)}`, `${name(G.turnOf)} is ready.`, 'Keep seeking', draw);
  draw();
}
// Is this screen showing the hider their chance to slip away right now?
const fleeing = () => G.phase === 'seek' && G.r.step === 'slip' && (G.net ? G.me === G.turnOf : G.watch || G.getaway);
const legal = () => G.phase === 'hide' ? (G.net && G.me !== G.turnOf ? null : new Set(hidingSpots(G.w, G.rules)))
  : fleeing() ? new Set(slips(G.w, G.r)) : G.phase === 'seek' && !G.watch && G.r.step === 'move' && !G.r.pieces[G.active].moved ? new Set(moves(G.w, G.r, G.r.pieces[G.active]).keys()) : null;
function pick(i) {
  if (legal()?.has(i)) { if (G.sel === i) return confirmStop(); G.sel = i; draw(); }
  else if (G.phase === 'seek' && !G.watch && !G.auto) { G.marks.has(i) ? G.marks.delete(i) : G.marks.add(i); draw(); }
  about(i);
}
function confirmStop(stay, hidden) {
  if (fleeing()) { const to = stay ? G.r.hider : G.sel; if (!G.net) return slipAway(to, hidden); G.sel = null; return void Net.send({ t: 'slip', to, hidden }); }
  if (G.net) { const m = G.phase === 'hide' ? { t: 'hide', stop: G.sel } : { t: 'move', i: G.active, to: stay ? G.r.pieces[G.active].at : G.sel }; G.sel = null; return void Net.send(m); }
  if (G.phase === 'hide') return begin(G.sel);
  const r = G.r, i = G.active; if (!travel(G.w, r, G.rules, i, stay ? r.pieces[i].at : G.sel)) return;
  G.sel = null; if (r.over) return finish();
  if (r.step !== 'slip') return draw();
  if (!G.players[G.turnOf].human) return slipAway();
  pass(`Hand over to ${name(G.turnOf)}`, `${name(1 - G.turnOf)}, look away.`, `I'm ${name(G.turnOf)}`, () => { G.getaway = true; draw(); });
}
function about(i) { // one line about a stop you tapped
  const s = G.w.st[i], el = $('#info'); el.hidden = false;
  el.innerHTML = `<b>${esc(s.name)}</b> ${esc(G.w.map.terrain[s.terrain])}, density ${s.density}`;
}

/* one step at a time */
const act = (id, label, cls = '', off = false) => `<button id="${id}" class="${cls}"${off ? ' disabled' : ''}>${label}</button>`;
const cardOf = id => ({ ...CARDS[id], ...G.w.map.words?.cards?.[id] }); // some maps rename a card
const tabName = g => g === 'Transit' && G.w.map.words?.line || TABS[g][0];
const cardHtml = (id, attr) => { const c = cardOf(id), tag = attr ? 'button' : 'div'; return `<${tag} class="card ${c.kind.toLowerCase()}" ${attr || ''}><b>${c.name}</b><small>${c.text}</small></${tag}>`; };
const TABS = { Radar: ['Radar', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12l6-6"/>'], Surroundings: ['Place', '<path d="M3 20h18M5 20V9l5-4 5 4v11M15 12h5v8"/>'], Direction: ['Direction', '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'], Transit: ['Line', '<path d="M4 18L10 9h5l5-5"/><circle cx="10" cy="9" r="2"/><circle cx="15" cy="9" r="2"/>'] };
const who = () => esc(name(G.turnOf)), lastAnswer = () => { const l = G.r.log.filter(x => x.type === 'ask').at(-1); return l && l.turn === G.r.turn ? `<p class="said">${esc(l.name)} <b>${l.answer}</b></p>` : ''; };
// What the seeker was told at the hider's last chance to move, while it is news.
const COMPASS = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' };
const arrow = dir => `<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(${DIRS.indexOf(dir) * 45} 12 12)"><path d="M12 2l7 9h-4.5v11h-5V11H5z"/></g></svg>`;
const DOTS = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
const dieFace = n => `<svg class="die" viewBox="0 0 24 24" role="img" aria-label="You rolled ${n}"><rect x="1.5" y="1.5" width="21" height="21" rx="5"/>${DOTS[n].map(d => `<circle cx="${6 + (d - 1) % 3 * 6}" cy="${6 + Math.floor((d - 1) / 3) * 6}" r="2"/>`).join('')}</svg>`;
const repeats = () => G.r.again ? `You can repeat ${G.r.again === 1 ? 'one question' : G.r.again + ' questions'} you have used up.` : '';
const slipNews = () => { const l = G.r.log.at(-1); return l?.type !== 'slip' ? '' : l.dir === null ? 'The hider stayed where they are.' : l.dir ? `${arrow(l.dir)}<b>The hider slipped away to the ${COMPASS[l.dir]}</b>, one to three legs.` : '<b>The hider slipped away and hid which way they went.</b>'; };
// Stops the hider cannot be at: worked out from the clues, or the ones you faded yourself if you turned that help off.
const ruledOut = () => G.auto || G.watch ? new Set(G.w.st.map(s => s.id).filter(i => !G.r.cand.includes(i))) : G.marks;
const stopsLeft = () => { if (G.phase !== 'seek' || G.watch || fleeing()) return ''; const n = G.w.st.length - ruledOut().size; return `<p class="left"><b>${n}</b> ${n === 1 ? 'stop' : 'stops'} still possible</p>`; };
// Terrain, density and water can't be read off a plain map, so a question about one of them colours every stop by how it
// compares with the seeker's own. Returns the colours of the stops and what each colour means.
const HOT = '#d93a2b', COLD = '#2f6fb5', SAME = '#ffd23f', PLAIN = '#fff';
function compare(q, at) {
  const { w } = G, here = w.st[at], km = w.toWater[at], far = km < 10 ? km.toFixed(1) : Math.round(km);
  const [key, of] = q?.id === 'terrain' ? [[[SAME, `${w.map.terrain[here.terrain]}, like you`], [PLAIN, 'Other terrain']], s => s.terrain === here.terrain ? 0 : 1]
    : q?.id === 'density' ? [[[HOT, 'Busier'], [SAME, `Same, ${here.density}`], [COLD, 'Quieter']], s => 1 - Math.sign(s.density - here.density)]
    : q?.id === 'water' ? [[[COLD, `Nearer, under ${far} km`], [PLAIN, 'As far or farther']], s => w.toWater[s.id] < km ? 0 : 1] : [];
  return key && { key, tags: w.st.map(s => ({ color: key[of(s)][0], text: q.id === 'density' ? s.density : '' })) };
}
const colourKey = (q, at) => { const c = compare(q, at); return c ? `<p class="keys">${c.key.map(([color, label]) => `<span><i style="background:${color}"></i>${esc(label)}</span>`).join('')}</p>` : ''; };
// The seeker's own stop, in the terms the place questions use.
const placeOf = i => { const { w } = G, s = w.st[i], km = w.toWater[i]; return `You are at: <b>${esc(w.map.terrain[s.terrain])}</b>, <b>density ${s.density}</b> of 5${km ? `, <b>${km < 10 ? km.toFixed(1) : Math.round(km)} km</b> from ${esc(w.map.waterWord)}` : ''}.`; };
const headRow = (title, extra = '') => `<div class="head"><h2>${title}</h2>${extra}</div>`;
function sheet() {
  const { r, w } = G, m = w.map;
  if (G.net && G.phase === 'hide' && G.me !== G.turnOf) return `<h2>${who()} is hiding</h2><p>You start looking as soon as they have picked a stop.</p>${away()}`;
  if (G.phase === 'hide') return `<h2>${is(G.turnOf, 'Pick a hiding place', who() + ', pick a hiding place')}</h2>${G.sel == null ? `<p>Tap a yellow stop. After every ${NTH[G.rules.slip]} turn you can slip away.</p>` : `<div class="end">${act('ok', 'Hide in ' + esc(w.st[G.sel].name), 'go wide')}</div>`}`;
  if (G.phase === 'done') {
    const o = r.over, at = esc(w.st[r.hider].name), t = G.turnOf, win = rank(G.results)[0], tie = G.results.some(x => x !== win && x.turn + x.bonus === win.turn + win.bonus);
    const lead = G.solo && cfg.mode === 'seek' ? `The computer was at ${at}${new Set(r.trail).size > 1 ? `, after hiding at ${esc(w.st[r.trail[0]].name)}` : ''}` : `${is(t, 'You were', who() + ' was')} found at ${at} on turn ${o.turn}`;
    const verdict = G.solo ? (cfg.mode === 'seek' ? `Found on turn ${o.turn}` : `You lasted until turn ${o.turn}`) : !G.last ? `${is(G.net ? G.nextUp : t + 1, 'You hide', esc(name(G.net ? G.nextUp : t + 1)) + ' hides')} next` : `${is(win.i, 'You win', esc(name(win.i)) + ' wins')} the match`;
    return `<h2>${verdict}</h2><p>${lead}.${o.bonus && !G.solo ? ` Bonus turns make it ${o.turn + o.bonus}.` : ''}${G.record ? ' ' + G.record : ''}${G.last && !G.solo && tie ? ' It was a tie on turns, settled by who left more possible stops.' : ''}</p>`
      + (G.solo || G.results.length < 2 ? '' : `<table>${rank(G.results).map((x, i) => `<tr class="${G.last && !i ? 'win' : ''}"><td>${esc(name(x.i))}</td><td>${esc(x.stop)}</td><td>Turn ${x.turn + x.bonus}</td></tr>`).join('')}</table>`)
      + `<div class="row end">${G.last ? act('again', 'Play again', 'go') + act(G.net ? 'endgame' : 'quit', 'Change setup') : act('next', 'Next round', 'go')}</div>`;
  }
  if (G.resume && G.players[G.turnOf].human && ['reply', 'keep', 'card'].includes(r.step)) {
    const head = t => G.watch ? t[0].toUpperCase() + t.slice(1) : `${who()}, ${t}`;
    if (r.step === 'reply') { // the true answer shows only when the seeker cannot see the screen
      const { i } = r.pending, q = question(w, r.pending.q), p = r.pieces[i], a = q.answer(w, r.hider, p), left = r.cand.filter(c => q.answer(w, c, p) === a).length;
      return `<h2>${esc(q.text(w, p))}</h2><p>The seeker asks from ${esc(w.st[p.at].name)}.${G.watch ? ` Answering leaves ${left} of ${r.cand.length} stops.` : ` ${who()}, you can refuse.`}</p><div class="row end">${act('answer', G.watch ? 'Answer: ' + a : 'Answer', 'go')}${act('veto', 'Veto', 'pow')}</div>`;
    }
    if (r.step === 'keep') return `<div class="head"><h2>${head('keep one card')}</h2>${lastAnswer()}</div>${G.rules.no && r.log.at(-1).drew > 2 ? `<p class="hint">Answering No also earned you <b>${cardOf(r.hand.at(-1)).name}</b>.</p>` : ''}<div class="cards">${r.offer.map((c, k) => cardHtml(c, `data-keep="${k}"`)).join('')}</div>`;
    return `<div class="head"><h2>${head('play a curse?')}</h2>${act('hold', 'Not now', 'plain')}</div><div class="cards">${r.hand.filter((c, k) => playable(r, c) && r.hand.indexOf(c) === k).map(c => cardHtml(c, `data-play="${c}"`)).join('')}</div>`;
  }
  if (fleeing()) { // the hider's chance to move
    const dir = G.sel == null ? '' : heading(w, r.hider, G.sel), left = d => after(w, r, d).length, n = slips(w, r).length, far = legsOf(r.roll);
    return headRow(`Slip away?<small>at ${esc(w.st[r.hider].name)}</small>`, act('stay', 'Stay', n ? 'plain' : 'go'))
      + (G.sel == null ? (n ? `<div class="roll">${dieFace(r.roll)}<p><b>Up to ${far} ${far === 1 ? 'leg' : 'legs'}</b><small>Half your roll, rounded up. The seeker never sees it.</small></p></div><p class="hint">Tap a yellow stop to go there, or stay. The seeker learns only the direction.</p>` : '<p class="hint">The seeker blocks your only way out.</p>')
        : `<div class="end">${act('ok', `Go to ${esc(w.st[G.sel].name)}<small>The seeker learns: ${COMPASS[dir]}. ${left(dir)} possible stops</small>`, 'go wide')}${r.hand.includes('ghost') ? act('ghost', `${r.hand.includes('ghost') && cardOf('ghost').name !== CARDS.ghost.name ? 'Take the ' + cardOf('ghost').name.toLowerCase() : 'Use a Hidden ticket'}<small>The seeker learns no direction. ${left('')} possible stops</small>`, 'pow wide') : ''}</div>`);
  }
  if (G.net && r.step === 'slip') return `<h2>${who()} may slip away</h2><p>You will learn which direction they go, if they move.</p>${away()}`;
  if (G.watch) {
    const l = r.log.at(-1), n = r.cand.length, left = `<p>${n === 1 ? 'Only one possible stop left.' : n + ' possible stops left.'}</p>`;
    const title = G.q ? esc(G.q.text(w, r.pieces[G.active])) : !l ? 'The seeker is setting off' : l.type === 'ask' ? `${esc(l.name)}: ${l.answer}` : l.type === 'card' ? `You played ${cardOf(l.card).name}` : l.type === 'slip' ? (l.dir === null ? 'You stayed' : 'You slipped away') : `The seeker ${l.from === l.to ? 'stays at' : 'goes to'} ${esc(w.st[l.to].name)}`;
    return `<h2>${title}</h2>${G.q ? `<p>The seeker asks from ${esc(w.st[r.pieces[G.active].at].name)}.</p>${colourKey(G.q, r.pieces[G.active].at)}` : left}${G.net ? `<p class="hint">The seeker is ${r.step === 'ask' ? 'choosing a question' : 'travelling'}.</p>${away()}` : `<div class="row end">${act('hurry', 'Skip to the result', 'plain', G.hurry)}</div>`}`;
  }
  if (G.net && ['reply', 'keep', 'card'].includes(r.step)) return (r.step === 'reply' ? `<h2>${esc(G.q.text(w, r.pieces[G.active]))}</h2><p>Waiting for ${who()} to answer.</p>` : `<h2>${who()} is choosing a card</h2>${lastAnswer()}`) + away();
  const p = r.pieces[G.active], here = `${r.step === 'ask' ? 'Your question' : 'Your move'}<small>at ${esc(w.st[p.at].name)}</small>`;
  if (r.step === 'ask') {
    if (!r.pieces.some(x => w.questions.some(q => canAsk(w, r, x, q)))) return `<h2>${w.questions.some(q => spare(r, q)) ? 'No questions this turn' : 'You have used every question'}</h2><p>${slipNews()} ${r.cand.length === 1 ? 'Only one possible stop is left.' : r.cand.length + ' possible stops are left. Go and look.'}</p><div class="end">${act('skip', 'Go on', 'go wide')}</div>`;
    const tab = G.tab, list = w.questions.filter(q => q.group === tab && (q.line == null || q.ok(w, p)));
    return headRow(here, act('skip', 'Skip', 'plain')) + `<div class="tabs">${Object.entries(TABS).map(([g, [, icon]]) => `<button data-tab="${g}" aria-pressed="${tab === g}"${w.questions.some(q => q.group === g && canAsk(w, r, p, q)) ? '' : ' disabled'}><svg viewBox="0 0 24 24">${icon}</svg>${tabName(g)}</button>`).join('')}</div>`
      + (!tab ? `<p class="hint">${slipNews() || 'What do you want to ask about?'} ${repeats()}</p>` : `<div class="opts3${list.length > 6 ? ' many lots' : list.length > 4 ? ' many' : ''}">${list.map(q => { const ok = canAsk(w, r, p, q); return `<button data-q="${q.id}" aria-pressed="${G.q === q}"${ok ? '' : ' disabled'}>${q.line == null ? '' : `<i style="background:${w.map.lines[q.line].color}"></i>`}${q.name.replace(list.length > 4 ? / (line|Express)$/ : / line$/, '')}${ok ? (usesLeft(r, q) < 1 ? '<small>Repeat</small>' : '') : !spare(r, q) || cursed(r, q) || !q.why ? '' : `<small>${q.why}</small>`}</button>`; }).join('')}</div>`)
      + (tab === 'Surroundings' && !G.q ? `<p class="hint">${placeOf(p.at)}</p>` : colourKey(G.q, p.at))
      + (G.q ? `<div class="askrow"><p>${esc(G.q.text(w, p))}<small>The hider ${G.q.pay > 1 ? 'draws 2 cards, keeps 1' : 'draws 1 card'}${G.rules.no && G.q.yn ? ', 1 more for a No' : ''}</small></p>${act('ask', 'Ask', 'go')}</div>` : '');
  }
  const how = G.sel == null ? null : moves(w, r, p).get(G.sel), stuck = !moves(w, r, p).size, gone = ruledOut();
  return headRow(here, act('stay', 'Stay', stuck ? 'go' : 'plain')) + lastAnswer() + (how ? `<div class="end">${act('ok', `Go to ${esc(w.st[G.sel].name)}<small>${gone.has(G.sel) ? 'Ruled out' : 'The hider could be here'}. ${esc([...how].join(', '))}</small>`, 'go wide')}</div>` : stuck ? `<p class="hint">Missed the connection. Stay put this turn.</p>` : `<p class="hint">Tap a stop to travel there.</p><p class="keys"><span><i></i>Could be here</span><span><i class="no"></i>Ruled out</span></p>`);
}
// Online: say who has dropped, and offer a way out.
const away = () => { const off = G.players.filter(p => !p.online).map(p => esc(p.name)); return off.length ? `<p class="hint">${off.join(' and ')} lost the connection. Their place is kept.</p><div class="row end">${act('endgame', 'End this match', 'plain')}</div>` : ''; };
function curses() { // what the seeker is suffering right now
  const r = G.r, out = [];
  if (!r || G.phase !== 'seek') return '';
  for (const [g, until] of Object.entries(r.bans)) { const last = until; if (last > r.turn || (last === r.turn && r.step === 'ask')) out.push(`${g === 'all' ? 'No questions' : `No ${tabName(g).toLowerCase()} questions`} ${last > r.turn ? 'until turn ' + (last + 1) : 'this turn'}`); }
  if (r.stuck === r.turn) out.push('The seeker cannot move this turn');
  return out.map(t => `<p>${t}</p>`).join('');
}
function open(what) { // everything that is not needed for the current step
  const { r, w } = G, m = w.map, close = act('shut', 'Close', 'wide');
  const log = () => [...r.log].reverse().map(l => l.type === 'slip' ? `<li><span>${l.turn}</span><span class="c">${l.dir === null ? 'The hider stayed' : l.dir ? `The hider went ${COMPASS[l.dir]}` : 'The hider slipped away, direction hidden'}</span></li>` : l.type === 'card' ? `<li><span>${l.turn}</span><span class="c">${cardOf(l.card).name}</span></li>` : l.type === 'ask' ? `<li class="big"><span>${l.turn}</span><span>${esc(l.text)}<small>At ${esc(w.st[l.at].name)}</small></span><b>${l.answer}</b></li>` : `<li><span>${l.turn}</span><span>${l.from === l.to ? 'Stayed' : 'Went to ' + esc(w.st[l.to].name)}</span></li>`).join('');
  const mine = r && (G.net ? G.me === G.turnOf : G.players[G.turnOf].human);
  $('#drawer').innerHTML = what === 'clues' ? `<h2>Clues and moves</h2><p class="note">Numbers show the turn.</p>${r?.log.length ? `<ul id="log">${log()}</ul>` : '<p>Nothing yet.</p>'}${close}`
    : what === 'cards' ? `<h2>${mine ? is(G.turnOf, 'Your cards', 'Cards held by ' + who()) : 'The hider\'s cards'}</h2>${mine ? (r.hand.length ? `<div class="cards">${r.hand.map(c => cardHtml(c)).join('')}</div>` : '<p>None yet. Each answer earns one.</p>') : `<p>The hider holds ${r.hand.length || 'no'} ${r.hand.length === 1 ? 'card' : 'cards'}. You see a card when it is played.</p>`}${close}`
    : `<h2>${esc(m.name)}</h2>${m.words?.net ? `<p class="note">${m.words.net}</p>` : ''}<div class="key">${Object.entries(m.terrain).map(([k, t]) => `<span><i style="background:${LOOK[k]}"></i>${esc(t)}</span>`).join('')}</div>${G.phase === 'seek' && !G.watch ? `<label class="check"><input type="checkbox" id="auto"${G.auto ? ' checked' : ''}>Fade ruled-out stops for me</label>${G.auto ? '' : '<p class="note">Tap any stop on the map to fade it yourself.</p>'}` : ''}<div class="row"><button data-rules>How to play</button>${act('quit', 'Leave the game')}</div>${close}`;
  const d = $('#drawer'); if (!d.open) d.showModal();
}
// The time to beat: the first hider's in a match, or your own best on this map when playing alone.
const recordKey = () => [cfg.map, cfg.mode, cfg.mode === 'seek' && cfg.level === 'normal' ? '' : cfg.level].join(), records = () => Net.store('atlas-best-2') || {};
const toBeat = () => { const x = G.solo ? +records()[recordKey()] : G.results[0] && G.results[0].turn + G.results[0].bonus; return x ? `${G.solo ? 'Your best' : 'To beat'}: turn ${x}` : ''; };
function draw() {
  const { r, w } = G, m = w.map, turn = r ? (r.over ? r.over.turn : r.turn) : 0, clues = r?.log.filter(l => l.type === 'ask').length;
  $('#bar').innerHTML = `<div class="turn"><b>${turn ? 'Turn ' + turn : esc(m.name)}</b>${G.phase !== 'done' && toBeat() ? `<small>${toBeat()}</small>` : ''}</div>${r ? act('clues', `Clues <b>${clues}</b>`) + (G.phase === 'seek' ? act('hand', `Cards <b>${r.hand.length}</b>`) : '') : ''}<button id="menu" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>`;
  $('#hexes').innerHTML = stopsLeft() + curses(); $('#info').hidden = true;
  const box = $('#sheet'), focus = document.activeElement?.id, along = box.querySelector('.lots')?.scrollLeft; box.className = G.phase; box.innerHTML = sheet(); box.scrollTop = 0; if (along && box.querySelector('.lots')) box.querySelector('.lots').scrollLeft = along; if (focus && box.contains(document.getElementById(focus))) document.getElementById(focus).focus({ preventScroll: true });
  const all = w.st.map(s => s.id), can = legal();
  const out = G.phase === 'done' ? new Set() : G.phase === 'hide' ? new Set(can ? all.filter(i => !can.has(i)) : []) : ruledOut();
  const tokens = r ? r.pieces.map((p, i) => ({ at: p.at, color: RED, big: G.phase === 'seek' })) : [{ at: w.start, color: RED }];
  if (r && (G.phase === 'done' || G.watch || fleeing())) tokens.push({ at: r.hider, hider: true });
  if (G.phase === 'hide' && G.sel != null) tokens.push({ at: G.sel, hider: true });
  const q = G.phase === 'seek' ? G.q : null, p = r?.pieces[G.active], place = q ? q.group === 'Surroundings' : G.phase === 'seek' && !G.watch && r.step === 'ask' && G.tab === 'Surroundings';
  view.update({ can: G.phase === 'hide' && G.sel != null ? new Set([...can]) : can, out, gone: !fleeing(), sel: G.sel, tokens,
    from: G.phase === 'hide' || !can ? null : fleeing() ? r.hider : p.at,
    layer: G.phase === 'hide' || place ? 'terrain' : '', tags: q ? compare(q, p.at)?.tags : null,
    // On a globe a radar range is no circle and "nearer" has no straight edge, so light up the stops instead.
    glow: m.places && (q?.km || (q?.id === 'thermo' && p.prev != null)) ? new Set(all.filter(i => ['Yes', 'Warmer'].includes(q.answer(w, i, p)))) : null,
    line: q?.line ?? null, ring: q?.km && !m.places ? { at: p.at, km: q.km } : null, split: q?.id === 'ns' || q?.id === 'ew' ? { at: p.at, axis: q.id } : q?.id === 'thermo' && !m.places && p.prev != null ? { a: p.prev, b: p.at } : null,
    trails: G.phase === 'done' ? r.pieces.map((p, i) => ({ color: RED, stops: [w.start, ...r.log.filter(l => l.type === 'move' && l.seeker === i).map(l => l.to)] })).concat({ color: '#2c2f38', stops: r.trail }) : [] });
  // Move the map only when the step changes, to what that step is about.
  const key = [G.turnOf, G.phase, turn, r?.step === 'move' && !G.watch ? 'move' + G.active : fleeing() ? 'slip' : 'ask'].join();
  if (key !== G.frame) { G.frame = key; view.held = false; view.frame(G.phase === 'seek' ? [...new Set([...all.filter(i => !out.has(i)), ...tokens.map(t => t.at), ...(can || [])])] : all); }
}
$('#game').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const { r, w } = G, d = b.dataset;
  if (d.tab) { G.tab = G.tab === d.tab ? null : d.tab; const l = w.questions.filter(q => q.group === G.tab && canAsk(w, r, r.pieces[G.active], q)); G.q = l.length === 1 ? l[0] : null; return draw(); }
  if (d.q) { G.q = w.questions.find(q => q.id === d.q); return draw(); }
  if (G.net && (d.keep || d.play)) return void Net.send(d.keep ? { t: 'keep', k: +d.keep } : { t: 'card', id: d.play });
  if (d.keep) { keep(r, +d.keep); return hiderStep(); }
  if (d.play) { playCard(r, d.play); return hiderStep(); }
  const wire = G.net && { answer: { t: 'reply', veto: false }, veto: { t: 'reply', veto: true }, hold: { t: 'card', id: null }, ask: { t: 'ask', i: G.active, q: G.q?.id }, skip: { t: 'ask', q: null }, next: { t: 'next' }, again: { t: 'again' }, endgame: { t: 'lobby' } }[b.id];
  if (wire) { if (b.id === 'ask' || b.id === 'skip') G.tab = null; return void Net.send(wire); }
  switch (b.id) {
    case 'clues': return open('clues');
    case 'hand': return open('cards');
    case 'menu': return open('menu');
    case 'answer': reply(w, r, false, G.rules); return hiderStep();
    case 'veto': reply(w, r, true, G.rules); return hiderStep();
    case 'hold': playCard(r, null); return hiderStep();
    case 'ok': return confirmStop();
    case 'stay': return confirmStop(true);
    case 'ghost': return confirmStop(false, true);
    case 'ask': G.tab = null; if (ask(w, r, G.active, G.q)) hiderTurn(); return;
    case 'skip': G.q = null; G.tab = null; ask(w, r, 0, null); hiderTurn(); return;
    case 'hurry': G.hurry = true; return !G.resume ? draw() : r.step === 'slip' ? slipAway() : hiderStep();
    case 'next': G.turnOf++; return startRound();
    case 'again': return startMatch();
    case 'quit': return leave();
    case 'zin': view.held = true; return view.zoom(.65);
    case 'zout': view.held = true; return view.zoom(1.5);
    case 'zfit': return view.whole();
  }
});
function leave() { if (Net.live) Net.leave(); $('#lobby').hidden = true; $('#toast').hidden = true; if (G) { G.id = 0; G.r = null; } $('#drawer').close(); $('#game').hidden = true; $('#setup').hidden = false; drawSetup(); }
$('#drawer').addEventListener('click', e => { if (e.target.id === 'shut' || e.target === e.currentTarget) $('#drawer').close(); else if (e.target.id === 'quit') leave(); });
$('#drawer').addEventListener('change', e => { if (e.target.id === 'auto') { G.auto = e.target.checked; if (!G.auto) G.marks = new Set(G.w.st.map(s => s.id).filter(i => !G.r.cand.includes(i))); draw(); open('menu'); } });

/* online: this page shows the part of the match its player may see */
let room = null;
function toast(text, stay) { const t = $('#toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); if (!stay) toast.t = setTimeout(() => { t.hidden = true; }, 3500); }
function online(how, arg) {
  room = null; G = null; $('#code').value = ''; toast('Connecting…', true);
  Net[how]({
    state(v) { room = v; v.phase === 'lobby' ? drawLobby() : drawMatch(v); },
    error: t => toast(t), gone(t) { leave(); toast(t); }, link(ok) { ok ? $('#toast').textContent === 'Connecting…' && ($('#toast').hidden = true) : toast('Connecting…', true); }
  }, cfg.nick, arg);
}
function joinOnline(text) {
  const code = (String(text).toUpperCase().match(/([A-Z]{6})\s*$/) || [])[1];
  code ? online('join', code) : toast('A code is six letters, like KMTRBA.');
}
function drawLobby() {
  const m = room, host = m.me === 0, map = MAPS.find(x => x.id === m.cfg.map), link = Net.link(m.code), typing = document.activeElement?.id === 'nick' ? $('#nick') : null; G = null;
  $('#setup').hidden = true; $('#game').hidden = true; if ($('#drawer').open) $('#drawer').close(); const el = $('#lobby'); el.hidden = false;
  const half = typing && [typing.value, typing.selectionStart];
  el.innerHTML = `<div class="box"><p>Game code</p><p class="code">${m.code}</p><div class="row"><button class="go" id="share">Invite a friend</button><button id="copy">Copy ${link ? 'link' : 'code'}</button></div></div>
    <div class="box"><h2>Players</h2><label class="note" for="nick">Your name</label><input id="nick" maxlength="18" autocomplete="nickname" value="${esc(m.players[m.me].name)}"><ul class="people">${m.players.map((p, i) => `<li class="${p.online ? '' : 'off'}">${esc(p.name)}<small>${[i === m.me ? 'you' : '', i === 0 ? 'host' : '', p.online ? '' : 'offline'].filter(Boolean).join(', ')}</small></li>`).join('')}</ul><p class="note">You take turns to hide. The host hides first.</p></div>
    <div class="box"><h2>${esc(map.name)}</h2>${host ? `<div class="set"><label for="lmap">Map</label><select id="lmap">${MAPS.map(x => `<option value="${x.id}"${x === map ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div class="set"><label for="ledge">Rules</label><select id="ledge">${options(EDGES, m.cfg.edge)}</select></div><p class="note">${edgeText(m.cfg.edge)}</p><p class="note">The game runs on your device, so keep it open while you play.</p>` : `<p>${edgeText(m.cfg.edge)}</p><p class="note">The host picks the map and the rules.</p>`}</div>
    <div class="start">${host ? `<button class="go" id="lstart"${m.players.length < 2 ? ' disabled' : ''}>${m.players.length < 2 ? 'Waiting for a player' : 'Start'}</button>` : '<p class="wait">Waiting for the host to start.</p>'}<button class="plain" id="lleave">Leave</button></div>`;
  if (half) { const n = $('#nick'); n.value = half[0]; n.focus(); n.setSelectionRange(half[1], half[1]); }
}
$('#lobby').addEventListener('change', e => {
  if (e.target.id === 'nick') { cfg.nick = e.target.value.trim(); save(); e.target.blur(); return Net.rename(cfg.nick); }
  const c = { ...room.cfg }; if (e.target.id === 'lmap') c.map = e.target.value; if (e.target.id === 'ledge') c.edge = e.target.value; Net.send({ t: 'cfg', cfg: c });
});
$('#lobby').addEventListener('click', async e => {
  const id = e.target.closest('button')?.id, link = Net.link(room?.code), text = `Play Atlas at Large with me. The code is ${room?.code}.`;
  if (id === 'lstart') Net.send({ t: 'start' });
  if (id === 'lleave') leave();
  if (id === 'share') { if (navigator.share) return navigator.share(link ? { title: 'Atlas at Large', text, url: link } : { title: 'Atlas at Large', text }).catch(() => {}); }
  if (id === 'share' || id === 'copy') { const what = link || room.code; try { await navigator.clipboard.writeText(what); toast(link ? 'Invite link copied' : 'Code copied'); } catch { toast(what, true); } }
});
function drawMatch(m) {
  const w = world(m.cfg.map), r = m.r;
  if (!G || G.w !== w) { $('#setup').hidden = true; $('#lobby').hidden = true; $('#game').hidden = false; view?.destroy(); view = new MapView($('#map'), w, pick); G = { net: true, auto: true, marks: new Set(), frame: '' }; }
  if (G.round !== m.round || G.phase !== m.phase) { Object.assign(G, { sel: null, q: null, tab: null }); if (G.round !== m.round) Object.assign(G, { active: 0, marks: new Set(), frame: '' }); if ($('#drawer').open) $('#drawer').close(); }
  const was = G.r, mine = m.me === m.turnOf;
  Object.assign(G, { w, r, me: m.me, turnOf: m.turnOf, nextUp: m.nextUp, round: m.round, players: m.players.map(p => ({ ...p, human: true })), results: m.results, last: m.last, phase: m.phase, rules: rulesFor(m.cfg.edge), watch: mine, resume: mine });
  if (r) {
    if (r.pending) { G.q = question(w, r.pending.q); G.active = r.pending.i; } else if (r.step !== 'ask' || was?.step !== 'ask' || mine) G.q = null;
    if (r.step === 'move' && r.pieces[G.active].moved) { G.active = Math.max(0, r.pieces.findIndex(p => !p.moved)); G.sel = null; }
    if (G.sel != null && !legal()?.has(G.sel)) G.sel = null;
  }
  draw();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) Net.wake(); });
window.atlasJoin = code => { cfg.mode = 'online'; drawSetup(); joinOnline(code); };
window.atlasBack = () => { // the phone's Back button (see install.js): true means it did something
  const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; }
  if (!$('#game').hidden) { open('menu'); return true; }
  if (!$('#lobby').hidden) { leave(); return true; }
  return false;
};
drawSetup();
function invited() { const m = location.hash.match(/^#join=([A-Za-z]{6})$/); if (m) { history.replaceState(history.state, '', location.pathname); if (Net.live && room?.code === m[1].toUpperCase()) return; if (!$('#game').hidden || !$('#lobby').hidden) leave(); atlasJoin(m[1]); } }
window.addEventListener('hashchange', invited); invited();
}
