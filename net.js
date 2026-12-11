// Multijoueur en ligne : salon par code, voitures des autres en temps réel (interpolées), course à plusieurs.
// Transport : capacité « room » de l'artifact (présence partagée, ~20 envois/s). Pas d'autorité : chacun simule sa voiture.
(() => {
'use strict';
const G = window.__game, NETH = window.NETH, $ = id => document.getElementById(id);
if (!G || !NETH) return;
const { CARS, MODES, MAPS } = G;
const DELAY = 120, SEND_MS = 50, MAX_PLAYERS = 6;
const COLRX = /^#[0-9a-f]{6}$/i;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const r = (v, k) => Math.round(v * k) / k;
const store = { get(k, d) { try { const v = localStorage.getItem('ap_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ap_' + k, JSON.stringify(v)); } catch (e) {} } };

// ---------------- Interface ----------------
const css = document.createElement('style');
css.textContent = `
.side input.nin{font:16px Barlow,sans-serif;background:#26282e;color:var(--ink);border:1px solid var(--line);border-radius:6px;min-height:44px;padding:0 12px;width:100%}
.side input.nin:focus-visible{outline:3px solid #fff;outline-offset:2px}
#nCode{text-transform:uppercase;font:800 italic 26px "Barlow Condensed",sans-serif;letter-spacing:.12em;width:7.5em;text-align:center}
.ncode{display:flex;align-items:center;gap:14px;flex-wrap:wrap;background:#202227;border-left:4px solid var(--red);border-radius:6px;padding:10px 14px}
.ncode b{font:800 italic 52px/1 "Barlow Condensed",sans-serif;letter-spacing:.1em}
.ncode small{display:block;color:var(--mute);font-size:13px}
.nplayer{display:grid;grid-template-columns:auto 1fr auto;gap:2px 12px;align-items:center;background:#22242a;border-radius:6px;padding:8px 12px}
.nplayer i{width:14px;height:14px;border-radius:50%;display:block;border:2px solid rgba(255,255,255,.4)}
.nplayer .nn{font-weight:600}.nplayer .nc{grid-column:2;color:var(--mute);font-size:14px}
.nplayer .nt{grid-row:span 2;grid-column:3;font-size:13px;color:var(--mute);text-align:right}
.nplayer.me{outline:2px solid var(--red)}
#nStatus.err{color:#ffb4a8}
#nWarn{color:#ffcc33;margin:0;font-size:14px}
#sNet [hidden]{display:none!important}
`;
document.head.appendChild(css);

const bNet = document.createElement('button');
bNet.className = 'card'; bNet.id = 'bNet';
bNet.innerHTML = '<span class="n">VS</span><h3>Multijoueur en ligne</h3><p>Crée un salon, donne le code à ton pote et roulez ensemble.</p>';
$('modeList').after(bNet);

const sec = document.createElement('section');
sec.className = 'screen'; sec.id = 'sNet';
sec.innerHTML = `<div class="side">
  <div class="crumbs"><span>En ligne</span></div>
  <h2 style="font-size:44px">Multijoueur</h2>
  <p class="tag" id="nStatus">Connexion au service de salons…</p>
  <div id="nJoin" class="list">
    <label class="tag" for="nNick" style="font-size:14px">Ton pseudo</label>
    <input class="nin" id="nNick" maxlength="16" autocomplete="off">
    <button class="go" id="nCreate">CRÉER UN SALON</button>
    <p class="tag" style="font-size:14px;margin-top:6px">Ou rejoins celui de ton pote avec son code :</p>
    <div class="row"><input class="nin" id="nCode" maxlength="4" autocomplete="off" placeholder="CODE" aria-label="Code du salon"><button id="nJoinB">Rejoindre</button></div>
  </div>
  <div id="nRoom" class="list" hidden>
    <div class="ncode"><div><small>Code du salon</small><b id="nCodeShow"></b></div><span class="spacer"></span><button id="nCopy">Copier</button></div>
    <div class="list" id="nPlayers"></div>
    <div id="nHostSet" class="list">
      <label class="opt">Mode<select id="nMode"></select></label>
      <label class="opt">Carte<select id="nMap"></select></label>
    </div>
    <p class="tag" id="nInfo"></p>
    <p id="nWarn"></p>
    <button id="nCar">Choisir ma voiture</button>
    <button class="go" id="nStart">LANCER LA COURSE</button>
  </div>
  <div class="spacer"></div>
  <div class="row"><button id="nBack">Retour</button></div>
</div>`;
document.body.insertBefore(sec, $('hud'));
for (const s of ['nMode', 'nMap']) { $(s).className = ''; $(s).style.cssText = 'font:16px Barlow;background:#26282e;color:var(--ink);border:1px solid var(--line);border-radius:6px;min-height:44px;padding:0 10px'; }

// ---------------- État ----------------
const N = { room: null, nroom: null, code: '', host: false, me: null, nick: '', raceId: null, slots: null, rem: new Map(), lastSend: 0, picking: false, peers: [], doneSeen: 0 };
N.nick = store.get('nick', '') || ('Pilote ' + (100 + Math.floor(Math.random() * 900)));
$('nNick').value = N.nick;

let roomP = null;
function getRoom() {
  if (roomP) return roomP;
  roomP = new Promise(res => {
    let tries = 0;
    if (window.P2PRoom) return res(window.P2PRoom); // version publique : pair à pair
    const go = () => { if (window.claude && typeof window.claude.use === 'function') { window.claude.use('room').then(res, () => res(null)); return; }
      if (++tries > 40) return res(null); setTimeout(go, 150); };
    go();
  });
  return roomP;
}
function status(t, err) { const e = $('nStatus'); e.textContent = t; e.classList.toggle('err', !!err); }

// ---------------- Salon ----------------
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() { let s = ''; for (let i = 0; i < 4; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)]; return s; }
function myInfo() {
  const sl = G.sel();
  const o = { n: N.nick, h: N.host ? 1 : 0, c: sl.car.id, k: sl.color };
  if (N.host) { o.m = sl.mode ? sl.mode.id : 'course'; o.mp = sl.map ? sl.map.id : ''; }
  if (window.ECOH) Object.assign(o, ECOH.info()); // rang et aura
  return o;
}
function pushInfo() { if (N.nroom) N.nroom.presence({ p: myInfo() }).catch(() => {}); }

async function enter(code, host) {
  N.nick = ($('nNick').value || '').trim().slice(0, 16) || N.nick; store.set('nick', N.nick);
  status('Connexion…');
  const room = await getRoom();
  if (!room) { status('Le multijoueur n’est pas disponible ici. Ouvre la version publique du jeu, ou claude.ai en étant connecté.', true); return; }
  N.room = room;
  try { N.nroom = await room.join('ap-' + code.toLowerCase(), host); }
  catch (e) {
    if (e && e.code === 'code_taken' && host) return enter(newCode(), true);
    if (e && e.code === 'no_host') { status('Aucun salon avec ce code. Vérifie-le avec ton pote (l’hôte doit garder le jeu ouvert).', true); return; }
    status(e && e.code === 'not_permitted' ? 'Ton compte ne peut pas rejoindre de salon sur cette page. Demande à Lucas de t’inviter depuis le bouton Partager.' : 'Impossible de rejoindre le salon (' + (e && e.code || 'erreur') + '). Réessaie.', true); return; }
  N.code = code; N.host = host; N.raceId = null; N.rem.clear();
  NETH.active = true;
  if (host) { // mode et carte par défaut pour l'hôte
    const sl = G.sel(); if (!sl.mode) { G.setMode('course', (MAPS.find(m => m.modes.includes('course')) || MAPS[0]).id); }
    else if (!sl.map || !sl.map.modes.includes(sl.mode.id)) G.setMode(sl.mode.id, (MAPS.find(m => m.modes.includes(sl.mode.id)) || MAPS[0]).id);
    fixCar();
  }
  N.nroom.onPeers(onPeers, e => { status(e.code === 'upstream_error' && e.message ? e.message : 'Connexion au salon perdue (' + e.code + ').', true); });
  N.nroom.onConnection(c => { if (!c && NETH.active) status('Reconnexion…'); else if (NETH.active) status(N.host ? 'Donne le code à ton pote. Lance quand tout le monde est là.' : 'Connecté. L’hôte lance la course.'); });
  pushInfo();
  $('nJoin').hidden = true; $('nRoom').hidden = false; $('nCodeShow').textContent = code;
  status(host ? 'Donne le code à ton pote. Lance quand tout le monde est là.' : 'Connecté. L’hôte lance la course.');
  if (!host) setTimeout(() => { if (NETH.active && !hostPeer()) status('Personne n’a encore créé ce salon. Vérifie le code avec ton pote.', true); }, 5000);
  renderLobby();
}
async function leave() {
  NETH.active = false; N.raceId = null;
  const nr = N.nroom; N.nroom = null; N.rem.clear(); N.peers = [];
  if (nr) try { await nr.leave(); } catch (e) {}
  $('nJoin').hidden = false; $('nRoom').hidden = true; status('');
}
function players() { return N.peers.filter(p => p.kind === 'viewer' && p.presence && p.presence.p && typeof p.presence.p === 'object'); }
function hostPeer() { return players().find(p => !p.sameTab && p.presence.p.h); }
function safeSpec(id) { return CARS.find(c => c.id === id) || CARS[0]; }
function safeCol(k, spec) { return typeof k === 'string' && COLRX.test(k) ? k : spec.color; }
function fixCar() { // la voiture doit appartenir à une catégorie autorisée par le mode
  const sl = G.sel(); if (!sl.mode) return;
  const al = G.allowedCats(); if (!al.includes(sl.car.cat)) { const c = CARS.find(x => x.cat === al[0]); if (c) G.setCar(c.id); }
}

function onPeers(ch) {
  N.peers = ch.peers;
  const me = ch.peers.find(p => p.sameTab); if (me) N.me = me.peer;
  for (const p of ch.peers) if (!p.sameTab) ingest(p);
  for (const p of ch.left) { const rm = N.rem.get(p.peer); if (rm) { rm.gone = true; if (rm.car && !/\(parti\)$/.test(rm.car.netName)) rm.car.netName += ' (parti)'; } }
  // l'invité suit le mode et la carte de l'hôte, et démarre quand l'hôte lance
  const h = hostPeer();
  if (!N.host && h) {
    const hp = h.presence.p;
    const inRace = G.state === 'race' || G.state === 'done';
    if (!inRace && typeof hp.m === 'string' && typeof hp.mp === 'string') { const sl = G.sel(); if (!sl.mode || sl.mode.id !== hp.m || !sl.map || sl.map.id !== hp.mp) { G.setMode(hp.m, hp.mp); } }
    const g = h.presence.g;
    if (g && typeof g === 'object' && typeof g.id === 'string' && g.id !== N.raceId && Array.isArray(g.sl) && N.me && g.sl.includes(N.me)) launch(g);
  }
  if (!(G.state === 'race' || G.state === 'done')) renderLobby();
}
function remOf(peer) { let rm = N.rem.get(peer); if (!rm) { rm = { buf: [], off: null, lastT: -1, car: null, gone: false }; N.rem.set(peer, rm); } return rm; }
function ingest(p) {
  const s = p.presence.s; if (!Array.isArray(s) || s.length < 30) return;
  const rm = remOf(p.peer); rm.gone = false;
  if (s[0] !== N.raceId || typeof s[1] !== 'number' || s[1] === rm.lastT) return;
  for (let i = 1; i < 30; i++) if (typeof s[i] !== 'number' || !isFinite(s[i])) return;
  rm.lastT = s[1];
  const o = performance.now() - s[1];
  if (rm.off === null || o < rm.off) rm.off = o; else rm.off += (o - rm.off) * 0.01;
  if (rm.buf.length && s[1] < rm.buf[rm.buf.length - 1].t) return;
  rm.buf.push({ t: s[1], p: [s[2], s[3], s[4]], q: [s[5], s[6], s[7], s[8]], v: [s[9], s[10], s[11]], st: s[12], e: [s[13], s[14], s[15], s[16]], sl: [s[17], s[18], s[19], s[20]],
    dirt: s[21], lap: s[22] | 0, done: !!s[23], fin: s[24], score: s[25], rpm: s[26], spd: s[27], gear: s[28], ti: s[29] | 0 });
  if (rm.buf.length > 40) rm.buf.splice(0, rm.buf.length - 40);
}

function renderLobby() {
  if (!NETH.active) return;
  const sl = G.sel();
  const list = players().slice().sort((a, b) => (b.presence.p.h | 0) - (a.presence.p.h | 0));
  const box = $('nPlayers'); box.textContent = '';
  for (const p of list.slice(0, MAX_PLAYERS + 2)) {
    const ip = p.presence.p, spec = safeSpec(ip.c);
    const d = document.createElement('div'); d.className = 'nplayer' + (p.sameTab ? ' me' : '');
    const dot = document.createElement('i'); dot.style.background = safeCol(ip.k, spec);
    const nn = document.createElement('span'); nn.className = 'nn'; nn.textContent = String(ip.n || 'Pilote').slice(0, 16);
    const nt = document.createElement('span'); nt.className = 'nt'; nt.textContent = [ip.h ? 'hôte' : '', p.sameTab ? 'toi' : '', p.guest ? 'invité' : ''].filter(Boolean).join(' · ');
    const nc = document.createElement('span'); nc.className = 'nc'; nc.textContent = spec.name;
    d.append(dot, nn, nt, nc); box.append(d);
  }
  const n = list.length;
  $('nHostSet').hidden = !N.host; $('nStart').hidden = !N.host;
  $('nStart').disabled = n < 1; $('nStart').textContent = n < 2 ? 'LANCER (SEUL POUR L’INSTANT)' : 'LANCER LA COURSE';
  if (N.host) {
    const ms = $('nMode'); if (ms.options.length !== MODES.length) ms.innerHTML = MODES.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
    ms.value = sl.mode ? sl.mode.id : MODES[0].id;
    const maps = MAPS.filter(m => m.modes.includes(ms.value)), mp = $('nMap');
    const want = maps.map(m => m.id).join();
    if (mp.dataset.k !== want) { mp.innerHTML = maps.map(m => `<option value="${m.id}">${m.name}</option>`).join(''); mp.dataset.k = want; }
    mp.value = sl.map && maps.includes(sl.map) ? sl.map.id : maps[0].id;
    $('nInfo').textContent = n < 2 ? 'En attente de ton pote… (' + n + ' joueur)' : n + ' joueurs dans le salon.';
  } else {
    const h = hostPeer();
    $('nInfo').textContent = h ? 'Mode : ' + (sl.mode ? sl.mode.name : '…') + ' · Carte : ' + (sl.map ? sl.map.name : '…') + ' (choisis par l’hôte)' : 'En attente de l’hôte…';
  }
  const al = sl.mode ? G.allowedCats() : null;
  $('nWarn').textContent = al && !al.includes(sl.car.cat) ? 'Ta voiture n’est pas de la catégorie de ce mode : choisis-en une autre.' : '';
}

// ---------------- Course ----------------
function launch(g) {
  if (typeof g.m !== 'string' || typeof g.mp !== 'string') return;
  N.raceId = g.id; N.ranked = !!g.rk; N.slots = g.sl.filter(x => typeof x === 'string').slice(0, MAX_PLAYERS);
  G.setMode(g.m, g.mp);
  const sl = G.sel(); if (!sl.mode || sl.mode.id !== g.m || !sl.map || sl.map.id !== g.mp) return;
  for (const rm of N.rem.values()) { rm.buf.length = 0; rm.lastT = -1; rm.car = null; }
  N.picking = false; restoreGarage(); N.doneSeen = 0;
  try { G.startRace(); } catch (e) { console.error(e); status('Erreur au lancement : ' + e.message, true); G.show('sNet'); }
}
NETH.arrange = (list, player, Car) => {
  const out = [];
  for (const peer of N.slots || []) {
    if (peer === N.me) { out.push(player); continue; }
    const p = N.peers.find(x => x.peer === peer); if (!p || !p.presence.p) continue;
    const spec = safeSpec(p.presence.p.c), c = new Car(spec, safeCol(p.presence.p.k, spec), false);
    c.remote = true; c.netPeer = peer; c.netName = String(p.presence.p.n || 'Pote').slice(0, 16); c.netScore = 0;
    remOf(peer).car = c; out.push(c);
  }
  if (!out.includes(player)) out.unshift(player);
  return out;
};
NETH.started = () => { N.lastSend = 0; };

const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
function applyRemote(c, rm, now) {
  const b = rm.buf; if (!b.length || rm.off === null) return;
  const rt = now - rm.off - DELAY;
  while (b.length > 2 && b[1].t <= rt) b.shift();
  let A = b[0], B = b[1], k = 0, ext = 0;
  if (!B || rt >= B.t) { A = b[b.length - 1]; B = null; ext = clamp((rt - A.t) / 1000, 0, 0.25); }
  else if (rt > A.t) k = (rt - A.t) / (B.t - A.t);
  const L = (i, arr) => B ? A[arr][i] + (B[arr][i] - A[arr][i]) * k : A[arr][i];
  c.p.x = L(0, 'p') + (B ? 0 : A.v[0] * ext); c.p.y = L(1, 'p') + (B ? 0 : A.v[1] * ext); c.p.z = L(2, 'p') + (B ? 0 : A.v[2] * ext);
  _q1.set(A.q[0], A.q[1], A.q[2], A.q[3]).normalize(); if (B) { _q2.set(B.q[0], B.q[1], B.q[2], B.q[3]).normalize(); _q1.slerp(_q2, k); }
  c.q.x = _q1.x; c.q.y = _q1.y; c.q.z = _q1.z; c.q.w = _q1.w;
  c.v.x = L(0, 'v'); c.v.y = L(1, 'v'); c.v.z = L(2, 'v'); c.w.x = c.w.y = c.w.z = 0;
  c.updateAliases();
  const N2 = B && k > 0.5 ? B : A, last = b[b.length - 1];
  const st = B ? A.st + (B.st - A.st) * k : A.st;
  c.wheels.forEach((wh, i) => {
    wh.ext = L(i, 'e'); wh.steer = wh.front ? st : 0; wh.omega = c.lon / c.P.R;
    const s = N2.sl[i]; wh.contact = s >= 0; wh.s = Math.abs(s); wh.dirt = N2.dirt;
    _v.set(wh.hp.x, -c.P.h, wh.hp.z).applyQuaternion(_q1); wh.pc.x = c.p.x + _v.x; wh.pc.y = c.p.y + _v.y; wh.pc.z = c.p.z + _v.z;
  });
  c.rpm = N2.rpm; c.gear = N2.gear; c.surfDirt = N2.dirt;
  const T = G.track; if (T) T.locate(c);
  c.lap = last.lap; c.netScore = last.score;
  if (last.done && !c.done) { c.done = true; c.finishT = last.fin; N.doneSeen++; }
}
NETH.tick = () => {
  const now = performance.now(), cars = G.cars, pl = G.player;
  for (const c of cars) if (c.remote) { const rm = N.rem.get(c.netPeer); if (rm) applyRemote(c, rm, now); }
  if (N.nroom && pl && now - N.lastSend >= SEND_MS) {
    N.lastSend = now;
    const s = G.sess, w = pl.wheels;
    const st = [N.raceId, r(now, 10), r(pl.p.x, 100), r(pl.p.y, 100), r(pl.p.z, 100), r(pl.q.x, 1e4), r(pl.q.y, 1e4), r(pl.q.z, 1e4), r(pl.q.w, 1e4),
      r(pl.v.x, 100), r(pl.v.y, 100), r(pl.v.z, 100), r(w[0].steer, 1000),
      r(w[0].ext, 1000), r(w[1].ext, 1000), r(w[2].ext, 1000), r(w[3].ext, 1000),
      ...w.map(x => x.contact ? r(x.s, 100) : -1), w[2].dirt ? 1 : 0,
      pl.lap | 0, pl.done ? 1 : 0, r(pl.finishT || 0, 1000), Math.round((s.drift || 0) + (s.combo || 0)), Math.round(pl.rpm || 0), r(pl.speed || 0, 10), pl.gear | 0, pl.ti | 0];
    N.nroom.presence({ s: st }).catch(() => {});
  }
  // un pote franchit la ligne après toi : on met le classement à jour
  if (N.doneSeen && G.state === 'done' && $('oEnd').classList.contains('on')) { N.doneSeen = 0; G.showResults(); }
};

function backToLobby() {
  G.quitToMenu(); if (N.nroom) N.nroom.presence({ s: null }).catch(() => {});
  N.raceId = N.host ? null : N.raceId; // l'invité ne relance pas la même course
  G.show('sNet'); renderLobby();
}

// ---------------- Garage depuis le salon ----------------
const backBtn = document.querySelector('#sCar [data-back]');
function restoreGarage() { backBtn.dataset.back = 'sMap'; $('bGo').textContent = 'PILOTER'; }
$('nCar').onclick = () => { fixCar(); N.picking = true; backBtn.dataset.back = 'sNet'; $('bGo').textContent = 'VALIDER'; G.openGarage(); };
const goOrig = $('bGo').onclick;
$('bGo').onclick = () => { if (N.picking && NETH.active) { N.picking = false; restoreGarage(); pushInfo(); G.show('sNet'); renderLobby(); return; } goOrig(); };
backBtn.addEventListener('click', () => { if (N.picking) { N.picking = false; restoreGarage(); G.show('sNet'); renderLobby(); } });

// en ligne, « Rejouer » et « Quitter » ramènent au salon
for (const id of ['eRestart', 'pRestart', 'eMenu', 'pQuit']) {
  const orig = $(id).onclick;
  $(id).onclick = () => { if (NETH.active) { $('oPause').classList.remove('on'); backToLobby(); } else orig(); };
}

// ---------------- Boutons ----------------
bNet.onclick = () => { G.show('sNet'); if (!NETH.active) { status('Connexion au service de salons…'); getRoom().then(rm => { if (!NETH.active) status(rm ? 'Crée un salon ou entre le code de ton pote.' : 'Le multijoueur n’est pas disponible ici. Ouvre la version publique du jeu, ou claude.ai en étant connecté.', !rm); }); } else renderLobby(); };
$('nCreate').onclick = () => enter(newCode(), true);
$('nJoinB').onclick = () => { const c = ($('nCode').value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 4) { status('Le code fait 4 caractères.', true); return; } enter(c, false); };
$('nCode').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $('nJoinB').click(); });
$('nNick').addEventListener('keydown', e => e.stopPropagation());
$('nCopy').onclick = () => { try { navigator.clipboard.writeText(N.code).then(() => { $('nCopy').textContent = 'Copié'; setTimeout(() => $('nCopy').textContent = 'Copier', 1500); }, () => {}); } catch (e) {} };
$('nBack').onclick = () => { leave(); G.show('sMain'); };
$('nMode').onchange = () => { const m = $('nMode').value, mp = (MAPS.find(x => x.modes.includes(m)) || MAPS[0]).id; G.setMode(m, mp); fixCar(); pushInfo(); renderLobby(); };
$('nMap').onchange = () => { G.setMode(G.sel().mode.id, $('nMap').value); pushInfo(); renderLobby(); };
$('nStart').onclick = () => {
  if (!N.host || !N.nroom) return;
  const sl = G.sel();
  const others = players().filter(p => !p.sameTab).map(p => p.peer).sort();
  const g = { id: Math.random().toString(36).slice(2, 10), m: sl.mode.id, mp: sl.map.id, sl: [N.me, ...others].filter(Boolean).slice(0, MAX_PLAYERS), rk: N.rq ? 1 : 0 };
  N.nroom.presence({ p: myInfo(), g }).catch(() => {});
  launch(g);
};
N.api = { enter: (c, h) => enter(c, h), leave, players, pushInfo, start: () => $('nStart').onclick() }; // utilisé par eco.js (recherche d'adversaires)
window.__net = N;
})();
