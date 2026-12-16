// Asphalte & Poussière — garages de sélection (Three.js r128).
// Quand on choisit une voiture : une rangée de petits garages perso, une voiture par garage.
// La caméra glisse d'un garage à l'autre, le rideau du garage choisi se lève, les néons s'allument.
// Le style de chaque garage est personnalisable (thème, néons, sol, lumière, rideau, enseigne), sauvegardé en local.
// Branchement dans game.js (marqueur /*GARAGES*/) : Garages.sync(...) dans showroomCar(), Garages.frame(...) dans le rendu du menu.
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const $ = id => document.getElementById(id);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// dimensions d'un box
const GW = 6.2, GD = 7.6, GH = 3.4, HEAD = 1.0, TOPH = 8.5, CARZ = -3.7;

// ---------------- textures procédurales (mises en cache) ----------------
const TX = {};
function tex(key, w, h, draw, rep) {
  if (TX[key]) return TX[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]);
  return TX[key] = t;
}
function noise(g, w, h, n, amp, r, rnd) { rnd = rnd || Math.random; for (let i = 0; i < n; i++) { const v = (rnd() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(rnd() * w, rnd() * h, r, r); } }
function stains(g, w, h, n, dark, rnd) { rnd = rnd || Math.random; for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * w * 0.18, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${dark * (0.4 + rnd() * 0.6)})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }

const WALL = {
  beton: () => tex('w_beton', 512, 256, (g, w, h) => { g.fillStyle = '#8a8c90'; g.fillRect(0, 0, w, h); stains(g, w, h, 18, 0.12); noise(g, w, h, 9000, 0.09, 1.5);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.35)'; for (let x = 64; x < w; x += 128) for (let y = 64; y < h; y += 128) { g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); } }, [2, 1]),
  neon: () => tex('w_neon', 512, 512, (g, w, h) => { g.fillStyle = '#0d0e12'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 128) for (let x = 0; x < w; x += 128) { const l = g.createLinearGradient(x, y, x + 128, y + 128); l.addColorStop(0, '#17181e'); l.addColorStop(1, '#0a0a0d'); g.fillStyle = l; g.fillRect(x + 3, y + 3, 122, 122); } noise(g, w, h, 3000, 0.05, 1); }, [3, 1.5]),
  vintage: () => tex('w_brique', 512, 512, (g, w, h) => { g.fillStyle = '#c9b9a8'; g.fillRect(0, 0, w, h); const rnd = rng(7);
    for (let r = 0; r < 16; r++) for (let c = -1; c < 5; c++) { const x = c * 128 + (r & 1) * 64 + 3, y = r * 32 + 3, v = rnd(); g.fillStyle = `rgb(${130 + v * 50 | 0},${52 + v * 26 | 0},${38 + v * 16 | 0})`; g.fillRect(x, y, 122, 26); }
    noise(g, w, h, 12000, 0.12, 1.5, rnd); stains(g, w, h, 10, 0.18, rnd); }, [3, 1.6]),
  studio: () => tex('w_studio', 64, 64, (g, w, h) => { g.fillStyle = '#eceef1'; g.fillRect(0, 0, w, h); noise(g, w, h, 300, 0.02, 1); }),
  tokyo: () => tex('w_bois', 512, 256, (g, w, h) => { const rnd = rng(11); for (let x = 0; x < w; x += 32) { const v = rnd(); g.fillStyle = `rgb(${46 + v * 22 | 0},${30 + v * 14 | 0},${22 + v * 10 | 0})`; g.fillRect(x, 0, 32, h); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, 0, 2, h);
    g.strokeStyle = 'rgba(255,220,180,.05)'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(x + 4 + rnd() * 24, 0); g.bezierCurveTo(x + rnd() * 32, h / 3, x + rnd() * 32, h / 1.5, x + 4 + rnd() * 24, h); g.stroke(); } } }, [4, 1]),
  rallye: () => tex('w_tole', 256, 256, (g, w, h) => { for (let x = 0; x < w; x += 16) { const l = g.createLinearGradient(x, 0, x + 16, 0); l.addColorStop(0, '#6f7a85'); l.addColorStop(0.5, '#b4bec8'); l.addColorStop(1, '#5d6670'); g.fillStyle = l; g.fillRect(x, 0, 16, h); }
    stains(g, w, h, 14, 0.25, rng(3)); g.fillStyle = 'rgba(120,70,30,.25)'; for (let i = 0; i < 400; i++) g.fillRect(Math.random() * w, h - Math.random() * Math.random() * h * 0.5, 2, 2); }, [6, 1.4]),
  carbone: () => tex('w_carbone', 128, 128, (g, w, h) => { g.fillStyle = '#0e0f11'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { const o = ((x + y) / 16) & 1; const l = o ? g.createLinearGradient(x, y, x + 16, y) : g.createLinearGradient(x, y, x, y + 16); l.addColorStop(0, '#1b1d21'); l.addColorStop(0.5, '#34373d'); l.addColorStop(1, '#141518'); g.fillStyle = l; g.fillRect(x + 1, y + 1, 14, 14); } }, [16, 8]),
  s1: () => tex('w_s1', 512, 512, (g, w, h) => { g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(212,170,60,.14)'; g.lineWidth = 18; for (let k = -w; k < w * 2; k += 96) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); } noise(g, w, h, 3000, 0.05, 1); }, [2, 1])
};
const FLOOR = {
  beton: { n: 'Béton', r: 0.7, t: () => tex('f_beton', 512, 512, (g, w, h) => { g.fillStyle = '#6c6e72'; g.fillRect(0, 0, w, h); stains(g, w, h, 30, 0.2); noise(g, w, h, 16000, 0.1, 1.5); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); }, [2, 2]) },
  epoxy: { n: 'Époxy', r: 0.18, t: () => tex('f_epoxy', 512, 512, (g, w, h) => { g.fillStyle = '#5b6068'; g.fillRect(0, 0, w, h); const rnd = rng(5); for (let i = 0; i < 9000; i++) { g.fillStyle = ['#2b2d31', '#c9ccd2', '#7f848c', '#3a3f48'][i & 3]; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }, [3, 3]) },
  damier: { n: 'Damier', r: 0.22, t: () => tex('f_damier', 256, 256, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) & 1 ? '#111214' : '#e9e9e6'; g.fillRect(x * 64, y * 64, 64, 64); } noise(g, w, h, 2500, 0.06, 1); }, [3, 3.6]) },
  bois: { n: 'Parquet', r: 0.42, t: () => tex('f_bois', 512, 512, (g, w, h) => { const rnd = rng(19); for (let y = 0; y < h; y += 32) { let x = -rnd() * 200; while (x < w) { const L = 140 + rnd() * 160, v = rnd(); g.fillStyle = `rgb(${120 + v * 50 | 0},${76 + v * 30 | 0},${44 + v * 18 | 0})`; g.fillRect(x, y, L - 2, 30); g.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 5; k++) g.fillRect(x, y + 3 + rnd() * 24, L - 2, 1); x += L; } } }, [2, 2]) },
  carbone: { n: 'Carbone', r: 0.25, t: () => WALL.carbone() },
  gravier: { n: 'Gravier', r: 0.95, t: () => tex('f_gravier', 512, 512, (g, w, h) => { g.fillStyle = '#7b6b58'; g.fillRect(0, 0, w, h); const rnd = rng(23); for (let i = 0; i < 9000; i++) { const v = rnd(); g.fillStyle = `rgb(${90 + v * 90 | 0},${80 + v * 74 | 0},${66 + v * 60 | 0})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, TAU); g.fill(); } stains(g, w, h, 20, 0.25, rnd); }, [3, 3]) },
  blanc: { n: 'Blanc', r: 0.3, t: () => tex('f_blanc', 64, 64, (g, w, h) => { g.fillStyle = '#e4e6ea'; g.fillRect(0, 0, w, h); noise(g, w, h, 200, 0.03, 1); }) },
  noir: { n: 'Noir brillant', r: 0.12, t: () => tex('f_noir', 64, 64, (g, w, h) => { g.fillStyle = '#121316'; g.fillRect(0, 0, w, h); noise(g, w, h, 300, 0.03, 1); }) },
  or: { n: 'Damier or', r: 0.2, t: () => tex('f_or', 256, 256, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) & 1 ? '#0c0c0d' : '#8a6a22'; g.fillRect(x * 64, y * 64, 64, 64); } noise(g, w, h, 2500, 0.07, 1); }, [3, 3.6]) }
};

// ---------------- thèmes ----------------
// base = géométrie de déco ; floor/neon/light/door = valeurs par défaut ; item = objet à posséder (eco.js)
const THEMES = [
  { id: 'beton', name: 'Atelier béton', base: 'beton', floor: 'epoxy', neon: '#ff3b30', light: 'neutre', door: '#9aa0a8', plate: '#23252a', sw: ['#8a8c90', '#5b6068', '#ff3b30'] },
  { id: 'neon', name: 'Néon nocturne', base: 'neon', floor: 'noir', neon: '#c24dff', light: 'froide', door: '#2a2c33', plate: '#0b0b0e', sw: ['#0d0e12', '#c24dff', '#1ec8ff'] },
  { id: 'vintage', name: 'Brique & bois', base: 'vintage', floor: 'bois', neon: '#ffb347', light: 'chaude', door: '#7c3b2a', plate: '#3a2418', sw: ['#a3452f', '#8a5a34', '#ffb347'] },
  { id: 'studio', name: 'Studio blanc', base: 'studio', floor: 'blanc', neon: '#1ec8ff', light: 'neutre', door: '#e8eaee', plate: '#f2f3f5', sw: ['#f2f3f5', '#d8dbe0', '#1ec8ff'] },
  { id: 'tokyo', name: 'Box de Tokyo', base: 'tokyo', floor: 'beton', neon: '#ff3d7a', light: 'chaude', door: '#3c3f45', plate: '#1a1210', sw: ['#3a2618', '#ff3d7a', '#ff8a1a'] },
  { id: 'rallye', name: 'Assistance rallye', base: 'rallye', floor: 'gravier', neon: '#ffc21a', light: 'froide', door: '#5f87b8', plate: '#1d2a3a', sw: ['#a8b2bc', '#7b6b58', '#ffc21a'] },
  { id: 'carbone', name: 'Carbone & or', base: 'carbone', floor: 'carbone', neon: '#ffd27a', light: 'chaude', door: '#1a1b1e', plate: '#0e0f11', sw: ['#1b1d21', '#34373d', '#d4aa3c'] },
  { id: 's1', name: 'Paddock Saison 1', base: 's1', floor: 'or', neon: '#ffc94d', light: 'chaude', door: '#121214', plate: '#0a0a0b', item: 'gar_s1', tag: 'Race pass', sw: ['#0a0a0b', '#8a6a22', '#ffc94d'] }
];
const NEONS = ['#ff3b30', '#ff8a1a', '#ffc21a', '#3cff7a', '#1ec8ff', '#3d7bff', '#c24dff', '#ff3d7a', '#ffffff'];
const LIGHTS = { froide: ['Froide', '#d9e6ff'], neutre: ['Neutre', '#fff4e6'], chaude: ['Chaude', '#ffc98a'] };
const DOORS = ['#9aa0a8', '#2a2c33', '#e8eaee', '#7c3b2a', '#5f87b8', '#b8231c', '#2f6b3a', '#121214'];
const CAT_THEME = { drift: 'neon', touge: 'tokyo', rally: 'rallye', street: 'beton', fusee: 'carbone' };

// ---------------- sauvegarde ----------------
const KEY = 'ap_garages';
let SAVE = { all: null, car: {} };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') SAVE = { all: s.all || null, car: s.car || {} }; } catch (e) {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(SAVE)); } catch (e) {} };
const themeOf = id => THEMES.find(t => t.id === id) || THEMES[0];
const owned = th => !th.item || !!(window.ECO && ECO.owns && ECO.owns(th.item));
function styleOf(spec) {
  const o = Object.assign({ theme: CAT_THEME[spec.cat] || 'beton' }, SAVE.all || {}, SAVE.car[spec.id] || {});
  let th = themeOf(o.theme); if (!owned(th)) th = themeOf(CAT_THEME[spec.cat] || 'beton');
  return { theme: th.id, th, floor: FLOOR[o.floor] ? o.floor : th.floor, neon: o.neon || th.neon, light: LIGHTS[o.light] ? o.light : th.light, door: o.door || th.door, sign: (o.sign || '').slice(0, 16) };
}

// ---------------- matériaux partagés ----------------
const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0 }, o));
const glow = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c), toneMapped: false });
const M = {};
function mats() {
  if (M.ok) return M; M.ok = true;
  M.dark = std({ color: '#1d1f24', roughness: 0.4, metalness: 0.7 });
  M.black = std({ color: '#0c0c0e', roughness: 0.6 });
  M.rubber = std({ color: '#151515', roughness: 0.92 });
  M.rim = std({ color: '#8d939b', roughness: 0.3, metalness: 0.9 });
  M.wood = std({ map: FLOOR.bois.t(), roughness: 0.6 });
  M.red = std({ color: '#b8231c', roughness: 0.4, metalness: 0.4 });
  M.gold = std({ color: '#d4aa3c', roughness: 0.25, metalness: 1 });
  M.white = std({ color: '#f1f2f4', roughness: 0.5 });
  M.facade = std({ map: tex('facade', 512, 512, (g, w, h) => { g.fillStyle = '#3a3c42'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(0, y + 3, w, 2); } stains(g, w, h, 20, 0.25); noise(g, w, h, 9000, 0.08, 1.5); }, [1, 1]), roughness: 0.85 });
  M.pillar = std({ color: '#2a2c31', roughness: 0.6, metalness: 0.3 });
  M.ground = std({ map: tex('asphalte', 512, 512, (g, w, h) => { g.fillStyle = '#26272a'; g.fillRect(0, 0, w, h); const rnd = rng(31); for (let i = 0; i < 26000; i++) { const v = rnd(); g.fillStyle = `rgba(${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${0.03 + rnd() * 0.08})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); } stains(g, w, h, 16, 0.3, rnd); }, [14, 6]), roughness: 0.42, metalness: 0.05 });
  M.puddle = std({ color: '#0d0f13', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.72 });
  M.line = std({ color: '#d9d9d2', roughness: 0.7 });
  M.lampLens = glow('#fff1d6');
  return M;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 20), SPH = new THREE.SphereGeometry(1, 16, 12);
const TYRE = new THREE.TorusGeometry(0.29, 0.1, 10, 22);
function put(geo, mat, parent, x, y, z, sx, sy, sz, ry, shadow) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); if (ry) m.rotation.y = ry; if (shadow) { m.castShadow = true; m.receiveShadow = true; } parent.add(m); return m; }
function tyreStack(p, x, z, n, wheel) { for (let k = 0; k < n; k++) { const t = new THREE.Mesh(TYRE, M.rubber); t.rotation.x = Math.PI / 2; t.position.set(x + Math.sin(k * 3.7) * 0.03, 0.1 + k * 0.2, z); t.castShadow = true; p.add(t); if (wheel) put(CYL, M.rim, p, x, 0.1 + k * 0.2, z, 0.2, 0.16, 0.2); } }
function wheelOnWall(p, x, y, z, ry) { const t = new THREE.Mesh(TYRE, M.rubber); t.position.set(x, y, z); t.rotation.y = ry; p.add(t); const r = put(CYL, M.rim, p, x, y, z, 0.2, 0.17, 0.2); r.rotation.set(Math.PI / 2, 0, 0); r.rotation.y = ry; }

// fusion des maillages d'une voiture immobile (même principe que lobby.js)
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), out = new THREE.Group(), m4 = new THREE.Matrix4();
  const shown = o => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
  root.traverse(o => {
    if (!o.isMesh || !shown(o)) return;
    if (Array.isArray(o.material) || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.position) { const c = o.clone(); m4.multiplyMatrices(inv, o.matrixWorld); c.matrixAutoUpdate = false; c.matrix.copy(m4); c.castShadow = true; out.add(c); return; }
    m4.multiplyMatrices(inv, o.matrixWorld);
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(m4);
    if (m4.determinant() < 0) { for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k]; if (!a) continue; const n = a.itemSize, arr = a.array; for (let t = 0; t < a.count; t += 3) for (let j = 0; j < n; j++) { const i1 = (t + 1) * n + j, i2 = (t + 2) * n + j, v = arr[i1]; arr[i1] = arr[i2]; arr[i2] = v; } } }
    if (!groups.has(o.material)) groups.set(o.material, []); groups.get(o.material).push(g);
  });
  for (const [mat, list] of groups) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const g of list) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += c; g.dispose(); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(mg, mat); mesh.castShadow = !mat.transparent; out.add(mesh);
  }
  return out;
}
function disposeTree(o) { o.traverse(m => { if (m.geometry && m.geometry !== BOX && m.geometry !== CYL && m.geometry !== SPH && m.geometry !== TYRE && !m.geometry.shared) m.geometry.dispose(); if (m.material && m.material.own) m.material.dispose(); }); }

// ---------------- un garage ----------------
function plateTex(text, sub, st, lockTxt) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d'), th = st.th;
  g.fillStyle = th.plate; g.fillRect(0, 0, 1024, 160);
  const light = th.base === 'studio';
  g.fillStyle = st.neon; g.fillRect(0, 150, 1024, 10);
  g.font = '600 30px Barlow, sans-serif'; g.fillStyle = light ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.5)'; g.textBaseline = 'middle'; g.fillText(sub, 36, 46);
  g.font = 'italic 800 78px "Barlow Condensed", Impact, sans-serif'; g.fillStyle = light ? '#15161a' : '#fff';
  if (!light) { g.shadowColor = st.neon; g.shadowBlur = th.base === 'neon' || th.base === 's1' || th.base === 'tokyo' ? 26 : 8; }
  let t = text.toUpperCase(); while (g.measureText(t).width > 940 && t.length > 3) t = t.slice(0, -1); g.fillText(t, 34, 108); g.shadowBlur = 0;
  if (lockTxt) { g.font = '700 30px Barlow, sans-serif'; const w = g.measureText(lockTxt).width + 40; g.fillStyle = '#e0b21c'; g.fillRect(1024 - w - 30, 20, w, 50); g.fillStyle = '#111'; g.fillText(lockTxt, 1024 - w - 10, 46); }
  const t2 = new THREE.CanvasTexture(c); t2.encoding = THREE.sRGBEncoding; t2.anisotropy = 4; return t2;
}

function buildGarage(spec, idx, st, q, locked, price) {
  mats();
  const G = new THREE.Group(), th = st.th, rnd = rng(hash(spec.id + th.id)), lightCol = new THREE.Color(LIGHTS[st.light][1]);
  const own = [];
  const ownMat = m => { m.own = true; own.push(m); return m; };
  const wallMap = WALL[th.base]();
  const wallMat = ownMat(std({ map: wallMap, roughness: th.base === 'carbone' ? 0.35 : th.base === 'studio' ? 0.6 : 0.8, metalness: th.base === 'carbone' || th.base === 'rallye' ? 0.45 : 0.05 }));
  const fl = FLOOR[st.floor], floorMat = ownMat(std({ map: fl.t(), roughness: fl.r, metalness: 0.05, envMapIntensity: 0.8 }));
  const W2 = GW / 2 - 0.25;
  // sol, murs, plafond
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GW - 0.5, GD).rotateX(-Math.PI / 2), floorMat); floor.position.set(0, 0.004, -GD / 2); floor.receiveShadow = true; G.add(floor);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(GW - 0.5, GH), wallMat); back.position.set(0, GH / 2, -GD); back.receiveShadow = true; G.add(back);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(GD, GH), wallMat); w.position.set(s * W2, GH / 2, -GD / 2); w.rotation.y = -s * Math.PI / 2; w.receiveShadow = true; G.add(w); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(GW - 0.5, GD).rotateX(Math.PI / 2), ownMat(std({ color: th.base === 'studio' ? '#f4f5f7' : '#16171b', roughness: 0.9 }))); ceil.position.set(0, GH, -GD / 2); G.add(ceil);
  // plinthe néon (couleur choisie) + tubes au plafond (couleur de la lumière)
  const neonMat = ownMat(glow(st.neon)), tubeMat = ownMat(glow(lightCol.clone()));
  const strips = [];
  strips.push(put(BOX, neonMat, G, 0, 0.05, -GD + 0.04, GW - 0.6, 0.05, 0.05));
  for (const s of [-1, 1]) strips.push(put(BOX, neonMat, G, s * (W2 - 0.04), 0.05, -GD / 2, 0.05, 0.05, GD - 0.2));
  const tubes = [];
  for (const s of [-1, 1]) { tubes.push(put(BOX, tubeMat, G, s * 1.15, GH - 0.06, -GD / 2 - 0.2, 0.08, 0.05, 3.6)); put(BOX, M.dark, G, s * 1.15, GH - 0.03, -GD / 2 - 0.2, 0.16, 0.04, 3.7); }
  // plateau sous la voiture
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.65, 0.06, 56), ownMat(std({ color: th.base === 'studio' ? '#dfe2e6' : '#1f2126', roughness: 0.35, metalness: 0.6 }))); plate.position.set(0, 0.03, CARZ); plate.receiveShadow = true; G.add(plate);
  const ringN = new THREE.Mesh(new THREE.TorusGeometry(2.63, 0.02, 6, 80).rotateX(Math.PI / 2), neonMat); ringN.position.set(0, 0.065, CARZ); G.add(ringN); strips.push(ringN);

  // ---- déco selon le thème (côtés et fond, la place de la voiture reste libre) ----
  const B = th.base, L = -W2 + 0.45, R = W2 - 0.45, BZ = -GD + 0.4;
  if (B === 'beton' || B === 'rallye') {
    // servante rouge + établi + panneau à outils
    put(BOX, M.red, G, R - 0.1, 0.5, BZ + 0.2, 0.6, 1.0, 1.2, 0, true);
    put(BOX, M.dark, G, R - 0.1, 1.02, BZ + 0.2, 0.62, 0.05, 1.22);
    const peg = put(BOX, ownMat(std({ map: tex('peg', 256, 128, (g, w, h) => { g.fillStyle = '#8f7650'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.45)'; for (let y = 6; y < h; y += 12) for (let x = 6; x < w; x += 12) g.fillRect(x, y, 3, 3);
      g.fillStyle = '#2b2d31'; for (let k = 0; k < 9; k++) { const x = 14 + k * 26; g.fillRect(x, 20 + (k % 3) * 6, 6, 50 + (k % 4) * 10); g.fillRect(x - 6, 18 + (k % 3) * 6, 18, 8); } g.fillStyle = '#b8231c'; g.fillRect(170, 80, 60, 30); }), roughness: 0.8 })), G, -0.9, 1.75, -GD + 0.03, 2.6, 1.2, 0.04);
    peg.castShadow = false;
    tyreStack(G, L + 0.05, -1.4, 4, B === 'rallye');
    if (B === 'rallye') { for (let k = 0; k < 3; k++) wheelOnWall(G, -W2 + 0.12, 1.2 + (k % 2) * 0.05, -5.6 + k * 0.75, Math.PI / 2);
      for (let k = 0; k < 3; k++) put(BOX, ownMat(std({ color: k === 1 ? '#2f6b3a' : '#b8231c', roughness: 0.5, metalness: 0.3 })), G, R - 0.05 - k * 0.0, 0.25, -2.2 + k * 0.45, 0.18, 0.5, 0.36, 0, true);
      const tarp = put(BOX, ownMat(std({ color: '#2a5d9e', roughness: 0.9 })), G, 0, GH - 0.35, -GD + 0.08, GW - 0.8, 0.5, 0.04); tarp.castShadow = false;
    } else { const drum = put(CYL, ownMat(std({ color: '#2a5d9e', roughness: 0.45, metalness: 0.5 })), G, R - 0.05, 0.45, -2.0, 0.3, 0.9, 0.3, 0, true); drum.castShadow = true; }
  } else if (B === 'neon' || B === 's1') {
    // néon en zigzag au fond, banc noir
    const pts = [[-2.2, 1.2], [-1.3, 2.4], [-0.4, 1.3], [0.5, 2.5], [1.4, 1.4], [2.2, 2.3]];
    for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0); const m = put(BOX, neonMat, G, (x0 + x1) / 2, (y0 + y1) / 2, -GD + 0.06, l, 0.06, 0.04); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); strips.push(m); }
    for (const s of [-1, 1]) strips.push(put(BOX, neonMat, G, s * (W2 - 0.04), GH / 2, -GD + 0.06, 0.05, GH - 0.2, 0.05));
    put(BOX, M.black, G, L + 0.1, 0.22, -3.8, 0.5, 0.44, 2.0, 0, true);
    if (B === 's1') { for (const [x, z, h] of [[R, -5.6, 0.55], [R, -4.9, 0.42], [R, -6.3, 0.36]]) { put(BOX, M.black, G, x, 0.45, z, 0.4, 0.9, 0.4, 0, true); put(CYL, M.gold, G, x, 0.9 + h * 0.3, z, 0.05, h * 0.6, 0.05, 0, true); put(SPH, M.gold, G, x, 0.9 + h * 0.7, z, 0.14, 0.12, 0.14, 0, true); }
      put(BOX, ownMat(std({ map: FLOOR.or.t(), roughness: 0.3, metalness: 0.6 })), G, 0, GH - 0.45, -GD + 0.06, GW - 1, 0.35, 0.03); }
  } else if (B === 'vintage') {
    // établi en bois, ampoules suspendues, fûts, affiche
    put(BOX, M.wood, G, -1.2, 0.95, -GD + 0.45, 2.4, 0.08, 0.8, 0, true);
    for (const x of [-2.3, -0.1]) put(BOX, M.wood, G, x, 0.46, -GD + 0.45, 0.08, 0.92, 0.7, 0, true);
    put(BOX, M.dark, G, -1.6, 1.12, -GD + 0.4, 0.5, 0.25, 0.3, 0, true);
    put(CYL, ownMat(std({ color: '#2a5d9e', roughness: 0.5, metalness: 0.4 })), G, R - 0.05, 0.45, -2.1, 0.3, 0.9, 0.3, 0, true);
    put(CYL, ownMat(std({ color: '#b8231c', roughness: 0.5, metalness: 0.4 })), G, R - 0.05, 0.45, -2.75, 0.3, 0.9, 0.3, 0, true);
    const bulbMat = ownMat(glow(lightCol.clone().multiplyScalar(1.6)));
    for (const z of [-2.2, -5.0]) { put(CYL, M.black, G, 0, GH - 0.35, z, 0.01, 0.7, 0.01); put(SPH, bulbMat, G, 0, GH - 0.75, z, 0.09, 0.11, 0.09); tubes.push(G.children[G.children.length - 1]); }
    const post = put(BOX, ownMat(std({ map: tex('poster_v', 256, 384, (g, w, h) => { g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, w, h); g.fillStyle = '#b8231c'; g.fillRect(0, 0, w, 120); g.fillStyle = '#e9dcc0'; g.font = 'italic 800 64px "Barlow Condensed", Impact'; g.fillText('RIVOLI', 26, 86);
      g.fillStyle = '#222'; g.font = '600 22px Barlow'; g.fillText('HUILE DE COURSE', 26, 160); g.fillText('DEPUIS 1962', 26, 190); g.strokeStyle = '#222'; g.lineWidth = 10; g.beginPath(); g.arc(128, 290, 60, 0, TAU); g.stroke(); noise(g, w, h, 4000, 0.12, 1.5); }), roughness: 0.8 })), G, W2 - 0.03, 1.9, -5.4, 0.02, 1.2, 0.8);
    post.castShadow = false; tyreStack(G, L + 0.05, -1.5, 3, false);
  } else if (B === 'studio') {
    // boîtes à lumière sur pieds
    const soft = ownMat(glow(lightCol.clone().multiplyScalar(1.3)));
    for (const s of [-1, 1]) { const x = s * (W2 - 0.6), z = -1.6; put(CYL, M.black, G, x, 0.9, z, 0.025, 1.8, 0.025); const p = put(BOX, soft, G, x, 1.9, z, 0.9, 0.9, 0.05); p.rotation.y = s * 0.6; tubes.push(p); put(BOX, M.black, G, x - s * 0.02, 1.9, z - 0.04, 0.95, 0.95, 0.03, s * 0.6); }
    const cove = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, GW - 0.5, 16, 1, true, 0, Math.PI / 2).rotateZ(Math.PI / 2), wallMat); cove.position.set(0, 0.8, -GD + 0.8); cove.rotation.x = Math.PI; G.add(cove);
  } else if (B === 'tokyo') {
    // lanternes rouges, distributeur lumineux, étagère basse
    const lan = ownMat(glow(new THREE.Color('#ff5a2a').multiplyScalar(1.2)));
    for (const [x, z] of [[-1.4, -1.6], [0, -1.6], [1.4, -1.6]]) { put(CYL, M.black, G, x, GH - 0.18, z, 0.01, 0.36, 0.01); put(SPH, lan, G, x, GH - 0.62, z, 0.2, 0.28, 0.2); put(CYL, M.black, G, x, GH - 0.36, z, 0.12, 0.04, 0.12); tubes.push(G.children[G.children.length - 2]); }
    const vend = put(BOX, ownMat(new THREE.MeshBasicMaterial({ map: tex('vend', 128, 256, (g, w, h) => { g.fillStyle = '#e8e8ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e6fd6'; g.fillRect(6, 6, w - 12, 150); const cs = ['#ff3b30', '#ffc21a', '#3cff7a', '#ffffff', '#ff8a1a', '#1ec8ff'];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { g.fillStyle = cs[(r * 5 + c) % 6]; g.fillRect(12 + c * 22, 14 + r * 36, 14, 26); } g.fillStyle = '#222'; g.fillRect(14, 180, 70, 30); g.fillStyle = '#ff3d7a'; g.fillRect(96, 180, 18, 50); }), toneMapped: false })), G, R - 0.05, 0.95, -GD + 0.55, 0.7, 1.9, 0.7, 0, true);
    tubes.push(vend);
    put(BOX, M.wood, G, L + 0.05, 0.3, -4.2, 0.5, 0.6, 2.2, 0, true);
    for (let k = 0; k < 3; k++) put(BOX, ownMat(std({ color: ['#c9b48a', '#3a3c42', '#b8231c'][k], roughness: 0.6 })), G, L + 0.05, 0.7, -4.9 + k * 0.6, 0.3, 0.2 + k * 0.05, 0.35);
  } else if (B === 'carbone') {
    for (const y of [0.12, GH - 0.1]) put(BOX, M.gold, G, 0, y, -GD + 0.05, GW - 0.5, 0.05, 0.04);
    for (const s of [-1, 1]) put(BOX, M.gold, G, s * (W2 - 0.03), 0.12, -GD / 2, 0.04, 0.05, GD);
    put(BOX, M.black, G, 0, 1.9, -GD + 0.08, 2.4, 1.2, 0.06); const scr = put(BOX, ownMat(glow(new THREE.Color(st.neon).multiplyScalar(0.35))), G, 0, 1.9, -GD + 0.12, 2.3, 1.1, 0.02); tubes.push(scr);
    put(BOX, M.black, G, R - 0.1, 1.2, -5.2, 0.4, 0.05, 1.4); put(SPH, ownMat(std({ color: st.neon, roughness: 0.15, metalness: 0.3 })), G, R - 0.1, 1.4, -5.4, 0.16, 0.15, 0.17, 0, true);
  }
  // logo de garage au sol (numéro)
  const num = String(idx + 1).padStart(2, '0');
  const numMat = ownMat(new THREE.MeshStandardMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.font = 'italic 800 110px "Barlow Condensed", Impact'; g.fillStyle = 'rgba(235,235,230,.85)'; g.textAlign = 'center'; g.fillText(num, 128, 108); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; })(), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7).rotateX(-Math.PI / 2), numMat); nm.position.set(0, 0.008, 1.6); G.add(nm);
  // lignes de place devant le box
  for (const s of [-1, 1]) put(BOX, M.line, G, s * (GW / 2 - 0.05), 0.005, 2.6, 0.1, 0.01, 5);

  // façade : piliers, bandeau, enseigne, rideau
  for (const s of [-1, 1]) put(BOX, M.pillar, G, s * GW / 2, (GH + HEAD) / 2, 0.05, 0.5, GH + HEAD, 0.6, 0, true);
  const sub = 'BOX ' + num + (spec.cat ? ' · ' + (({ drift: 'DRIFT', touge: 'TOUGE', rally: 'RALLYE', street: 'COURSE', fusee: 'FUSÉE' })[spec.cat] || '') : '');
  const pt = plateTex(st.sign || spec.name, sub, st, locked ? (price ? 'À DÉBLOQUER · ' + price : 'VERROUILLÉ') : '');
  const signMat = ownMat(new THREE.MeshBasicMaterial({ map: pt, toneMapped: false })); signMat.mapOwn = pt;
  put(BOX, M.pillar, G, 0, GH + HEAD / 2, 0.0, GW - 0.5, HEAD, 0.5);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(GW - 0.8, (GW - 0.8) * 160 / 1024), signMat); sign.position.set(0, GH + HEAD / 2, 0.26); G.add(sign);
  // applique murale au-dessus de l'enseigne
  put(BOX, M.dark, G, 0, GH + HEAD + 0.25, 0.4, 0.7, 0.12, 0.4); const lamp = put(BOX, M.lampLens, G, 0, GH + HEAD + 0.18, 0.4, 0.6, 0.02, 0.32);
  // rideau métallique
  const dcol = new THREE.Color(st.door);
  const shutTex = tex('shutter', 64, 256, (g, w, h) => { g.fillStyle = '#b8bcc2'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, 2); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, y + 3, w, 2); } noise(g, w, h, 900, 0.1, 1); }).clone();
  shutTex.needsUpdate = true; shutTex.repeat.set(4, 6);
  const doorMat = ownMat(std({ map: shutTex, color: dcol, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide })); doorMat.mapOwn = shutTex;
  const door = new THREE.Mesh(new THREE.PlaneGeometry(GW - 0.5, GH), doorMat); door.position.set(0, GH / 2, -0.12); door.castShadow = true; G.add(door);
  const bar = put(BOX, M.dark, G, 0, 0.05, -0.1, GW - 0.5, 0.1, 0.08); const handle = put(BOX, M.rim, G, 0, 0.25, -0.04, 0.4, 0.05, 0.05);
  put(CYL, M.dark, G, 0, GH - 0.2, -0.35, 0.28, GW - 0.5, 0.28).rotation.z = Math.PI / 2;
  const car = new THREE.Group(); car.position.set(0, 0.06, CARZ); car.rotation.y = 0.55; G.add(car);
  // zone cliquable
  const hit = new THREE.Mesh(new THREE.BoxGeometry(GW, GH + HEAD, 2), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, (GH + HEAD) / 2, -0.5); hit.userData.gid = spec.id; G.add(hit);
  return { G, door, bar, handle, car, hit, strips, tubes, neonMat, tubeMat, lightCol, neonCol: new THREE.Color(st.neon), lamp, own, signMat, doorMat, open: 0, lit: 0, yaw: 0.55, spin: 0 };
}

// ---------------- la scène ----------------
let S = null;
function scene(renderer, q) {
  if (S && S.q === q) return S;
  mats();
  const s = new THREE.Scene(); s.background = new THREE.Color('#0a0e1a'); s.fog = new THREE.Fog('#0a0e1a', 26, 75);
  try { s.environment = window.CarModels.makeEnv(renderer, '#2a3550', '#141516', '#ffd9a8', true); } catch (e) {}
  s.add(new THREE.HemisphereLight('#8ea2d8', '#1a1612', 0.38));
  const moon = new THREE.DirectionalLight('#9fb6ff', 0.32); moon.position.set(-8, 14, 12); s.add(moon);
  // sol : asphalte mouillé, flaques
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 60).rotateX(-Math.PI / 2), M.ground); ground.position.set(0, 0, 30); ground.receiveShadow = true; s.add(ground);
  // trottoir et caniveau le long de la façade
  put(BOX, std({ color: '#55575c', roughness: 0.9 }), s, 0, 0.0, 0.6, 260, 0.02, 0.9);
  // immeubles au loin (fond) et ligne du toit
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(320, 60), new THREE.MeshBasicMaterial({ fog: false, map: tex('skyline', 1024, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#05070f'); l.addColorStop(0.7, '#1b2342'); l.addColorStop(1, '#3a3250'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    const rnd = rng(77); for (let x = 0; x < w;) { const bw = 20 + rnd() * 50, bh = 30 + rnd() * 120; g.fillStyle = '#0b0d16'; g.fillRect(x, h - bh, bw, bh); for (let k = 0; k < bw * bh / 90; k++) if (rnd() < 0.35) { g.fillStyle = rnd() < 0.7 ? 'rgba(255,214,150,.75)' : 'rgba(170,210,255,.7)'; g.fillRect(x + 3 + rnd() * (bw - 6), h - bh + 4 + rnd() * (bh - 8), 2, 3); } x += bw + rnd() * 6; } }), toneMapped: false }));
  sky.material.map.repeat.set(1, 1); sky.material.map.wrapS = THREE.ClampToEdgeWrapping; sky.position.set(0, 30, -60); s.add(sky);
  const row = new THREE.Group(); s.add(row);
  const deco = new THREE.Group(); s.add(deco);
  // éclairages « pool » : 3 points (box choisi et voisins) + 1 spot avec ombres sur le box choisi
  const pts = []; for (let k = 0; k < 3; k++) { const p = new THREE.PointLight('#ffffff', 0, 9, 2); s.add(p); pts.push(p); }
  const spot = new THREE.SpotLight('#ffffff', 0, 14, 0.95, 0.5, 1.2); spot.position.set(0, GH - 0.1, -0.8); s.add(spot, spot.target);
  if (q > 0) { spot.castShadow = true; spot.shadow.mapSize.set(q > 1 ? 2048 : 1024, q > 1 ? 2048 : 1024); spot.shadow.camera.near = 0.5; spot.shadow.camera.far = 9; spot.shadow.bias = -0.0005; spot.shadow.normalBias = 0.02; }
  const front = new THREE.SpotLight('#ffe2bb', 0, 16, 0.75, 0.6, 1.2); front.position.set(0, GH + HEAD + 0.2, 0.6); s.add(front, front.target);
  // reflets de lumière au sol devant chaque box (sprites additifs)
  const poolTex = tex('pool', 128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  poolTex.encoding = THREE.LinearEncoding;
  S = { s, q, row, deco, pts, spot, front, poolTex, garages: new Map(), facade: null, facadeKey: '' };
  return S;
}
// façade continue (au-dessus des box, box fermés aux extrémités)
function buildFacade(n) {
  const key = 'n' + n; if (S.facadeKey === key) return; S.facadeKey = key;
  while (S.deco.children.length) { const c = S.deco.children[0]; S.deco.remove(c); disposeTree(c); }
  const x0 = -GW / 2 - GW * 3, x1 = (n - 1) * GW + GW / 2 + GW * 3, W = x1 - x0, cx = (x0 + x1) / 2;
  const up = new THREE.Mesh(new THREE.PlaneGeometry(W, TOPH - GH - HEAD), std({ map: (() => { const t = M.facade.map.clone(); t.needsUpdate = true; t.repeat.set(W / 6, (TOPH - GH - HEAD) / 6); return t; })(), roughness: 0.85 })); up.material.own = true;
  up.position.set(cx, GH + HEAD + (TOPH - GH - HEAD) / 2, 0.3); up.receiveShadow = true; S.deco.add(up);
  put(BOX, M.pillar, S.deco, cx, TOPH + 0.15, 0.3, W + 0.4, 0.3, 0.8);
  // fenêtres de l'étage, certaines allumées
  const rnd = rng(n * 31 + 7);
  const winTex = on => tex('win' + on, 128, 128, (g, w, h) => { g.fillStyle = on ? '#e9a95a' : '#10131a'; g.fillRect(0, 0, w, h);
    if (on) { const r = g.createRadialGradient(64, 70, 4, 64, 70, 80); r.addColorStop(0, 'rgba(255,240,200,.9)'); r.addColorStop(1, 'rgba(120,60,20,.6)'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,30,10,.55)'; for (let y = 8; y < 60; y += 6) g.fillRect(0, y, w, 3); }
    else { const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, 'rgba(120,150,200,.18)'); l.addColorStop(0.5, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(120,150,200,.1)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }
    g.fillStyle = '#23252b'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h); g.fillRect(w / 2 - 3, 0, 6, h); });
  const winOn = new THREE.MeshBasicMaterial({ map: winTex(1), color: new THREE.Color(0.55, 0.55, 0.55) }), winOff = std({ map: winTex(0), roughness: 0.15, metalness: 0.5 }); winOn.own = winOff.own = true;
  for (let x = x0 + 2; x < x1 - 1.5; x += 3.1) { put(BOX, rnd() < 0.3 ? winOn : winOff, S.deco, x, GH + HEAD + 2.0, 0.33, 1.2, 1.1, 0.04); put(BOX, M.pillar, S.deco, x, GH + HEAD + 1.4, 0.45, 1.4, 0.08, 0.25); }
  // box fermés aux deux bouts
  const dummy = std({ map: (() => { const t = tex('shutter', 64, 256, () => {}).clone(); t.needsUpdate = true; t.repeat.set(4, 6); return t; })(), color: '#6d7178', roughness: 0.5, metalness: 0.5 }); dummy.own = true;
  for (let i = -3; i < n + 3; i++) { if (i >= 0 && i < n) continue; const x = i * GW;
    put(BOX, M.pillar, S.deco, x - GW / 2, (GH + HEAD) / 2, 0.05, 0.5, GH + HEAD, 0.6, 0, true); put(BOX, M.pillar, S.deco, x + GW / 2, (GH + HEAD) / 2, 0.05, 0.5, GH + HEAD, 0.6, 0, true);
    put(BOX, M.pillar, S.deco, x, GH + HEAD / 2, 0, GW - 0.5, HEAD, 0.5);
    const d = new THREE.Mesh(new THREE.PlaneGeometry(GW - 0.5, GH), dummy); d.position.set(x, GH / 2, -0.12); d.receiveShadow = true; S.deco.add(d);
    put(BOX, M.dark, S.deco, x, GH + HEAD + 0.25, 0.4, 0.7, 0.12, 0.4); put(BOX, M.lampLens, S.deco, x, GH + HEAD + 0.18, 0.4, 0.6, 0.02, 0.32); }
  // flaques et taches de lumière au sol
  for (let i = -3; i < n + 3; i++) { const x = i * GW;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: S.poolTex, color: new THREE.Color('#ffd9a8').multiplyScalar(0.22), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); p.material.own = true; p.position.set(x, 0.012, 1.3); S.deco.add(p);
    if (rnd() < 0.55) { const pd = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), M.puddle); pd.scale.set(0.8 + rnd() * 1.4, 1, 0.4 + rnd() * 0.6); pd.position.set(x + (rnd() - 0.5) * 3, 0.01, 4 + rnd() * 4); S.deco.add(pd); } }
  // plots et poteau d'éclairage côté rue
  for (let i = -3; i < n + 3; i += 2) { const x = i * GW + GW / 2; put(CYL, M.dark, S.deco, x, 3, 13, 0.08, 6, 0.08); put(BOX, M.dark, S.deco, x, 6, 12.4, 0.25, 0.12, 1.3); put(BOX, M.lampLens, S.deco, x, 5.93, 12.1, 0.2, 0.02, 0.6); }
}

// ---------------- état ----------------
const D = { list: [], sel: null, color: null, q: 1, mk: null, pick: null, dirty: new Set(), pending: [] };
let view = '', introT = 99, camX = 0, camP = new THREE.Vector3(), camL = new THREE.Vector3(), tp = new THREE.Vector3(), tl = new THREE.Vector3(), t = 0;
let ren = null, hoverId = null, dragX = null, dragMoved = 0, mx = 0, my = 0, smx = 0, smy = 0, enabled = true;
try { enabled = localStorage.getItem('ap_garages_off') !== '1'; } catch (e) {}

function indexOf(id) { return D.list.findIndex(c => c.id === id); }
function lockInfo(spec) { if (!window.ECO || !ECO.owns) return [false, 0]; const own = ECO.owns('car_' + spec.id); let p = 0; try { p = ECO.carPrice ? ECO.carPrice(spec) : 0; } catch (e) {} return [!own, p]; }
function garageFor(spec, i) {
  const st = styleOf(spec), [lk, pr] = lockInfo(spec), key = JSON.stringify([st.theme, st.floor, st.neon, st.light, st.door, st.sign, i, lk, pr, S.q]);
  let g = S.garages.get(spec.id);
  if (g && g.key === key) return g;
  const old = g; g = buildGarage(spec, i, st, S.q, lk, pr); g.key = key; g.spec = spec;
  if (old) { g.open = old.open; g.lit = old.lit; g.yaw = old.yaw; g.carMesh = old.carMesh; g.carKey = old.carKey; if (old.carMesh) { old.car.remove(old.carMesh); g.car.add(old.carMesh); } S.row.remove(old.G); disposeGarage(old, true); }
  g.G.position.x = i * GW; S.row.add(g.G); S.garages.set(spec.id, g); return g;
}
function disposeGarage(g, keepCar) { for (const m of g.own) { if (m.map && m.mapOwn) m.mapOwn.dispose(); m.dispose(); } g.G.traverse(o => { if (o.geometry && o.geometry !== BOX && o.geometry !== CYL && o.geometry !== SPH && o.geometry !== TYRE && !(keepCar && isIn(o, g.carMesh))) o.geometry.dispose(); }); }
function isIn(o, root) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }
function layout() {
  if (!S) return;
  const ids = new Set(D.list.map(c => c.id));
  for (const [id, g] of S.garages) if (!ids.has(id)) { S.row.remove(g.G); if (g.carMesh) g.carMesh.traverse(o => { if (o.geometry) o.geometry.dispose(); }); disposeGarage(g); S.garages.delete(id); }
  D.list.forEach((c, i) => garageFor(c, i));
  buildFacade(D.list.length);
}
function buildCar(g, spec, col) {
  if (!D.mk) return;
  let root; try { root = D.mk(spec, col); } catch (e) { console.warn(e); return; }
  if (root.userData && root.userData.blob) root.userData.blob.visible = false;
  let m; try { m = mergeStatic(root); } catch (e) { m = root; }
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  if (g.carMesh) { g.car.remove(g.carMesh); g.carMesh.traverse(o => { if (o.geometry && m !== root) o.geometry.dispose(); }); }
  g.carMesh = m; g.car.add(m); g.carKey = spec.id + '|' + col; g.drop = 0;
}

// ---------------- API ----------------
function sync(o) {
  D.list = (o.list && o.list.length ? o.list : [o.sel]).slice(); D.sel = o.sel; D.color = o.color; D.mk = o.mk; D.pick = o.pick;
  const q = o.q == null ? 1 : o.q; D.q = q;
  if (S && S.q !== q) { for (const g of S.garages.values()) disposeGarage(g); S = null; }
  D.dirty.add(o.sel.id); // la voiture choisie a peut-être changé de look (couleur, import, esthétique)
  if (S) layout();
  if (panelOpen) renderPanel();
}
function frame(curView, dt, camera, renderer) {
  ren = renderer;
  if (curView !== 'sCar' || !enabled || !D.sel || !D.mk) { if (view === 'sCar') leave(); view = curView; return false; }
  if (view !== 'sCar') { if (!S || S.q !== D.q) scene(renderer, D.q); layout(); enter(); }
  view = curView; t += dt; introT += dt;
  const si = Math.max(0, indexOf(D.sel.id)), selG = S.garages.get(D.sel.id);
  // construction des voitures : la choisie d'abord, puis une par image
  let budget = 1;
  const want = (g, c) => { const col = c === D.sel ? D.color : (g.carKey && g.carKey.startsWith(c.id + '|') ? g.carKey.split('|')[1] : c.color); return { col, need: !g.carMesh || D.dirty.has(c.id) || (c === D.sel && g.carKey !== c.id + '|' + col) }; };
  const order = D.list.map((c, i) => [c, Math.abs(i - si)]).sort((a, b) => a[1] - b[1]);
  for (const [c] of order) { if (budget <= 0) break; const g = S.garages.get(c.id); if (!g) continue; const w = want(g, c); if (w.need) { buildCar(g, c, w.col); D.dirty.delete(c.id); budget--; } }
  // portes, lumières, voitures
  for (const [id, g] of S.garages) {
    const i = indexOf(id), isSel = id === D.sel.id, d = Math.abs(i - si);
    const tgt = isSel ? (introT < 1.0 ? 0 : 1) : (introT < 2.1 + d * 0.15 ? 0 : 0.42);
    g.open = damp(g.open, tgt, isSel ? 2.6 : 2.2, dt);
    const o = clamp(g.open, 0, 1), vis = 1 - o * 0.93;
    g.door.scale.y = vis; g.door.position.y = GH - GH * vis / 2; g.doorMat.map.repeat.y = 6 * vis;
    g.bar.position.y = GH - GH * vis + 0.05; g.handle.position.y = g.bar.position.y + 0.2;
    const litT = isSel ? (introT < 1.35 ? 0 : 1) : (introT < 2.1 + d * 0.15 ? 0 : 0.6);
    g.lit = damp(g.lit, litT, 4, dt);
    const fl = g.lit < 0.98 && g.lit > 0.05 ? (Math.sin(t * 61 + i * 7) > 0.3 ? 1 : 0.15) : 1, L = g.lit * fl;
    g.tubeMat.color.copy(g.lightCol).multiplyScalar(0.15 + 1.1 * L); g.neonMat.color.copy(g.neonCol).multiplyScalar(0.12 + 1.3 * L * (0.9 + 0.1 * Math.sin(t * 2.3 + i)));
    if (g.lamp) g.lamp.visible = introT > 0.35 + d * 0.09 || (introT > 0.2 && Math.random() < 0.1);
    // voiture : petite descente à l'apparition, rotation au glisser pour la choisie
    g.drop = Math.min(1, (g.drop == null ? 1 : g.drop) + dt * 2.2); g.car.position.y = 0.06 + (1 - ease(g.drop)) * 0.35;
    if (isSel) { if (dragX == null) g.spin = damp(g.spin, 0, 0.8, dt); g.car.rotation.y = 0.55 + g.spin; } else { g.spin = damp(g.spin, 0, 3, dt); g.car.rotation.y = 0.55 + g.spin; }
  }
  // lumières dynamiques sur le box choisi et ses voisins
  const near = [si, si - 1, si + 1];
  S.pts.forEach((p, k) => { const c = D.list[near[k]]; const g = c && S.garages.get(c.id); if (!g) { p.intensity = 0; return; } p.position.set(near[k] * GW, GH - 0.5, -GD / 2 - 0.5); p.color.copy(g.lightCol); p.intensity = (k ? 0.55 : 0.9) * g.lit * (S.q > 0 ? 1 : 1.2); p.distance = 9; });
  if (selG) { S.spot.position.set(si * GW + 0.3, GH - 0.12, -0.9); S.spot.target.position.set(si * GW, 0, CARZ - 0.3); S.spot.color.copy(selG.lightCol); S.spot.intensity = 2.4 * selG.lit;
    S.front.position.set(si * GW, GH + HEAD + 0.2, 0.6); S.front.target.position.set(si * GW, 0, 2.5); S.front.intensity = introT > 0.35 ? 1.4 : 0; }
  // caméra
  const narrow = innerWidth < 760, panel = narrow ? 0 : Math.min(600, innerWidth) / innerWidth;
  const aspect = innerWidth / innerHeight, fov = narrow ? 60 : 36, dist = narrow ? 13 : 14;
  const halfW = dist * Math.tan(fov * Math.PI / 360) * aspect, shift = narrow ? 0 : panel * halfW; // décale la voiture hors du panneau
  const gx = si * GW;
  camX = introT < 0.02 ? gx : damp(camX, gx, 3.2, dt);
  smx = damp(smx, mx, 3, dt); smy = damp(smy, my, 3, dt);
  tl.set(camX - shift * 0.95, narrow ? -1.2 : 1.55, CARZ + 0.6);
  tp.set(camX - shift * 0.95 + smx * 0.6 + Math.sin(t * 0.17) * 0.25, (narrow ? 4.8 : 2.6) - smy * 0.3 + Math.sin(t * 0.21) * 0.05, CARZ + 0.6 + dist);
  // intro : plan grue depuis le bout de la rangée, puis glissé jusqu'au box
  const ki = Math.min(1, introT / 2.6);
  if (ki < 1) { const sx = gx - 16, sp = new THREE.Vector3(sx, 8, 19), sl = new THREE.Vector3(gx - 3, 1.5, -2); const k2 = ki * ki * (3 - 2 * ki); tp.lerpVectors(sp, tp, k2); tl.lerpVectors(sl, tl, k2); camP.copy(tp); camL.copy(tl); }
  else { camP.x = damp(camP.x, tp.x, 3.4, dt); camP.y = damp(camP.y, tp.y, 3, dt); camP.z = damp(camP.z, tp.z, 3, dt); camL.x = damp(camL.x, tl.x, 3.8, dt); camL.y = damp(camL.y, tl.y, 3, dt); camL.z = damp(camL.z, tl.z, 3, dt); }
  camera.fov = fov; camera.near = 0.1; camera.far = 150; camera.updateProjectionMatrix();
  camera.position.copy(camP); camera.lookAt(camL);
  renderer.render(S.s, camera);
  return true;
}
function enter() { introT = 0; for (const g of S.garages.values()) { g.open = 0; g.lit = 0; } camX = D.sel ? Math.max(0, indexOf(D.sel.id)) * GW : 0; const b = $('bGarStyle'); if (b) b.style.display = ''; }
function leave() { closePanel(); }

// ---------------- souris : survol, clic sur un box, glisser pour tourner ----------------
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
function pickAt(e, camera) {
  if (!S || !camera) return null; const r = ren.domElement.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(v2, camera); const hits = ray.intersectObjects([...S.garages.values()].map(g => g.hit)); return hits.length ? hits[0].object.userData.gid : null;
}
function bindPointer() {
  const cv = document.querySelector('canvas'); if (!cv || cv.__gar) return; cv.__gar = true;
  const cam = () => window.__game && __game.camera;
  cv.addEventListener('pointerdown', e => { if (view !== 'sCar') return; dragX = e.clientX; dragMoved = 0; });
  addEventListener('pointermove', e => { if (view !== 'sCar') return; if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }
    if (dragX != null) { const dx = e.clientX - dragX; dragX = e.clientX; dragMoved += Math.abs(dx); const g = S && D.sel && S.garages.get(D.sel.id); if (g) g.spin += dx * 0.008; }
    else if (e.target === cv) { const id = pickAt(e, cam()); hoverId = id; cv.style.cursor = id && id !== (D.sel && D.sel.id) ? 'pointer' : ''; } });
  const up = e => { if (view !== 'sCar' || dragX == null) return; dragX = null; if (dragMoved < 6 && e.target === cv) { const id = pickAt(e, cam()); if (id && D.sel && id !== D.sel.id && D.pick) D.pick(id); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', () => { dragX = null; });
  addEventListener('keydown', e => { if (view !== 'sCar' || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return; if (window.ATELIER_ON) return;
    if (e.code === 'ArrowLeft') { const b = $('prevCar'); if (b) b.click(); } else if (e.code === 'ArrowRight') { const b = $('nextCar'); if (b) b.click(); } });
}

// ---------------- 'carmodel' / 'carlook' : un modèle arrive ou l'esthétique change ----------------
addEventListener('carmodel', e => { if (S && S.garages.has(e.detail) && D.sel && e.detail !== D.sel.id) D.dirty.add(e.detail); });
addEventListener('carlook', e => { const id = e.detail && e.detail.id || e.detail; if (id) D.dirty.add(id); });

// ---------------- panneau de personnalisation ----------------
let panelOpen = false, scope = 'car';
function css() {
  if ($('garCss')) return; const s = document.createElement('style'); s.id = 'garCss';
  s.textContent = `#bGarStyle{display:inline-flex;align-items:center;gap:8px}
#garPanel{position:fixed;right:clamp(10px,2vw,28px);top:clamp(80px,17vh,150px);width:min(380px,calc(100vw - 20px));max-height:calc(100vh - 190px);overflow-y:auto;z-index:40;background:rgba(10,11,15,.93);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:16px 18px;box-shadow:0 20px 60px rgba(0,0,0,.6);display:none;font-family:Barlow,sans-serif;color:#fff;backdrop-filter:blur(8px)}
#garPanel.on{display:block;animation:garIn .35s cubic-bezier(.2,.8,.2,1)}@keyframes garIn{from{opacity:0;transform:translateY(12px)}}
#garPanel h4{margin:14px 0 8px;font:600 12px Barlow,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.55)}
#garPanel .gh{display:flex;align-items:center;gap:10px}#garPanel .gh b{font:italic 800 26px "Barlow Condensed",Impact,sans-serif;letter-spacing:.02em;flex:1}
#garPanel .gx{background:none;border:0;color:#fff;font-size:22px;cursor:pointer;opacity:.7}
#garPanel .scope{display:flex;gap:6px;margin-top:8px}#garPanel .scope button{flex:1;padding:7px 4px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#fff;font:600 13px Barlow,sans-serif;cursor:pointer}
#garPanel .scope button.sel{background:var(--acc,#ff3b30);border-color:transparent}
#garPanel .themes{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
#garPanel .th{position:relative;text-align:left;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);color:#fff;cursor:pointer;font:600 13px Barlow,sans-serif}
#garPanel .th i{display:block;height:34px;border-radius:6px;margin-bottom:6px}#garPanel .th.sel{outline:2px solid var(--acc,#ff3b30);outline-offset:1px}
#garPanel .th.lock{opacity:.55;cursor:not-allowed}#garPanel .th em{position:absolute;top:6px;right:6px;font:700 10px Barlow;font-style:normal;background:#e0b21c;color:#111;border-radius:5px;padding:2px 6px}
#garPanel .sw{display:flex;flex-wrap:wrap;gap:7px}#garPanel .sw button{width:28px;height:28px;border-radius:50%;border:2px solid rgba(255,255,255,.2);cursor:pointer}#garPanel .sw button.sel{border-color:#fff;box-shadow:0 0 0 2px var(--acc,#ff3b30)}
#garPanel .pills{display:flex;flex-wrap:wrap;gap:6px}#garPanel .pills button{padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#fff;font:600 13px Barlow;cursor:pointer}#garPanel .pills button.sel{background:#fff;color:#111}
#garPanel input{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#fff;font:600 15px Barlow}
#garPanel .foot{display:flex;gap:8px;margin-top:16px}#garPanel .foot button{flex:1;padding:9px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#fff;font:600 13px Barlow;cursor:pointer}
#garPanel .note{font-size:12px;opacity:.55;margin-top:10px;line-height:1.35}`;
  document.head.appendChild(s);
}
function ensureUI() {
  css();
  if (!$('bGarStyle')) { const sw = $('swatches'); if (sw) { const row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<button id="bGarStyle" title="Personnaliser le style de ce garage">🏠 Style du garage</button><button id="bGarOff" title="Revenir au showroom à plateau tournant">Vue showroom</button>'; sw.after(row);
    $('bGarStyle').onclick = () => panelOpen ? closePanel() : openPanel(); $('bGarOff').onclick = () => setEnabled(!enabled); } }
  if (!$('garPanel')) { const p = document.createElement('div'); p.id = 'garPanel'; document.body.appendChild(p); }
  const b = $('bGarOff'); if (b) b.textContent = enabled ? 'Vue showroom' : 'Vue garages'; const s = $('bGarStyle'); if (s) s.disabled = !enabled;
}
function setEnabled(v) { enabled = v; try { localStorage.setItem('ap_garages_off', v ? '0' : '1'); } catch (e) {} if (!v) { closePanel(); view = ''; } ensureUI(); }
function openPanel() { if (!D.sel) return; panelOpen = true; renderPanel(); $('garPanel').classList.add('on'); }
function closePanel() { panelOpen = false; const p = $('garPanel'); if (p) p.classList.remove('on'); }
function curStyle() { const o = Object.assign({}, SAVE.all || {}, scope === 'car' ? SAVE.car[D.sel.id] || {} : {}); return o; }
function setStyle(k, v) {
  if (scope === 'all') { SAVE.all = Object.assign({}, SAVE.all || {}, { [k]: v }); if (k !== 'sign') for (const id in SAVE.car) { delete SAVE.car[id][k]; if (!Object.keys(SAVE.car[id]).length) delete SAVE.car[id]; } }
  else { SAVE.car[D.sel.id] = Object.assign({}, SAVE.car[D.sel.id] || {}, { [k]: v }); }
  if (k === 'theme') { // un nouveau thème reprend ses couleurs par défaut
    const tgt = scope === 'all' ? SAVE.all : SAVE.car[D.sel.id]; delete tgt.floor; delete tgt.neon; delete tgt.light; delete tgt.door;
    if (scope === 'all') for (const id in SAVE.car) { const c = SAVE.car[id]; delete c.floor; delete c.neon; delete c.light; delete c.door; delete c.theme; if (!Object.keys(c).length) delete SAVE.car[id]; } }
  persist(); if (S) { layout(); const g = S.garages.get(D.sel.id); if (g) g.lit = Math.min(g.lit, 0.3); } renderPanel();
}
function renderPanel() {
  const p = $('garPanel'); if (!p || !D.sel) return;
  const st = styleOf(D.sel), cur = curStyle();
  const sel = (a, b) => a === b ? 'sel' : '';
  p.innerHTML = `<div class="gh"><b>Style du garage</b><button class="gx" data-x aria-label="Fermer">✕</button></div>
  <div class="scope"><button data-scope="car" class="${sel(scope, 'car')}">Ce garage · ${D.sel.name}</button><button data-scope="all" class="${sel(scope, 'all')}">Tous les garages</button></div>
  <h4>Thème</h4><div class="themes">${THEMES.map(th => { const ok = owned(th); return `<button class="th ${sel(st.theme, th.id)} ${ok ? '' : 'lock'}" data-th="${th.id}" ${ok ? '' : 'title="À gagner dans le ' + (th.tag || 'jeu') + '"'}><i style="background:linear-gradient(120deg,${th.sw[0]} 0 45%,${th.sw[1]} 45% 80%,${th.sw[2]} 80%)"></i>${th.name}${ok ? '' : `<em>🔒 ${th.tag || 'Verrouillé'}</em>`}</button>`; }).join('')}</div>
  <h4>Néons</h4><div class="sw">${NEONS.map(c => `<button style="background:${c}" data-neon="${c}" class="${sel(st.neon, c)}" aria-label="Néon ${c}"></button>`).join('')}</div>
  <h4>Sol</h4><div class="pills">${Object.entries(FLOOR).filter(([k]) => k !== 'or' || st.theme === 's1').map(([k, f]) => `<button data-floor="${k}" class="${sel(st.floor, k)}">${f.n}</button>`).join('')}</div>
  <h4>Éclairage</h4><div class="pills">${Object.entries(LIGHTS).map(([k, l]) => `<button data-light="${k}" class="${sel(st.light, k)}">${l[0]}</button>`).join('')}</div>
  <h4>Rideau</h4><div class="sw">${DOORS.map(c => `<button style="background:${c}" data-door="${c}" class="${sel(st.door, c)}" aria-label="Rideau ${c}"></button>`).join('')}</div>
  <h4>Enseigne</h4><input id="garSign" maxlength="16" placeholder="${D.sel.name}" value="${(cur.sign || '').replace(/"/g, '&quot;')}">
  <div class="foot"><button data-reset>Réinitialiser</button><button data-x>Terminé</button></div>
  <p class="note">Les réglages « Ce garage » passent avant ceux de « Tous les garages ». Clique sur un autre box pour changer de voiture.</p>`;
  p.querySelectorAll('[data-x]').forEach(b => b.onclick = closePanel);
  p.querySelectorAll('[data-scope]').forEach(b => b.onclick = () => { scope = b.dataset.scope; renderPanel(); });
  p.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { const th = themeOf(b.dataset.th); if (!owned(th)) return; setStyle('theme', th.id); });
  p.querySelectorAll('[data-neon]').forEach(b => b.onclick = () => setStyle('neon', b.dataset.neon));
  p.querySelectorAll('[data-floor]').forEach(b => b.onclick = () => setStyle('floor', b.dataset.floor));
  p.querySelectorAll('[data-light]').forEach(b => b.onclick = () => setStyle('light', b.dataset.light));
  p.querySelectorAll('[data-door]').forEach(b => b.onclick = () => setStyle('door', b.dataset.door));
  const inp = $('garSign'); let tmo = 0; inp.oninput = () => { clearTimeout(tmo); tmo = setTimeout(() => { const pos = inp.selectionStart; setStyle('sign', inp.value.trim()); const i2 = $('garSign'); if (i2) { i2.focus(); try { i2.setSelectionRange(pos, pos); } catch (e) {} } }, 350); };
  p.querySelector('[data-reset]').onclick = () => { if (scope === 'all') SAVE = { all: null, car: {} }; else delete SAVE.car[D.sel.id]; persist(); if (S) layout(); renderPanel(); };
}

function addTheme(th) { if (!th || !th.id || THEMES.some(x => x.id === th.id)) return; const b = themeOf(th.base || 'neon'); THEMES.push(Object.assign({}, b, { sw: [b.sw[0], th.neon || b.sw[1], th.neon || b.sw[2]] }, th, { base: (th.base && WALL[th.base]) ? th.base : b.base })); if (panelOpen) renderPanel(); }

// l'ancien lobby ne reconstruit pas sa voiture sur 'carlook' pendant qu'on est dans les garages (fil customisation)
try { Object.defineProperty(window, 'GARAGES_ON', { configurable: true, get: () => enabled && view === 'sCar' }); } catch (e) {}
window.Garages = { sync, frame, addTheme, THEMES, styleOf, open: openPanel, get on() { return enabled; }, set on(v) { setEnabled(!!v); } };
const boot = () => { ensureUI(); bindPointer(); };
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot); else boot();
setTimeout(boot, 0);
})();
