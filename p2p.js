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

/*NETMODEL*/ // ----- modèles 3D importés (.glb) : canal fiable et ordonné « mdl », fichiers envoyés en morceaux de 16 Ko -----
// Chacun demande à l'hôte les modèles qu'il n'a pas ; l'hôte les sert depuis son cache ou les demande à leur propriétaire.
const MDL_ID = 8, CHUNK = 16 * 1024, BLOB_MAX = 8 * 1024 * 1024, CACHE_MAX = 48 * 1024 * 1024;
function hashBytes(u8) { // empreinte rapide (2 × 32 bits + taille) : identifie le fichier, vérifie qu'il est arrivé entier
  let a = 0x811c9dc5, b = 0x9e3779b9 ^ u8.length;
  for (let i = 0; i < u8.length; i++) { const x = u8[i]; a = Math.imul(a ^ x, 16777619); b = Math.imul(b ^ x, 0x85ebca6b); b ^= b >>> 13; }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0') + '-' + u8.length.toString(36);
}
function mdlOk(L) { return !!L && !!L.ch && L.ch.readyState === 'open'; }
function mdlPump(L) {
  if (!mdlOk(L)) return;
  try {
    while (L.ch.bufferedAmount < 1024 * 1024) {
      if (!L.cur) { const x = L.q.shift(); if (!x) return; L.cur = { h: x.h, u: x.u, o: 0 }; L.ch.send(JSON.stringify({ t: 'hd', h: x.h, n: x.u.length })); }
      const c = L.cur, e = Math.min(c.u.length, c.o + CHUNK); L.ch.send(c.u.slice(c.o, e)); c.o = e;
      if (c.o >= c.u.length) L.cur = null;
    }
  } catch (e) { L.cur = null; }
}
function mdlSend(L, h, u8) { if (!L || !u8 || (L.cur && L.cur.h === h) || L.q.some(x => x.h === h)) return; L.q.push({ h, u: u8 }); mdlPump(L); }
function mdlJson(L, m) { if (!mdlOk(L)) return false; try { L.ch.send(JSON.stringify(m)); return true; } catch (e) { return false; } }
function openMdl(conn, onJson, onBlob, onProg) {
  const L = { ch: null, q: [], cur: null, rx: null };
  try {
    const pc = conn.peerConnection; if (!pc || !pc.createDataChannel) return L;
    const ch = pc.createDataChannel('mdl', { negotiated: true, id: MDL_ID, ordered: true });
    ch.binaryType = 'arraybuffer'; ch.bufferedAmountLowThreshold = 256 * 1024;
    ch.onbufferedamountlow = () => mdlPump(L); ch.onopen = () => mdlPump(L);
    ch.onclose = () => { L.q.length = 0; L.cur = null; L.rx = null; };
    ch.onmessage = e => {
      if (typeof e.data === 'string') {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (!ok(m)) return;
        if (m.t === 'hd') { L.rx = typeof m.h === 'string' && m.h.length < 48 && num(m.n) && m.n > 0 && m.n <= BLOB_MAX ? { h: m.h, n: m.n, u: new Uint8Array(m.n), got: 0 } : { skip: true, n: num(m.n) ? m.n : 0, got: 0 }; return; }
        onJson(m); return;
      }
      const rx = L.rx; if (!rx || !(e.data instanceof ArrayBuffer)) return;
      const d = new Uint8Array(e.data);
      if (rx.skip) { rx.got += d.length; if (rx.got >= rx.n) L.rx = null; return; }
      if (rx.got + d.length > rx.n) { L.rx = null; return; }
      rx.u.set(d, rx.got); rx.got += d.length; onProg(rx.h, rx.got, rx.n);
      if (rx.got === rx.n) { L.rx = null; if (hashBytes(rx.u) === rx.h) onBlob(rx.h, rx.u); }
    };
    L.ch = ch;
  } catch (e) { L.ch = null; }
  return L;
}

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

  // NETMODEL : fichiers de modèles (cache borné, demandes en attente, abonnés)
  const B = { have: new Map(), own: new Set(), wait: new Map(), asked: new Map(), size: 0, hB: [], hP: [] };
  const bStore = (h, u8) => { if (B.have.has(h)) return; B.have.set(h, u8); B.size += u8.length;
    for (const [k, v] of B.have) { if (B.size <= CACHE_MAX) break; if (B.own.has(k) || k === h) continue; B.have.delete(k); B.size -= v.length; } };
  const bEmit = (h, u8) => { for (const f of B.hB) try { f(h, u8); } catch (e) { console.error(e); } };
  const bProg = (h, got, n) => { if (B.asked.has(h) || B.wait.has(h)) for (const f of B.hP) try { f(h, got, n); } catch (e) {} };
  const gotBlob = (h, u8) => { // n'accepte que ce qu'on a demandé
    if (!B.asked.has(h) && !B.wait.has(h)) return;
    bStore(h, u8); B.asked.delete(h);
    const w = B.wait.get(h); if (w) { B.wait.delete(h); for (const p of w) { const o = conns.get(p); if (o) mdlSend(o.m, h, u8); } }
    bEmit(h, u8);
  };
  const askOwner = (h, o) => { // hôte : demande le fichier à son propriétaire
    if (typeof o !== 'string' || o === me) return; const t = B.asked.get(h), now = performance.now();
    if (t && now - t < 15000) return; const oc = conns.get(o); if (oc && mdlJson(oc.m, { t: 'want', h })) B.asked.set(h, now);
  };
  const hubMdl = (from, m) => {
    if (m.t !== 'want' || typeof m.h !== 'string' || m.h.length > 48) return;
    const o = conns.get(from); if (!o) return;
    if (from === m.o) return;
    const u = B.have.get(m.h); if (u) { mdlSend(o.m, m.h, u); return; }
    let w = B.wait.get(m.h); if (!w) { if (B.wait.size > 32) return; B.wait.set(m.h, w = new Set()); } w.add(from);
    askOwner(m.h, m.o);
  };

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
        o.m = openMdl(c, m => hubMdl(c.peer, m), gotBlob, bProg); // NETMODEL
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
      const gone = () => { const o = conns.get(c.peer); if (!o || o.c !== c) return; conns.delete(c.peer); try { o.f && o.f.ch && o.f.ch.close(); } catch (e) {} try { o.m && o.m.ch && o.m.ch.close(); } catch (e) {} for (const w of B.wait.values()) w.delete(c.peer);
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
    hub.m = openMdl(hub.c, m => { if (m.t === 'want' && typeof m.h === 'string') { const u = B.have.get(m.h); if (u && B.own.has(m.h)) mdlSend(hub.m, m.h, u); } }, gotBlob, bProg); // NETMODEL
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
    stats: () => ({ hub: isHub, guests: conns.size, fast: isHub ? [...conns.values()].filter(o => o.f && o.f.ok()).length : !!(hub.f && hub.f.ok()),
      mdl: isHub ? [...conns.values()].map(o => o.m && o.m.ch ? o.m.ch.readyState : 'none') : (hub.m && hub.m.ch ? hub.m.ch.readyState : 'none'), blobs: [...B.have.keys()], asked: [...B.asked.keys()], wait: [...B.wait.keys()] }),
    emit: () => Promise.resolve(), on: () => () => {},
    blobs: { // NETMODEL : put = mon modèle (servi à la demande), want = demander celui d'un autre joueur
      max: BLOB_MAX, hash: hashBytes,
      put(h, u8) { if (!(u8 instanceof Uint8Array) || u8.length > BLOB_MAX) return false; B.own.add(h); bStore(h, u8); return true; },
      drop(h) { B.own.delete(h); },
      has: h => B.have.has(h),
      want(h, owner) {
        const u = B.have.get(h); if (u) { setTimeout(() => bEmit(h, u), 0); return; }
        if (isHub) { if (!B.wait.has(h)) B.wait.set(h, new Set()); askOwner(h, owner); return; }
        const t = B.asked.get(h), now = performance.now(); if (t && now - t < 15000) return;
        if (mdlJson(hub.m, { t: 'want', h, o: owner })) B.asked.set(h, now);
      },
      onBlob(f) { B.hB.push(f); }, onProgress(f) { B.hP.push(f); }
    },
    leave() { hP.length = 0; hC.length = 0; hE.length = 0; B.hB.length = 0; B.hP.length = 0; clearTimeout(flushT); try { peer.destroy(); } catch (e) {} return Promise.resolve(); }
  };
}

function err(code, message) { const e = new Error(message); e.code = code; return e; }
window.P2PRoom = {
  maxPlayers: MAX_GUESTS + 1,
  hash: hashBytes, blobMax: BLOB_MAX, // NETMODEL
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
