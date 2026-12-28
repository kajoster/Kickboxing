// Kahden pelaajan yhteys. Huoneen koodi välitetään PeerJS:n ilmaisen palvelimen kautta, sen jälkeen
// laitteet juttelevat WebRTC:llä yleensä suoraan keskenään. Isäntä laskee ottelun ja vieras lähettää napit.
// Tilanne ja napit kulkevat nopeassa kanavassa, jossa kadonnutta pakettia ei jäädä odottamaan.
const SITE = 'https://kajoster.github.io/Kickboxing/'; // pelin julkinen osoite: sovellus tekee tästä kutsulinkin
const Net = (() => {
  const PRE = 'kick-boxing-pixel-', ABC = 'ABCDEFGHJKLMNPRSTUVXYZ', V = 2;
  const code = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => ABC[v % ABC.length]).join('');
  const MSG = {
    'peer-unavailable': 'Koodilla ei löydy peliä. Tarkista koodi ja että kaverin peli on auki.', 'browser-incompatible': 'Tämä selain ei tue moninpeliä.',
    network: 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.', 'server-error': 'Yhteyspalvelin ei vastaa. Yritä hetken päästä uudestaan.', 'socket-error': 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.', 'socket-closed': 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.',
  };
  let peer = null, conn = null, quick = null, info = { ms: 0, relay: false }, role = null, seen = 0, timer = null, wait = null, h = {};
  const opts = () => ({ debug: 0, ...(window.__peerOptions || {}) });
  function close(silent) {
    clearInterval(timer); clearTimeout(wait); const c = conn, p = peer; conn = peer = role = quick = null; info = { ms: 0, relay: false };
    if (c) { if (!silent) try { c.send({ t: 'bye' }); } catch {} setTimeout(() => { try { c.close(); } catch {} try { p?.destroy(); } catch {} }, 150); } else try { p?.destroy(); } catch {}
  }
  function fail(text) { close(true); h.fail?.(text); }
  function use(c) {
    conn = c;
    c.on('open', () => { if (conn !== c) return; clearTimeout(wait); seen = Date.now(); openQuick(c); c.send({ t: 'hello', v: V, look: h.look() }); timer = setInterval(() => { send({ t: 'ping', a: Math.round(performance.now()) }); route(c); const q = Date.now() - seen; if (q > 15000) lost(); }, 1000); });
    c.on('data', d => { if (conn !== c || !d || typeof d !== 'object') return; seen = Date.now(); if (d.t === 'ping') return send({ t: 'pong', a: d.a }); if (d.t === 'pong') { const ms = performance.now() - d.a; if (ms >= 0) info.ms = info.ms ? info.ms * .6 + ms * .4 : ms; return; } if (d.t === 'bye') { close(true); return h.left?.('Kaveri lähti pelistä.'); } if (d.t === 'full') return fail('Pelissä on jo kaksi pelaajaa.'); if (d.t === 'hello' && d.v !== V) return fail('Teillä on pelistä eri versiot. Päivittäkää peli.'); h.data?.(d); });
    c.on('close', () => { if (conn === c) lost(); }); c.on('error', () => { if (conn === c) lost(); });
  }
  function openQuick(c) {
    try {
      const q = c.peerConnection.createDataChannel('quick', { negotiated: true, id: 50, ordered: false, maxRetransmits: 0 });
      q.onopen = () => { if (conn === c) quick = q; }; q.onclose = () => { if (quick === q) quick = null; };
      q.onmessage = e => { if (conn !== c || typeof e.data !== 'string' || e.data.length > 8000) return; seen = Date.now(); let d; try { d = JSON.parse(e.data); } catch { return; } if (d && typeof d === 'object') h.data?.(d); };
    } catch {}
  }
  async function route(c) { // kulkeeko peli suoraan vai välityspalvelimen kautta
    try { const st = await c.peerConnection.getStats(); st.forEach(p => { if (p.type === 'candidate-pair' && p.nominated && p.state === 'succeeded') info.relay = [p.localCandidateId, p.remoteCandidateId].some(i => st.get(i)?.candidateType === 'relay'); }); } catch {}
  }
  // Nopea viesti saa kadota: seuraava korvaa sen. Ruuhkassa jätetään väliin, ettei viive kasva.
  function fast(m) { if (quick?.readyState === 'open') { if (quick.bufferedAmount < 3000) try { quick.send(JSON.stringify(m)); } catch {} } else if (!(conn?.dataChannel?.bufferedAmount > 4000)) send(m); }
  function lost() { close(true); h.left?.('Yhteys kaveriin katkesi.'); }
  const send = m => { if (conn?.open) try { conn.send(m); } catch {} };
  function start(r, handlers) { close(true); h = handlers; role = r; if (!window.RTCPeerConnection || !window.Peer) { fail(MSG['browser-incompatible']); return false; } return true; }
  function host(handlers, tries = 0) {
    if (!start('host', handlers)) return; const c = code(4), p = peer = new Peer(PRE + c, opts());
    p.on('open', () => peer === p && h.ready(c));
    p.on('connection', k => { if (peer !== p) return; if (conn) { k.on('open', () => { k.send({ t: 'full' }); setTimeout(() => k.close(), 500); }); return; } use(k); });
    // palvelinyhteyden katkeaminen ei haittaa, kun kaveri on jo mukana
    p.on('disconnected', () => { if (peer === p && !conn) setTimeout(() => { if (peer === p && !conn && !p.destroyed) try { p.reconnect(); } catch {} }, 1500); });
    p.on('error', e => { if (peer !== p || conn?.open) return; if (e.type === 'unavailable-id' && tries < 5) return host(handlers, tries + 1); fail(MSG[e.type] || 'Yhteys ei onnistunut. Yritä uudestaan.'); });
  }
  function join(c, handlers) {
    if (!start('guest', handlers)) return; const p = peer = new Peer(PRE + 'g-' + code(12), opts());
    wait = setTimeout(() => peer === p && fail('Kaverin peliin ei saatu yhteyttä. Kokeilkaa samassa wifissä.'), 25000);
    p.on('open', () => { if (peer === p && !conn) use(p.connect(PRE + c, { serialization: 'json', reliable: true })); });
    p.on('error', e => { if (peer !== p || conn?.open) return; fail(MSG[e.type] || 'Yhteys ei onnistunut. Yritä uudestaan.'); });
  }
  const base = () => /^https?:$/.test(location.protocol) ? location.origin + location.pathname : SITE;
  return { host, join, send, close, fast, get info() { return info; }, get role() { return role; }, get live() { return !!conn?.open; }, link: c => base() ? base() + '#peli-' + c : '', clean: s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) };
})();
