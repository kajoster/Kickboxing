// Kahden pelaajan yhteys. Huoneen koodi välitetään PeerJS:n ilmaisen palvelimen kautta, sen jälkeen
// laitteet juttelevat WebRTC:llä yleensä suoraan keskenään. Isäntä laskee ottelun, vieras lähettää
// napit ja piirtää isännän lähettämän tilanteen.
const SITE = 'https://kajoster.github.io/Kickboxing/'; // pelin julkinen osoite: sovellus tekee tästä kutsulinkin
const Net = (() => {
  const PRE = 'kick-boxing-pixel-', ABC = 'ABCDEFGHJKLMNPRSTUVXYZ', V = 1;
  const code = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => ABC[v % ABC.length]).join('');
  const MSG = {
    'peer-unavailable': 'Koodilla ei löydy peliä. Tarkista koodi ja että kaverin peli on auki.', 'browser-incompatible': 'Tämä selain ei tue moninpeliä.',
    network: 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.', 'server-error': 'Yhteyspalvelin ei vastaa. Yritä hetken päästä uudestaan.', 'socket-error': 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.', 'socket-closed': 'Yhteyspalvelimeen ei saada yhteyttä. Tarkista netti.',
  };
  let peer = null, conn = null, role = null, seen = 0, timer = null, wait = null, h = {};
  const opts = () => ({ debug: 0, ...(window.__peerOptions || {}) });
  function close(silent) {
    clearInterval(timer); clearTimeout(wait); const c = conn, p = peer; conn = peer = role = null;
    if (c) { if (!silent) try { c.send({ t: 'bye' }); } catch {} setTimeout(() => { try { c.close(); } catch {} try { p?.destroy(); } catch {} }, 150); } else try { p?.destroy(); } catch {}
  }
  function fail(text) { close(true); h.fail?.(text); }
  function use(c) {
    conn = c;
    c.on('open', () => { if (conn !== c) return; clearTimeout(wait); seen = Date.now(); c.send({ t: 'hello', v: V, look: h.look() }); timer = setInterval(() => { send({ t: 'ping' }); const q = Date.now() - seen; if (q > 15000) lost(); }, 1000); });
    c.on('data', d => { if (conn !== c || !d || typeof d !== 'object') return; seen = Date.now(); if (d.t === 'ping') return; if (d.t === 'bye') { close(true); return h.left?.('Kaveri lähti pelistä.'); } if (d.t === 'full') return fail('Pelissä on jo kaksi pelaajaa.'); if (d.t === 'hello' && d.v !== V) return fail('Teillä on pelistä eri versiot. Päivittäkää peli.'); h.data?.(d); });
    c.on('close', () => { if (conn === c) lost(); }); c.on('error', () => { if (conn === c) lost(); });
  }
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
  return { host, join, send, close, clear: () => !(conn?.dataChannel?.bufferedAmount > 4000), get role() { return role; }, get live() { return !!conn?.open; }, link: c => base() ? base() + '#peli-' + c : '', clean: s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) };
})();
