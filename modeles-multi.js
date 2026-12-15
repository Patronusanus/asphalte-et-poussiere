// Asphalte & Poussière : les modèles .glb importés dans le garage sont visibles par les autres joueurs en multijoueur.
// Seul l'habillage change : la physique, la hitbox et les collisions restent celles de la voiture choisie.
// Transport : canal « mdl » de p2p.js (version publique). Le fichier passe par l'hôte, en morceaux, à la demande.
// Repli : tant que le modèle n'est pas arrivé (ou s'il est illisible, trop lourd, trop détaillé), on voit la voiture d'origine.
(() => {
'use strict';
const G = window.__game; if (!G || !window.THREE || !window.P2PRoom || !window.P2PRoom.hash) return;
const $ = id => document.getElementById(id);
const SHARE_MAX = Math.min(window.P2PRoom.blobMax || 8e6, 8 * 1024 * 1024); // octets envoyés au plus par modèle
const TRI_MAX = 400000, TRI_LOW = 100000; // au-delà, trop lourd à afficher pour les autres (TRI_LOW en graphismes « Très bas »)
const triCap = () => (G.GX && G.GX.preset === 0 ? TRI_LOW : TRI_MAX);
const hash = window.P2PRoom.hash;

const local = {}; // id voiture → { st: 'prep'|'ok'|'big', h, u8, tri, slim, tok }
const models = new Map(); // empreinte → { st: 'want'|'parse'|'ok'|'bad', t, prog, scene }
let room = null, tok = 0;

// ---------- lecture prudente d'un .glb (pas de ressource externe) ----------
function glbJson(u8) {
  try {
    if (u8.length < 20) return null;
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(0, true) !== 0x46546C67 || dv.getUint32(4, true) !== 2) return null;
    const len = dv.getUint32(12, true); if (dv.getUint32(16, true) !== 0x4E4F534A || 20 + len > u8.length) return null;
    const j = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + len)));
    const ext = o => o && typeof o.uri === 'string' && !/^data:/i.test(o.uri);
    if ((j.buffers || []).some(ext) || (j.images || []).some(ext)) return null; // tout doit être dans le fichier
    return j;
  } catch (e) { return null; }
}
function countTris(root) {
  let n = 0;
  root.traverse(o => { if (!o.isMesh || !o.geometry) return; const g = o.geometry; n += (g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3; });
  return Math.round(n);
}

// ---------- allègement (textures réduites) quand le fichier est trop gros ----------
let expP = null;
function loadExporter() {
  if (THREE.GLTFExporter) return Promise.resolve(true);
  if (expP) return expP;
  const tag = document.querySelector('script[src*="GLTFLoader"]');
  const src = tag ? tag.src.replace(/loaders\/GLTFLoader\.js.*$/, 'exporters/GLTFExporter.js') : 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/exporters/GLTFExporter.js';
  expP = new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(!!THREE.GLTFExporter); s.onerror = () => { expP = null; res(false); }; document.head.appendChild(s); });
  return expP;
}
const NORM = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 };
function floatGeo(g) { // l'exporteur r128 ne connaît pas les attributs quantifiés (Int8/Int16) : on les repasse en flottants
  const out = new THREE.BufferGeometry(); let changed = false;
  for (const k in g.attributes) {
    const a = g.attributes[k], arr = a.isInterleavedBufferAttribute ? a.data.array : a.array;
    if (arr instanceof Float32Array && !a.isInterleavedBufferAttribute) { out.setAttribute(k, a); continue; }
    changed = true; const n = a.count, s = a.itemSize, f = new Float32Array(n * s), d = a.normalized ? (NORM[arr.constructor.name] || 1) : 1;
    const get = [i => a.getX(i), i => a.getY(i), i => a.getZ(i), i => a.getW(i)];
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const v = get[j](i) / d; f[i * s + j] = d > 1 ? Math.max(-1, v) : v; }
    out.setAttribute(k, new THREE.BufferAttribute(f, s));
  }
  if (g.index) { if (g.index.array instanceof Uint8Array) { changed = true; out.setIndex(new THREE.BufferAttribute(Uint16Array.from(g.index.array), 1)); } else out.setIndex(g.index); }
  if (!changed) return g;
  for (const gr of g.groups) out.addGroup(gr.start, gr.count, gr.materialIndex);
  return out;
}
async function slim(scene0, maxTex) {
  if (!(await loadExporter())) return null;
  const scene = scene0.clone(true); scene.traverse(o => { if (o.isMesh && o.geometry && !o.isSkinnedMesh) o.geometry = floatGeo(o.geometry); });
  const restore = []; // textures opaques exportées en JPEG (bien plus léger que PNG)
  scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material || [])) {
    const opaque = !m.transparent && !(m.alphaTest > 0);
    for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) { const t = m[k]; if (t && t.format === THREE.RGBAFormat && (k !== 'map' || opaque)) { restore.push([t, t.format]); t.format = THREE.RGBFormat; } }
  } });
  try {
    return await new Promise(res => { const to = setTimeout(() => res(null), 30000);
      try { new THREE.GLTFExporter().parse(scene, r => { clearTimeout(to); res(r instanceof ArrayBuffer ? new Uint8Array(r) : null); }, { binary: true, embedImages: true, maxTextureSize: maxTex, onlyVisible: true }); }
      catch (e) { clearTimeout(to); res(null); } });
  } finally { for (const [t, f] of restore) t.format = f; }
}

// ---------- mon modèle importé ----------
function mb(n) { return (n / 1048576).toFixed(1).replace('.', ',') + ' Mo'; }
function note() {
  const el = $('impInfo'), sl = G.sel(); if (!el || !sl.car) return;
  const L = local[sl.car.id]; if (!L) return;
  const base = 'Modèle importé pour ' + sl.car.name + '. La physique et la hitbox restent celles de la voiture. ';
  el.textContent = base + (L.st === 'prep' ? 'Préparation pour le multijoueur…'
    : L.st === 'ok' ? 'Les autres joueurs le verront en multijoueur' + (L.slim ? ' (version allégée, ' + mb(L.u8.length) + ').' : '.')
    : L.msg || 'Les autres joueurs verront la voiture d’origine.');
}
function pushInfo() { const N = window.__net; if (N && N.api && N.nroom) N.api.pushInfo(); }
async function prepare(id, buf, scene) {
  const my = ++tok, u8 = new Uint8Array(buf.slice(0)), tri = countTris(scene);
  const old = local[id]; if (old && old.h && room && room.blobs) room.blobs.drop(old.h);
  if (tri > TRI_MAX) { local[id] = { st: 'big', tok: my, msg: 'Trop détaillé pour le multijoueur (' + Math.round(tri / 1000) + ' k triangles, 400 k au plus) : les autres verront la voiture d’origine.' }; note(); pushInfo(); return; }
  let out = u8.length <= SHARE_MAX && glbJson(u8) ? u8 : null;
  if (!out) {
    local[id] = { st: 'prep', tok: my }; note(); pushInfo();
    for (const sz of [2048, 1024, 512, 256]) { const r = await slim(scene, sz); if (local[id].tok !== my) return; if (r && r.length <= SHARE_MAX && glbJson(r)) { out = r; break; } }
  }
  if (!out) { local[id] = { st: 'big', tok: my, msg: 'Fichier trop lourd pour le multijoueur, même allégé (' + mb(u8.length) + ', ' + mb(SHARE_MAX) + ' au plus) : les autres verront la voiture d’origine.' }; note(); pushInfo(); return; }
  local[id] = { st: 'ok', tok: my, h: hash(out), u8: out, tri, slim: out !== u8 };
  if (room && room.blobs) room.blobs.put(local[id].h, out);
  note(); pushInfo();
}
addEventListener('carimport', e => {
  const d = e.detail || {}; if (typeof d.id !== 'string') return;
  if (!d.buf) { const L = local[d.id]; if (L && L.h && room && room.blobs) room.blobs.drop(L.h); delete local[d.id]; tok++; pushInfo(); return; }
  prepare(d.id, d.buf, d.scene).catch(er => { console.warn(er); local[d.id] = { st: 'big', msg: 'Préparation impossible : les autres verront la voiture d’origine.' }; note(); });
});

// ---------- modèles des autres ----------
function gmOf(peer) {
  const N = window.__net; if (!N) return null;
  const p = (N.peers || []).find(x => x.peer === peer), ip = p && p.presence && p.presence.p;
  const gm = ip && ip.gm;
  return gm && typeof gm === 'object' && typeof gm.h === 'string' && gm.h.length < 48 && gm.c === ip.c ? gm : null;
}
let rT = 0;
function render() { if (rT) return; rT = setTimeout(() => { rT = 0; const N = window.__net; if (N && N.api && N.api.render && !(G.state === 'race' || G.state === 'done')) try { N.api.render(); } catch (e) {} }, 250); }
function scan(ch) {
  if (!room || !room.blobs) return;
  const now = performance.now();
  for (const p of ch.peers || []) {
    if (p.sameTab) continue; const gm = gmOf(p.peer); if (!gm) continue;
    let m = models.get(gm.h); if (!m) { m = { st: 'want', t: 0, prog: 0 }; models.set(gm.h, m); render(); }
    if (m.st === 'want' && now - m.t > 4000) { m.t = now; room.blobs.want(gm.h, p.peer); }
  }
}
function onBlob(h, u8) {
  const m = models.get(h); if (!m || m.st !== 'want') return;
  if (!glbJson(u8)) { m.st = 'bad'; render(); return; }
  m.st = 'parse';
  const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
  try {
    new THREE.GLTFLoader().parse(buf, '', g => {
      m.tri = countTris(g.scene); if (m.tri > TRI_MAX) { m.st = 'bad'; render(); return; }
      m.st = 'ok'; m.scene = g.scene; render(); refresh(h);
    }, () => { m.st = 'bad'; render(); });
  } catch (e) { m.st = 'bad'; render(); }
}
function onProg(h, got, n) { const m = models.get(h); if (m && m.st === 'want') { m.prog = got / n; render(); } }
function refresh(h) { // le modèle arrive pendant la course : on habille la voiture déjà en piste
  if (!(G.state === 'race' || G.state === 'done')) return;
  for (const c of G.cars || []) if (c.remote && c.mesh) { const gm = gmOf(c.netPeer); if (gm && gm.h === h) graft(c, c.mesh, true); }
}
function lambert(root) {
  root.traverse(o => { if (!o.isMesh || !o.material) return; const one = m => !m || !m.isMeshStandardMaterial ? m : new THREE.MeshLambertMaterial({ color: m.color.clone(), map: m.map, emissive: m.emissive.clone(), emissiveMap: m.emissiveMap, transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest });
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
}
// habille la voiture d'un autre joueur avec son modèle importé ; ne touche ni c.P ni la physique (hitbox d'origine)
function graft(c, root, late) {
  const ud = root && root.userData; if (!ud || ud.netGm || !c.remote) return;
  const gm = gmOf(c.netPeer); if (!gm || gm.c !== c.spec.id) return;
  const m = models.get(gm.h); if (!m || m.st !== 'ok' || m.tri > triCap() || !window.CarModels || !CarModels.fitImported) return; // PC modeste : voiture d'origine si trop détaillé
  const fi = CarModels.fitImported(m.scene.clone(true), c.P, c.spec);
  if (late && G.GX && G.GX.mat === 0) lambert(fi);
  if (ud.glb) ud.glb.visible = false;
  if (ud.body) { ud.body.visible = false; ud.netBody = ud.body; ud.body = new THREE.Group(); } // la carrosserie d'origine ne réapparaît plus
  for (const w of ud.wheels || []) w.piv.visible = false;
  root.add(fi); ud.glb = fi; ud.netGm = gm.h; // ud.glb occupé : le modèle détaillé arrivé plus tard ne se greffe pas
}

// ---------- branchement sur le salon ----------
function attach() {
  const N = window.__net, nr = N && N.nroom;
  if (nr === room) return; room = nr;
  if (!room || !room.blobs) return;
  for (const id in local) { const L = local[id]; if (L.st === 'ok') room.blobs.put(L.h, L.u8); }
  for (const m of models.values()) if (m.st === 'want') m.t = 0;
  room.blobs.onBlob(onBlob); room.blobs.onProgress(onProg); room.onPeers(scan);
}
setInterval(() => { attach(); const N = window.__net; if (room && N) scan({ peers: N.peers || [] }); }, 1000); // relance les demandes restées sans réponse

window.NetModels = {
  info(carId) { const L = local[carId]; return L && L.st === 'ok' ? { gm: { h: L.h, c: carId } } : {}; },
  graft: (c, root) => graft(c, root, false),
  tag(p) { // texte dans la liste du salon
    if (!p || !p.presence || !p.presence.p) return '';
    if (p.sameTab) { const L = local[p.presence.p.c]; return L ? (L.st === 'ok' ? ' · modèle perso' : L.st === 'prep' ? ' · modèle perso (préparation…)' : '') : ''; }
    const gm = gmOf(p.peer); if (!gm) return '';
    const m = models.get(gm.h); if (!m) return ' · modèle perso';
    return m.st === 'ok' ? ' · modèle perso' : m.st === 'bad' ? ' · modèle perso (illisible, voiture d’origine)' : ' · modèle perso (réception ' + Math.round((m.prog || 0) * 100) + ' %)';
  },
  stats: () => ({ local: Object.fromEntries(Object.entries(local).map(([k, v]) => [k, { st: v.st, n: v.u8 && v.u8.length, slim: v.slim }])), models: [...models].map(([h, m]) => ({ h, st: m.st, prog: m.prog })) })
};
})();
