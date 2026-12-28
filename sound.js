// Ääni: kanttiaaltoa ja kohinaa kuin vanhassa konsolissa
const Sound = (() => {
  let ac, out, on = true, song = null, step = 0, next = 0;
  try { on = localStorage.getItem('kbp-mute') !== '1'; } catch {}
  function wake() {
    if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = on ? .5 : 0; out.connect(ac.destination); setInterval(tick, 60); }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }
  function beep(f, d = .1, v = .2, to = f, type = 'square', at) {
    if (!ac || ac.state !== 'running') return; const t = at || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + d * .7); g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + .02);
  }
  let nb;
  function noise(d = .12, v = .3) {
    if (!ac || ac.state !== 'running') return;
    if (!nb) { nb = ac.createBuffer(1, 22050, 22050); const a = nb.getChannelData(0); let h = 0; for (let i = 0; i < a.length; i++) { if (i % 4 === 0) h = Math.random() * 2 - 1; a[i] = h; } }
    const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime; s.buffer = nb; g.gain.setValueAtTime(v, t); g.gain.linearRampToValueAtTime(0, t + d); s.connect(g).connect(out); s.start(t); s.stop(t + d);
  }
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  const SONGS = {
    menu: { t: .15, a: [72, 0, 76, 79, 0, 76, 72, 0, 74, 0, 77, 81, 0, 77, 74, 0, 76, 0, 79, 84, 0, 79, 76, 0, 77, 76, 74, 71, 72, 0, 0, 0], b: [48, 0, 55, 0, 48, 0, 55, 0, 50, 0, 57, 0, 50, 0, 57, 0, 48, 0, 55, 0, 52, 0, 55, 0, 53, 0, 55, 0, 48, 0, 43, 0] },
    fight: { t: .125, a: [69, 0, 0, 69, 72, 0, 69, 0, 76, 0, 74, 72, 0, 74, 0, 0, 69, 0, 0, 69, 72, 0, 69, 0, 67, 0, 64, 67, 0, 69, 0, 0], b: [45, 45, 57, 45, 45, 57, 45, 57, 41, 41, 53, 41, 43, 43, 55, 43, 45, 45, 57, 45, 45, 57, 45, 57, 41, 41, 53, 41, 40, 40, 52, 40] },
  };
  function tick() {
    if (!song || ac.state !== 'running') return; const s = SONGS[song]; if (next < ac.currentTime) next = ac.currentTime + .03;
    while (next < ac.currentTime + .15) { const i = step++ % 32; if (s.a[i]) beep(hz(s.a[i]), s.t * .9, .055, undefined, 'square', next); if (s.b[i]) beep(hz(s.b[i]), s.t * .9, .12, undefined, 'triangle', next); next += s.t; }
  }
  return {
    wake, get on() { return on; },
    toggle() { on = !on; wake(); if (out) out.gain.value = on ? .5 : 0; try { localStorage.setItem('kbp-mute', on ? '0' : '1'); } catch {} },
    music(n) { if (n !== song) { song = n; step = 0; } },
    hush(h) { if (ac) h ? ac.suspend() : ac.resume(); },
    fx: {
      swing: () => beep(300, .06, .1, 160), hit: () => { noise(.1, .35); beep(180, .08, .2, 70); }, stretch: () => beep(180, .3, .16, 900),
      tackle: () => beep(120, .25, .2, 340), fly: () => beep(900, .5, .16, 160), piip: n => beep(1250 - n * 170, .09, .24), bell: () => { beep(1300, .12, .2); setTimeout(() => beep(1300, .3, .2), 160); },
      click: () => beep(660, .05, .12), coin: () => { beep(988, .08, .2); setTimeout(() => beep(1319, .3, .2), 80); }, no: () => beep(140, .2, .2, 100),
      win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .16, .2), i * 120)), lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, .22, .2), i * 180)),
    },
  };
})();
