// Kahden pelaajan yhteys. Huoneen koodi välitetään PeerJS:n ilmaisen palvelimen kautta, sen jälkeen
// laitteet juttelevat WebRTC:llä yleensä suoraan keskenään. Isäntä laskee ottelun ja vieras lähettää napit.
// Tilanne ja napit kulkevat nopeassa kanavassa, jossa kadonnutta pakettia ei jäädä odottamaan.
const SITE = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : 'https://kajoster.github.io/Kickboxing/'; // pelin osoite QR-koodiin ja kutsulinkkiin
// Jos wifi ei päästä laitteita juttelemaan keskenään, samat viestit kulkevat varareittiä (vara.js).
// PeerJS:n omat välityspalvelimet (turn.peerjs.com) on suljettu, joten niitä ei enää kysytä.
let Vara = null; import('./vara.js?v=5').then(m => { Vara = m; }).catch(() => {}); // ilman varareittiä peli yhdistää vain suoraan
const Net = (() => {
  const PRE = 'kick-boxing-pixel-', ABC = 'ABCDEFGHJKLMNPRSTUVXYZ', V = 2;
  const code = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => ABC[v % ABC.length]).join('');
  const MSG = {
    'peer-unavailable': 'Koodilla ei löydy peliä. Tarkista koodi ja pyydä kaveria pitämään peli auki ruudulla.', 'browser-incompatible': 'Tämä selain ei tue moninpeliä.',
    network: 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.', 'server-error': 'Yhteyspalvelin ei vastaa. Yritä hetken päästä uudestaan.', 'socket-error': 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.', 'socket-closed': 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.',
  };
  let peer = null, conn = null, quick = null, info = { ms: 0, relay: false }, role = null, seen = 0, timer = null, wait = null, spare = null, h = {};
  const SUORA = 7000, VARA = 15000; // kuinka kauan suoraa reittiä ja varareittiä odotetaan
  const opts = () => ({ debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }, ...(window.__peerOptions || {}) });
  function close(silent) {
    clearInterval(timer); clearTimeout(wait); clearTimeout(spare); const c = conn, p = peer; conn = peer = role = quick = null; info = { ms: 0, relay: false };
    if (c) { if (!silent) try { c.send({ t: 'bye' }); } catch {} setTimeout(() => { try { c.close(); } catch {} try { p?.destroy(); } catch {} }, 150); } else try { p?.destroy(); } catch {}
  }
  function fail(text) { close(true); h.fail?.(text); }
  function use(c) {
    conn = c; seen = 0;
    c.on('open', () => { if (conn !== c) return; clearTimeout(wait); clearTimeout(spare); seen = Date.now(); openQuick(c); c.send({ t: 'hello', v: V, look: h.look() }); timer = setInterval(() => { send({ t: 'ping', a: Math.round(performance.now()) }); route(c); const q = Date.now() - seen; if (q > 15000) lost(); }, 1000); });
    c.on('data', d => { if (conn !== c || !d || typeof d !== 'object') return; seen = Date.now(); if (d.t === 'ping') return send({ t: 'pong', a: d.a }); if (d.t === 'pong') { const ms = performance.now() - d.a; if (ms >= 0) info.ms = info.ms ? info.ms * .6 + ms * .4 : ms; return; } if (d.t === 'bye') { close(true); return h.left?.('Kaveri lähti pelistä.'); } if (d.t === 'full') return fail('Pelissä on jo kaksi pelaajaa.'); if (d.t === 'hello' && d.v !== V) return fail('Teillä on pelistä eri versiot. Päivittäkää peli.'); h.data?.(d); });
    const cut = () => { if (conn !== c) return; if (seen || c.vara) lost(); else c.instead?.(); }; // ennen avautumista: kokeillaan varareittiä
    c.on('close', cut); c.on('error', cut);
  }
  function openQuick(c) {
    if (c.vara) { quick = c.fast; info.relay = true; return; }
    try {
      const q = c.peerConnection.createDataChannel('quick', { negotiated: true, id: 50, ordered: false, maxRetransmits: 0 });
      q.onopen = () => { if (conn === c) quick = q; }; q.onclose = () => { if (quick === q) quick = null; };
      q.onmessage = e => { if (conn !== c || typeof e.data !== 'string' || e.data.length > 8000) return; seen = Date.now(); let d; try { d = JSON.parse(e.data); } catch { return; } if (d && typeof d === 'object') h.data?.(d); };
    } catch {}
  }
  async function route(c) { // kulkeeko peli suoraan vai välityspalvelimen kautta
    if (c.vara) return;
    try { const st = await c.peerConnection.getStats(); st.forEach(p => { if (p.type === 'candidate-pair' && p.nominated && p.state === 'succeeded') info.relay = [p.localCandidateId, p.remoteCandidateId].some(i => st.get(i)?.candidateType === 'relay'); }); } catch {}
  }
  // Nopea viesti saa kadota: seuraava korvaa sen. Ruuhkassa jätetään väliin, ettei viive kasva.
  function fast(m) { if (quick?.readyState === 'open') { if (quick.bufferedAmount < 3000) try { quick.send(JSON.stringify(m)); } catch {} } else if (!(conn?.dataChannel?.bufferedAmount > 4000)) send(m); }
  function lost() { close(true); h.left?.('Yhteys kaveriin katkesi.'); }
  const send = m => { if (conn?.open) try { conn.send(m); } catch {} };
  function start(r, handlers) { close(true); h = handlers; role = r; if (!window.RTCPeerConnection || !window.Peer) { fail(MSG['browser-incompatible']); return false; } return true; }
  function host(handlers, tries = 0) {
    if (!start('host', handlers)) return; const c = code(4), p = peer = new Peer(PRE + c, opts());
    let ready = false; p.on('open', () => { if (peer !== p || ready) return; ready = true; h.ready(c); });
    const full = k => { k.on('open', () => { k.send({ t: 'full' }); setTimeout(() => k.close(), 500); }); };
    const take = k => { if (conn?.open) return full(k); const old = conn; use(k); try { old?.close(); } catch {} }; // kesken jäänyt yritys väistyy
    p.on('connection', k => {
      if (peer !== p) return; take(k); const v = k.metadata?.vara; if (!Vara?.onVara(v)) return;
      setTimeout(() => { if (peer !== p || k.open || k.was) return; const w = Vara.varayhteys(v, true); take(w); setTimeout(() => { if (!w.open) { if (conn === w) conn = null; w.close(); } }, 25000); }, SUORA - 2500); // suora reitti ei auennut
      k.on('open', () => { k.was = true; });
    });
    // palvelinyhteyden katkeaminen ei haittaa, kun kaveri on jo mukana
    p.on('disconnected', () => { if (peer === p && !conn?.open) setTimeout(() => { if (peer === p && !conn?.open && !p.destroyed) try { p.reconnect(); } catch {} }, 1500); });
    p.on('error', e => { if (peer !== p || conn?.open || ready) return; /* valmis peli yrittää palvelinta itse uudestaan */ if (e.type === 'unavailable-id' && tries < 5) return host(handlers, tries + 1); fail(MSG[e.type] || 'Yhteys ei onnistunut. Yritä uudestaan.'); });
  }
  function join(c, handlers) {
    if (!start('guest', handlers)) return; const p = peer = new Peer(PRE + 'g-' + code(12), opts());
    const keys = Vara?.arvoVara(); let tries = 0;
    wait = setTimeout(() => peer === p && fail(MSG.network), 15000);
    const relay = k => { // suora reitti ei auennut: sama peli varareittiä pitkin
      if (peer !== p || conn !== k || k.open) return; clearTimeout(spare); clearTimeout(wait);
      if (!keys) return fail('Kaverin peliin ei saatu yhteyttä. Kokeilkaa samassa wifissä.');
      const w = Vara.varayhteys(keys, false); use(w); try { k.close(); } catch {}
      wait = setTimeout(() => { if (conn === w && !w.open) { fail('Kaverin peliin ei saatu yhteyttä. Yritä uudestaan tai kokeilkaa toista nettiä.'); w.close(); } }, VARA);
    };
    const connect = () => {
      const k = p.connect(PRE + c, { serialization: 'json', reliable: true, metadata: { vara: keys } }); if (!k) return fail(MSG.network); clearTimeout(wait);
      k.instead = () => relay(k); use(k); spare = setTimeout(() => { if (k.peerConnection?.remoteDescription) relay(k); else spare = setTimeout(() => relay(k), 4000); }, SUORA); // väärästä koodista kerrotaan vasta noin 6 sekunnin päästä
    };
    p.on('open', () => { if (peer === p && !conn) connect(); });
    p.on('error', e => {
      if (peer !== p || conn?.open || conn?.vara) return;
      if (e.type === 'peer-unavailable' && !tries++) { clearTimeout(spare); const k = conn; conn = null; try { k?.close(); } catch {} spare = setTimeout(() => { if (peer === p) connect(); }, 1500); return; } // isäntä voi olla juuri palaamassa peliin
      if (conn && ['webrtc', 'negotiation-failed', 'connection-closed'].includes(e.type)) return; // relay() hoitaa
      fail(MSG[e.type] || 'Yhteys ei onnistunut. Yritä uudestaan.');
    });
  }
  // Kun isäntä palaa peliin esimerkiksi lähetettyään koodin viestillä, palvelinyhteys on voinut kuolla huomaamatta. Se avataan uudestaan.
  let away = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { away = performance.now(); return; } const p = peer; if (!p || p.destroyed || role !== 'host' || conn?.open) return;
    try { if (!p.disconnected && performance.now() - away > 8000) p.disconnect(); if (p.disconnected) p.reconnect(); } catch {}
  });
  const base = () => SITE;
  return { host, join, send, close, fast, get info() { return info; }, get role() { return role; }, get live() { return !!conn?.open; }, link: c => base() ? base() + '#peli-' + c : '', clean: s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) };
})();
