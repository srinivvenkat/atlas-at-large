// Draws a map and handles pan and zoom. Knows nothing about turns or rules.
const NS = 'http://www.w3.org/2000/svg';
const LOOK = { centre: '#f3b088', homes: '#f7e2ac', park: '#a5cf86', water: '#c4e4d4', works: '#cdbccd', city: '#f3a583', coast: '#f5e3b0', plain: '#c9de97', mountain: '#aebf97', onsen: '#e8927f', lake: '#cbe9e2', plateau: '#eedf9f', jura: '#b3d195', island: '#f0c987', polar: '#e6eef2', desert: '#e9bd77', forest: '#8fbf8c', alps: '#d5dbe3' };
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const seeded = n => () => (n = (n * 16807) % 2147483647) / 2147483647;

function cellsOf(world) { // the area nearest each stop
  const { width: W, height: H } = world.map, m = 1500, all = world.map.places ? [-W, 0, W].flatMap(d => world.st.map(s => d ? { x: s.x + d, y: s.y } : s)) : world.st;
  return world.st.map(s => {
    let P = [[-m, -m], [W + m, -m], [W + m, H + m], [-m, H + m]];
    for (const o of all) if (o !== s) {
      const nx = o.x - s.x, ny = o.y - s.y, c = (o.x * o.x + o.y * o.y - s.x * s.x - s.y * s.y) / 2, f = p => p[0] * nx + p[1] * ny - c, out = [];
      P.forEach((b, i) => { const a = P[(i || P.length) - 1], fa = f(a), fb = f(b); if ((fa <= 0) !== (fb <= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (fb <= 0) out.push(b); });
      P = out;
    }
    return P;
  });
}
const pathOf = P => 'M' + P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
const GLYPH = {
  tower: (x, y, h) => `<path d="M${x} ${y}v${-h}h5v${h}z" fill="#9c5a46"/><path d="M${x + 3} ${y}v${-h}h2v${h}z" fill="#6f3b33"/>`,
  house: (x, y) => `<path d="M${x} ${y}v-4l3-3 3 3v4z" fill="#c98b5a"/><path d="M${x - .6} ${y - 3.6}l3.6-3.8 3.6 3.8z" fill="#9b4f36"/>`,
  tree: (x, y) => `<circle cx="${x}" cy="${y - 5}" r="3.6" fill="#4f9054"/><path d="M${x} ${y - 8.6}a3.6 3.6 0 0 1 0 7.2z" fill="#397246"/><path d="M${x} ${y}v-3" stroke="#6b4b32"/>`,
  shed: (x, y) => `<path d="M${x} ${y}v-5l3-2v2l3-2v2l3-2v7z" fill="#8a748e"/><path d="M${x + 7} ${y - 6}v-5h2v5z" fill="#69566d"/>`,
  peak: (x, y) => `<path d="M${x - 8} ${y}l8-14 8 14z" fill="#8c99a8"/><path d="M${x} ${y - 14}l8 14h-6z" fill="#66758a"/><path d="M${x - 2.8} ${y - 9}l2.8-5 2.8 5-2-.6-1 1.2-1-1.2z" fill="#fff"/>`,
  hill: (x, y) => `<path d="M${x - 8} ${y}q8-13 16 0z" fill="#7d9c64"/><path d="M${x} ${y - 6.5}q4 0 8 6.5h-6z" fill="#617f50"/>`,
  dune: (x, y) => `<path d="M${x - 9} ${y}q5-8 10-6t8 6z" fill="#cf9a4c"/><path d="M${x + 1} ${y - 6}q4 1 8 6h-6z" fill="#ad7a35"/>`,
  volcano: (x, y) => `<path d="M${x - 8} ${y}l6-10h4l6 10z" fill="#a5493c"/><path d="M${x + 2} ${y - 10}l6 10h-5z" fill="#7c322c"/><path d="M${x} ${y - 11}q-3-3 0-5t0-4" stroke="#fff" stroke-width="1.6" fill="none"/>`,
  boat: (x, y) => `<path d="M${x - 5} ${y - 2}h10l-2 3h-6z" fill="#2f6f78"/><path d="M${x} ${y - 3}v-7l5 6z" fill="#fff"/>`
};
const NATURE = { park: 'tree', plateau: 'tree', plain: 'tree', works: 'shed', alps: 'peak', mountain: 'hill', jura: 'hill', forest: 'tree', island: 'boat', polar: 'peak', desert: 'dune', onsen: 'volcano', water: 'boat', coast: 'boat', lake: 'boat' };
function inPoly(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }

function baseSvg(world, id, detail) {
  const m = world.map, cells = world.cells ||= cellsOf(world), rnd = seeded(77);
  const box = 'M-1500-1500H3000V3000H-1500Z';
  let s = `<defs><clipPath id="${id}"><path d="${m.land}"/></clipPath></defs><path d="${box}" fill="#86c1c4"/>`;
  if (m.around) s += `<path d="${m.around}" fill="${m.lakes ? '#e4e3d0' : '#d9dfc9'}"/>`;
  s += `<path d="${m.land}" transform="translate(0 5)" fill="#0f525740"/><path d="${m.land}" fill="#f3efdf"/><g class="tint" clip-path="url(#${id})">`;
  world.st.forEach((x, i) => { s += `<path d="${pathOf(cells[i])}" fill="${LOOK[x.terrain]}" stroke="${LOOK[x.terrain]}" stroke-width="1"/>`; });
  s += `</g><g class="bits" clip-path="url(#${id})">`;
  if (detail) world.st.forEach((x, i) => {
    const P = cells[i], bits = [];
    for (let k = 0; k < x.density * 2; k++) bits.push(x.density > 3 ? 'tower' : 'house');
    if (NATURE[x.terrain]) for (let k = 0; k < 5; k++) bits.push(NATURE[x.terrain]);
    const put = [];
    for (const b of bits) for (let t = 0; t < 14; t++) {
      const a = rnd() * 6.283, d = 17 + rnd() * 50, px = x.x + Math.cos(a) * d, py = x.y + Math.sin(a) * d * .85;
      if (inPoly(P, px, py) && inPoly(P, px, py - 8) && put.every(q => Math.hypot(q[1] - px, q[2] - py) > 11)) { put.push([b, px, py]); break; }
    }
    put.sort((a, b) => a[2] - b[2]).forEach(([b, px, py]) => { s += GLYPH[b](+px.toFixed(1), +py.toFixed(1), 6 + Math.round(rnd() * 7)); });
  });
  s += '</g>';
  if (m.lakes) s += `<path d="${m.lakes}" fill="#6fb3bb" stroke="#4f979f" stroke-width=".8"/>`;
  s += `<path d="${m.land}" fill="none" stroke="#0f5257" stroke-opacity="${m.id === 'london' ? 0 : .5}" stroke-width="1"/>`;
  return s;
}
// Every link as a drawable piece; parallel lines sit side by side.
function linkList(world) {
  const by = new Map(), out = [];
  world.map.lines.forEach(l => l.links.forEach(([a, b]) => { const k = Math.min(a, b) + ',' + Math.max(a, b); if (!by.has(k)) by.set(k, []); if (!by.get(k).some(x => x.color === l.color)) by.get(k).push(l); }));
  for (const [k, ls] of by) { const [a, b] = k.split(',').map(Number); ls.forEach((l, i) => out.push({ a, b, color: l.color, o: (i - (ls.length - 1) / 2) * 3.6 })); }
  return out;
}
// One line from end to end: its colour, its stops and its pieces of track. i: its place in map.lines
function lineOf(world, i) {
  const own = world.map.lines.filter(l => l.name === world.map.lines[i].name), track = new Set(own.flatMap(l => l.links.map(([a, b]) => [Math.min(a, b), Math.max(a, b), l.color].join())));
  return { color: own[0].color, stops: new Set(own.flatMap(l => l.links.flat())), links: world.links2.filter(l => track.has([l.a, l.b, l.color].join())) };
}
function linkPath(world, l) {
  const a = world.st[l.a], b = world.st[l.b], dx = world.east(l.a, l.b), dy = b.y - a.y, L = Math.hypot(dx, dy), x = -dy / L * l.o, y = dx / L * l.o;
  return hop(world, a, b, dx, x, y);
}
// From a to b. On the world map, a link may leave over one edge and come back over the other.
function hop(world, a, b, dx, x = 0, y = 0) {
  const p = (u, v) => `${(u + x).toFixed(1)} ${(v + y).toFixed(1)}`, W = world.map.width;
  if (Math.abs(a.x + dx - b.x) < 1) return `M${p(a.x, a.y)}L${p(b.x, b.y)}`;
  const s = Math.sign(dx), edge = s > 0 ? W + 40 : -40, back = s > 0 ? -40 : W + 40, at = X => a.y + (b.y - a.y) * (X - a.x) / dx;
  return `M${p(a.x, a.y)}L${p(edge, at(edge))}M${p(back, at(back + s * W))}L${p(b.x, b.y)}`;
}
// strong: only the links that matter right now, at full strength. Otherwise a quiet background network.
function linesSvg(world, links, strong) {
  let s = '';
  for (const l of links) {
    const d = linkPath(world, l), v = 'vector-effect="non-scaling-stroke"';
    s += strong ? `<path d="${d}" stroke="#fff" stroke-width="8" ${v}/><path d="${d}" stroke="${l.color}" stroke-width="5" ${v}/>` : `<path d="${d}" stroke="${l.color}" stroke-width="2" ${v}/>`;
  }
  return `<g fill="none" stroke-linecap="round">${s}</g>`;
}
const pawn = (color, hider) => hider
  ? `<ellipse cx="0" cy="1" rx="10" ry="3.5" fill="#0003"/><path d="M-10 0q0-15 6-17h8q6 2 6 17z" fill="#2c2f38"/><path d="M2-17q8 2 8 17H4q2-10-2-17z" fill="#15171d"/><circle cy="-22" r="8" fill="#f0c39c"/><path d="M-8-24h16v5q-4 2-8-1-4 3-8 1z" fill="#15171d"/><circle cx="-3.5" cy="-21.5" r="1.5" fill="#fff"/><circle cx="3.5" cy="-21.5" r="1.5" fill="#fff"/>`
  : `<ellipse cx="0" cy="1" rx="10" ry="3.5" fill="#0003"/><path d="M-10 0q0-15 6-17h8q6 2 6 17z" fill="${color}" stroke="#fffdf6" stroke-width="1.5"/><path d="M2-17q8 2 8 17H4q2-10-2-17z" fill="#0003"/><circle cy="-21" r="7" fill="#f0c39c"/><path d="M-11-23h22q-4-3-5-3-1-7-6-7t-6 7q-1 0-5 3z" fill="${color}" stroke="#fffdf6" stroke-width="1"/>`;

class MapView {
  constructor(svg, world, onPick) {
    Object.assign(this, { svg, world, onPick });
    svg.innerHTML = baseSvg(world, 'land-main', true) + `<g id="fog" clip-path="url(#land-main)"></g>` + '<g class="net">' + linesSvg(world, world.links2 ||= linkList(world)) + '</g><g id="rings"></g><g id="near"></g><g id="stops"></g><g id="pieces"></g>';
    this.fog = svg.querySelector('#fog'); this.near = svg.querySelector('#near'); this.rings = svg.querySelector('#rings'); this.pieces = svg.querySelector('#pieces');
    this.fog.innerHTML = world.st.map((s, i) => `<path d="${pathOf(world.cells[i])}" fill="#cfd3ca" stroke="#cfd3ca" stroke-width=".6" hidden/>`).join('');
    const g = svg.querySelector('#stops');
    g.innerHTML = world.st.map((s, i) => `<g class="stop" data-i="${i}"><circle class="hit" r="19"/><circle class="halo" r="14"/><circle class="dot" r="5.5"/><text class="num" y="4.5"></text><text class="label">${esc(s.name)}</text></g>`).join('');
    this.stops = [...g.children]; this.show = {};
    this.fit(); this.wire();
  }
  wire() {
    const at = new Map(); let moved = 0, gap = 0;
    this.ac = new AbortController(); const o = { signal: this.ac.signal }, v = this.svg;
    const stopOf = e => { const el = e.target.closest?.('.stop'); return el ? +el.dataset.i : null; };
    v.addEventListener('pointerdown', e => { at.set(e.pointerId, [e.clientX, e.clientY]); if (at.size === 1) { moved = 0; this.down = this.nearest(e.clientX, e.clientY); } gap = 0; }, o);
    window.addEventListener('pointermove', e => {
      const p = at.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 7) return; v.classList.add('drag'); this.held = true; cancelAnimationFrame(this.glide);
      if (at.size === 2) { const [a, b] = [...at.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.zoom(gap / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; }
      this.view.x -= dx / this.px / at.size; this.view.y -= dy / this.px / at.size; this.apply();
    }, o);
    const up = e => { if (!at.delete(e.pointerId)) return; if (!at.size) { v.classList.remove('drag'); if (e.type === 'pointerup' && moved < 7 && this.down != null) this.onPick(this.down); } };
    window.addEventListener('pointerup', up, o); window.addEventListener('pointercancel', up, o);
    v.addEventListener('wheel', e => { e.preventDefault(); this.held = true; cancelAnimationFrame(this.glide); this.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004), e.clientX, e.clientY); }, { ...o, passive: false });
    v.addEventListener('keydown', e => { const i = stopOf(e); if (i != null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.onPick(i); } }, o);
    this.ro = new ResizeObserver(() => { this.size(); if (this.focus && !this.held) return this.frame(this.focus, true); this.reshape(); }); this.ro.observe(this.svg);
  }
  // The stop closest to a tap, leaning towards ones that can be chosen when stops are crowded.
  nearest(cx, cy) {
    let best = null; const v = this.view;
    this.world.st.forEach((s, i) => { const d = Math.hypot((s.x - v.x) * this.px - cx + this.box.left, (s.y - v.y) * this.px - cy + this.box.top); if (d < 24 && (!best || d + (this.show.can?.has(i) ? 0 : 10) < best.d)) best = { i, d: d + (this.show.can?.has(i) ? 0 : 10) }; });
    return best && best.i;
  }
  destroy() { this.ac.abort(); this.ro.disconnect(); }
  size() { this.box = this.svg.getBoundingClientRect(); if (!this.box.width) this.box = { left: 0, top: 0, width: 800, height: 600 }; }
  fit() {
    this.size(); const { width: W, height: H } = this.world.map, r = this.box.width / this.box.height, w = Math.max(W + 40, (H + 40) * r);
    this.max = w; this.view = { w, h: w / r, x: (W - w) / 2, y: (H - w / r) / 2 }; this.apply();
  }
  // The screen was turned or resized after the person moved the map: keep the same middle and about as much of the map.
  reshape() {
    const v = this.view, { width: W, height: H } = this.world.map, r = this.box.width / this.box.height, whole = v.w >= this.max - 1; this.max = Math.max(W + 40, (H + 40) * r);
    if (whole) return this.fit();
    const x = v.x + v.w / 2, y = v.y + v.h / 2, w = Math.min(this.max, Math.max(this.max / 7, Math.sqrt(v.w * v.h * r))); this.view = { w, h: w / r, x: x - w / 2, y: y - w / r / 2 }; this.apply();
  }
  // Bring a set of stops into view. Leaves the view alone once the person has moved the map this step.
  frame(ids, now) {
    this.focus = ids; if (!ids.length) return;
    const st = this.world.st, { width: W, height: H } = this.world.map, r = this.box.width / this.box.height, xs = ids.map(i => st[i].x), ys = ids.map(i => st[i].y);
    this.max = Math.max(W + 40, (H + 40) * r);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), fx = this.box.width / (this.box.width - 110), fy = this.box.height / (this.box.height - 110);
    const w = Math.min(this.max, Math.max((x1 - x0) * fx, (y1 - y0) * fy * r, this.max / 3.2)), to = { w, h: w / r, x: (x0 + x1 - w) / 2, y: (y0 + y1 - w / r) / 2 - 10 * w / this.box.width }, from = { ...this.view }, t0 = performance.now();
    cancelAnimationFrame(this.glide);
    if (now || matchMedia('(prefers-reduced-motion:reduce)').matches) { this.view = to; return this.apply(); }
    const step = t => { const u = Math.min(1, (t - t0) / 380), e = 1 - (1 - u) ** 3; for (const k of ['x', 'y', 'w', 'h']) this.view[k] = from[k] + (to[k] - from[k]) * e; this.apply(); if (u < 1) this.glide = requestAnimationFrame(step); };
    this.glide = requestAnimationFrame(step);
  }
  whole() { this.held = true; cancelAnimationFrame(this.glide); this.fit(); }
  zoom(f, cx = this.box.left + this.box.width / 2, cy = this.box.top + this.box.height / 2) {
    const v = this.view, w = Math.min(this.max, Math.max(this.max / 7, v.w * f)), k = w / v.w, tx = (cx - this.box.left) / this.box.width, ty = (cy - this.box.top) / this.box.height;
    v.x += v.w * tx * (1 - k); v.y += v.h * ty * (1 - k); v.w = w; v.h *= k; this.apply();
  }
  apply() {
    const v = this.view, { width: W, height: H } = this.world.map, slack = 80 * v.w / this.box.width; // room to pull edge stops out from under the notes and buttons
    v.x = v.w > W + 40 ? (W - v.w) / 2 : Math.min(W + 20 - v.w, Math.max(-20, v.x)); v.y = v.h > H + 2 * slack ? (H - v.h) / 2 : Math.min(H + slack - v.h, Math.max(-slack, v.y));
    this.px = this.box.width / v.w; this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    if (!this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; this.place(); }); }
  }
  // Stops, labels and pieces keep one size on screen. Only the names that matter now are written;
  // more appear as you zoom in or as the search narrows.
  place() {
    const k = 1 / this.px, st = this.world.st, sh = this.show, open = st.length - (sh.out?.size || 0), near = this.max / this.view.w;
    const taken = st.map((s, i) => [s.x * this.px - 5, s.y * this.px - 5, 10, 10]), vx = this.view.x * this.px;
    const rate = i => (sh.sel === i ? 100 : 0) + (sh.at?.includes(i) ? 50 : 0) + (sh.can?.has(i) || sh.lit?.has(i) ? 30 : 0) + (sh.out?.has(i) ? 0 : 10) + st[i].density + st[i].lines.length;
    this.svg.classList.toggle('close', near > 2.2);
    let room = open <= 12 || near > 2 ? 99 : Math.round(this.box.width / 48 * near);
    for (const p of sh.tokens || []) taken.push([p.x * this.px + p.dx - 11, p.y * this.px - 38, 22, 38]);
    this.stops.forEach((g, i) => g.setAttribute('transform', `translate(${st[i].x} ${st[i].y}) scale(${k})`));
    for (const i of st.map((_, i) => i).sort((a, b) => rate(b) - rate(a))) {
      const t = this.stops[i].lastChild, must = sh.sel === i || sh.tokens?.some(t => t.hider && t.at === i), want = must || sh.at?.includes(i) || sh.lit?.has(i) || (room > 0 && (sh.can?.has(i) || !sh.out?.has(i) || near > 2.2));
      const w = (this.widths ||= {})[i] ||= st[i].name.length * 7.2 + 4, X = st[i].x * this.px, Y = st[i].y * this.px, h = 15;
      const spots = [[11, 5, 'start'], [-11, 5, 'end'], [0, 22, 'middle'], [0, -12, 'middle'], [9, 17, 'start'], [-9, 17, 'end'], [9, -9, 'start'], [-9, -9, 'end']];
      const hit = want && spots.find(([dx, dy, an]) => { const l = X + dx - (an === 'end' ? w : an === 'middle' ? w / 2 : 0), top = Y + dy - 12; return l > vx + 2 && l + w < vx + this.box.width - 2 && taken.every((q, j) => j === i || l + w < q[0] || q[0] + q[2] < l || top + h < q[1] || q[1] + q[3] < top); });
      const use = hit || (must ? spots[2] : null);
      t.style.display = use ? '' : 'none'; if (!use) continue;
      room--; t.setAttribute('x', use[0]); t.setAttribute('y', use[1]); t.setAttribute('text-anchor', use[2]);
      taken.push([X + use[0] - (use[2] === 'end' ? w : use[2] === 'middle' ? w / 2 : 0), Y + use[1] - 12, w, h]);
    }
    this.pieces.innerHTML = (sh.tokens || []).map(p => `<g transform="translate(${p.x + p.dx * k} ${p.y - 3 * k}) scale(${k * (p.big ? 1.2 : .95)})" pointer-events="none">${pawn(p.color, p.hider)}</g>`).join('');
  }
  // can: Set of stops to choose from, out: Set of ruled-out stops, sel: stop, tokens: [{at,color,hider}],
  // from: stop whose links are drawn strongly, layer: 'terrain' shows the land in full colour, tags: [{color, text}] for each stop, ring: {at,km}, gone: mark ruled-out stops among `can`, split: {at,axis} or {a,b},
  // line: place in map.lines of a line to light up, glow: Set of stops to light up
  update(show) {
    this.show = show; const st = this.world.st, seen = {}, m = this.world.map, v = 'vector-effect="non-scaling-stroke"';
    show.tokens = (show.tokens || []).map(t => { const n = seen[t.at] = (seen[t.at] || 0) + 1; return { ...t, x: st[t.at].x, y: st[t.at].y, dx: (n - 1) * 18 }; });
    show.at = show.tokens.map(t => t.at);
    const line = show.line != null ? lineOf(this.world, show.line) : show.glow ? { color: '#d93a2b', stops: show.glow, links: [] } : null;
    show.lit = line && new Set([...line.stops].filter(i => !show.out?.has(i))); // stops on it where the hider could be
    this.svg.dataset.layer = line ? 'line' : show.layer || ''; if (line) this.svg.style.setProperty('--lit', line.color);
    this.stops.forEach((g, i) => {
      const can = show.can?.has(i), out = !!show.out?.has(i), gone = !!(can && out && show.gone), dot = g.querySelector('.dot'), tag = !out && show.tags?.[i], num = g.querySelector('.num');
      dot.style.fill = tag ? tag.color : ''; num.textContent = tag ? tag.text : ''; num.style.fill = tag && ['#fff', '#ffd23f'].includes(tag.color) ? '' : '#fff';
      g.classList.toggle('can', !!can); g.classList.toggle('out', out); g.classList.toggle('gone', gone); g.classList.toggle('on', !!line?.stops.has(i)); g.classList.toggle('sel', show.sel === i);
      dot.setAttribute('r', tag ? (tag.text ? 9 : 7) : gone ? 6 : can || show.lit?.has(i) ? 8 : out ? 3 : 5.5);
      if (can) { g.setAttribute('tabindex', 0); g.setAttribute('role', 'button'); g.setAttribute('aria-label', st[i].name + (gone ? ', ruled out' : '')); } else { g.removeAttribute('tabindex'); g.removeAttribute('role'); }
      this.fog.children[i].toggleAttribute('hidden', !out); this.fog.children[i].style.display = out ? '' : 'none';
    });
    this.near.innerHTML = line ? linesSvg(this.world, line.links, true) : show.from == null ? '' : linesSvg(this.world, this.world.links2.filter(l => (l.a === show.from || l.b === show.from) && (!show.can || show.can.has(l.a === show.from ? l.b : l.a))), true);
    const r = show.ring, c = show.split; let s = '';
    if (r) s += `<circle cx="${st[r.at].x}" cy="${st[r.at].y}" r="${r.km * m.perKm}" fill="#ffd23f" fill-opacity=".28" stroke="#d93a2b" stroke-width="2.5" ${v}/>`;
    if (c) {
      let x, y, dx, dy; // the line between one answer and the other
      if (c.axis) { ({ x, y } = st[c.at]); [dx, dy] = c.axis === 'ns' ? [1, 0] : [0, 1]; } else { const a = st[c.a], b = st[c.b], L = Math.hypot(b.x - a.x, b.y - a.y); x = (a.x + b.x) / 2; y = (a.y + b.y) / 2; dx = -(b.y - a.y) / L; dy = (b.x - a.x) / L; }
      const other = m.places && c.axis === 'ew' ? x + (x < m.width / 2 ? 1 : -1) * m.width / 2 : null; // the far side of the world
      if (other !== null) s += `<path d="M${other} -2500V2500" stroke="#d93a2b" stroke-width="2.5" stroke-dasharray="6 6" ${v}/>`;
      s += `<path d="M${x - dx * 2500} ${y - dy * 2500}L${x + dx * 2500} ${y + dy * 2500}" stroke="#d93a2b" stroke-width="2.5" ${v}/>`;
    }
    this.rings.innerHTML = s + (show.trails || []).map(t => `<path d="${t.stops.length > 1 ? t.stops.slice(1).map((b, i) => hop(this.world, st[t.stops[i]], st[b], this.world.east(t.stops[i], b))).join('') : ''}" fill="none" stroke="${t.color}" stroke-opacity=".8" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" ${v}/>`).join('');
    this.place();
  }
}
