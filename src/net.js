// Online play, device to device. PeerJS introduces the devices; after that they talk directly.
// The host's page runs the room (ROOM). The hider's page alone holds the full round and shares only its public part.
const WEB = '/*WEB*/'; // address of the web version, for invite links made in the app
const Net = {
  // Raise the number in PREFIX when a change means old and new versions cannot play together.
  PREFIX: 'atlas-at-large-2-', BEAT: 4000, LOST: 13000,
  store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is optional */ } return null; },
  token() { if (!this.me) { this.me = this.store('atlas-token'); if (!/^\w{32}$/.test(this.me)) { this.me = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); this.store('atlas-token', this.me); } } return this.me; },
  link(code) { const base = WEB || (!window.AtlasApp && location.protocol.startsWith('http') ? location.origin + location.pathname : '') || ''; return base && `${base}#join=${code}`; },
  saved() { const s = this.store('atlas-room'); return s && /^[A-Z]{6}$/.test(s.code) && Date.now() - s.when < 3 * 3600e3 ? s : null; },

  /* starting and stopping */
  begin(on, name) { this.stop(); Object.assign(this, { on, name: name || '', live: true, fails: 0, conn: null, room: null, keeper: null, fresh: true, known: false }); this.timer = setInterval(() => this.beat(), this.BEAT); this.wake(); },
  host(on, name, cfg) { this.begin(on, name); this.room = ROOM.create(this.newCode()); ROOM.join(this.room, this.token(), name); if (cfg) ROOM.act(this.room, 0, { t: 'cfg', cfg }); this.seats = new Map(); this.openRoom(true); },
  join(on, name, code) { this.begin(on, name); this.code = code; this.dial(); },
  resume(on, name) { const s = this.saved(); if (!s) return false; if (!s.room) { this.join(on, name, s.code); this.known = true; return true; } this.begin(on, name); this.room = s.room; this.known = true; this.seats = new Map(); this.openRoom(false); return true; },
  leave() { if (this.live && !this.room) this.up({ t: 'leave' }); else if (this.live) for (const c of this.seats.values()) c.send({ t: 'gone', error: 'The host closed the game.' }); this.store('atlas-room', null); const p = this.peer; this.peer = null; this.stop(); setTimeout(() => p?.destroy(), 400); },
  stop() { this.live = false; clearInterval(this.timer); clearTimeout(this.again); this.peer?.destroy(); this.peer = this.conn = null; },
  newCode() { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; return [...crypto.getRandomValues(new Uint32Array(6))].map(n => L[n % L.length]).join(''); },
  newPeer(id) { const o = { ...(window.ATLAS_PEER || {}) }; return id ? new Peer(id, o) : new Peer(o); },

  /* the host */
  openRoom(brandNew) {
    const peer = this.peer = this.newPeer(this.PREFIX + this.room.code.toLowerCase());
    peer.on('open', () => { if (peer !== this.peer) return; this.fails = 0; this.on.link(true); this.tell(); });
    peer.on('connection', c => { c.seen = Date.now(); c.on('data', m => this.fromGuest(c, m)); c.on('close', () => this.drop(c)); c.on('error', () => this.drop(c)); });
    peer.on('disconnected', () => { if (peer === this.peer && !peer.destroyed) this.again = setTimeout(() => { if (peer === this.peer && !peer.destroyed) peer.reconnect(); }, 2000); });
    peer.on('error', e => {
      if (peer !== this.peer || ['peer-unavailable', 'webrtc'].includes(e.type)) return;
      peer.destroy();
      if (e.type === 'unavailable-id' && brandNew) this.room.code = this.newCode();
      this.on.link(false); this.again = setTimeout(() => this.live && this.openRoom(brandNew), Math.min(8000, 1000 * ++this.fails));
    });
  },
  fromGuest(c, m) {
    if (!this.live || !m || typeof m !== 'object') return; c.seen = Date.now();
    if (m.t === 'beat') return;
    if (m.t === 'hello') {
      const got = ROOM.join(this.room, m.token, m.name); if (got.error || m.token === this.token()) { c.send({ t: 'gone', error: got.error || 'You are already in this game.' }); return; }
      const old = this.seats.get(m.token); c.token = m.token; this.seats.set(m.token, c); if (old && old !== c) old.close();
      return this.tell();
    }
    const i = c.token ? this.room.players.findIndex(p => p.token === c.token) : -1; if (i < 0) return;
    if (m.t === 'leave') { ROOM.leave(this.room, i); this.drop(c); c.close(); return; }
    this.fromSeat(i, m);
  },
  fromSeat(i, m) {
    const s = this.room;
    if (m.t === 'do') { const h = s.order[s.at]; if (s.phase === 'seek' && i !== h) this.to(h, { t: 'do', m: m.m }); return; } // only the hider's device can carry it out
    const error = ROOM.act(s, i, m, this.online()); if (error) return this.to(i, { t: 'error', error });
    this.tell();
  },
  to(i, m) { const t = this.room.players[i]?.token; if (t === this.token()) this.fromRoom(m); else { const c = this.seats.get(t); if (c?.open) c.send(m); } },
  online() { return this.room.players.map(p => p.token === this.token() || !!this.seats.get(p.token)?.open); },
  tell() { if (!this.live) return; const on = this.online(); this.store('atlas-room', { code: this.room.code, room: this.room, when: Date.now() }); this.room.players.forEach((_, i) => this.to(i, ROOM.view(this.room, i, on))); },
  drop(c) { if (this.live && c.token && this.seats.get(c.token) === c) { this.seats.delete(c.token); this.tell(); } },

  /* a guest */
  dial() {
    this.on.link(false); const peer = this.peer = this.newPeer(); this.heard = Date.now();
    peer.on('open', () => {
      if (peer !== this.peer) return; const c = this.conn = peer.connect(this.PREFIX + this.code.toLowerCase(), { reliable: true });
      c.on('open', () => { this.heard = Date.now(); this.fresh = true; c.send({ t: 'hello', token: this.token(), name: this.name }); });
      c.on('data', m => { if (peer !== this.peer) return; this.heard = Date.now(); if (m?.t !== 'beat') this.fromRoom(m); });
      c.on('close', () => this.redial(peer)); c.on('error', () => this.redial(peer));
    });
    peer.on('error', e => { if (peer !== this.peer) return; if (e.type === 'peer-unavailable' && !this.known) { this.stop(); this.store('atlas-room', null); return this.on.gone('No open game has that code. Check it, and ask the host to have the game on screen. Both of you need the same version.'); } this.redial(peer); });
  },
  redial(peer) { if (peer !== this.peer || !this.live) return; this.peer = this.conn = null; peer.destroy(); this.on.link(false); this.again = setTimeout(() => this.live && this.dial(), Math.min(6000, 800 * ++this.fails)); },
  beat() {
    const now = Date.now();
    if (this.room) { for (const c of [...this.seats.values()]) { if (now - c.seen > this.LOST) { this.drop(c); c.close(); } else if (c.open) c.send({ t: 'beat' }); } }
    else if (this.peer) { if (now - this.heard > this.LOST) this.redial(this.peer); else if (this.conn?.open) this.conn.send({ t: 'beat' }); }
  },

  wake() { // back on screen: phones pause pages, so catch up at once and keep the screen on
    if (!this.live) return; navigator.wakeLock?.request('screen').catch(() => {});
    if (this.room && this.peer?.disconnected && !this.peer.destroyed) this.peer.reconnect(); this.beat();
  },

  /* everyone */
  up(m) { if (this.room) { this.fromSeat(0, m); return true; } if (this.conn?.open) { this.conn.send(m); return true; } this.on.error('Not connected yet. Trying again.'); return false; },
  rename(name) { this.name = name; if (this.room) { ROOM.join(this.room, this.token(), name); this.tell(); } else if (this.conn?.open) this.conn.send({ t: 'hello', token: this.token(), name }); },
  fromRoom(m) {
    if (!this.live || !m) return;
    if (m.t === 'gone') { const e = String(m.error).slice(0, 120); this.store('atlas-room', null); this.stop(); return this.on.gone(e); }
    if (m.t === 'error') return this.on.error(String(m.error).slice(0, 120));
    if (m.t === 'do') { if (this.keeper && !this.keeper.r.over) { if (ROOM.play(this.keeper.w, this.keeper.r, false, m.m || {})) this.share(); } return; }
    if (m.t !== 'state') return;
    const v = ROOM.cleanView(m); if (!v) return this.on.error('The other device sent something this version cannot read.');
    if (!this.room) this.store('atlas-room', { code: v.code, when: Date.now() });
    this.known = true; this.fails = 0; this.on.link(true);
    if (v.me === v.turnOf && ['hide', 'seek', 'done'].includes(v.phase)) { // I am the hider: my own copy has the secrets
      const w = ROOM.world(v.cfg.map), kept = this.keeper || this.store('atlas-keep');
      this.keeper = kept && kept.code === v.code && kept.round === v.round ? { ...kept, w } : null;
      const again = this.fresh; this.fresh = false;
      if (this.keeper && v.phase !== 'done' && (v.phase === 'hide' || again)) { this.view = v; return this.share(); }
      if (this.keeper) v.r = this.keeper.r;
    } else { this.keeper = null; this.fresh = false; }
    this.view = v; this.on.state(v);
  },
  share() { const k = this.keeper; this.store('atlas-keep', { code: k.code, round: k.round, r: k.r }); if (!this.up({ t: 'round', r: ROOM.share(k.r) })) this.fresh = true; },
  send(m) { // one thing this player did
    const v = this.view;
    if (m.t === 'hide') { const w = ROOM.world(v.cfg.map); this.keeper = { code: v.code, round: v.round, w, r: newRound(w, RULES, m.stop) }; this.share(); return true; }
    if (['reply', 'keep', 'card', 'slip'].includes(m.t)) { if (!this.keeper || !ROOM.play(this.keeper.w, this.keeper.r, true, m)) return false; this.share(); return true; }
    return this.up(m.t === 'ask' || m.t === 'move' ? { t: 'do', m } : m);
  }
};
