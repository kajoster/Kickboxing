{
const $ = s => document.querySelector(s), cv = $('#cv'), ctx = cv.getContext('2d'), stage = $('#stage');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// --- Tallennus: raha = ansaittu - ostettujen hinnat ---
let save = { earned: 0, owned: [], look: { ...DEFAULT_LOOK }, beaten: {}, t: 0 };
const price = k => { const [c, id] = k.split('.'); return WARES[c]?.items.find(i => i.id === id)?.price || 0; };
const money = () => Math.max(0, save.earned - save.owned.reduce((s, k) => s + price(k), 0));
const has = (c, id) => !price(c + '.' + id) || save.owned.includes(c + '.' + id);
function merge(o) {
  if (!o || typeof o !== 'object') return;
  const newer = (+o.t || 0) > save.t;
  save.earned = Math.max(save.earned, +o.earned || 0);
  save.owned = [...new Set([...save.owned, ...(Array.isArray(o.owned) ? o.owned : [])])].filter(price);
  save.beaten = { ...(o.beaten || {}), ...save.beaten };
  if (newer) { save.t = +o.t; for (const c in WARES) { const id = o.look?.[c]; if (WARES[c].items.some(i => i.id === id) && has(c, id)) save.look[c] = id; } }
}
try { merge(JSON.parse(localStorage.getItem('kbp-save'))); } catch {}
let cloud = null, busy = false, dirty = false;
function store() { save.t = Date.now(); try { localStorage.setItem('kbp-save', JSON.stringify(save)); } catch {} push(); }
async function push() { if (!cloud) return; if (busy) { dirty = true; return; } busy = true; try { await cloud.set(JSON.parse(JSON.stringify(save))); } catch {} busy = false; if (dirty) { dirty = false; push(); } }
(async () => {
  try {
    const [db, user] = await Promise.all([window.claude?.use('db'), window.claude?.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return; const doc = db.doc('data/users/' + id + '/save'), s = await doc.get();
    if (s.metadata?.fromCache) return;
    const had = s.exists; if (had) merge(s.data()); cloud = doc; if (save.t) { try { localStorage.setItem('kbp-save', JSON.stringify(save)); } catch {} push(); } refresh();
  } catch {}
})();

// --- Näkymän koko: loogisia pikseleitä vähintään 256 x 192 ---
const touch = matchMedia('(pointer:coarse) and (orientation:landscape)');
let W = 256, H = 192, S = 1, geo = {}, screen = 'title', back = null;
function layout() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  // kosketusnäytöllä vaakatasossa jätetään kehän sivuille tilaa ohjaimille
  const side = screen === 'fight' && touch.matches ? (h >= 520 ? 205 : 180) : 0;
  S = Math.min(w / 256, h / 192, side ? Math.max(1, (w - 2 * side) / 244) : 99); W = Math.ceil(w / S); H = Math.ceil(h / S); cv.width = W; cv.height = H; ctx.imageSmoothingEnabled = false;
  const ry = Math.max(34, Math.min(60, H * .19)), title = screen === 'title', low = title && H < 260;
  geo = { cx: W / 2 | 0, rx: 118, ry: ry | 0, cy: H - ry - (title ? low ? 18 : 60 : 22) | 0, wide: W > 300 };
  geo.top = geo.cy - geo.ry;
  const logo = geo.wide && H < 260 ? { y: 10, one: true } : { y: Math.max(H < 260 ? 6 : 34, (geo.top - 60 - 190) * .35) | 0 };
  geo.logo = logo; const bottom = logo.one ? 58 : logo.y + (H < 260 ? 74 : 104);
  const p = $('#play'), size = logo.one || H < 260 ? 24 : 40;
  const duo = $('#duo'), tall = w < h; duo.style.top = tall ? (bottom + size * 1.6 + 8) * S + 'px' : ''; duo.classList.toggle('tall', tall);
  p.style.top = bottom * S + 'px'; p.style.fontSize = size * S + 'px'; p.style.width = size * 4.9 * S + 'px'; p.style.height = size * 1.6 * S + 'px';
  $('#corner').style.top = screen === 'fight' && touch.matches ? 19 * S + 'px' : '';
  back = null;
}
new ResizeObserver(layout).observe(stage);

// --- Areena ---
function paintBack() {
  back = [0, 1].map(fr => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), { cx, cy, rx, ry, top } = geo;
    const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, w, h); };
    const title = screen === 'title', crowdTop = title ? top - 52 : 0, floor = top - 12;
    R(0, 0, W, H, '#0000a8');
    if (title) { R(0, 0, W, crowdTop, '#fcfcfc'); for (let y = 0; y < crowdTop; y += 8) for (let x = y % 16 ? 4 : 0; x < W; x += 8) if (y > crowdTop * .35) R(x, y, y > crowdTop * .7 ? 4 : 2, y > crowdTop * .7 ? 4 : 2, '#a8d8fc'); }
    // yleisö
    const cols = ['#0038c8', '#2050d8', '#1830b0', '#4878f0'], skins = ['#fcbc94', '#c87840', '#885020'], tops = ['#e40028', '#00a800', '#f8b800', '#fcfcfc', '#0088fc'];
    let row = 0;
    for (let y = floor - 6; y > crowdTop - 6; y -= 13, row++) for (let i = -1; i < W / 13 + 1; i++) {
      const n = (i * 37 + row * 91 + i * i * 7 & 255), x = i * 13 + (row % 2 ? 6 : 0), b = (n + fr) % 3 === 0 ? -2 : 0, near = row < 2;
      if (y - 10 < crowdTop && title) continue;
      const body = near ? tops[n % 5] : cols[n % 4], head = near ? skins[n % 3] : cols[(n + 1) % 4];
      R(x, y + b, 11, 14, INK); R(x + 1, y + 1 + b, 9, 13, body); R(x + 2, y - 8 + b, 7, 8, INK); R(x + 3, y - 7 + b, 5, 7, head); R(x + 3, y - 7 + b, 5, 2, n % 2 ? INK : '#703800');
      if (b && near) { R(x - 1, y - 6, 2, 8, head); R(x + 10, y - 6, 2, 8, head); }
    }
    if (!title && H > 230) for (let i = 0; i < 4; i++) { const x = W * (i + .5) / 4 | 0; R(x - 12, 38, 24, 9, INK); R(x - 10, 40, 20, 5, '#fcf0a0'); R(x - 1, 30, 2, 8, INK); }
    // katsomon reunus ja lattia
    R(0, floor, W, 3, '#fcfcfc'); R(0, floor + 3, W, 7, '#0058f8'); R(0, floor + 10, W, H, '#008850'); for (let y = floor + 14; y < H; y += 10) for (let x = (y / 10 & 1) * 10; x < W; x += 20) R(x, y, 6, 2, '#007040');
    // kehän reuna, matto
    const oval = (y0, a, b, col) => { for (let y = -b; y <= b; y++) { const w = Math.round(a * Math.sqrt(Math.max(0, 1 - y * y / (b * b + b)))); R(cx - w, y0 + y, w * 2, 1, col); } };
    oval(cy + 14, rx + 2, ry + 2, INK); for (let i = 13; i > 0; i--) oval(cy + i, rx, ry, i > 10 ? '#780010' : '#b00020');
    oval(cy, rx, ry, '#fc4860'); oval(cy, rx - 4, ry - 3, '#e40028'); oval(cy, rx - 7, ry - 5, '#d8e0ec');
    for (let y = -ry + 8; y < ry - 6; y += 6) { const w = (rx - 12) * Math.sqrt(1 - y * y / (ry * ry)); for (let x = -w; x < w; x += 12) R(cx + x, cy + y, 4, 1, '#b8c4d8'); }
    oval(cy, 34, ry * .3 | 0, '#a8c8fc'); oval(cy, 30, (ry * .3 | 0) - 2, '#d8e0ec');
    const sign = 'NO LEAVING'; for (let i = 0; i < 10; i++) { const x = (i - 4.5) * 9; text(g, sign[i], cx + x, cy + ry * Math.sqrt(1 - (x / rx) ** 2) + 3, '#fcfcfc', 1, .5, null); }
    // köydet takana
    const back1 = x => cy - ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
    for (const a of [-1, -.62, .62, 1]) { const x = cx + a * (rx - 1) - 2, y = back1(a * (rx - 1)); R(x - 1, y - 31, 7, 33, INK); R(x, y - 30, 5, 31, '#fcfcfc'); R(x, y - 30, 5, 5, '#f8b800'); }
    for (const h of [13, 25]) for (let x = -rx + 1; x < rx - 1; x++) { const y = back1(x) - h, n = Math.max(1, Math.abs(back1(x + 1) - back1(x)) | 0); R(cx + x, y - 1, 1, 5 + n, INK); R(cx + x, y, 1, 3 + n, '#e40028'); R(cx + x, y, 1, 1, '#fc7888'); }
    return c;
  });
}
function ledgeRef(fr) { // tuomari katsomon reunalla
  const x = Math.max(8, geo.cx - 122), jump = fight.phase === 'end' && (fr >> 3) % 2 ? 4 : 0, y = geo.top - 12 - jump, R = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + a, y + b, w, h); };
  R(-1, -21, 14, 22, INK); R(0, -13, 12, 9, '#fcfcfc'); for (const i of [1, 5, 9]) R(i, -13, 2, 9, INK); R(2, -20, 8, 7, '#fcbc94'); R(2, -20, 8, 2, INK); R(4, -17, 1, 2, INK); R(8, -17, 1, 2, INK); R(1, -4, 4, 4, '#383850'); R(7, -4, 4, 4, '#383850');
}

const GLOVE = ['.#####..', '#######.', '########', '########', '#######.', '.#####..', '.#####..', '.#####..'];
function drawLogo(fr) {
  const { y, one } = geo.logo, k = one ? 3 : H < 260 ? 3 : 4, G = '#00a800', D = '#003c00', cx = geo.cx;
  const put = (str, x, yy) => text(ctx, str, x, yy, G, k, 0, D);
  const u = 8 * k; let x0 = one ? cx - 5.5 * u : cx - 2 * u, y2 = one ? y : y + u + k * 2;
  put('KICK', x0, y); const bx = one ? x0 + 5 * u : cx - 3 * u;
  // punainen räjähdys G-kirjaimen takana
  const gx = bx + 5.45 * u, gy = y2 + u / 2, big = calm ? 0 : (fr >> 4) % 2;
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = u * (i % 2 ? .62 : .92) + big * 2; ctx.fillStyle = i % 2 ? '#fc7888' : '#e40028'; for (let q = 0; q < r; q += 2) { const s = Math.max(2, (1 - q / r) * k * 4 | 0); ctx.fillRect(gx + Math.cos(a) * q - s / 2 | 0, gy + Math.sin(a) * q - s / 2 | 0, s, s); } }
  put('B', bx, y2); put('XING', bx + 2 * u, y2);
  for (const [c, dx, dy] of [[D, -1, 0], [D, 2, 0], [D, 0, -1], [D, 1, 2], [G, 0, 0]]) { ctx.fillStyle = c; GLOVE.forEach((r, j) => [...r].forEach((q, i) => q === '#' && ctx.fillRect(bx + u + i * k + dx - k * .5 | 0, y2 + j * k + dy, k, k))); }
  ctx.fillStyle = '#88f888'; ctx.fillRect(bx + u + k | 0, y2 + k, k * 2, k); ctx.fillStyle = D; ctx.fillRect(bx + u + k * .5 | 0, y2 + k * 5, k * 5, Math.max(1, k / 2 | 0));
  const py = y2 + u + k * 2.5 | 0; ctx.fillStyle = '#0058f8'; for (let i = 0; i < 3; i++) ctx.fillRect(cx - 62 + i * 5, py + 1 + i * 5, 34 - i * 6, 3);
  text(ctx, 'PIXEL', cx - 16, py, '#0058f8', 2, 0, '#fcfcfc');
}

// --- Piirto ---
let pvp = false, me = 0, partner = null, gameNo = 0;
// isäntä: vieraan napit jonossa, viimeksi käytetty numero, tapahtumaloki; vieras: omat vielä vahvistamattomat napit ja uusin tilanne
let queue = [], lastIn = 0, ack = 0, inbox = [0, 0], tickNo = 0, evNo = 0, evLog = [], hist = [], seq = 0, snap = null, got = 0, lastEv = 0, far = [0, 0];
let fight = new Fight(save.look, BOTS[1].look, { demo: true, level: 6, statsA: botStats(6) }), level = 1, frame = 0, paused = false;
const sx = x => geo.cx + x, sy = y => geo.cy + y * (geo.ry - 6) / RY;
function drawOne(q, op) {
  let x = sx(q.x + (q.ox || 0)), y = sy(q.y + (q.oy || 0)), pose = 'idle', z = 0; const o = { flip: q.face < 0, white: q.flash > 2 };
  const m = q.move && MOVES[q.move], t = q.t;
  if (q.st === 'idle') { if (q.walk) o.stride = [0, 4, 0, -4][(q.walk >> 2) % 4]; else o.bob = (frame + (q.side > 0 ? 14 : 0) >> 4) % 2; }
  if (q.st === 'hurt') pose = 'hurt';
  if (q.st === 'move') { const pre = t < m.s, post = t > m.s + m.a + 4; pose = { punch: pre ? 'wind' : post ? 'idle' : 'punch', kick: pre || post ? 'lift' : 'kick', stretch: pre ? 'wind' : 'reach', tackle: pre || post ? 'crouch' : 'tackle' }[q.move]; if (q.move === 'stretch' && q.ext > 0) o.noArm = true; }
  if (q.st === 'down') {
    o.ko = true; pose = 'air'; const Q = Math.floor(t / 4) * 4; // nykivä pikseliliike
    if (t <= FLY) { const k = Q / FLY; z = Math.sin(k * Math.PI) * 34; o.rot = Math.min(5, Q / 8 | 0) % 4; o.split = Math.sin(k * Math.PI) * .9; }
    else if (t <= FLY + HOP * HOPS) { const n = (t - FLY - 1) / HOP | 0, k = ((t - FLY - 1) % HOP) / HOP; z = Math.round(Math.sin(k * Math.PI) * (11 - n * 2) / 2) * 2; o.rot = 1; o.split = Math.max(0, .28 - n * .08) * Math.sin(k * Math.PI); }
    else if (q.ko || t <= FLY + HOP * HOPS + LIE) o.rot = 1; else { pose = 'crouch'; o.ko = false; }
    if (o.rot) y += 12;
    x = Math.round(x / 2) * 2;
  }
  if (q.safe && q.safe % 6 < 3) return;
  if (['end', 'over'].includes(fight.phase) && fight.winner >= 0 && fight.f[fight.winner] === q && q.st === 'idle') { pose = 'win'; o.stride = 0; o.bob = 0; z = Math.abs(Math.sin(fight.pt / 9)) * 9; }
  const shw = z > 20 ? 8 : 13, gy = Math.round(sy(q.y + (q.oy || 0))); ctx.fillStyle = '#7080a0'; ctx.fillRect(Math.round(x) - shw, gy - 2, shw * 2, 4); ctx.fillRect(Math.round(x) - shw + 3, gy - 3, shw * 2 - 6, 6);
  drawFighter(ctx, x, y - z, q.look, pose, o);
  if (o.noArm) { // venyvä käsi
    const s = q.face, sk = ware('skin', q.look.skin), g = ware('glove', q.look.glove), ay = Math.round(y - 22), x0 = Math.round(x + s * 6), len = Math.round(q.ext), R = (a, w, yy, h, c) => { ctx.fillStyle = c; ctx.fillRect(s > 0 ? x0 + a : x0 - a - w, ay + yy, w, h); };
    R(0, len + 2, -3, 7, INK); R(0, len, -2, 5, sk.c); R(0, len, 2, 1, sk.d); for (let i = 6; i < len; i += 8) R(i, 2, -2, 5, sk.d);
    R(len, 15, -6, 13, INK); R(len - 1, 17, -4, 9, INK); R(len + 1, 13, -5, 11, g.c); R(len, 15, -3, 7, g.c); R(len + 6, 5, -4, 2, g.d); R(len, 2, -3, 7, '#fcfcfc');
  }
}
function drawFx(p) {
  const x = sx(p.x) | 0, y = sy(p.y) - p.z | 0;
  if (p.k === 'pow') { const r = 5 + p.t; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, s = p.t < 8 ? 4 : 2; ctx.fillStyle = i % 2 ? '#f8b800' : '#fcfcfc'; ctx.fillRect(x + Math.cos(a) * r - s / 2 | 0, y + Math.sin(a) * r - s / 2 | 0, s, s); } }
  else { ctx.fillStyle = '#8090b0'; for (const i of [-1, 1]) { ctx.fillRect(x + i * (8 + p.t) | 0, y - p.t / 2 | 0, 4, 4); ctx.fillRect(x + i * (4 + p.t / 2) | 0, y - p.t | 0, 2, 2); } }
}
function ownMark(q) { // nuoli oman ukkelin yläpuolella
  if (q.st === 'down') return; const x = sx(q.x + (q.ox || 0)) | 0, y = sy(q.y + (q.oy || 0)) - 58 + (frame >> 4) % 2 | 0;
  for (const [c, e] of [[INK, 1], ['#f8d848', 0]]) { ctx.fillStyle = c; for (let i = 0; i < 5; i++) ctx.fillRect(x - 4 + i - e, y + i - e, 9 - i * 2 + e * 2, 1 + e * 2); }
}
function hud() {
  const [a, b] = fight.f, m = 6, bw = Math.min(110, W / 2 - 26);
  const bar = (q, x, right) => { ctx.fillStyle = INK; ctx.fillRect(x - 2, 6, bw + 4, 12); ctx.fillStyle = '#fcfcfc'; ctx.fillRect(x - 1, 7, bw + 2, 10); ctx.fillStyle = '#780010'; ctx.fillRect(x, 8, bw, 8); const w = Math.ceil(bw * q.hp / q.stats.hp); ctx.fillStyle = q.hp / q.stats.hp > .3 ? '#38d838' : '#f8b800'; ctx.fillRect(right ? x : x + bw - w, 8, w, 8); ctx.fillStyle = '#fff8'; ctx.fillRect(right ? x : x + bw - w, 9, w, 2); };
  bar(a, m + 2); bar(b, W - m - 2 - bw, true);
  const [n0, n1] = fight.wins; if (pvp && Net.info.ms) text(ctx, Math.round(Net.info.ms) + 'MS' + (Net.info.relay ? ' KIERTO' : ''), m + 2, 34, Net.info.ms < 60 ? '#88f888' : Net.info.ms < 130 ? '#f8d848' : '#fc7888');
  const na = pvp ? (me ? 'KAVERI' : 'OMA') : 'PELAAJA', nb = pvp ? (me ? 'OMA' : 'KAVERI') : level + ' ' + BOTS[level - 1].name;
  text(ctx, na, m + 2, 22, pvp && !me ? '#f8d848' : '#fcfcfc'); text(ctx, nb, W - m - 2, 22, pvp && me ? '#f8d848' : '#fcfcfc', 1, 1);
  for (let i = 0; i < 2; i++) for (const [n, x] of [[n0, m + bw - 6 - i * 10], [n1, W - m - bw - 2 + i * 10]]) { if (x > W - m - bw - 3 && bw < 104 && nb.length > 8) continue; ctx.fillStyle = INK; ctx.fillRect(x - 1, 21, 9, 9); ctx.fillStyle = n > i ? '#f8b800' : '#5868a0'; ctx.fillRect(x, 22, 7, 7); }
  text(ctx, String(Math.max(0, Math.ceil(fight.time / 60))).padStart(2, '0'), geo.cx, 8, '#fcfcfc', 1, .5);
  const big = (s, c) => { const k = s.length * 16 > W - 16 ? 1 : W > s.length * 24 + 20 && s.length < 9 ? 3 : 2; text(ctx, s, geo.cx, Math.max(40, geo.top - (H > 230 ? 78 : 34)), c, k, .5); };
  if (fight.phase === 'intro') big(fight.pt < 50 ? 'KIERROS ' + (n0 + n1 + 1) : 'TAISTELE!', '#f8d848');
  if (fight.phase === 'end') big(fight.pt < 100 ? fight.msg : fight.winner < 0 ? 'TASAPELI' : fight.winner === me ? 'VOITIT!' : pvp ? 'KAVERI VOITTI' : 'BOTTI VOITTI', fight.pt < 100 ? '#fc4860' : '#f8d848');
}
function draw() {
  if (!back) paintBack();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(back[calm ? 0 : (frame >> 4) % 2], 0, 0);
  if (screen === 'fight' && H > 170) ledgeRef(frame);
  ctx.save(); if (fight.shake && !calm) ctx.translate(fight.shake % 2 ? 2 : -2, 0);
  const s = [...fight.f].sort((a, b) => a.y - b.y); drawOne(s[0]); drawOne(s[1]); fight.fxs.forEach(drawFx); if (pvp) ownMark(fight.f[me]); ctx.restore();
  if (screen === 'title') drawLogo(frame); else hud();
}

// --- Ohjaus ---
const keys = {}, pad = { x: 0, y: 0 }; let act = null;
const KEY = { z: 'punch', x: 'kick', c: 'stretch', v: 'tackle', j: 'punch', k: 'kick', l: 'stretch', i: 'tackle' };
addEventListener('keydown', e => {
  Sound.wake(); if (screen !== 'fight') { if (e.key === 'Escape' && screen !== 'title') go('title'); if (e.key === 'Enter' && e.target.id === 'code') $('#join').click(); return; }
  const k = e.key.toLowerCase(); if (k === 'escape' || k === 'p') return void (e.repeat || (paused ? resume() : pause())); if (paused) return;
  if (k.startsWith('arrow') || k === ' ') e.preventDefault(); keys[k] = true; if (KEY[k] && !e.repeat) press(KEY[k]);
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function press(m) { act = m; }
for (const b of document.querySelectorAll('#moves button')) {
  b.addEventListener('pointerdown', e => { e.preventDefault(); Sound.wake(); b.classList.add('down'); press(b.dataset.m); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('down'));
  b.addEventListener('click', e => { if (e.detail === 0) press(b.dataset.m); });
}
const P = $('#pad'); let pid = null;
function padAt(e) { const r = P.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; pad.x = Math.abs(x) > .22 ? Math.sign(x) : 0; pad.y = Math.abs(y) > .22 ? Math.sign(y) : 0; if (Math.abs(x) > 2.4 * Math.abs(y)) pad.y = 0; if (Math.abs(y) > 2.4 * Math.abs(x)) pad.x = 0; showPad(); }
function keysUp() { for (const k in keys) keys[k] = false; pid = null; pad.x = pad.y = 0; showPad(); }
function showPad() { for (const [c, on] of [['u', pad.y < 0], ['d', pad.y > 0], ['l', pad.x < 0], ['r', pad.x > 0]]) P.querySelector('.' + c).classList.toggle('on', on); }
P.addEventListener('pointerdown', e => { e.preventDefault(); Sound.wake(); pid = e.pointerId; try { P.setPointerCapture(pid); } catch {} padAt(e); });
P.addEventListener('pointermove', e => { if (e.pointerId === pid) padAt(e); });
for (const t of ['pointerup', 'pointercancel']) P.addEventListener(t, e => { if (e.pointerId === pid) { pid = null; pad.x = pad.y = 0; showPad(); } });
// estää selaimen omat eleet (zoomaus, tekstin valinta), jotka katkaisisivat ohjauksen
for (const e of [$('#controls'), cv]) e.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => { if (screen === 'fight') e.preventDefault(); }, { passive: false });
$('#controls').addEventListener('contextmenu', e => e.preventDefault());
const input = () => { const k = n => keys[n] ? 1 : 0, r = { mx: pad.x || (k('arrowright') || k('d')) - (k('arrowleft') || k('a')), my: pad.y || (k('arrowdown') || k('s')) - (k('arrowup') || k('w')), act }; act = null; return r; };

// --- Ruudut ---
function go(s) {
  if (pvp && s !== 'fight') { Net.close(); pvp = false; me = 0; } else if (s !== 'fight' && s !== 'lobby') Net.close();
  screen = s; document.body.dataset.screen = s; closeModal(); paused = false; act = null; Sound.music(s === 'fight' ? 'fight' : 'menu');
  if (s === 'title') fight = new Fight(save.look, BOTS[Math.random() * 10 | 0].look, { demo: true, level: 6, statsA: botStats(6) });
  if (s === 'levels') levelList(); if (s === 'lobby') lobby(); if (s === 'shop') { trying = null; shop(); }
  layout(); refresh();
}
function startFight(l, wins) { if (!wins) window.tilasto?.(`bottia vastaan, taso ${l}`); level = l; fight = new Fight({ ...save.look }, BOTS[l - 1].look, { level: l, wins }); go('fight'); }
const COIN = '<svg class="coin" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-label="kolikkoa"><path fill="#080818" d="M2 0h4v1h1v1h1v4H7v1H6v1H2V7H1V6H0V2h1V1h1z"/><path fill="#f8b800" d="M2 1h4v1h1v4H6v1H2V6H1V2h1z"/><path fill="#fcf0a0" d="M2 2h1v3H2z"/><path fill="#a86000" d="M4 2h1v4H4z"/></svg>';
function refresh() {
  document.querySelectorAll('.bank').forEach(p => { p.innerHTML = COIN; p.append(money()); });
  const g = $('#mini').getContext('2d'); g.clearRect(0, 0, 40, 44); drawFighter(g, 17, 43, save.look, 'idle');
  $('#mute').innerHTML = `<svg width="24" height="24" viewBox="0 0 12 12" shape-rendering="crispEdges" style="vertical-align:middle"><path fill="#080818" d="M1 4h2V3h1V2h1V1h1v10H5v-1H4V9H3V8H1z"/>${Sound.on ? '<path fill="#080818" d="M8 4h1v4H8zM10 2h1v8h-1z"/>' : '<path fill="#e40028" d="M7 4h1v1h1v1h1V5h1V4h1v1h-1v1h-1v1h1v1h1v1h-1V8h-1V7H9v1H8v1H7V8h1V7h1V6H8V5H7z"/>'}</svg>`;
}
const reward = l => l * 10;
function pic(look, size = CELL, pose = 'idle') { const c = document.createElement('canvas'); c.width = c.height = size; drawFighter(c.getContext('2d'), size / 2 - 2, size - 5, look, pose); return c; }
function levelList() {
  $('#levelgrid').replaceChildren(...BOTS.map((b, i) => {
    const l = i + 1, e = el('button'), pay = el('span', 'purse'); e.append(el('b', '', l), pic(b.look, 60), el('span', '', b.name)); pay.innerHTML = COIN; pay.append('+' + reward(l)); e.append(pay);
    if (save.beaten[l]) e.insertAdjacentHTML('beforeend', '<svg class="won" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-label="Voitettu"><path fill="#f8b800" stroke="#080818" stroke-width=".6" d="M4 0h1v2h1v1h3v1H8v1H7v2h1v2H6V8H3v1H1V7h1V5H1V4H0V3h3V2h1z"/></svg>');
    e.onclick = () => { Sound.fx.click(); startFight(l); }; return e;
  }));
}
let tab = 'skin', trying = null;
function shop() {
  const look = { ...save.look, ...(trying ? { [tab]: trying } : {}) };
  $('#tabs').replaceChildren(...Object.entries(WARES).map(([k, w]) => { const b = el('button', '', w.name); b.setAttribute('aria-pressed', k === tab); b.onclick = () => { tab = k; trying = null; Sound.fx.click(); shop(); }; return b; }));
  $('#items').replaceChildren(...WARES[tab].items.map(i => {
    const own = has(tab, i.id), b = el('button'), s = el('span', 'purse'); b.setAttribute('aria-pressed', look[tab] === i.id);
    b.append(pic({ ...look, ...(tab === 'dye' && look.hair === 'none' ? { hair: 'short' } : {}), ...(tab === 'hair' || tab === 'dye' ? { hat: 'none' } : {}), [tab]: i.id }, 64), el('span', '', i.name)); if (own) s.textContent = 'Oma'; else { s.innerHTML = COIN; s.append(i.price); } b.append(s);
    b.onclick = () => { Sound.fx.click(); if (own) { save.look[tab] = i.id; trying = null; store(); refresh(); } else trying = i.id; shop(); }; return b;
  }));
  const g = $('#big').getContext('2d'); g.clearRect(0, 0, 72, 72); drawFighter(g, 34, 63, look, 'idle');
  const buy = $('#buy'), it = trying && ware(tab, trying); buy.disabled = !it || it.price > money(); buy.textContent = !it ? 'Valmis!' : '';
  if (it) { buy.innerHTML = COIN; buy.append(it.price > money() ? `Puuttuu ${it.price - money()}` : `Osta ${it.price}`); }
}
$('#buy').onclick = () => { const k = tab + '.' + trying; if (!trying || price(k) > money()) return; save.owned.push(k); save.look[tab] = trying; trying = null; store(); Sound.fx.coin(); refresh(); shop(); };
$('#play').onclick = () => { Sound.fx.click(); go('levels'); };
$('#custom').onclick = () => { Sound.fx.click(); go('shop'); };
$('#duo').onclick = () => { Sound.fx.click(); go('lobby'); };
$('#mute').onclick = e => { Sound.toggle(); refresh(); e.currentTarget.blur(); };
$('#pause').onclick = () => pause();
document.querySelectorAll('.back').forEach(b => b.onclick = () => { Sound.fx.click(); go('title'); });
addEventListener('pointerdown', () => { Sound.wake(); Sound.music(screen === 'fight' ? 'fight' : 'menu'); }, true);

function modal(title, msg, acts, win) { const m = $('#modal'); $('#bigqr').hidden = true; m.querySelector('.box').classList.toggle('win', !!win); m.querySelector('h2').textContent = title; m.querySelector('p').textContent = msg; m.querySelector('.acts').replaceChildren(...acts.map(([t, f]) => { const b = el('button', '', t); b.onclick = () => { Sound.fx.click(); f(); }; return b; })); m.classList.add('open'); m.querySelector('.acts button').focus({ preventScroll: true }); }
function closeModal() { $('#modal').classList.remove('open'); }
function pause(remote) { if (screen !== 'fight' || paused || fight.phase === 'over') return; paused = true; if (pvp && remote !== true) Net.send({ t: 'pause', on: true }); Sound.music(null); modal('Tauko', pvp && remote === true ? 'Kaveri laittoi pelin tauolle.' : 'Peli odottaa.', [['Jatka', () => resume()], ['Lopeta ottelu', () => go(pvp ? 'title' : 'levels')]]); }
function resume(remote) { if (!paused) return; paused = false; if (pvp && remote !== true) Net.send({ t: 'pause', on: false }); closeModal(); Sound.music('fight'); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); Sound.hush(document.hidden); });
function finish(won) {
  Sound.music(null);
  if (pvp) {
    if (won) { save.earned += PVP_PAY; store(); refresh(); Sound.fx.win(); setTimeout(Sound.fx.coin, 700); } else Sound.fx.lose();
    return modal(won ? 'Voitit!' : 'Kaveri voitti', won ? `Sait ${PVP_PAY} kolikkoa.` : 'Ota revanssi!', [['Uusi ottelu', () => { if (Net.role === 'host') rematch(); else { Net.send({ t: 'again' }); $('#modal p').textContent = 'Odotetaan kaveria.'; } }], ['Lopeta', () => go('title')]], won);
  }
  if (won) {
    window.tilasto?.(`voitto, taso ${level}`);
    const pay = reward(level); save.earned += pay; save.beaten[level] = true; store(); refresh(); Sound.fx.win(); setTimeout(Sound.fx.coin, 700);
    const next = level < 10 ? [['Taso ' + (level + 1), () => startFight(level + 1)]] : [];
    modal(level === 10 ? 'Olet mestari!' : 'Voitit!', `Sait ${pay} kolikkoa. Sinulla on nyt ${money()}.`, [...next, ['Uusi ottelu', () => startFight(level)], ['Customise', () => go('shop')], ['Valitse taso', () => go('levels')]], true);
  } else { Sound.fx.lose(); modal('Hävisit', `${BOTS[level - 1].name} oli tällä kertaa parempi.`, [['Uudestaan', () => startFight(level)], ['Valitse taso', () => go('levels')]]); }
}

// --- Moninpeli ---
const canNet = !window.claude && !!window.Peer, PVP_PAY = 20;
$('#duo').hidden = $('#site').hidden = !canNet;
function drawQr(c, url) { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), k = 8, g = c.getContext('2d'); c.width = c.height = (n + 8) * k; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.width); g.fillStyle = '#000'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * k, (y + 4) * k, k, k); }
if (canNet) { drawQr($('#site canvas'), SITE); $('#site').onclick = () => { Sound.fx.click(); modal('Peli kaverille', 'Kuvaa koodi puhelimen kameralla, niin peli aukeaa.', [['Sulje', closeModal]], true); drawQr($('#bigqr'), SITE); $('#bigqr').hidden = false; }; }
const cleanLook = o => Object.fromEntries(Object.keys(WARES).map(c => [c, ware(c, o?.[c]).id]));
const say = (t, bad) => { const s = $('#netmsg'); s.textContent = t; s.classList.toggle('bad', !!bad); };
function lobby(msg) {
  Net.close(true); partner = null; $('#room').hidden = true; $('#choose').hidden = false; $('#code').value = ''; say(msg || 'Toinen tekee pelin ja toinen liittyy siihen.', !!msg);
}
const handlers = {
  look: () => save.look,
  fail: t => { if (screen === 'lobby') lobby(t); },
  left: t => { if (screen === 'fight' && pvp) { pvp = false; me = 0; paused = true; modal('Peli loppui', t, [['Moninpeli', () => go('lobby')], ['Alkuun', () => go('title')]]); } else if (screen === 'lobby') lobby(t); },
  ready: c => {
    $('#choose').hidden = true; $('#room').hidden = false; $('#roomcode').textContent = c; const url = Net.link(c); $('#invite').hidden = !url; say('Odotetaan kaveria. Pidä peli auki.');
    if (url) { drawQr($('#qr'), url); $('#sharelink').dataset.url = url; }
  },
  data: d => {
    if (d.t === 'hello') { lastIn = ack = tickNo = evNo = seq = got = lastEv = gameNo = 0; evLog = []; /* uuden yhteyden numerot alkavat alusta */ partner = cleanLook(d.look); if (screen === 'lobby') startPvp(); }
    else if (!pvp) return;
    else if (d.t === 'i' && me === 0) { for (const r of Array.isArray(d.h) ? d.h.slice(-12) : []) if (Array.isArray(r) && r[0] > lastIn) { lastIn = r[0]; queue.push({ n: r[0], mx: Math.sign(r[1]) || 0, my: Math.sign(r[2]) || 0, act: Object.hasOwn(MOVES, r[3]) ? r[3] : null }); } }
    else if (d.t === 's' && me === 1) { if (d.o === gameNo && d.n > got) { got = d.n; snap = d; } }
    else if (d.t === 'pause') d.on ? pause(true) : resume(true);
    else if (d.t === 'again') { if (me === 1) { if (d.o > gameNo) startPvp(); } else if (fight.phase === 'over') rematch(); }
  },
};
function rematch() { startPvp(); Net.send({ t: 'again', o: gameNo }); }
function remoteInput() { // yksi vieraan nappitilanne askelta kohti; ruuhkan jälkeen kiritään
  let act = null, q; while (queue.length > 2) { q = queue.shift(); act = q.act || act; }
  if (q = queue.shift() || q) { ack = q.n; inbox = [q.mx, q.my]; act = q.act || act; }
  return { mx: inbox[0], my: inbox[1], act };
}
function hostSend(mine) {
  for (const e of fight.events) evLog.push([++evNo, ...e]); evLog = evLog.slice(-8);
  Net.fast({ t: 's', o: gameNo, n: ++tickNo, k: ack, m: [mine.mx, mine.my], ev: evLog, ...fight.pack() });
}
// Vieras laskee ottelua itsekin eteenpäin, joten omat liikkeet näkyvät heti. Kun isännän tilanne saapuu,
// siitä jatketaan toistamalla napit, joita isäntä ei ollut vielä nähnyt. Pieni ero liu'utetaan pois.
function guestTick() {
  const i = { n: ++seq, ...input() }; hist.push(i); if (hist.length > 40) hist.shift();
  Net.fast({ t: 'i', h: hist.slice(-10).map(q => [q.n, q.mx, q.my, q.act]) });
  const other = () => ({ mx: far[0], my: far[1], act: null });
  fight.step(other(), i);
  const own = fight.events.splice(0).filter(e => e[1] === 1 && ['swing', 'stretch', 'tackle'].includes(e[0]));
  if (snap) {
    const d = snap, old = fight.f.map(q => [q.x + (q.ox || 0), q.y + (q.oy || 0)]); snap = null;
    try {
      fight.unpack(d); far = [Math.sign(d.m?.[0]) || 0, Math.sign(d.m?.[1]) || 0]; hist = hist.filter(q => q.n > d.k);
      for (const q of hist) fight.step(other(), q);
      fight.f.forEach((q, k) => { q.ox = old[k][0] - q.x; q.oy = old[k][1] - q.y; if (Math.hypot(q.ox, q.oy) > 45) q.ox = q.oy = 0; });
      fight.events = [];
      for (const [n, e, v] of d.ev) if (n > lastEv) { lastEv = n; if ((e === 'over' || Object.hasOwn(Sound.fx, e)) && !(v === 1 && ['swing', 'stretch', 'tackle'].includes(e))) fight.events.push([e, v]); }
    } catch {}
  }
  for (const q of fight.f) if (q.ox || q.oy) { q.ox *= .8; q.oy *= .8; if (Math.abs(q.ox) + Math.abs(q.oy) < .3) q.ox = q.oy = 0; }
  fight.events.push(...own);
}
function startPvp() {
  window.tilasto?.('kaverin kanssa');
  const mine = { ...save.look }; pvp = true; me = Net.role === 'host' ? 0 : 1; inbox = [0, 0]; queue = []; hist = []; snap = null; far = [0, 0]; gameNo++; keysUp();
  const a = me ? partner : mine; let b = me ? mine : partner;
  if (['shirt', 'pants', 'hat'].every(k => a[k] === b[k])) b = { ...b, shirt: a.shirt === 'blue' ? 'red' : 'blue', glove: 'green' }; // samannäköiset erottuvat
  fight = new Fight(a, b, { pvp: true, ghost: !!me }); go('fight');
}
function joinRoom() { const c = Net.clean($('#code').value); $('#code').value = c; if (c.length < 4) return say('Kirjoita koodin neljä kirjainta.', true); say('Yhdistetään...'); Net.join(c, handlers); }
$('#host').onclick = () => { Sound.fx.click(); say('Tehdään peliä...'); Net.host(handlers); };
$('#join').onclick = () => { Sound.fx.click(); $('#code').blur(); joinRoom(); };
$('#sharelink').onclick = async e => {
  const url = e.currentTarget.dataset.url;
  try { if (navigator.share) return void await navigator.share({ title: 'Kick Boxing Pixel', url }); await navigator.clipboard.writeText(url); say('Linkki kopioitu. Lähetä se kaverille.'); } catch (x) { if (x?.name !== 'AbortError') say(url); }
};

// --- Silmukka ---
let last = 0, acc = 0; const cdEls = ['stretch', 'tackle'].map(m => [m, $(`#moves [data-m=${m}]`), -1]);
function tick(n = 1) {
  while (n--) {
    frame++;
    if (pvp && me === 1) guestTick();
    else { const mine = screen === 'fight' ? input() : null; fight.step(mine, pvp ? remoteInput() : null); if (pvp) hostSend(mine); }
    for (const [e, d] of fight.events.splice(0)) { if (e === 'over') finish(me ? !d : d); else if (screen === 'fight') Sound.fx[e]?.(d); } }
}
function loop(now) {
  requestAnimationFrame(loop); acc = Math.min(acc + now - last, 80); last = now;
  const run = screen === 'title' || (screen === 'fight' && !paused);
  while (acc >= 1000 / 60) { acc -= 1000 / 60; if (run) tick(); }
  if (screen === 'title' || screen === 'fight') draw();
  if (screen === 'fight') for (const c of cdEls) { const v = Math.round(fight.f[me].cd[c[0]] / MOVES[c[0]].cd * 100); if (v !== c[2]) c[1].style.setProperty('--cd', (c[2] = v) + '%'); }
}
function boot(d) {
  layout(); if (d?.screen === 'fight' && !(Math.max(...d.wins) >= 2)) { startFight(d.level, d.wins); fight.f[0].hp = d.hp[0]; fight.f[1].hp = d.hp[1]; } else if (d?.screen === 'shop' || d?.screen === 'levels') go(d.screen); else refresh();
  requestAnimationFrame(loop);
  const inv = /^#peli-([A-Za-z]{4})$/.exec(location.hash);
  if (inv && canNet) { history.replaceState(null, '', location.pathname); go('lobby'); $('#code').value = Net.clean(inv[1]); joinRoom(); }
}
window.claude?.hot?.snapshot?.(() => ({ screen, level, wins: fight.wins, hp: fight.f.map(q => Math.max(1, q.hp)) }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
document.fonts?.load('8px "Press Start 2P"').then(() => { textCache.clear(); back = null; }).catch(() => {});
// Androidin takaisin-nappi: palauttaa false, kun sovelluksen saa sulkea
window.__back = () => { if (screen === 'title') return false; if (screen !== 'fight') go('title'); else if (fight.phase === 'over') go(pvp ? 'title' : 'levels'); else if (paused) resume(); else pause(); return true; };
window.__game = { get fight() { return fight; }, startFight, go, tick, draw, save, refresh, set paused(v) { paused = v; } };
}
