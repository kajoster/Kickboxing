// Ottelun säännöt: 60 askelta sekunnissa. Kehän mitat: x -RX..RX, syvyys y -RY..RY.
const RX = 112, RY = 40;
const MOVES = { // s = valmistelu, a = osuma-aika, r = palautuminen
  punch: { s: 5, a: 4, r: 9, reach: 30, dmg: 5, stun: 14, kb: 2.2, cd: 0 },
  kick: { s: 9, a: 5, r: 14, reach: 36, dmg: 8, stun: 18, kb: 3.4, cd: 0 },
  stretch: { s: 14, a: 14, r: 20, reach: 135, dmg: 10, stun: 24, kb: 4.5, cd: 110 },
  tackle: { s: 9, a: 22, r: 24, reach: 20, dmg: 12, stun: 0, kb: 0, cd: 160 },
};
const FLY = 40, HOP = 10, HOPS = 5, LIE = 34, RISE = 18;
const PLAYER_STATS = { speed: 1.35, dmg: 1, hp: 100 };
const botStats = l => { const t = (l - 1) / 9; return { speed: .7 + t * .85, dmg: .5 + t * .55, hp: 70 + t * 40, wait: 46 - t * 37, dodge: t * .75, zeal: .22 + t * .72, lvl: l }; };

function makeFighter(look, stats, side) {
  return { look, stats, side, x: side * 55, y: 0, vx: 0, face: -side, hp: stats.hp, st: 'idle', t: 0, move: null, hitDone: false, ext: 0, cd: { stretch: 0, tackle: 0 }, poise: 0, safe: 0, walk: 0, buf: null, bufT: 0, flash: 0, ko: false, ai: { t: 20, mx: 0, my: 0, seen: null } };
}
class Fight {
  constructor(a, b, o = {}) { this.o = o; this.wins = o.wins || [0, 0]; this.looks = [a, b]; this.stats = [o.statsA || PLAYER_STATS, o.pvp ? PLAYER_STATS : botStats(o.level || 5)]; this.events = []; this.fxs = []; this.shake = 0; this.newRound(); }
  newRound() { this.f = [makeFighter(this.looks[0], this.stats[0], -1), makeFighter(this.looks[1], this.stats[1], 1)]; this.time = 60 * 60; this.phase = this.o.demo ? 'play' : 'intro'; this.pt = 0; this.fxs = []; this.msg = ''; }
  emit(n, d) { this.events.push([n, d]); }
  step(input, input2) {
    this.pt++; if (this.shake) this.shake--; for (const p of this.fxs) p.t++; this.fxs = this.fxs.filter(p => p.t < p.n);
    const [a, b] = this.f, live = this.phase === 'play';
    if (this.phase === 'intro') { if (this.pt === 1) this.emit('round'); if (this.pt === 85) this.emit('bell'); if (this.pt > 85) { this.phase = 'play'; this.pt = 0; } }
    const none = { mx: 0, my: 0, act: null };
    const ia = live ? (input || this.think(a, b)) : none, ib = live ? (input2 || this.think(b, a)) : none;
    this.drive(a, b, ia); this.drive(b, a, ib); this.part();
    if (live && !this.o.demo) {
      this.time--; if (this.o.ghost) return; // vieraan arvio ei päätä eriä, isäntä päättää
      const ko = this.f.findIndex(q => q.ko);
      if (ko >= 0) this.endRound(this.f[0].ko && this.f[1].ko ? -1 : 1 - ko, 'K.O.!');
      else if (this.time <= 0) { const d = a.hp / a.stats.hp - b.hp / b.stats.hp; this.endRound(d === 0 ? -1 : d > 0 ? 0 : 1, 'AIKA LOPPUI'); }
    }
    if (this.phase === 'end' && this.pt > 200 && !this.o.ghost) { if (Math.max(...this.wins) >= 2) { this.phase = 'over'; this.emit('over', this.wins[0] > this.wins[1]); } else this.newRound(); }
  }
  endRound(w, msg) { this.phase = 'end'; this.pt = 0; this.msg = msg; this.winner = w; if (w >= 0) this.wins[w]++; this.emit('bell'); }
  // Kehästä ei saa poistua
  clamp(q) { const r = Math.hypot(q.x / RX, q.y / RY); if (r > 1) { q.x /= r; q.y /= r; return true; } }
  part() { const [a, b] = this.f; if ([a, b].some(q => q.st === 'down')) return; const dx = b.x - a.x, min = 20; if (Math.abs(b.y - a.y) < 9 && Math.abs(dx) < min) { const p = (min - Math.abs(dx)) / 2 * (dx < 0 ? -1 : 1); a.x -= p; b.x += p; this.clamp(a); this.clamp(b); } }
  drive(q, op, inp) {
    for (const k in q.cd) if (q.cd[k]) q.cd[k]--; if (q.safe) q.safe--; if (q.flash) q.flash--; q.poise = Math.max(0, q.poise - .07);
    if (inp.act) { q.buf = inp.act; q.bufT = 10; } else if (q.bufT && !--q.bufT) q.buf = null;
    q.t++;
    if (q.st === 'down') return this.fall(q);
    if (q.vx) { q.x += q.vx; q.vx *= .82; if (Math.abs(q.vx) < .1) q.vx = 0; }
    if (q.st === 'hurt') { if (q.t > q.stun) { q.st = 'idle'; q.t = 0; } }
    if (q.st === 'idle') {
      if (op.st !== 'down') q.face = op.x >= q.x ? 1 : -1;
      const m = Math.hypot(inp.mx, inp.my);
      if (m > .2) { const s = q.stats.speed / Math.max(1, m); q.x += inp.mx * s; q.y += inp.my * s * .75; q.walk++; } else q.walk = 0;
      if (q.buf && !q.cd[q.buf]) { q.st = 'move'; q.move = q.buf; q.buf = null; q.t = 0; q.hitDone = false; q.ext = 0; if (MOVES[q.move].cd) q.cd[q.move] = MOVES[q.move].cd; if (q.move === 'punch' || q.move === 'kick') this.emit('swing', q.side); }
    } else if (q.st === 'move') this.attack(q, op);
    this.clamp(q);
  }
  attack(q, op) {
    const m = MOVES[q.move], t = q.t - m.s, on = t >= 0 && t < m.a;
    if (t === 0 && (q.move === 'stretch' || q.move === 'tackle')) this.emit(q.move, q.side);
    let reach = m.reach;
    if (q.move === 'stretch') { q.ext = t < 0 ? 0 : t < m.a ? (q.hitDone ? q.ext : m.reach * (t + 1) / m.a) : q.ext * (1 - (t - m.a) / m.r); reach = q.ext + 10; }
    if (q.move === 'tackle' && on && !q.hitDone) { q.x += q.face * 3.3; if (Math.abs(op.y - q.y) < 16) q.y += Math.sign(op.y - q.y) * .4; }
    const dx = (op.x - q.x) * q.face;
    if (on && !q.hitDone && dx > -6 && dx < reach && Math.abs(op.y - q.y) < 13 && op.st !== 'down' && !op.safe) {
      q.hitDone = true; if (q.move === 'stretch') q.ext = Math.max(8, dx - 8);
      this.hit(q, op, m);
    }
    if (q.t >= m.s + m.a + m.r) { q.st = 'idle'; q.t = 0; q.move = null; q.ext = 0; }
  }
  hit(q, op, m) {
    op.hp = Math.max(this.o.demo ? 40 : 0, op.hp - m.dmg * q.stats.dmg); op.poise += m.dmg * 1.6; op.flash = 5; this.shake = 6; this.emit('hit');
    this.fxs.push({ k: 'pow', x: op.x - q.face * 6, y: op.y, z: 24, t: 0, n: 16 });
    op.move = null; op.ext = 0; op.t = 0;
    if (op.hp <= 0) { if (this.o.ghost) op.hp = 1; else op.ko = true; }
    if (op.ko || q.move === 'tackle' || op.poise > 46) { op.st = 'down'; op.dir = q.face; op.face = -q.face; op.poise = 0; op.vx = 0; this.emit('fly'); }
    else { op.st = 'hurt'; op.stun = m.stun; op.vx = q.face * m.kb; }
  }
  // Kaatuminen: hyppy taaksepäin, hajoaminen pikseleiksi, lento ja piip piip piip -pomput
  fall(q) {
    const t = q.t, H = FLY + HOP * HOPS;
    if (t <= FLY) q.x += q.dir * 1.5;
    else if (t <= H) { const k = (t - FLY - 1) % HOP; if (k === 0) { const n = (t - FLY - 1) / HOP; this.emit('piip', n); this.fxs.push({ k: 'dust', x: q.x, y: q.y, z: 0, t: 0, n: 14 }); } q.x += q.dir * .7; }
    else if (!q.ko && t > H + LIE + RISE) { q.st = 'idle'; q.t = 0; q.safe = 50; }
    this.clamp(q);
  }
  // Moninpeli: tilanne pakataan taulukoiksi ja puretaan vieraan laitteella
  pack() {
    const r = v => Math.round(v * 100) / 100;
    return { g: [this.time, this.phase, this.pt, this.msg, this.winner ?? -1, this.wins, this.shake], f: this.f.map(q => [r(q.x), r(q.y), q.face, r(q.hp), q.st, q.t, q.move, r(q.ext), q.cd.stretch, q.cd.tackle, q.walk, q.flash, +q.ko, q.safe, r(q.vx), q.stun || 0, r(q.poise), q.buf, q.bufT, +q.hitDone, q.dir || 0]), x: this.fxs.map(p => [p.k, r(p.x), r(p.y), p.z, p.t, p.n]) };
  }
  unpack(d) {
    const N = v => Number.isFinite(+v) ? +v : 0, one = (v, list) => list.includes(v) ? v : list[0];
    const [time, phase, pt, msg, winner, wins, shake] = d.g;
    Object.assign(this, { time: N(time), phase: one(phase, ['play', 'intro', 'end', 'over']), pt: N(pt), msg: String(msg).slice(0, 14), winner: N(winner), wins: [N(wins[0]), N(wins[1])], shake: N(shake) });
    this.f.forEach((q, i) => {
      const [x, y, face, hp, st, t, move, ext, c1, c2, walk, flash, ko, safe, vx, stun, poise, buf, bufT, done, dir] = d.f[i], m = Object.hasOwn(MOVES, move) ? move : null;
      Object.assign(q, { x: N(x), y: N(y), face: N(face) < 0 ? -1 : 1, hp: N(hp), st: one(st, ['idle', 'move', 'hurt', 'down']), t: N(t), move: m, ext: Math.min(200, Math.max(0, N(ext))), cd: { stretch: N(c1), tackle: N(c2) }, walk: N(walk), flash: N(flash), ko: !!ko, safe: N(safe), vx: N(vx), stun: N(stun), poise: N(poise), buf: Object.hasOwn(MOVES, buf) ? buf : null, bufT: N(bufT), hitDone: !!done, dir: Math.sign(N(dir)) });
      if (q.st === 'move' && !m) q.st = 'idle';
    });
    this.fxs = d.x.slice(0, 20).map(([k, x, y, z, t, n]) => ({ k, x: N(x), y: N(y), z: N(z), t: N(t), n: N(n) }));
  }
  // Botti: mitä kovempi taso, sitä nopeampi, tarkempi ja väistävämpi
  think(q, op) {
    const s = q.stats.wait === undefined ? botStats(5) : q.stats, ai = q.ai, R = Math.random; let act = null;
    if (op.st === 'move' && (op.move === 'stretch' || op.move === 'tackle') && ai.seen !== op.move) { ai.seen = op.move; if (R() < s.dodge && Math.abs(op.y - q.y) < 16) { ai.my = q.y > op.y || (q.y === op.y && R() < .5) ? 1 : -1; if (Math.abs(q.y + ai.my * 20) > RY) ai.my *= -1; ai.mx = 0; ai.t = 24; } }
    if (op.st !== 'move') ai.seen = null;
    if (--ai.t > 0) return { mx: ai.mx, my: ai.my, act };
    const dx = op.x - q.x, d = Math.abs(dx), dy = op.y - q.y, dirx = Math.sign(dx) || 1, lined = Math.abs(dy) < 10;
    ai.t = 4 + s.wait * (.4 + R() * .8); ai.mx = ai.my = 0;
    if (op.st === 'down') { if (d < 60) ai.mx = -dirx * .7; ai.t = 14; }
    else if (R() > s.zeal) { const r = R(); if (r < .35) ai.mx = -dirx; else if (r < .7) ai.my = R() < .5 ? -1 : 1; ai.t = Math.min(ai.t, 26); }
    else if (lined && d < 35 && !op.safe) { act = d < 29 && R() < .55 ? 'punch' : 'kick'; if (s.lvl > 5 && !q.cd.tackle && R() < .18) act = 'tackle'; }
    else if (lined && d > 45 && d < 128 && !q.cd.stretch && R() < .45) act = 'stretch';
    else if (lined && d > 34 && d < 80 && !q.cd.tackle && s.lvl > 2 && R() < .4) act = 'tackle';
    else { ai.mx = d > 26 ? dirx : 0; ai.my = Math.abs(dy) > 5 ? Math.sign(dy) * Math.min(1, Math.abs(dy) / 10) : 0; ai.t = Math.min(ai.t, 12); }
    return { mx: ai.mx, my: ai.my, act };
  }
}
