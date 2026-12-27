// Setup, turns and screens.
{
const $ = s => document.querySelector(s), worlds = {}, world = id => worlds[id] ||= buildWorld(MAPS.find(m => m.id === id));
const COLORS = ['#d93a2b', '#3450c4', '#8a3aa3'], CREW = ['Red', 'Blue', 'Violet'];
const HELP = { Radar: 'Is the hider within a set distance?', Terrain: 'Same kind of terrain as here?', Density: 'Busier or quieter than here?', Water: 'Nearer to the water than I am?', Thermometer: 'Did my last leg bring me closer?', 'North or south, east or west': 'Which way from here?', 'Same line': 'On a line that also stops here?' };
$('#chelp').innerHTML = Object.values(CARDS).map(c => `<li><b>${c.name}:</b> ${c.text}${c.match ? ' Only in Both and Group games.' : ''}</li>`).join('');
$('#qhelp').innerHTML = Object.entries(HELP).map(([a, b]) => `<li><b>${a}:</b> ${b}</li>`).join('');

/* setup */
const PLAY = { seek: ['Seek', 'Find the computer'], hide: ['Hide', 'The computer looks for you'], both: ['Both', 'One round each'], group: ['Group', 'Pass one device around'], online: ['Online', 'Invite friends with a code or a link'] };
const SOLO = { seek: [['Computer', false], ['You', true]], hide: [['You', true], ['Computer', false]], both: [['Computer', false], ['You', true]] };
let cfg = { nick: '', mode: 'seek', map: 'london', seekers: 2, turns: null, skill: 'relaxed', players: [{ name: 'Player 1', human: true }, { name: 'Player 2', human: true }] };
try { const c = JSON.parse(localStorage.getItem('atlas-hunt-2')); if (c && MAPS.some(m => m.id === c.map) && c.players?.length > 1 && c.players.length < 7) cfg = { ...cfg, ...c }; if (!PLAY[cfg.mode]) cfg.mode = 'seek'; } catch { /* storage is optional */ }
const save = () => { try { localStorage.setItem('atlas-hunt-2', JSON.stringify(cfg)); } catch { /* storage is optional */ } };
const best = () => turnsFor(world(cfg.map).map, cfg.seekers), limit = () => cfg.turns ?? best();
$('#maps').innerHTML = MAPS.map(m => `<button class="mapcard" data-map="${m.id}"><svg viewBox="0 0 ${m.width} ${m.height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${baseSvg(world(m.id), 'land-' + m.id, false)}${linesSvg(world(m.id), linkList(world(m.id)))}</svg><div><b>${m.name}</b><small>${m.kind}, ${m.size}</small></div></button>`).join('');
function drawSetup() {
  document.querySelectorAll('.mapcard').forEach(b => b.setAttribute('aria-pressed', b.dataset.map === cfg.map));
  $('#modes').innerHTML = Object.entries(PLAY).map(([k, [a, b]]) => `<button data-mode="${k}" aria-pressed="${cfg.mode === k}"><b>${a}</b><small>${b}</small></button>`).join('');
  $('#group').hidden = cfg.mode !== 'group'; $('#skillRow').hidden = cfg.mode === 'seek' || cfg.mode === 'online'; $('#online').hidden = cfg.mode !== 'online';
  const back = Net.saved(); $('#rejoin').hidden = !back; if (back) $('#rejoin').textContent = `Back to game ${back.code}`;
  $('#start').textContent = cfg.mode === 'online' ? 'Create a game' : 'Start';
  $('#players').innerHTML = cfg.players.map((p, i) => `<div class="player"><b>${i + 1}</b><input id="name${i}" data-i="${i}" maxlength="18" aria-label="Name of player ${i + 1}" value="${esc(p.name)}"><select id="kind${i}" data-i="${i}" aria-label="Who plays ${i + 1}"><option value="1"${p.human ? ' selected' : ''}>Person</option><option value=""${p.human ? '' : ' selected'}>Computer</option></select><button data-del="${i}" aria-label="Remove player ${i + 1}"${cfg.players.length < 3 ? ' disabled' : ''}>×</button></div>`).join('');
  $('#addPlayer').disabled = cfg.players.length > 5; $('#nSeekers').textContent = cfg.seekers; $('#nTurns').textContent = limit(); $('#skill').value = cfg.skill;
  $('#turnNote').textContent = `Suggested for this map: ${best()} turns. Lasting them all is meant to be hard for the hider.`;
  save();
}
$('#setup').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mode) cfg.mode = b.dataset.mode;
  else if (b.dataset.map) { cfg.map = b.dataset.map; cfg.turns = null; }
  else if (b.dataset.del) cfg.players.splice(+b.dataset.del, 1);
  else if (b.id === 'addPlayer') cfg.players.push({ name: 'Player ' + (cfg.players.length + 1), human: true });
  else if (b.dataset.step) { const [k, d] = b.dataset.step.split(','); if (k === 'seekers') { cfg.seekers = Math.min(3, Math.max(1, cfg.seekers + +d)); cfg.turns = null; } else cfg.turns = Math.min(15, Math.max(3, limit() + +d)); }
  else if (b.id === 'start') return cfg.mode === 'online' ? online('host', { map: cfg.map, seekers: cfg.seekers, turns: cfg.turns }) : startMatch();
  else if (b.id === 'join') return joinOnline($('#code').value); else if (b.id === 'rejoin') return online('resume'); else return;
  drawSetup();
});
$('#players').addEventListener('input', e => { const p = cfg.players[e.target.dataset.i]; if (e.target.tagName === 'INPUT') p.name = e.target.value; else { p.human = !!e.target.value; if (/^(Computer|You|Player \d)$/.test(p.name)) p.name = p.human ? 'Player ' + (+e.target.dataset.i + 1) : 'Computer'; drawSetup(); } save(); });
$('#skill').addEventListener('change', e => { cfg.skill = e.target.value; save(); });
document.addEventListener('click', e => { if (e.target.closest('[data-rules]')) $('#rules').showModal(); });
$('#closeRules').onclick = () => $('#rules').close();

/* match */
let G = null, view = null;
const is = (i, you, other) => (G.net ? i === G.me : cfg.mode !== 'group' && G.players[i].human) ? you : other; // wording for the solo modes
const person = p => p.human, name = i => G.players[i].name.trim() || 'Player ' + (i + 1);
function startMatch() {
  const w = world(cfg.map);
  G = { w, rules: { ...RULES, seekers: cfg.seekers, turns: limit(), bonus: cfg.mode === 'both' || cfg.mode === 'group' }, solo: cfg.mode === 'seek' || cfg.mode === 'hide', players: SOLO[cfg.mode]?.map(([name, human]) => ({ name, human })) || cfg.players.map(p => ({ ...p })), skill: SKILL[cfg.skill], turnOf: 0, results: [], auto: true, id: Math.random() };
  $('#setup').hidden = true; $('#game').hidden = false;
  view?.destroy(); view = new MapView($('#map'), w, pick); G.frame = '';
  startRound();
}
function startRound() {
  Object.assign(G, { aim: false, resume: null, phase: 'hide', r: null, sel: null, q: null, tab: null, active: 0, marks: new Set(), hurry: false }); $('#info').hidden = true;
  const hider = G.players[G.turnOf], others = G.players.filter((_, i) => i !== G.turnOf);
  G.watch = !others.some(person); // nobody on the team is a person: the computer seeks
  if (!hider.human) return begin(chooseHide(G.w, G.rules));
  if (!G.watch) return pass(`${name(G.turnOf)} hides next`, 'Everyone else, look away.', `I'm ${name(G.turnOf)}`, draw);
  draw();
}
function begin(stop) {
  G.r = newRound(G.w, G.rules, stop); G.phase = 'seek'; G.sel = null;
  $('#info').hidden = true; document.activeElement?.blur(); // leave no trace of the hiding place for the seekers
  if (G.players[G.turnOf].human && !G.watch) return pass('Hand over to the seekers', `${name(G.turnOf)} is hidden.`, 'Start seeking', draw);
  draw(); if (G.watch) computerTurn();
}
function pass(title, text, button, then) {
  const p = $('#pass'); p.innerHTML = `<h1>${esc(title)}</h1><p>${esc(text)}</p><button class="go">${esc(button)}</button>`; p.hidden = false;
  p.querySelector('button').onclick = () => { p.hidden = true; then(); }; p.querySelector('button').focus();
}
// The hider's part of a turn: resolves once the answer is given and any card is played.
function hiderTurn() { return new Promise(f => { G.resume = f; hiderStep(); }); }
function hiderStep() {
  const { r, w } = G;
  if (!G.players[G.turnOf].human || G.hurry) hiderPlays(w, r);
  else if (r.step === 'reply' && !r.hand.includes('veto')) reply(w, r, false);
  if (r.step !== 'reply') G.q = null;
  G.aim = false; draw();
  if (r.step === 'move') { const f = G.resume; G.resume = null; f?.(); }
}
async function computerTurn() {
  const id = G.id, r = G.r, w = G.w, wait = ms => new Promise(f => setTimeout(f, G.hurry ? 0 : ms)), gone = () => G.id !== id || G.r !== r;
  await wait(900);
  while (!r.over && !gone()) {
    const c = chooseQuestion(w, r, Math.random, G.skill), n = r.log.length;
    if (c) { G.active = c.i; ask(w, r, c.i, c.q); G.q = c.q; draw(); await wait(1100); if (gone()) return; } else ask(w, r, 0, null);
    await hiderTurn(); if (gone()) return;
    if (r.log.length > n) await wait(1700); if (gone()) return;
    for (let i = 0; i < r.pieces.length && !r.over; i++) { G.active = i; travel(w, r, G.rules, i, chooseMove(w, r, i, Math.random, G.skill)); draw(); await wait(1000); if (gone()) return; }
  }
  if (!gone()) finish();
}
function finish() {
  const o = G.r.over;
  if (!G.results.some(x => x.i === G.turnOf)) G.results.push({ i: G.turnOf, found: o.found, turn: o.turn, bonus: o.bonus, left: o.left, stop: G.w.st[G.r.hider].name });
  G.phase = 'done'; $('#info').hidden = true; G.q = null; G.sel = null; G.last = G.solo || !o.found || G.turnOf === G.players.length - 1; draw();
}
const legal = () => G.phase === 'hide' ? (G.net && G.me !== G.turnOf ? null : new Set(hidingSpots(G.w, G.rules)))
  : G.phase === 'seek' && !G.watch && G.r.step === 'move' && !G.r.pieces[G.active].moved ? new Set(moves(G.w, G.r, G.r.pieces[G.active]).keys()) : null;
function pick(i) {
  if (legal()?.has(i)) { if (G.sel === i) return confirmStop(); G.sel = i; draw(); }
  else if (G.phase === 'seek' && !G.watch && !G.auto) { G.marks.has(i) ? G.marks.delete(i) : G.marks.add(i); draw(); }
  about(i);
}
function confirmStop(stay) {
  if (G.net) { const m = G.phase === 'hide' ? { t: 'hide', stop: G.sel } : { t: 'move', i: G.active, to: stay ? G.r.pieces[G.active].at : G.sel }; G.sel = null; return void Net.send(m); }
  if (G.phase === 'hide') return begin(G.sel);
  const r = G.r, i = G.active; if (!travel(G.w, r, G.rules, i, stay ? r.pieces[i].at : G.sel)) return;
  G.sel = null; if (r.over) return finish();
  G.active = r.step === 'move' ? r.pieces.findIndex(p => !p.moved) : 0; draw();
}
function about(i) { // one line about a stop you tapped
  const s = G.w.st[i], el = $('#info'); el.hidden = false;
  el.innerHTML = `<b>${esc(s.name)}</b> ${esc(G.w.map.terrain[s.terrain])}, density ${s.density}`;
}

/* one step at a time */
const act = (id, label, cls = '', off = false) => `<button id="${id}" class="${cls}"${off ? ' disabled' : ''}>${label}</button>`;
const cardHtml = (id, attr) => { const c = CARDS[id], tag = attr ? 'button' : 'div'; return `<${tag} class="card ${c.kind.toLowerCase()}" ${attr || ''}><b>${c.name}</b><small>${c.text}</small></${tag}>`; };
const TABS = { Radar: ['Radar', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12l6-6"/>'], Surroundings: ['Place', '<path d="M3 20h18M5 20V9l5-4 5 4v11M15 12h5v8"/>'], Direction: ['Direction', '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'], Transit: ['Line', '<path d="M4 18L10 9h5l5-5"/><circle cx="10" cy="9" r="2"/><circle cx="15" cy="9" r="2"/>'] };
const who = () => esc(name(G.turnOf)), lastAnswer = () => { const l = G.r.log.filter(x => x.type === 'ask').at(-1); return l && l.turn === G.r.turn ? `<p class="said">${esc(l.name)} <b>${l.answer}</b></p>` : ''; };
function crewRow(title, extra = '') { // who is acting; tap another pawn to switch
  const { r } = G;
  return `<div class="head">${r.pieces.length > 1 ? r.pieces.map((p, i) => `<button class="pawn" data-crew="${i}" style="--c:${COLORS[i]}" aria-label="${CREW[i]}" aria-pressed="${i === G.active}"${p.moved ? ' disabled' : ''}><svg viewBox="-13 -34 26 40">${pawn(COLORS[i])}</svg></button>`).join('') : ''}<h2>${title}</h2>${extra}</div>`;
}
function sheet() {
  const { r, w } = G, m = w.map;
  if (G.net && G.phase === 'hide' && G.me !== G.turnOf) return `<h2>${who()} is hiding</h2><p>You start looking as soon as they have picked a stop.</p>${away()}`;
  if (G.phase === 'hide') return `<h2>${is(G.turnOf, 'Pick a hiding place', who() + ', pick a hiding place')}</h2>${G.sel == null ? `<p>Tap a yellow stop. You stay there for all ${G.rules.turns} turns.</p>` : `<div class="end">${act('ok', 'Hide in ' + esc(w.st[G.sel].name), 'go wide')}</div>`}`;
  if (G.phase === 'done') {
    const o = r.over, at = esc(w.st[r.hider].name), t = G.turnOf, win = rank(G.results)[0], tie = G.results.some(x => x !== win && x.turn + x.bonus === win.turn + win.bonus);
    const lead = o.found ? `${is(t, 'You were', who() + ' was')} found at ${at} on turn ${o.turn}` : `${who()} lasted all ${o.turn} turns at ${at}`;
    const verdict = G.solo ? (o.found === (cfg.mode === 'seek') ? 'You win!' : 'The computer wins') : !G.last ? `${is(G.net ? G.nextUp : t + 1, 'You hide', esc(name(G.net ? G.nextUp : t + 1)) + ' hides')} next` : o.found ? `${is(win.i, 'You win', esc(name(win.i)) + ' wins')} the match` : `${is(t, 'You win', who() + ' wins')} the match`;
    return `<h2>${verdict}</h2><p>${lead}.${o.bonus && !G.solo ? ` Bonus turns make it ${o.turn + o.bonus}.` : ''}${G.last && o.found && tie ? ' It was a tie on turns, settled by who left more possible stops.' : ''}</p>`
      + (G.solo || G.results.length < 2 ? '' : `<table>${rank(G.results).map((x, i) => `<tr class="${G.last && !i ? 'win' : ''}"><td>${esc(name(x.i))}</td><td>${esc(x.stop)}</td><td>${x.found ? 'Turn ' + (x.turn + x.bonus) : 'Never found'}</td></tr>`).join('')}</table>`)
      + `<div class="row end">${G.last ? act('again', 'Play again', 'go') + act(G.net ? 'endgame' : 'quit', 'Change setup') : act('next', 'Next round', 'go')}</div>`;
  }
  if (G.resume && G.players[G.turnOf].human && ['reply', 'keep', 'card'].includes(r.step)) {
    const head = t => G.watch ? t[0].toUpperCase() + t.slice(1) : `${who()}, ${t}`;
    if (r.step === 'reply') { // the true answer shows only when no person on the seeking team can see the screen
      const { i } = r.pending, q = question(w, r.pending.q), p = r.pieces[i], a = q.answer(w, r.hider, p), left = r.cand.filter(c => q.answer(w, c, p) === a).length;
      return `<h2>${esc(q.text(w, p))}</h2><p>${CREW[i]} asks from ${esc(w.st[p.at].name)}.${G.watch ? ` Answering leaves ${left} of ${r.cand.length} stops.` : ` ${who()}, you can refuse.`}</p><div class="row end">${act('answer', G.watch ? 'Answer: ' + a : 'Answer', 'go')}${act('veto', 'Veto', 'pow')}</div>`;
    }
    if (r.step === 'keep') return `<div class="head"><h2>${head('keep one card')}</h2>${lastAnswer()}</div><div class="cards">${r.offer.map((c, k) => cardHtml(c, `data-keep="${k}"`)).join('')}</div>`;
    if (G.aim) return `<h2>${head('who gets stuck?')}</h2><div class="row end">${r.pieces.map((p, i) => `<button data-aim="${i}">${CREW[i]}, at ${esc(w.st[p.at].name)}</button>`).join('')}</div>`;
    return `<div class="head"><h2>${head('play a curse?')}</h2>${act('hold', 'Not now', 'plain')}</div><div class="cards">${r.hand.filter((c, k) => playable(r, c) && r.hand.indexOf(c) === k).map(c => cardHtml(c, `data-play="${c}"`)).join('')}</div>`;
  }
  if (G.watch) {
    const l = r.log.at(-1), n = r.cand.length, left = `<p>${n === 1 ? 'Only one possible stop left.' : n + ' possible stops left.'}</p>`;
    const title = G.q ? esc(G.q.text(w, r.pieces[G.active])) : !l ? 'The seekers are setting off' : l.type === 'ask' ? `${esc(l.name)}: ${l.answer}` : l.type === 'card' ? `You played ${CARDS[l.card].name}` : `${CREW[l.seeker]} ${l.mode === 'stay' ? 'stays at' : 'goes to'} ${esc(w.st[l.to].name)}`;
    return `<h2>${title}</h2>${G.q ? `<p>${CREW[G.active]} asks from ${esc(w.st[r.pieces[G.active].at].name)}.</p>` : left}${G.net ? `<p class="hint">The seekers ${r.step === 'ask' ? 'are choosing a question' : 'are travelling'}.</p>${away()}` : `<div class="row end">${act('hurry', 'Skip to the result', 'plain', G.hurry)}</div>`}`;
  }
  if (G.net && ['reply', 'keep', 'card'].includes(r.step)) return (r.step === 'reply' ? `<h2>${esc(G.q.text(w, r.pieces[G.active]))}</h2><p>Waiting for ${who()} to answer.</p>` : `<h2>${who()} is choosing a card</h2>${lastAnswer()}`) + away();
  const p = r.pieces[G.active], here = `${r.step === 'ask' ? CREW[G.active] + ' asks' : 'Move ' + CREW[G.active]}<small>at ${esc(w.st[p.at].name)}</small>`;
  if (r.step === 'ask') {
    if (!r.pieces.some(x => w.questions.some(q => canAsk(w, r, x, q)))) return `<h2>No questions this turn</h2><p>Nothing can be asked right now.</p><div class="end">${act('skip', 'Go on', 'go wide')}</div>`;
    const tab = G.tab, list = w.questions.filter(q => q.group === tab);
    return crewRow(here, act('skip', 'Skip', 'plain')) + `<div class="tabs">${Object.entries(TABS).map(([g, [t, icon]]) => `<button data-tab="${g}" aria-pressed="${tab === g}"${w.questions.some(q => q.group === g && canAsk(w, r, p, q)) ? '' : ' disabled'}><svg viewBox="0 0 24 24">${icon}</svg>${t}</button>`).join('')}</div>`
      + (!tab ? '<p class="hint">What do you want to ask about?</p>' : `<div class="opts3">${list.map(q => { const ok = canAsk(w, r, p, q); return `<button data-q="${q.id}" aria-pressed="${G.q === q}"${ok ? '' : ' disabled'}>${q.name}${ok || usesLeft(r, q) < 1 || cursed(r, q) ? '' : `<small>${q.why}</small>`}</button>`; }).join('')}</div>`)
      + (G.q ? `<div class="askrow"><p>${esc(G.q.text(w, p))}<small>The hider ${G.q.pay > 1 ? 'draws 2 cards, keeps 1' : 'draws 1 card'}</small></p>${act('ask', 'Ask', 'go')}</div>` : '');
  }
  const how = G.sel == null ? null : moves(w, r, p).get(G.sel), t = p.tickets, stuck = p.stuck === r.turn;
  const cost = how && (how === 'local' ? `${m.modes.local[0]}, free` : `${m.modes[how][0]}, ${t[how] - 1} ${t[how] === 2 ? 'ticket' : 'tickets'} left after this`);
  return crewRow(here, act('stay', 'Stay', stuck ? 'go' : 'plain')) + lastAnswer() + (how ? `<div class="end">${act('ok', `Go to ${esc(w.st[G.sel].name)}<small>${esc(cost)}</small>`, 'go wide')}</div>` : stuck ? '<p class="hint">Missed the connection. Stay put this turn.</p>' : `<p class="hint">Tap a yellow stop. Tickets: ${t.line} ${m.modes.line[0]}, ${t.fast} ${m.modes.fast[2] || m.modes.fast[0]}</p>`);
}
// Online: say who has dropped, and offer a way out.
const away = () => { const off = G.players.filter(p => !p.online).map(p => esc(p.name)); return off.length ? `<p class="hint">${off.join(' and ')} lost the connection. Their place is kept.</p><div class="row end">${act('endgame', 'End this match', 'plain')}</div>` : ''; };
function curses() { // what the seekers are suffering right now
  const r = G.r, out = [];
  if (!r || G.phase !== 'seek') return '';
  for (const [g, until] of Object.entries(r.bans)) { const last = Math.min(until, G.rules.turns); if (last > r.turn || (last === r.turn && r.step === 'ask')) out.push(`${g === 'all' ? 'No questions' : `No ${TABS[g][0].toLowerCase()} questions`} ${last > r.turn ? 'until turn ' + (last + 1) : 'this turn'}`); }
  if (r.strike === r.turn) out.push('Rail strike: local hops only');
  r.pieces.forEach((p, i) => { if (p.stuck === r.turn) out.push(`${CREW[i]} is stuck this turn`); });
  return out.map(t => `<p>${t}</p>`).join('');
}
function open(what) { // everything that is not needed for the current step
  const { r, w } = G, m = w.map, close = act('shut', 'Close', 'wide');
  const log = () => [...r.log].reverse().map(l => l.type === 'card' ? `<li><span>${l.turn}</span><span class="c">${CARDS[l.card].name}${l.target != null ? ' on ' + CREW[l.target] : ''}</span></li>` : l.type === 'ask' ? `<li class="big"><span>${l.turn}</span><span>${esc(l.text)}<small>${CREW[l.seeker]}, at ${esc(w.st[l.at].name)}</small></span><b>${l.answer}</b></li>` : `<li><span>${l.turn}</span><span>${CREW[l.seeker]} ${l.mode === 'stay' ? 'stayed' : 'went to ' + esc(w.st[l.to].name)}</span></li>`).join('');
  const mine = r && (G.net ? G.me === G.turnOf : G.players[G.turnOf].human);
  $('#drawer').innerHTML = what === 'clues' ? `<h2>Clues and moves</h2><p class="note">Numbers show the turn.</p>${r?.log.length ? `<ul id="log">${log()}</ul>` : '<p>Nothing yet.</p>'}${close}`
    : what === 'cards' ? `<h2>${mine ? is(G.turnOf, 'Your cards', 'Cards held by ' + who()) : 'The hider\'s cards'}</h2>${mine ? (r.hand.length ? `<div class="cards">${r.hand.map(c => cardHtml(c)).join('')}</div>` : '<p>None yet. Each answer earns one.</p>') : `<p>The hider holds ${r.hand.length || 'no'} ${r.hand.length === 1 ? 'card' : 'cards'}. You see a card when it is played.</p>`}${close}`
    : `<h2>${esc(m.name)}</h2><div class="key">${Object.entries(m.terrain).map(([k, t]) => `<span><i style="background:${LOOK[k]}"></i>${esc(t)}</span>`).join('')}</div>${G.phase === 'seek' && !G.watch ? `<label class="check"><input type="checkbox" id="auto"${G.auto ? ' checked' : ''}>Fade ruled-out stops for me</label>${G.auto ? '' : '<p class="note">Tap any stop on the map to fade it yourself.</p>'}` : ''}<div class="row"><button data-rules>How to play</button>${act('quit', 'Leave the game')}</div>${close}`;
  const d = $('#drawer'); if (!d.open) d.showModal();
}
function draw() {
  const { r, w } = G, m = w.map, N = G.rules.turns, turn = r ? (r.over ? r.over.turn : r.turn) : 0, clues = r?.log.filter(l => l.type === 'ask').length;
  $('#bar').innerHTML = `<div class="turn"><b>${turn ? `Turn ${turn} of ${N}` : esc(m.name)}</b><i>${Array.from({ length: N }, (_, i) => `<s class="${i < turn ? 'on' : ''}"></s>`).join('')}</i></div>${r ? act('clues', `Clues <b>${clues}</b>`) + (G.phase === 'seek' ? act('hand', `Cards <b>${r.hand.length}</b>`) : '') : ''}<button id="menu" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>`;
  $('#hexes').innerHTML = curses(); $('#info').hidden = true;
  const box = $('#sheet'), focus = document.activeElement?.id; box.className = G.phase; box.innerHTML = sheet(); box.scrollTop = 0; if (focus && box.contains(document.getElementById(focus))) document.getElementById(focus).focus({ preventScroll: true });
  const all = w.st.map(s => s.id), can = legal(), known = G.auto || G.watch;
  const out = G.phase === 'done' ? new Set() : G.phase === 'hide' ? new Set(can ? all.filter(i => !can.has(i)) : []) : known ? new Set(all.filter(i => !r.cand.includes(i))) : G.marks;
  const tokens = r ? r.pieces.map((p, i) => ({ at: p.at, color: COLORS[i], big: i === G.active && G.phase === 'seek' })) : [{ at: w.start, color: COLORS[0] }];
  if (r && (G.phase === 'done' || G.watch)) tokens.push({ at: r.hider, hider: true });
  if (G.phase === 'hide' && G.sel != null) tokens.push({ at: G.sel, hider: true });
  const q = G.phase === 'seek' ? G.q : null, p = r?.pieces[G.active];
  view.update({ can: G.phase === 'hide' && G.sel != null ? new Set([...can]) : can, out, sel: G.sel, tokens,
    from: G.phase === 'hide' ? null : can ? p.at : null,
    layer: G.phase === 'hide' ? 'terrain' : q?.id === 'density' ? 'density' : q && ['terrain', 'water'].includes(q.id) ? 'terrain' : '',
    ring: q?.km ? { at: p.at, km: q.km } : null, split: q?.id === 'ns' || q?.id === 'ew' ? { at: p.at, axis: q.id } : q?.id === 'thermo' && p.prev != null ? { a: p.prev, b: p.at } : null,
    trails: G.phase === 'done' ? r.pieces.map((p, i) => ({ color: COLORS[i], stops: [w.start, ...r.log.filter(l => l.type === 'move' && l.seeker === i).map(l => l.to)] })) : [] });
  // Move the map only when the step changes, to what that step is about.
  const key = [G.turnOf, G.phase, turn, r?.step === 'move' && !G.watch ? 'move' + G.active : 'ask'].join();
  if (key !== G.frame) { G.frame = key; view.held = false; view.frame(G.phase === 'seek' ? [...new Set([...all.filter(i => !out.has(i)), ...tokens.map(t => t.at), ...(can || [])])] : all); }
}
$('#game').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const { r, w } = G, d = b.dataset;
  if (d.crew) { G.active = +d.crew; G.sel = null; if (G.q && !canAsk(w, r, r.pieces[G.active], G.q)) G.q = null; return draw(); }
  if (d.tab) { G.tab = G.tab === d.tab ? null : d.tab; const l = w.questions.filter(q => q.group === G.tab && canAsk(w, r, r.pieces[G.active], q)); G.q = l.length === 1 ? l[0] : null; return draw(); }
  if (d.q) { G.q = w.questions.find(q => q.id === d.q); return draw(); }
  if (G.net && (d.keep || d.aim || (d.play && !(CARDS[d.play].target && r.pieces.length > 1)))) { G.aim = false; return void Net.send(d.keep ? { t: 'keep', k: +d.keep } : { t: 'card', id: d.play || 'missed', target: +(d.aim || 0) }); }
  if (d.keep) { keep(r, +d.keep); return hiderStep(); }
  if (d.play) { if (CARDS[d.play].target && r.pieces.length > 1) { G.aim = true; return draw(); } playCard(r, d.play, 0); return hiderStep(); }
  if (d.aim) { playCard(r, 'missed', +d.aim); return hiderStep(); }
  const wire = G.net && { answer: { t: 'reply', veto: false }, veto: { t: 'reply', veto: true }, hold: { t: 'card', id: null }, ask: { t: 'ask', i: G.active, q: G.q?.id }, skip: { t: 'ask', q: null }, next: { t: 'next' }, again: { t: 'again' }, endgame: { t: 'lobby' } }[b.id];
  if (wire) { if (b.id === 'ask' || b.id === 'skip') G.tab = null; return void Net.send(wire); }
  switch (b.id) {
    case 'clues': return open('clues');
    case 'hand': return open('cards');
    case 'menu': return open('menu');
    case 'answer': reply(w, r, false); return hiderStep();
    case 'veto': reply(w, r, true); return hiderStep();
    case 'hold': playCard(r, null); return hiderStep();
    case 'ok': return confirmStop();
    case 'stay': return confirmStop(true);
    case 'ask': G.tab = null; if (ask(w, r, G.active, G.q)) hiderTurn(); return;
    case 'skip': G.q = null; G.tab = null; ask(w, r, 0, null); hiderTurn(); return;
    case 'hurry': G.hurry = true; return ['reply', 'keep', 'card'].includes(r.step) && G.resume ? hiderStep() : draw();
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
    <div class="box"><h2>Players</h2><label class="note" for="nick">Your name</label><input id="nick" maxlength="18" autocomplete="nickname" value="${esc(m.players[m.me].name)}"><ul class="people">${m.players.map((p, i) => `<li class="${p.online ? '' : 'off'}">${esc(p.name)}<small>${[i === m.me ? 'you' : '', i === 0 ? 'host' : '', p.online ? '' : 'offline'].filter(Boolean).join(', ')}</small></li>`).join('')}</ul><p class="note">Everyone hides once, in this order. The others seek together.</p></div>
    <div class="box"><h2>${esc(map.name)}</h2>${host ? `<div class="set"><label for="lmap">Map</label><select id="lmap">${MAPS.map(x => `<option value="${x.id}"${x === map ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div class="set"><label for="lseek">Seekers on the map</label><select id="lseek">${[1, 2, 3].map(n => `<option${n === m.cfg.seekers ? ' selected' : ''}>${n}</option>`).join('')}</select></div><div class="set"><label for="lturn">Turns to survive</label><select id="lturn">${Array.from({ length: 13 }, (_, i) => i + 3).map(n => `<option${n === m.turns ? ' selected' : ''}>${n}</option>`).join('')}</select></div><p class="note">The game runs on your device, so keep it open while you play.</p>` : `<p>${m.cfg.seekers} ${m.cfg.seekers > 1 ? 'seekers' : 'seeker'} on the map, ${m.turns} turns to survive.</p>`}</div>
    <div class="start">${host ? `<button class="go" id="lstart"${m.players.length < 2 ? ' disabled' : ''}>${m.players.length < 2 ? 'Waiting for players' : 'Start'}</button>` : '<p class="wait">Waiting for the host to start.</p>'}<button class="plain" id="lleave">Leave</button></div>`;
  if (half) { const n = $('#nick'); n.value = half[0]; n.focus(); n.setSelectionRange(half[1], half[1]); }
}
$('#lobby').addEventListener('change', e => {
  if (e.target.id === 'nick') { cfg.nick = e.target.value.trim(); save(); e.target.blur(); return Net.rename(cfg.nick); }
  const c = { ...room.cfg }; if (e.target.id === 'lmap') { c.map = e.target.value; c.turns = null; } if (e.target.id === 'lseek') { c.seekers = +e.target.value; c.turns = null; } if (e.target.id === 'lturn') c.turns = +e.target.value; Net.send({ t: 'cfg', cfg: c });
});
$('#lobby').addEventListener('click', async e => {
  const id = e.target.closest('button')?.id, link = Net.link(room?.code), text = `Play Atlas Hunt with me. The code is ${room?.code}.`;
  if (id === 'lstart') Net.send({ t: 'start' });
  if (id === 'lleave') leave();
  if (id === 'share') { if (window.AtlasApp) return AtlasApp.share(link ? `${text}\n${link}` : text); if (navigator.share) return navigator.share(link ? { title: 'Atlas Hunt', text, url: link } : { title: 'Atlas Hunt', text }).catch(() => {}); }
  if (id === 'share' || id === 'copy') { const what = link || room.code; try { if (window.AtlasApp) AtlasApp.copy(what); else await navigator.clipboard.writeText(what); toast(link ? 'Invite link copied' : 'Code copied'); } catch { toast(what, true); } }
});
function drawMatch(m) {
  const w = world(m.cfg.map), r = m.r;
  if (!G || G.w !== w) { $('#setup').hidden = true; $('#lobby').hidden = true; $('#game').hidden = false; view?.destroy(); view = new MapView($('#map'), w, pick); G = { net: true, auto: true, marks: new Set(), frame: '' }; }
  if (G.round !== m.round || G.phase !== m.phase) { Object.assign(G, { sel: null, q: null, tab: null, aim: false }); if (G.round !== m.round) Object.assign(G, { active: 0, marks: new Set(), frame: '' }); if ($('#drawer').open) $('#drawer').close(); }
  const was = G.r, mine = m.me === m.turnOf;
  Object.assign(G, { w, r, me: m.me, turnOf: m.turnOf, nextUp: m.nextUp, round: m.round, players: m.players.map(p => ({ ...p, human: true })), results: m.results, last: m.last, phase: m.phase, rules: ROOM.rulesOf(m.cfg, m.turns), watch: mine, resume: mine });
  if (r) {
    if (r.pending) { G.q = question(w, r.pending.q); G.active = r.pending.i; } else if (r.step !== 'ask' || was?.step !== 'ask' || mine) G.q = null;
    if (r.step !== 'card') G.aim = false;
    if (r.step === 'move' && r.pieces[G.active].moved) { G.active = Math.max(0, r.pieces.findIndex(p => !p.moved)); G.sel = null; }
    if (G.sel != null && !legal()?.has(G.sel)) G.sel = null;
  }
  draw();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) Net.wake(); });
window.atlasJoin = code => { cfg.mode = 'online'; drawSetup(); joinOnline(code); };
window.atlasBack = () => { // Android's back button: true means the page dealt with it
  const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; }
  if (!$('#game').hidden) { open('menu'); return true; }
  if (!$('#lobby').hidden) { leave(); return true; }
  return false;
};
drawSetup();
function invited() { const m = location.hash.match(/^#join=([A-Za-z]{6})$/); if (m) { history.replaceState(null, '', location.pathname); if (Net.live) leave(); atlasJoin(m[1]); } }
window.addEventListener('hashchange', invited); invited();
}
