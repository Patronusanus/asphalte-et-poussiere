// Salon pair à pair (WebRTC via PeerJS) avec la même interface que la capacité « room » de l'artifact.
// L'hôte est le centre : il reçoit la présence de chacun et la renvoie aux autres. Utilisé hors de claude.ai (lien public).
(() => {
'use strict';
if (!window.Peer) return;
const PREFIX = 'asphalte-poussiere-v1-';
const freeze = (peer, presence, me) => Object.freeze({ peer, by: null, isMe: me, sameTab: me, kind: 'viewer', guest: false, presence: presence || {}, updatedAt: Date.now() });
const ok = o => o && typeof o === 'object' && !Array.isArray(o);

function makeRoom(peer, hubId, isHub) {
  const pres = new Map(); // peerId -> presence (les autres)
  const conns = new Map(); // hub : peerId -> DataConnection
  let mine = {}, hubConn = null, connected = true, snap = [];
  const hP = [], hC = [], hE = [];
  const me = peer.id;
  const emitPeers = (joined, left) => {
    snap = [freeze(me, mine, true), ...[...pres].map(([p, pr]) => freeze(p, pr, false))];
    const ch = { peers: snap, joined: joined || [], left: left || [], updated: [] };
    for (const h of hP) try { h(ch); } catch (e) { console.error(e); }
  };
  const setConn = c => { if (c === connected) return; connected = c; for (const h of hC) try { h(c); } catch (e) {} };
  const send = (c, m) => { try { if (c.open) c.send(m); } catch (e) {} };
  const all = () => { const o = {}; o[me] = mine; for (const [p, pr] of pres) o[p] = pr; return o; };

  if (isHub) {
    peer.on('connection', c => {
      c.on('open', () => { conns.set(c.peer, c); send(c, { t: 'all', pres: all() }); });
      c.on('data', m => {
        if (!ok(m) || m.t !== 'p' || !ok(m.pres)) return;
        const nw = !pres.has(c.peer); pres.set(c.peer, m.pres);
        for (const [p, o] of conns) if (p !== c.peer) send(o, { t: 'u', peer: c.peer, pres: m.pres });
        emitPeers(nw ? [freeze(c.peer, m.pres, false)] : []);
      });
      const gone = () => { if (!conns.has(c.peer)) return; conns.delete(c.peer); const had = pres.get(c.peer); pres.delete(c.peer);
        for (const o of conns.values()) send(o, { t: 'l', peer: c.peer }); emitPeers([], [freeze(c.peer, had, false)]); };
      c.on('close', gone); c.on('error', gone);
    });
  } else {
    hubConn = peer._hub;
    hubConn.on('data', m => {
      if (!ok(m)) return;
      if (m.t === 'all' && ok(m.pres)) { for (const p in m.pres) if (p !== me && ok(m.pres[p])) pres.set(p, m.pres[p]); emitPeers([]); }
      else if (m.t === 'u' && typeof m.peer === 'string' && m.peer !== me && ok(m.pres)) { pres.set(m.peer, m.pres); emitPeers([]); }
      else if (m.t === 'l' && typeof m.peer === 'string') { const had = pres.get(m.peer); pres.delete(m.peer); emitPeers([], [freeze(m.peer, had, false)]); }
    });
    const lost = () => { setConn(false); const left = [...pres].map(([p, pr]) => freeze(p, pr, false)); pres.clear(); emitPeers([], left);
      for (const h of hE) try { h({ code: 'upstream_error', message: 'L’hôte a quitté le salon.' }); } catch (e) {} };
    hubConn.on('close', lost); hubConn.on('error', lost);
  }
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} }); // seulement le courtier : les liaisons directes continuent

  let pending = false;
  const flush = () => { pending = false;
    if (isHub) for (const c of conns.values()) send(c, { t: 'u', peer: me, pres: mine });
    else if (hubConn) send(hubConn, { t: 'p', pres: mine }); };
  return {
    name: hubId,
    presence(patch) {
      const m = Object.assign({}, mine); for (const k in patch) { if (patch[k] === null) delete m[k]; else m[k] = patch[k]; }
      mine = m; emitPeers([]);
      if (!pending) { pending = true; setTimeout(flush, 0); }
      return Promise.resolve();
    },
    onPeers(h, onErr) { hP.push(h); if (onErr) hE.push(onErr); setTimeout(() => h({ peers: snap.length ? snap : [freeze(me, mine, true)], joined: [], left: [], updated: [] }), 0); return () => { const i = hP.indexOf(h); if (i >= 0) hP.splice(i, 1); }; },
    onConnection(h) { hC.push(h); setTimeout(() => h(connected), 0); return () => {}; },
    peers: () => snap, connected: () => connected,
    emit: () => Promise.resolve(), on: () => () => {},
    leave() { hP.length = 0; hC.length = 0; hE.length = 0; try { peer.destroy(); } catch (e) {} return Promise.resolve(); }
  };
}

function err(code, message) { const e = new Error(message); e.code = code; return e; }
window.P2PRoom = {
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
