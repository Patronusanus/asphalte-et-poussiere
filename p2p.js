// Salon pair à pair (WebRTC via PeerJS) avec la même interface que la capacité « room » de l'artifact.
// L'hôte est le centre : il reçoit la présence de chacun et la renvoie aux autres. Utilisé hors de claude.ai (lien public).
// Jusqu'à 8 joueurs (hôte + 7). Deux canaux par joueur :
//  - le canal PeerJS fiable et ordonné : pseudo, voiture, lancement de course (présence complète, numérotée) ;
//  - un canal « st » non fiable et non ordonné (sans retransmission) : l'état des voitures 15-20 fois par seconde.
//    Un paquet perdu n'est pas renvoyé (le suivant le remplace) et ne bloque pas les autres. L'hôte regroupe
//    les états de tous les joueurs dans un seul paquet par destinataire.
(() => {
'use strict';
if (!window.Peer) return;
const PREFIX = 'asphalte-poussiere-v2-';
const MAX_GUESTS = 7, ST_ID = 7, BATCH_MS = 30, BUF_MAX = 48 * 1024;
const freeze = (peer, presence, me) => Object.freeze({ peer, by: null, isMe: me, sameTab: me, kind: 'viewer', guest: false, presence: presence || {}, updatedAt: Date.now() });
const ok = o => o && typeof o === 'object' && !Array.isArray(o);
const num = q => typeof q === 'number' && isFinite(q);
const fastOnly = p => { const k = Object.keys(p); return k.length === 1 && k[0] === 's' && p.s !== null; };

// canal d'état non fiable, négocié des deux côtés avec le même numéro (pas de nouvelle négociation SDP)
function openFast(conn, onMsg) {
  const f = { ch: null, ok: () => !!f.ch && f.ch.readyState === 'open' };
  try {
    const pc = conn.peerConnection; if (!pc || !pc.createDataChannel) return f;
    const ch = pc.createDataChannel('st', { negotiated: true, id: ST_ID, ordered: false, maxRetransmits: 0 });
    ch.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } onMsg(m); };
    f.ch = ch;
  } catch (e) { f.ch = null; }
  return f;
}
function fastSend(f, m) { if (!f || !f.ok() || f.ch.bufferedAmount > BUF_MAX) return false; try { f.ch.send(JSON.stringify(m)); return true; } catch (e) { return false; } }

// état d'un joueur vu d'ici : base (tout sauf s) et s, chacun avec le numéro du message qui l'a apporté
function entry() { return { b: {}, bq: -1, s: undefined, sq: -1, c: null }; }
function applyFull(e, q, pres) {
  if (!num(q) || !ok(pres)) return false;
  let ch = false;
  if (q > e.bq) { const b = Object.assign({}, pres); delete b.s; e.b = b; e.bq = q; ch = true; }
  if (q > e.sq) { e.s = pres.s; e.sq = q; ch = true; }
  if (ch) e.c = null; return ch;
}
function applyFast(e, q, s) { if (!num(q) || q <= e.sq || !Array.isArray(s)) return false; e.s = s; e.sq = q; e.c = null; return true; }
function compose(e) { if (!e.c) { e.c = Object.assign({}, e.b); if (e.s != null) e.c.s = e.s; } return e.c; }

function makeRoom(peer, hubId, isHub) {
  const ents = new Map(); // peerId -> entry (les autres)
  const conns = new Map(); // hôte : peerId -> { c: DataConnection, f: canal rapide }
  let mine = {}, seq = 0, hub = null, connected = true, snap = [], full = false;
  const hP = [], hC = [], hE = [];
  const me = peer.id;
  const emitPeers = (joined, left) => {
    snap = [freeze(me, mine, true), ...[...ents].map(([p, e]) => freeze(p, compose(e), false))];
    const ch = { peers: snap, joined: joined || [], left: left || [], updated: [] };
    for (const h of hP) try { h(ch); } catch (e) { console.error(e); }
  };
  const setConn = c => { if (c === connected) return; connected = c; for (const h of hC) try { h(c); } catch (e) {} };
  const send = (c, m) => { try { if (c.open) c.send(m); } catch (e) {} };
  const ent = p => { let e = ents.get(p); if (!e) ents.set(p, e = entry()); return e; };

  // ----- hôte : regroupe les états reçus et les renvoie en un paquet par destinataire -----
  const dirty = new Set(); let lastFlush = 0, flushT = 0;
  function flushFast() {
    clearTimeout(flushT); flushT = 0; lastFlush = performance.now(); if (!dirty.size) return;
    const items = []; for (const p of dirty) { if (p === me) { if (mine.s != null) items.push([me, seq, mine.s]); } else { const e = ents.get(p); if (e && e.s != null) items.push([p, e.sq, e.s]); } }
    dirty.clear();
    for (const [p, o] of conns) {
      const u = items.filter(x => x[0] !== p); if (!u.length) continue;
      if (!fastSend(o.f, { t: 'S', u })) for (const [pp, q, s] of u) send(o.c, { t: 'u', peer: pp, q, pres: Object.assign({}, pp === me ? mine : compose(ents.get(pp)), { s }) });
    }
  }
  function queueFast(p) { dirty.add(p); const el = performance.now() - lastFlush; if (el >= BATCH_MS) flushFast(); else if (!flushT) flushT = setTimeout(flushFast, BATCH_MS - el); }

  if (isHub) {
    peer.on('connection', c => {
      c.on('open', () => {
        if (conns.size >= MAX_GUESTS) { send(c, { t: 'full' }); setTimeout(() => { try { c.close(); } catch (e) {} }, 400); return; }
        const o = { c, f: null }; conns.set(c.peer, o);
        o.f = openFast(c, m => { if (ok(m) && m.t === 's' && conns.has(c.peer) && ents.has(c.peer) && applyFast(ents.get(c.peer), m.q, m.s)) { emitPeers(); queueFast(c.peer); } });
        const all = { [me]: { q: seq, pres: mine } }; for (const [p, e] of ents) all[p] = { q: Math.max(e.bq, e.sq), pres: compose(e) };
        send(c, { t: 'all', pres: all });
      });
      c.on('data', m => {
        if (!ok(m) || !conns.has(c.peer)) return;
        if (m.t === 'p') {
          const nw = !ents.has(c.peer), e = ent(c.peer);
          if (!applyFull(e, m.q, m.pres)) return;
          for (const [p, o] of conns) if (p !== c.peer) send(o.c, { t: 'u', peer: c.peer, q: m.q, pres: m.pres });
          emitPeers(nw ? [freeze(c.peer, compose(e), false)] : []);
        } else if (m.t === 's' && ents.has(c.peer) && applyFast(ents.get(c.peer), m.q, m.s)) { emitPeers(); queueFast(c.peer); }
      });
      const gone = () => { const o = conns.get(c.peer); if (!o || o.c !== c) return; conns.delete(c.peer); try { o.f && o.f.ch && o.f.ch.close(); } catch (e) {}
        const e = ents.get(c.peer); ents.delete(c.peer); dirty.delete(c.peer);
        for (const x of conns.values()) send(x.c, { t: 'l', peer: c.peer }); emitPeers([], [freeze(c.peer, e ? compose(e) : {}, false)]); };
      c.on('close', gone); c.on('error', gone);
    });
  } else {
    hub = { c: peer._hub, f: null };
    const onFast = m => {
      if (!ok(m) || m.t !== 'S' || !Array.isArray(m.u)) return; let any = false;
      for (const it of m.u) if (Array.isArray(it) && typeof it[0] === 'string' && it[0] !== me && ents.has(it[0]) && applyFast(ents.get(it[0]), it[1], it[2])) any = true;
      if (any) emitPeers();
    };
    hub.f = openFast(hub.c, onFast);
    hub.c.on('data', m => {
      if (!ok(m)) return;
      if (m.t === 'all' && ok(m.pres)) { for (const p in m.pres) { const x = m.pres[p]; if (p !== me && ok(x)) applyFull(ent(p), x.q, x.pres); } emitPeers([]); }
      else if (m.t === 'u' && typeof m.peer === 'string' && m.peer !== me) { const nw = !ents.has(m.peer), e = ent(m.peer); if (applyFull(e, m.q, m.pres)) emitPeers(nw ? [freeze(m.peer, compose(e), false)] : []); }
      else if (m.t === 'S') onFast(m);
      else if (m.t === 'l' && typeof m.peer === 'string') { const e = ents.get(m.peer); ents.delete(m.peer); emitPeers([], [freeze(m.peer, e ? compose(e) : {}, false)]); }
      else if (m.t === 'full') full = true;
    });
    const lost = () => { if (!connected) return; setConn(false); const left = [...ents].map(([p, e]) => freeze(p, compose(e), false)); ents.clear(); emitPeers([], left);
      const msg = full ? 'Salon complet : 8 joueurs maximum.' : 'L’hôte a quitté le salon.';
      for (const h of hE) try { h({ code: 'upstream_error', full, message: msg }); } catch (e) {} };
    hub.c.on('close', lost); hub.c.on('error', lost);
  }
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} }); // seulement le courtier : les liaisons directes continuent

  let pending = false;
  const flush = () => { pending = false; seq++;
    if (isHub) for (const o of conns.values()) send(o.c, { t: 'u', peer: me, q: seq, pres: mine });
    else if (hub) send(hub.c, { t: 'p', q: seq, pres: mine }); };
  return {
    name: hubId,
    presence(patch) {
      const m = Object.assign({}, mine); for (const k in patch) { if (patch[k] === null) delete m[k]; else m[k] = patch[k]; }
      mine = m;
      if (fastOnly(patch) && !pending) { // état de la voiture : chemin rapide
        seq++;
        if (isHub) queueFast(me);
        else if (!fastSend(hub.f, { t: 's', q: seq, s: m.s })) send(hub.c, { t: 'p', q: seq, pres: mine });
      } else if (!pending) { pending = true; setTimeout(flush, 0); }
      emitPeers([]);
      return Promise.resolve();
    },
    onPeers(h, onErr) { hP.push(h); if (onErr) hE.push(onErr); setTimeout(() => h({ peers: snap.length ? snap : [freeze(me, mine, true)], joined: [], left: [], updated: [] }), 0); return () => { const i = hP.indexOf(h); if (i >= 0) hP.splice(i, 1); }; },
    onConnection(h) { hC.push(h); setTimeout(() => h(connected), 0); return () => {}; },
    peers: () => snap, connected: () => connected,
    stats: () => ({ hub: isHub, guests: conns.size, fast: isHub ? [...conns.values()].filter(o => o.f && o.f.ok()).length : !!(hub.f && hub.f.ok()) }),
    emit: () => Promise.resolve(), on: () => () => {},
    leave() { hP.length = 0; hC.length = 0; hE.length = 0; clearTimeout(flushT); try { peer.destroy(); } catch (e) {} return Promise.resolve(); }
  };
}

function err(code, message) { const e = new Error(message); e.code = code; return e; }
window.P2PRoom = {
  maxPlayers: MAX_GUESTS + 1,
  // asHost : on ouvre le salon (l'identifiant doit être libre) ; sinon on rejoint l'hôte qui porte ce code
  join(name, asHost) {
    const hubId = PREFIX + name;
    return new Promise((res, rej) => {
      let done = false; const fail = e => { if (!done) { done = true; try { peer.destroy(); } catch (x) {} rej(e); } };
      const t = setTimeout(() => fail(err('upstream_error', 'Le service de connexion ne répond pas.')), 15000);
      const peer = asHost ? new Peer(hubId, Object.assign({ debug: 0 }, window.P2P_OPTS)) : new Peer(undefined, Object.assign({ debug: 0 }, window.P2P_OPTS));
      peer.on('error', e => {
        const ty = e && e.type;
        if (ty === 'unavailable-id') fail(err('code_taken', 'Code déjà pris.'));
        else if (ty === 'peer-unavailable') fail(err('no_host', 'Aucun salon avec ce code.'));
        else if (!done) fail(err('upstream_error', (e && e.message) || 'Erreur réseau.'));
      });
      peer.on('open', () => {
        if (asHost) { clearTimeout(t); done = true; res(makeRoom(peer, hubId, true)); return; }
        const c = peer.connect(hubId, { reliable: true, serialization: 'json' });
        c.on('open', () => { clearTimeout(t); if (done) return; done = true; peer._hub = c; res(makeRoom(peer, hubId, false)); });
      });
    });
  }
};
})();
