// Asphalte & Poussière — l'atelier : capot qui s'ouvre (même courbe que la 106 Rallye : 1,33 s, départ et arrivée en douceur),
// caméra plongeante sur le compartiment moteur, chaque pièce modélisée (un design par niveau), clic sur une pièce → achat / montage.
// Logique des pièces (ids, prix, effets) : window.Tuning (tuning.js). Ici, uniquement l'affichage. Tout est procédural (Three.js r128).
(function () {
'use strict';
if (!window.THREE) return;
const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const hoodEase = t => t <= 0 ? 0 : t >= 1 ? 1 : (1 - Math.cos(Math.PI * t)) / 2; // courbe de l'animation du capot de la 106 (Take 001)
const HOOD_T = 1.333, HOOD_ANG = 1.32;

// ------------------------------------------------------------------ textures (canvas, créées une fois)
const TX = {};
function ctex(key, w, h, draw, rep, lin) {
  if (TX[key]) return TX[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (!lin) t.encoding = THREE.sRGBEncoding;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return TX[key] = t;
}
function speck(g, w, h, n, a, r) { for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * a; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(Math.random() * w, Math.random() * h, r, r); } }
const T = {
  cast: () => ctex('cast', 256, 256, (g, w, h) => { g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, w, h); speck(g, w, h, 7000, 0.16, 2); speck(g, w, h, 500, 0.1, 4); }, [2, 2]),
  crinkle: col => ctex('cr' + col, 256, 256, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = Math.random() * w, y = Math.random() * h, r = 1 + Math.random() * 3.5; g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y, r * 1.6, r, Math.random() * 3, 0, TAU); g.fill(); } }, [3, 3]),
  carbon: () => ctex('carbon', 256, 256, (g, w, h) => { const s = 16; for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { const k = ((x / s + y / s) >> 1) & 1;
      const gr = k ? g.createLinearGradient(x, y, x + s, y) : g.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, '#1b1c1f'); gr.addColorStop(0.5, '#3a3c42'); gr.addColorStop(1, '#141517'); g.fillStyle = gr; g.fillRect(x, y, s, s); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, s, 1); g.fillRect(x, y, 1, s); } }, [6, 6]),
  brushed: () => ctex('brushed', 256, 256, (g, w, h) => { g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.12})`; g.fillRect(0, Math.random() * h, w, 1); } }, [1, 2]),
  ti: () => ctex('ti', 512, 32, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0);
      [[0, '#cfc8b0'], [0.12, '#d9b45a'], [0.24, '#b06a2e'], [0.36, '#7b3d8c'], [0.48, '#3156b8'], [0.62, '#5b8fd8'], [0.78, '#8a8f98'], [1, '#a9adb3']].forEach(([s, c]) => gr.addColorStop(s, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, 0, 1, h); } }),
  steelHeat: () => ctex('sh', 512, 32, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); [[0, '#a07040'], [0.1, '#c9a060'], [0.25, '#c4c6c8'], [1, '#d5d7d9']].forEach(([s, c]) => gr.addColorStop(s, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }),
  fins: () => ctex('fins', 256, 256, (g, w, h) => { g.fillStyle = '#3a3d42'; g.fillRect(0, 0, w, h); g.fillStyle = '#7d8288'; for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h); g.fillStyle = 'rgba(0,0,0,.55)'; for (let y = 0; y < h; y += 12) g.fillRect(0, y, w, 3); }, [6, 3]),
  finsAlu: () => ctex('finsA', 256, 256, (g, w, h) => { g.fillStyle = '#20242a'; g.fillRect(0, 0, w, h); g.fillStyle = '#5b6068'; for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h); g.fillStyle = 'rgba(0,0,0,.6)'; for (let y = 0; y < h; y += 10) g.fillRect(0, y, w, 2); }, [8, 3]),
  braid: () => ctex('braid', 128, 128, (g, w, h) => { g.fillStyle = '#6d7076'; g.fillRect(0, 0, w, h); g.lineWidth = 2; for (let i = -h; i < w; i += 6) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); } }, [8, 1]),
  perf: () => ctex('perf', 256, 256, (g, w, h) => { g.fillStyle = '#d0d3d6'; g.fillRect(0, 0, w, h); speck(g, w, h, 1500, 0.15, 2); g.fillStyle = '#4a4d52'; for (let y = 6; y < h; y += 12) for (let x = (y / 12 & 1) * 6 + 6; x < w; x += 12) { g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); } }, [3, 2]),
  blanket: () => ctex('blk', 128, 128, (g, w, h) => { g.fillStyle = '#9a8f80'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = ((x + y) / 8 & 1) ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.18)'; g.fillRect(x, y, 8, 8); } g.strokeStyle = '#6b6258'; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } }, [3, 2]),
  tread: () => ctex('tread', 64, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); }),
  hex: () => ctex('hex', 256, 256, (g, w, h) => { g.fillStyle = '#2a2c30'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4b4e55'; g.lineWidth = 2; const r = 10; for (let y = 0; y < h + r; y += r * 1.5) for (let x = 0; x < w + r; x += r * 1.732) { const ox = ((y / (r * 1.5)) & 1) * r * 0.866; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + Math.PI / 6; g.lineTo(x + ox + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); } g.closePath(); g.stroke(); } }, [2, 2]),
};
function label(text, o) { o = o || {};
  return ctex('lb' + text + JSON.stringify(o), o.w || 512, o.h || 128, (g, w, h) => {
    g.fillStyle = o.bg || '#111'; g.fillRect(0, 0, w, h); if (o.border) { g.strokeStyle = o.border; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
    g.fillStyle = o.fg || '#fff'; g.font = `${o.it ? 'italic ' : ''}800 ${o.size || 64}px "Barlow Condensed", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = text.split('\n'); lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (o.size || 64) * 1.05)); }); }
function sidewall(text, col) { return ctex('sw' + text + col, 1024, 1024, (g, w) => { g.clearRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = col; g.font = '800 64px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center';
    for (const a0 of [0, Math.PI]) { const s = text; let a = a0 - s.length * 0.028; for (const ch of s) { g.save(); g.rotate(a); g.fillText(ch, 0, -w * 0.42); g.restore(); a += 0.056; } } }, null, false); }

// ------------------------------------------------------------------ matériaux (partagés, clonés par pièce pour la surbrillance)
const MC = {};
function M(key) {
  if (MC[key]) return MC[key];
  const S = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.6, metalness: 0, envMapIntensity: 0.7 }, o));
  const P = o => THREE.MeshPhysicalMaterial ? new THREE.MeshPhysicalMaterial(Object.assign({ roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.7 }, o)) : S(o);
  const D = {
    castAlu: () => S({ color: '#b9bbbe', roughness: 0.55, metalness: 0.85, map: T.cast() }),
    castDark: () => S({ color: '#6c6e72', roughness: 0.6, metalness: 0.8, map: T.cast() }),
    iron: () => S({ color: '#4a4744', roughness: 0.85, metalness: 0.55, map: T.cast() }),
    rust: () => S({ color: '#5a4434', roughness: 0.9, metalness: 0.4, map: T.cast() }),
    polAlu: () => S({ color: '#eef0f2', roughness: 0.12, metalness: 1 }),
    brushed: () => S({ color: '#e0e2e5', roughness: 0.28, metalness: 1, map: T.brushed() }),
    chrome: () => S({ color: '#ffffff', roughness: 0.05, metalness: 1 }),
    steel: () => S({ color: '#9da1a6', roughness: 0.35, metalness: 0.9 }),
    steelHeat: () => S({ color: '#ffffff', roughness: 0.3, metalness: 1, map: T.steelHeat() }),
    ti: () => S({ color: '#ffffff', roughness: 0.25, metalness: 1, map: T.ti() }),
    plast: () => S({ color: '#1b1c1e', roughness: 0.62 }),
    plastGrey: () => S({ color: '#3b3d41', roughness: 0.6 }),
    gloss: () => P({ color: '#0e0f11', roughness: 0.25 }),
    rubber: () => S({ color: '#0c0c0d', roughness: 0.92 }),
    hose: () => S({ color: '#141516', roughness: 0.75 }),
    crinkRed: () => S({ color: '#ffffff', roughness: 0.75, metalness: 0.15, map: T.crinkle('#a8141b') }),
    crinkBlack: () => S({ color: '#ffffff', roughness: 0.8, metalness: 0.1, map: T.crinkle('#1c1d20') }),
    carbon: () => P({ color: '#ffffff', map: T.carbon(), roughness: 0.32, metalness: 0.25 }),
    blueAno: () => S({ color: '#1f63e0', roughness: 0.28, metalness: 0.9 }),
    redAno: () => S({ color: '#d4141c', roughness: 0.28, metalness: 0.9 }),
    goldAno: () => S({ color: '#d6a73a', roughness: 0.3, metalness: 1 }),
    purpleAno: () => S({ color: '#7a35d0', roughness: 0.3, metalness: 0.9 }),
    yellow: () => S({ color: '#f2c200', roughness: 0.45 }),
    red: () => S({ color: '#c8141a', roughness: 0.4 }),
    blueSil: () => S({ color: '#1a56c9', roughness: 0.55 }),
    redSil: () => S({ color: '#b8161c', roughness: 0.55 }),
    copper: () => S({ color: '#c07a45', roughness: 0.35, metalness: 1 }),
    brass: () => S({ color: '#c9a64a', roughness: 0.35, metalness: 1 }),
    braid: () => S({ color: '#ffffff', roughness: 0.35, metalness: 0.95, map: T.braid() }),
    perf: () => S({ color: '#ffffff', roughness: 0.32, metalness: 0.95, map: T.perf() }),
    radCore: () => S({ color: '#ffffff', roughness: 0.6, metalness: 0.7, map: T.fins() }),
    radCoreA: () => S({ color: '#ffffff', roughness: 0.5, metalness: 0.8, map: T.finsAlu() }),
    milky: () => S({ color: '#e9e6dc', roughness: 0.35, transparent: true, opacity: 0.88 }),
    fluidG: () => S({ color: '#ffe46b', roughness: 0.2, emissive: '#3a2a00' }),
    bay: () => S({ color: '#0b0c0e', roughness: 0.85, metalness: 0.1, envMapIntensity: 0.3 }),
    pad: () => S({ color: '#26272a', roughness: 0.95, map: T.hex() }),
    blanket: () => S({ color: '#ffffff', roughness: 0.95, map: T.blanket() }),
    disc: () => S({ color: '#8d9095', roughness: 0.4, metalness: 0.9, map: T.brushed() }),
    friction: () => S({ color: '#6b5444', roughness: 0.95 }),
    puck: () => S({ color: '#d0742c', roughness: 0.7, metalness: 0.3 }),
    holo: () => new THREE.MeshBasicMaterial({ color: '#5fd0ff', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
  return MC[key] = (D[key] || D.plast)();
}
const lblMat = (text, o) => new THREE.MeshStandardMaterial({ map: label(text, o), roughness: 0.45, metalness: (o && o.metal) || 0 });

// ------------------------------------------------------------------ géométrie
function rbox(w, h, d, r, seg) {
  r = Math.min(r || 0.01, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -h / 2); s.lineTo(x, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -y); s.lineTo(w / 2, y); s.quadraticCurveTo(w / 2, h / 2, x, h / 2);
  s.lineTo(-x, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, y); s.lineTo(-w / 2, -y); s.quadraticCurveTo(-w / 2, -h / 2, -x, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - 2 * r), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: seg || 2, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * r) / 2); boxUV(g); return g;
}
function boxUV(g) { g.computeBoundingBox(); const b = g.boundingBox, p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), sx = b.max.x - b.min.x || 1, sy = b.max.y - b.min.y || 1, sz = b.max.z - b.min.z || 1, k = 1 / Math.max(sx, sy, sz);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) - b.min.x, y = p.getY(i) - b.min.y, z = p.getZ(i) - b.min.z;
    if (ay >= ax && ay >= az) { uv[i * 2] = x * k; uv[i * 2 + 1] = z * k; } else if (ax >= az) { uv[i * 2] = z * k; uv[i * 2 + 1] = y * k; } else { uv[i * 2] = x * k; uv[i * 2 + 1] = y * k; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
const cylG = (r1, r2, h, s) => new THREE.CylinderGeometry(r1, r2 == null ? r1 : r2, h, s || 20);
function tubeG(pts, r, seg, rs) { const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)), false, 'catmullrom', 0.35); return new THREE.TubeGeometry(c, seg || 48, r, rs || 12, false); }
function mk(geo, mat, x, y, z, par, rx, ry, rz) { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; m.receiveShadow = true; if (par) par.add(m); return m; }
const AX = { x: [0, 0, -Math.PI / 2], z: [Math.PI / 2, 0, 0], y: [0, 0, 0] };
function cylAx(r1, r2, h, mat, p, ax, par, seg) { const a = AX[ax]; return mk(cylG(r1, r2, h, seg), mat, p.x, p.y, p.z, par, a[0], a[1], a[2]); }
function grp(par, x, y, z) { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (par) par.add(g); return g; }
// tube avec embouts (durites, raccords)
function pipe(par, pts, r, mat, ends, endMat) { const m = mk(tubeG(pts, r, Math.max(24, pts.length * 14)), mat, 0, 0, 0, par);
  if (ends) { const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)), false, 'catmullrom', 0.35);
    for (const t of [0.03, 0.97]) { const p = c.getPointAt(t), d = c.getTangentAt(t); const e = mk(cylG(r * 1.18, r * 1.18, r * 1.6, 16), endMat || M('blueSil'), p.x, p.y, p.z, par); e.quaternion.setFromUnitVectors(V(0, 1, 0), d); } }
  return m; }
// bouton/vis
function bolts(par, pts, r, mat, ax) { const g = cylG(r, r, r * 0.9, 6); for (const p of pts) { const a = AX[ax || 'y']; mk(g, mat, p[0], p[1], p[2], par, a[0], a[1], a[2]); } }

// ------------------------------------------------------------------ catalogue visuel des pièces
const GROUPS = [
  ['Moteur', ['swap', 'culasse', 'admission', 'injection', 'allumage', 'echappement', 'turbo', 'intercooler', 'radiateur', 'ecu']],
  ['Transmission', ['embrayage', 'volant_moteur', 'boite', 'lsd']],
  ['Châssis', ['suspension', 'barres', 'freins', 'pneus', 'allegement', 'aero']]];
const SLOT_FR = { swap: 'Bloc moteur', culasse: 'Culasse', admission: 'Admission', injection: 'Injection', allumage: 'Allumage', echappement: 'Collecteur d\'échappement', turbo: 'Turbo', intercooler: 'Échangeur (intercooler)', radiateur: 'Radiateur',
  ecu: 'Calculateur (ECU)', embrayage: 'Embrayage', volant_moteur: 'Volant moteur', boite: 'Boîte de vitesses', lsd: 'Différentiel', suspension: 'Suspensions', barres: 'Barres', freins: 'Freins', pneus: 'Pneus', allegement: 'Allègement', aero: 'Aéro' };
// niveaux affichés quand tuning.js ne fournit pas de nom (et designs : un par niveau)
const DESIGN = {
  swap: ['Moteur d\'origine', 'Moteur swappé'], culasse: ['Cache-culbuteurs alu brut', 'Finition rouge granité', 'Carbone et alu taillé masse'],
  admission: ['Boîte à air d\'origine', 'Filtre conique + tube alu poli', 'Boîte à air carbone, admission froide'], injection: ['Rampe d\'origine', 'Rampe alu anodisée + durites tressées'],
  allumage: ['Bobines d\'origine', 'Bobines crayon haute énergie'], echappement: ['Collecteur fonte + pare-chaleur', 'Collecteur inox 4-2-1', 'Collecteur titane longs tubes'],
  turbo: ['Sans turbo', 'Petit turbo', 'Turbo moyen à roulements', 'Gros turbo, wastegate externe'], intercooler: ['Sans échangeur', 'Échangeur frontal'], radiateur: ['Radiateur d\'origine', 'Radiateur alu double passe + ventilos fins'],
  ecu: ['Calculateur d\'origine', 'Boîtier additionnel', 'Calculateur programmable course'], embrayage: ['Disque organique', 'Disque céramique 6 patins', 'Bidisque course'], volant_moteur: ['Volant fonte', 'Volant allégé chromoly'],
  boite: ['Boîte d\'origine', 'Rapports courts', 'Boîte séquentielle à crabots'], lsd: ['Différentiel ouvert', 'Autobloquant 1,5 voie', 'Autobloquant 2 voies'],
  suspension: ['Origine', 'Ressorts courts', 'Combinés filetés'], barres: ['Sans barre', 'Barre anti-rapprochement + antiroulis'], freins: ['Disques pleins, étrier 1 piston', 'Disques percés, étriers 4 pistons', 'Disques 2 pièces, étriers 6 pistons'],
  pneus: ['Pneus route', 'Pneus sport', 'Semi-slicks'], allegement: ['Origine', 'Capot carbone', 'Capot carbone + vitres légères', 'Capot carbone à ouïes, intérieur vidé'], aero: ['Origine', 'Aileron GT'] };
const BAY_SLOTS = new Set(['swap', 'culasse', 'admission', 'injection', 'allumage', 'echappement', 'turbo', 'intercooler', 'radiateur', 'ecu', 'barres', 'suspension', 'embrayage', 'volant_moteur', 'boite']);

// ------------------------------------------------------------------ moteur (repère moteur : X = vilebrequin, Y = haut, -Z = échappement, +Z = admission)
function engineInfo(type, turbo, spec) {
  const base = { i4: { n: 4 }, i4hi: { n: 4, hi: 1 }, i6: { n: 6 }, v6: { n: 6, v: 60 }, v8: { n: 8, v: 90 }, v10: { n: 10, v: 90 }, flat6: { n: 6, v: 180 }, rotary: { n: 2, rot: 1 } }[type] || { n: 4 };
  return Object.assign({ type, turbo: !!turbo, twin: !!turbo && (type === 'i6' || base.v > 0), p: 0.088 }, base);
}
// construit le moteur et renvoie ses points d'accroche (repère moteur)
function buildEngine(root, E, lv, reg) {
  const NR = E.rotors || 2, L = E.rot ? 0.17 * NR + 0.0 : (E.v ? E.n / 2 : E.n) * E.p + 0.07 + (E.v ? E.p / 2 : 0), A = { L, exh: [], int: [] };
  const swapped = lv.swap > 0;
  const blockM = swapped ? M('castDark') : E.hi ? M('castAlu') : M('iron');
  const base = reg('swap'), cul = reg('culasse'), ign = reg('allumage'), inj = reg('injection');
  // ---- bloc + carter + distribution + accessoires
  if (E.rot) {
    const sh = new THREE.Shape(); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, r = 0.165 + 0.022 * Math.cos(2 * a); const x = Math.cos(a) * r * 0.92, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    const seg = [[0.035, M('castAlu')]]; for (let r = 0; r < NR; r++) seg.push([0.085, M('iron')], [r < NR - 1 ? 0.03 : 0.035, M('castAlu')]); seg.push([L - 0.035 - NR * 0.085 - (NR - 1) * 0.03 - 0.035, M('castAlu')]); let x = -L / 2;
    for (const [w, m] of seg) { const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 8 }); boxUV(g); const o = mk(g, m, x, 0.02, 0, base, 0, Math.PI / 2, 0); x += w; }
    bolts(base, [-0.11, -0.04, 0.04, 0.11].flatMap(z => [[L / 2 + 0.005, 0.17, z], [L / 2 + 0.005, -0.13, z]]), 0.01, M('steel'), 'x');
    mk(rbox(L * 0.9, 0.1, 0.24, 0.02), M('castAlu'), 0, -0.2, 0, base);
    const rx = r => -L / 2 + 0.035 + r * 0.115 + 0.0425; A.exh = Array.from({ length: NR }, (_, r) => ({ p: V(rx(r), -0.01, -0.16), d: V(0, -0.2, -1).normalize() })); A.int = Array.from({ length: NR }, (_, r) => ({ p: V(rx(r), 0.08, 0.15), d: V(0, 0.5, 1).normalize() }));
    A.top = 0.24; A.inlet = V(-L / 2 - 0.08, 0.27, 0.12); A.plen = { y: 0.27, z: 0.08 };
    // culasse = couvercle du collecteur supérieur
    const cm = [M('castAlu'), M('crinkRed'), M('carbon')][lv.culasse] || M('castAlu');
    mk(rbox(L + 0.02, 0.06, 0.22, 0.03), cm, 0, 0.21, 0.02, cul);
    for (let i = -1; i <= 1; i++) mk(rbox(L * 0.8, 0.012, 0.012, 0.005), lv.culasse ? M('polAlu') : M('castAlu'), 0, 0.245, 0.02 + i * 0.06, cul);
    mk(new THREE.PlaneGeometry(0.16, 0.04), lblMat(lv.culasse === 2 ? 'ROTOR · RACE' : 'ROTARY', { bg: lv.culasse ? '#111' : '#2b2c30', fg: lv.culasse === 1 ? '#f2c200' : '#ddd', size: 70, it: 1 }), 0, 0.2405, -0.07, cul, -Math.PI / 2);
    bolts(cul, [[-L / 2 + 0.02, 0.245, -0.08], [L / 2 - 0.02, 0.245, -0.08], [-L / 2 + 0.02, 0.245, 0.12], [L / 2 - 0.02, 0.245, 0.12]], 0.009, lv.culasse === 2 ? M('blueAno') : M('steel'));
  } else {
    const nb = E.v ? 2 : 1, ncb = E.n / nb;
    // carter inférieur commun
    mk(rbox(L, 0.2, E.v ? (E.v > 120 ? 0.26 : 0.3) : 0.24, 0.02), blockM, 0, -0.02, 0, base);
    mk(rbox(L - 0.05, 0.12, E.v ? 0.26 : 0.2, 0.02), M('castAlu'), 0, -0.17, 0, base);
    for (let i = 0; i < E.n / nb; i++) for (const s of [-1, 1]) if (!E.v) mk(rbox(0.012, 0.18, 0.02, 0.004), blockM, -L / 2 + 0.06 + i * E.p + E.p / 2, -0.02, s * 0.125, base);
    { const of = grp(base, L * 0.12, -0.06, (E.v ? 0.15 : 0.12) + 0.05); cylAx(0.04, 0.04, 0.1, swapped ? M('redAno') : M('blueSil'), V(0, 0, 0), 'z', of, 24); cylAx(0.042, 0.042, 0.012, M('steel'), V(0, 0, -0.045), 'z', of, 24);
      const st = grp(base, L / 2 - 0.08, -0.07, -(E.v ? 0.16 : 0.13) - 0.04); cylAx(0.04, 0.04, 0.14, M('castDark'), V(0, 0, 0), 'x', st, 20); cylAx(0.022, 0.022, 0.08, M('steel'), V(-0.02, 0.05, 0), 'x', st, 14); }
    const banks = E.v ? [{ a: E.v / 2 * Math.PI / 180, s: 1 }, { a: -E.v / 2 * Math.PI / 180, s: -1 }] : [{ a: 0, s: 0 }];
    for (const bk of banks) {
      // banc : construit droit (échappement -Z, admission +Z) puis incliné
      const tilt = grp(base); tilt.rotation.x = bk.a; const bank = grp(tilt); if (bk.s > 0) bank.rotation.y = Math.PI;
      const bl = ncb * E.p + 0.06, off = E.v ? bk.s * E.p / 4 : 0; bank.position.x = bk.s > 0 ? -off : off;
      if (E.v) mk(rbox(bl, 0.16, 0.2, 0.015), blockM, 0, 0.06, 0, bank);
      mk(rbox(bl + 0.01, 0.09, 0.25, 0.015), M('castAlu'), 0, 0.2, 0, bank);
      // cache-culbuteurs (culasse) : 3 designs
      const cg = grp(bank); cg.userData.regTo = 'culasse';
      const cm = [M('castAlu'), M('crinkRed'), M('carbon')][lv.culasse] || M('castAlu');
      mk(rbox(bl - 0.005, 0.065, 0.2, 0.028, 3), cm, 0, 0.275, 0, cg);
      if (lv.culasse === 2) { for (const s of [-1, 1]) mk(rbox(bl, 0.02, 0.02, 0.006), M('polAlu'), 0, 0.27, s * 0.098, cg); }
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) mk(rbox(bl * 0.9, 0.008, 0.008, 0.003), lv.culasse === 1 ? M('polAlu') : cm, 0, 0.3, s * (0.055 + k * 0.018), cg);
      // plaque centrale (bougies)
      mk(rbox(bl * 0.86, 0.012, 0.075, 0.005), lv.culasse === 2 ? M('polAlu') : lv.culasse === 1 ? M('crinkBlack') : M('plast'), 0, 0.309, 0, cg);
      const bn = []; for (let i = 0; i <= ncb; i++) bn.push([-bl / 2 + 0.02 + i * (bl - 0.04) / ncb, 0.31, 0.088], [-bl / 2 + 0.02 + i * (bl - 0.04) / ncb, 0.31, -0.088]);
      bolts(cg, bn, 0.007, lv.culasse === 2 ? M('blueAno') : lv.culasse === 1 ? M('polAlu') : M('steel'));
      if (bk.s >= 0) { mk(new THREE.PlaneGeometry(0.15, 0.036), lblMat(lv.culasse === 2 ? 'RACE · 16V' : lv.culasse === 1 ? 'TWIN CAM' : 'DOHC 16V', { bg: lv.culasse === 1 ? '#7d0e12' : '#2b2c30', fg: lv.culasse === 1 ? '#f2c200' : '#e8e8e8', size: 74, it: 1 }), -bl * 0.22, 0.3105, -0.065, cg, -Math.PI / 2 + 0.25, 0, 0);
        const cap = grp(cg, bl * 0.3, 0.31, -0.06); cylAx(0.024, 0.024, 0.02, lv.culasse === 2 ? M('redAno') : lv.culasse === 1 ? M('goldAno') : M('plast'), V(0, 0.01, 0), 'y', cap, 24); mk(new THREE.BoxGeometry(0.034, 0.008, 0.008), lv.culasse ? M('polAlu') : M('plast'), 0, 0.024, 0, cap); }
      // bobines (allumage)
      for (let i = 0; i < ncb; i++) { const x = -bl / 2 + 0.03 + (i + 0.5) * (bl - 0.06) / ncb;
        const cgp = grp(bank, x, 0.318, 0); cgp.userData.regTo = 'allumage';
        if (lv.allumage) { cylAx(0.016, 0.016, 0.07, M('yellow'), V(0, 0.02, 0), 'y', cgp, 16); mk(rbox(0.05, 0.03, 0.036, 0.008), M('red'), 0, 0.065, 0.004, cgp); mk(new THREE.BoxGeometry(0.018, 0.016, 0.024), M('plast'), 0, 0.066, 0.03, cgp); mk(new THREE.PlaneGeometry(0.036, 0.014), lblMat('IGN-R', { bg: '#c8141a', size: 80 }), 0, 0.0805, 0.004, cgp, -Math.PI / 2); }
        else { cylAx(0.015, 0.015, 0.05, M('plast'), V(0, 0.015, 0), 'y', cgp, 14); mk(rbox(0.046, 0.026, 0.034, 0.006), M('plast'), 0, 0.05, 0.004, cgp); mk(new THREE.BoxGeometry(0.02, 0.016, 0.022), M('plastGrey'), 0, 0.05, 0.03, cgp); bolts(cgp, [[0.018, 0.064, -0.008]], 0.005, M('steel')); } }
      // faisceau des bobines
      const hz = 0.06; const wp = []; for (let i = 0; i <= ncb; i++) wp.push([-bl / 2 + 0.02 + i * (bl - 0.04) / ncb, 0.345 + (i % 2) * 0.005, hz]);
      const wire = mk(tubeG(wp, 0.006, 40, 6), M('rubber'), 0, 0, 0, bank); wire.userData.regTo = 'allumage';
      // ports (repère moteur)
      bank.updateMatrixWorld(true); tilt.updateMatrixWorld(true); base.updateMatrixWorld(true);
      const mtx = new THREE.Matrix4().copy(base.matrixWorld).invert().multiply(bank.matrixWorld), rot = new THREE.Matrix3().setFromMatrix4(mtx);
      for (let i = 0; i < ncb; i++) { const x = -bl / 2 + 0.03 + (i + 0.5) * (bl - 0.06) / ncb;
        A.exh.push({ p: V(x, 0.19, -0.13).applyMatrix4(mtx), d: V(0, -0.15, -1).applyMatrix3(rot).normalize(), bank: bk.s });
        A.int.push({ p: V(x, 0.2, 0.13).applyMatrix4(mtx), d: V(0, 0.3, 1).applyMatrix3(rot).normalize(), bank: bk.s }); }
    }
    A.top = E.v === 180 ? 0.12 : E.v ? 0.36 : 0.38;
    A.plen = E.v ? (E.v === 180 ? { y: 0.12, z: 0 } : { y: 0.36, z: 0 }) : { y: 0.17, z: 0.27 };
    A.inlet = V(-L / 2 - 0.09, A.plen.y, A.plen.z);
    // jauge d'huile
    const dp = grp(base, L * 0.15, 0.2, E.v ? 0.0 : -0.15); dp.userData.regTo = 'swap';
    if (!E.v) { cylAx(0.004, 0.004, 0.12, M('steel'), V(0, 0.0, 0), 'y', dp, 6); mk(new THREE.TorusGeometry(0.014, 0.004, 6, 16), M('yellow'), 0, 0.07, 0, dp); }
  }
  // distribution (côté -X), poulies et courroie
  const tc = mk(rbox(0.05, E.rot ? 0.32 : 0.38, E.v ? 0.34 : 0.24, 0.02), M('plast'), -L / 2 - 0.025, 0.05, 0, base);
  const pul = (x, y, z, r, m) => cylAx(r, r, 0.03, m || M('steel'), V(x, y, z), 'x', base, 28);
  const px = -L / 2 - 0.07;
  pul(px, -0.06, 0, 0.075, M('iron')); pul(px, 0.0, 0.2, 0.035); pul(px, -0.1, -0.16, 0.045); pul(px, 0.08, -0.1, 0.03, M('plast'));
  mk(tubeG([[px, -0.135, 0], [px, -0.12, 0.12], [px, 0.0, 0.235], [px, 0.035, 0.2], [px, 0.08, -0.07], [px, -0.05, -0.2], [px, -0.14, -0.17], [px, -0.135, 0]], 0.007, 80, 6), M('rubber'), 0, 0, 0, base);
  // alternateur
  const alt = cylAx(0.065, 0.065, 0.13, M('castAlu'), V(-L / 2 + 0.06, 0.0, 0.2), 'x', base, 24);
  for (let i = 0; i < 8; i++) mk(new THREE.BoxGeometry(0.13, 0.004, 0.012), M('castDark'), -L / 2 + 0.06, Math.cos(i * TAU / 8) * 0.066, 0.2 + Math.sin(i * TAU / 8) * 0.066, base, i * TAU / 8);
  A.L = L; return A;
}

// ------------------------------------------------------------------ admission, injection, échappement, turbo, échangeur (repère moteur pour ce qui touche au moteur)
function buildIntakeManifold(par, E, A, lv) {
  const L = A.L, carbon = lv.admission === 2;
  const pm = carbon ? M('carbon') : lv.admission === 1 ? M('polAlu') : M('castAlu');
  const { y, z } = A.plen;
  // plenum
  const pl = cylAx(0.05, 0.05, L * 0.8, pm, V(0, y, z), 'x', par, 24);
  for (const s of [-1, 1]) mk(new THREE.SphereGeometry(0.05, 20, 12), pm, s * L * 0.4, y, z, par);
  // conduits vers chaque soupape
  if (!E.rot && !(E.v === 180)) for (const p of A.int) { const q = p.p, e = V(q.x, y + 0.01, z + (E.v ? 0 : -0.03));
    const m1 = q.clone().addScaledVector(p.d, 0.05); mk(tubeG([q, m1, V(q.x, lerp(m1.y, e.y, 0.6) + 0.04, lerp(m1.z, e.z, 0.7)), e], 0.022, 20, 12), pm, 0, 0, 0, par); }
  else if (E.rot) for (const p of A.int) mk(tubeG([p.p, p.p.clone().addScaledVector(p.d, 0.06), V(p.p.x, y - 0.02, z)], 0.03, 16, 12), pm, 0, 0, 0, par);
  // papillon
  const tb = grp(par, -L * 0.4 - 0.05, y, z);
  cylAx(0.04, 0.04, 0.06, lv.admission ? M('polAlu') : M('castAlu'), V(0, 0, 0), 'x', tb, 24);
  mk(new THREE.TorusGeometry(0.042, 0.006, 8, 24), M('steel'), -0.03, 0, 0, tb, 0, Math.PI / 2);
  mk(rbox(0.012, 0.05, 0.05, 0.01), M('castDark'), 0, 0, 0.045, tb);
  return pl;
}
function buildInjection(par, E, A, lv) {
  if (E.rot || E.v === 180) return;
  const L = A.L, up = !!lv.injection;
  const rails = E.v ? [-1, 1] : [0];
  for (const s of rails) {
    const ports = A.int.filter(p => !E.v || p.bank === s);
    const zr = E.v ? s * 0.09 : 0.2, yr = E.v ? 0.33 : 0.25;
    cylAx(0.013, 0.013, L * 0.8, up ? M('redAno') : M('plast'), V(0, yr, zr), 'x', par, 12);
    if (up) for (const sx of [-1, 1]) cylAx(0.016, 0.016, 0.018, M('blueAno'), V(sx * L * 0.41, yr, zr), 'x', par, 6);
    for (const p of ports) { const g = grp(par, p.p.x, yr - 0.025, zr); cylAx(0.008, 0.008, 0.04, up ? M('purpleAno') : M('plastGrey'), V(0, 0, 0), 'y', g, 10); mk(new THREE.BoxGeometry(0.014, 0.012, 0.018), up ? M('yellow') : M('plast'), 0, 0.03, 0, g); }
    pipe(par, [[-L * 0.42, yr, zr], [-L * 0.55, yr + 0.02, zr + (E.v ? 0 : 0.04)], [-L * 0.6, yr - 0.05, zr + 0.1]], up ? 0.008 : 0.007, up ? M('braid') : M('hose'));
  }
}
// collecteur(s) d'échappement → renvoie les points de sortie (repère moteur)
function buildExhaust(par, E, A, lv, turboOut) {
  const lvl = lv.echappement | 0, outs = [];
  const banks = E.v ? [-1, 1] : [0];
  const mat = lvl === 2 ? M('ti') : lvl === 1 ? M('steelHeat') : M('rust');
  for (const s of banks) {
    const ports = A.exh.filter(p => !E.v || p.bank === s); if (!ports.length) continue;
    const side = E.v ? s : 0, n = ports.length;
    const out = turboOut ? turboOut(s) : V(ports[0].p.x * 0.2, ports[0].p.y - 0.22, ports[0].p.z - 0.07 * (E.v ? -s : 1));
    if (lvl === 0) { // collecteur en bûche fonte + pare-chaleur
      const zl = ports[0].p.z + ports[0].d.z * 0.06, yl = ports[0].p.y + ports[0].d.y * 0.06 - 0.03;
      for (const p of ports) mk(tubeG([p.p, p.p.clone().addScaledVector(p.d, 0.04), V(p.p.x, yl, zl)], 0.024, 8, 12), mat, 0, 0, 0, par);
      const x0 = Math.min(...ports.map(p => p.p.x)) - 0.02, x1 = Math.max(...ports.map(p => p.p.x)) + 0.02;
      mk(tubeG([[x0, yl, zl], [x1, yl, zl]], 0.034, 8, 14), mat, 0, 0, 0, par);
      mk(tubeG([[out.x, yl, zl], [out.x, (yl + out.y) / 2, (zl + out.z) / 2 - 0.02], out], 0.034, 16, 14), mat, 0, 0, 0, par);
      // pare-chaleur embouti (comme sur la 106)
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, x1 - x0 + 0.06, 20, 1, true, Math.PI * 0.95, Math.PI * 0.85), M('perf'));
      const dz = ports[0].d.z < 0 ? 1 : -1; sh.rotation.set(0, 0, Math.PI / 2); sh.position.set((x0 + x1) / 2, yl + 0.01, zl - 0.005 * dz); if (E.v && s > 0) sh.rotation.x = Math.PI;
      sh.material = M('perf'); sh.castShadow = true; par.add(sh); sh.material.side = THREE.DoubleSide;
      bolts(par, [[x0 - 0.01, yl + 0.07, zl], [x1 + 0.01, yl + 0.07, zl]], 0.008, M('steel'), 'z');
    } else {
      const r = lvl === 2 ? 0.021 : 0.019, reach = lvl === 2 ? 0.15 : 0.11;
      const pts = ports.map(p => p.p.clone().addScaledVector(p.d, 0.03));
      if (lvl === 2 && n >= 4) { // 4-2-1 : paires (1-4, 2-3) puis collecteur
        const pairs = n === 4 ? [[0, 3], [1, 2]] : n === 6 ? [[0, 5], [1, 4], [2, 3]] : [[0, n - 1]];
        pairs.forEach((pr, k) => { const mid = V(lerp(out.x, pts[pr[0]].x * 0.5, 0.5) + (k - (pairs.length - 1) / 2) * 0.05, (pts[0].y + out.y) / 2 - 0.02, lerp(pts[0].z, out.z, 0.55) + ports[0].d.z * 0.06);
          for (const i of pr) { const p = pts[i]; mk(tubeG([ports[i].p, p, p.clone().addScaledVector(ports[i].d, reach).add(V(0, -0.04, 0)), mid], r, 40, 12), mat, 0, 0, 0, par); }
          mk(tubeG([mid, mid.clone().lerp(out, 0.5).add(V(0, 0, ports[0].d.z * 0.03)), out], r * 1.35, 24, 12), mat, 0, 0, 0, par); });
      } else { pts.forEach((p, i) => { const a = (i - (n - 1) / 2) / Math.max(1, n - 1);
          mk(tubeG([ports[i].p, p, p.clone().addScaledVector(ports[i].d, reach).add(V(a * 0.04, -0.03 - Math.abs(a) * 0.02, 0)), V(out.x + a * 0.05, lerp(p.y, out.y, 0.75), lerp(p.z, out.z, 0.8) + ports[0].d.z * 0.04), out], r, 48, 12), mat, 0, 0, 0, par); }); }
      // collecteur + bride
      cylAx(r * 2.3, r * 1.8, 0.06, mat, out.clone().add(V(0, 0.02, 0)), 'y', par, 20);
      if (lvl === 2) mk(new THREE.TorusGeometry(r * 2.1, 0.005, 8, 24), M('polAlu'), out.x, out.y + 0.05, out.z, par, Math.PI / 2);
      for (const p of ports) mk(rbox(0.05, 0.05, 0.012, 0.006), M('steel'), p.p.x, p.p.y, p.p.z, par).lookAt(p.p.clone().add(p.d));
    }
    outs.push(out);
  }
  return outs;
}
// turbo : carter chaud (fonte), carter froid (alu), selon niveau
function buildTurbo(par, pos, lvl, stockTurbo, dir) {
  const g = grp(par, pos.x, pos.y, pos.z); const sz = [0.9, 0.8, 1.0, 1.28][lvl] * (stockTurbo && !lvl ? 0.85 : 1);
  g.scale.setScalar(sz); if (dir < 0) g.rotation.y = Math.PI;
  // carter chaud (escargot)
  const hot = lvl === 3 ? M('blanket') : lvl === 0 ? M('rust') : M('iron');
  mk(new THREE.TorusGeometry(0.055, 0.038, 14, 28), hot, 0, 0, 0, g, 0, Math.PI / 2);
  cylAx(0.05, 0.05, 0.06, hot, V(0, 0, 0), 'x', g, 24);
  cylAx(0.035, 0.035, 0.07, M('iron'), V(0, -0.07, 0), 'y', g, 16); // sortie descente
  // corps central
  cylAx(0.04, 0.04, 0.05, lvl === 2 ? M('blueAno') : M('steel'), V(0.055, 0, 0), 'x', g, 20);
  // carter froid
  const cold = lvl === 3 ? M('polAlu') : lvl === 2 ? M('polAlu') : M('castAlu');
  mk(new THREE.TorusGeometry(0.06, 0.034, 14, 32), cold, 0.11, 0, 0, g, 0, Math.PI / 2);
  cylAx(0.058, 0.058, 0.05, cold, V(0.11, 0, 0), 'x', g, 28);
  cylAx(0.042, 0.042, 0.06, cold, V(0.165, 0, 0), 'x', g, 24); // entrée compresseur
  mk(new THREE.TorusGeometry(0.043, 0.006, 8, 24), lvl === 2 ? M('blueAno') : lvl === 3 ? M('redAno') : M('steel'), 0.195, 0, 0, g, 0, Math.PI / 2);
  if (lvl >= 1) { const roue = mk(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), M('polAlu'), 0.19, 0, 0, g, 0, 0, Math.PI / 2); for (let i = 0; i < 8; i++) mk(new THREE.BoxGeometry(0.004, 0.035, 0.012), M('polAlu'), 0.188, 0, 0, g, i * TAU / 8); }
  cylAx(0.028, 0.028, 0.07, cold, V(0.11, 0.07, 0.03), 'y', g, 16); // sortie compresseur (vers le haut)
  // conduites d'huile
  pipe(g, [[0.055, 0.04, 0], [0.055, 0.1, -0.02], [0.0, 0.16, -0.05]], 0.006, lvl >= 2 ? M('braid') : M('steel'));
  // wastegate externe (niv. 3)
  if (lvl === 3) { const wg = grp(g, -0.03, 0.06, -0.08); cylAx(0.03, 0.03, 0.05, M('blueAno'), V(0, 0.03, 0), 'y', wg, 20); cylAx(0.02, 0.02, 0.02, M('steel'), V(0, 0, 0), 'y', wg, 16); pipe(g, [[-0.03, 0.09, -0.08], [-0.06, 0.18, -0.14], [-0.08, 0.26, -0.2]], 0.014, M('ti')); }
  g.updateMatrixWorld(true);
  return { outlet: V(0.11, 0.11, 0.03), inlet: V(0.2, 0, 0), g };
}

// ------------------------------------------------------------------ compartiment moteur complet (repère « baie » : +zz vers le bout de la voiture où est le moteur)
function buildBay(ctx, lv, paintMat) {
  const root = new THREE.Group(), slots = {}; const reg = s => { if (!slots[s]) { slots[s] = new THREE.Group(); slots[s].userData.slot = s; root.add(slots[s]); } return slots[s]; };
  const { hw, zr, zf, top, floor } = ctx, E = ctx.E, len = zf - zr, mid = (zr + zf) / 2;
  const deco = grp(root); deco.userData.deco = 1;
  // ---- caisse : tablier, passages de roue, traverse avant (peinture carrosserie)
  const wallH = top - floor;
  mk(new THREE.BoxGeometry(hw * 2 + 0.1, 0.02, len + 0.1), M('bay'), 0, floor - 0.06, mid, deco);
  mk(rbox(hw * 2, wallH, 0.03, 0.01), paintMat, 0, floor + wallH / 2, zr - 0.01, deco); // tablier
  mk(rbox(hw * 1.7, wallH * 0.55, 0.02, 0.01), M('pad'), 0, floor + wallH * 0.62, zr + 0.012, deco); // isolant
  mk(rbox(hw * 2 + 0.06, 0.08, 0.16, 0.02), M('plast'), 0, top - 0.02, zr - 0.06, deco); // baie d'auvent
  for (const s of [-1, 1]) {
    mk(rbox(0.03, wallH, len, 0.01), paintMat, s * (hw + 0.015), floor + wallH / 2, mid, deco); // jupes d'aile
    mk(rbox(0.07, 0.014, len, 0.006), paintMat, s * (hw - 0.02), top - 0.03, mid, deco);
  }
  // traverse avant + phares (dos)
  if (!ctx.rear) { mk(rbox(hw * 2, 0.06, 0.08, 0.015), paintMat, 0, top - 0.05, zf + 0.02, deco); for (const s of [-1, 1]) mk(rbox(0.28, 0.12, 0.1, 0.03), M('plast'), s * (hw - 0.16), top - 0.1, zf - 0.02, deco); }
  else mk(rbox(hw * 2, 0.06, 0.08, 0.015), paintMat, 0, top - 0.05, zf + 0.02, deco);
  // tourelles d'amortisseur (suspension visible en haut)
  const tz = ctx.towerZ; const tow = s => V(s * (hw - 0.1), top - 0.07, tz);
  for (const s of [-1, 1]) { const p = tow(s), th = Math.min(0.24, wallH * 0.5); mk(cylG(0.085, 0.13, th, 24), paintMat, p.x, p.y - th / 2, p.z, deco); mk(cylG(0.085, 0.085, 0.012, 24), paintMat, p.x, p.y, p.z, deco);
    const sg = grp(reg('suspension'), p.x, p.y + 0.006, p.z);
    if ((lv.suspension | 0) === 2) { cylAx(0.05, 0.05, 0.03, M('blueAno'), V(0, 0.015, 0), 'y', sg, 24); cylAx(0.018, 0.018, 0.04, M('goldAno'), V(0, 0.045, 0), 'y', sg, 12); mk(new THREE.TorusGeometry(0.024, 0.006, 8, 20), M('redAno'), 0, 0.06, 0, sg, Math.PI / 2); }
    else if ((lv.suspension | 0) === 1) { cylAx(0.045, 0.05, 0.025, M('redAno'), V(0, 0.012, 0), 'y', sg, 24); cylAx(0.012, 0.012, 0.03, M('steel'), V(0, 0.035, 0), 'y', sg, 6); }
    else { cylAx(0.042, 0.048, 0.03, M('rubber'), V(0, 0.015, 0), 'y', sg, 20); cylAx(0.01, 0.01, 0.025, M('steel'), V(0, 0.035, 0), 'y', sg, 6); }
    bolts(sg, [0, 1, 2].map(i => [Math.cos(i * TAU / 3) * 0.066, 0.008, Math.sin(i * TAU / 3) * 0.066]), 0.008, M('steel')); }
  // barre anti-rapprochement
  if (lv.barres) { const a = tow(-1).add(V(0, 0.075, 0)), b = tow(1).add(V(0, 0.075, 0)), m = a.clone().lerp(b, 0.5).add(V(0, 0.035, 0));
    const bg = reg('barres'); for (const p of [a, b]) { mk(rbox(0.11, 0.012, 0.11, 0.02), M('blueAno'), p.x, p.y - 0.008, p.z, bg); }
    mk(tubeG([a, a.clone().lerp(m, 0.5).add(V(0, 0.012, 0)), m, b.clone().lerp(m, 0.5).add(V(0, 0.012, 0)), b], 0.016, 48, 14), M('polAlu'), 0, 0, 0, bg);
    mk(rbox(0.09, 0.03, 0.05, 0.01), M('blueAno'), m.x, m.y, m.z, bg); mk(new THREE.PlaneGeometry(0.07, 0.018), lblMat('TOWER BAR', { bg: '#1f63e0', size: 70 }), m.x, m.y + 0.016, m.z, bg, -Math.PI / 2); }
  else if (ctx.holo) { const a = tow(-1).add(V(0, 0.075, 0)), b = tow(1).add(V(0, 0.075, 0)), m = a.clone().lerp(b, 0.5).add(V(0, 0.035, 0)); mk(tubeG([a, m, b], 0.016, 32, 10), M('holo'), 0, 0, 0, reg('barres')); }

  // ---- moteur
  const eng = grp(root); eng.userData.deco = 0;
  const regE = s => { const g = reg(s); const sub = new THREE.Group(); sub.userData.slot = s; eng.add(sub); return sub; };
  const A = buildEngine(root, E, lv, regE);
  const L = A.L, sc = ctx.engScale;
  eng.scale.setScalar(sc);
  if (ctx.transverse) { eng.rotation.y = Math.PI; eng.position.set(ctx.gbOnRight ? -0.2 * sc : 0.2 * sc, top - A.top * sc - 0.06, mid - 0.015); }
  else { eng.rotation.y = Math.PI / 2; eng.position.set(0, top - A.top * sc - 0.06, zf - 0.17 - (L / 2 + 0.08) * sc); }
  // bascule les sous-groupes « regTo » vers leur slot (les sous-groupes restent dans le moteur)
  eng.traverse(o => { if (o.userData.regTo) o.userData.slot = o.userData.regTo; });
  const toBay = p => { eng.updateMatrixWorld(true); root.updateMatrixWorld(true); return p.clone().applyMatrix4(eng.matrix); };
  const adm = regE('admission'), injG = regE('injection'), exG = regE('echappement'), tuG = regE('turbo');
  buildIntakeManifold(adm, E, A, lv); buildInjection(injG, E, A, lv);
  // turbo(s)
  const hasT = (lv.turbo | 0) > 0 || E.turbo, tl = lv.turbo | 0, turbos = [];
  let tOut = null;
  if (hasT) {
    tOut = s => { const ex = A.exh.filter(p => !E.v || p.bank === s), xm = ex.reduce((a, p) => a + p.p.x, 0) / ex.length, zz = ex[0].p.z + ex[0].d.z * (E.v ? 0.2 : 0.16);
      return V(xm - L * 0.1, E.v ? ex[0].p.y - 0.08 : 0.02, zz); };
  }
  const outs = buildExhaust(exG, E, A, lv, hasT ? tOut : null);
  if (hasT) { const twin = E.twin && tl < 3; const list = E.v ? outs.map((o, k) => [o, k ? 1 : -1]) : twin ? [[outs[0].clone().add(V(-L * 0.22, 0, 0)), 1], [outs[0].clone().add(V(L * 0.22, 0, 0)), 1]] : [[outs[0], 1]];
    for (const [o, d] of list) { const t = buildTurbo(tuG, o.clone().add(V(0, 0.07, 0)), tl, E.turbo, 1); t.g.rotation.y = 0; turbos.push(t); } }
  else if (ctx.holo && !E.rot) { const o = outs[0] || V(0, 0, -0.3); const t = buildTurbo(tuG, o.clone().add(V(0, 0.07, -0.02)), 1, false, 1); t.g.traverse(m => { if (m.isMesh) m.material = M('holo'); }); }
  // ---- radiateur + ventilateurs
  const radG = reg('radiateur'), rl = !!lv.radiateur, rw = hw * 1.55, rh = Math.min(0.36, wallH * 0.75), rz = ctx.rear ? zf - 0.04 : zf - 0.06, ry = top - rh / 2 - 0.05;
  mk(new THREE.BoxGeometry(rw, rh, 0.035), rl ? M('radCoreA') : M('radCore'), 0, ry, rz, radG);
  for (const s of [-1, 1]) mk(rbox(0.07, rh + 0.03, 0.06, 0.012), rl ? M('polAlu') : M('plast'), s * (rw / 2 + 0.03), ry, rz, radG);
  mk(rbox(rw + 0.12, 0.025, 0.06, 0.01), rl ? M('polAlu') : M('plast'), 0, ry + rh / 2 + 0.01, rz, radG);
  cylAx(0.016, 0.016, 0.03, rl ? M('redAno') : M('plast'), V(rw / 2 + 0.03, ry + rh / 2 + 0.03, rz), 'y', radG, 16); // bouchon
  for (const s of [-1, 1]) { const fx = s * rw * 0.24, fr = rl ? 0.12 : 0.13, fz = rz - 0.04;
    if (!rl) mk(rbox(rw * 0.48, rh * 0.95, 0.02, 0.01), M('plast'), fx, ry, fz + 0.005, radG);
    mk(new THREE.TorusGeometry(fr, 0.01, 8, 32), rl ? M('blueAno') : M('plast'), fx, ry, fz - 0.01, radG);
    const hub = cylAx(0.035, 0.035, 0.04, M('plast'), V(fx, ry, fz - 0.02), 'z', radG, 20);
    for (let i = 0; i < (rl ? 9 : 7); i++) { const b = mk(new THREE.BoxGeometry(0.03, fr * 0.85, 0.004), rl ? M('gloss') : M('plast'), fx, ry, fz - 0.015, radG); b.rotation.set(0.35, 0, i * TAU / (rl ? 9 : 7)); b.geometry.translate(0, fr * 0.45, 0); }
    if (!rl) for (let k = 1; k <= 3; k++) mk(new THREE.TorusGeometry(fr * k / 3.4, 0.004, 4, 32), M('plast'), fx, ry, fz - 0.03, radG); }
  // durites de refroidissement vers le moteur
  const hoseM = rl ? M('blueSil') : M('hose');
  const tUp = toBay(V(-L / 2 + 0.03, 0.22, 0.0)), rUp = V(-rw / 2 + 0.08, ry + rh / 2 - 0.04, rz - 0.04);
  pipe(radG, [rUp, rUp.clone().add(V(0, 0.02, -0.08)), tUp.clone().add(V(0, 0.03, 0.06)), tUp], 0.022, hoseM, rl, M('polAlu'));
  // ---- échangeur
  const icG = reg('intercooler'), ic = (lv.intercooler | 0) > 0 || (E.turbo && !ctx.rear);
  let icIn = null, icOut = null;
  if (hasT && ic) {
    const big = (lv.intercooler | 0) > 0, iw = big ? hw * 1.7 : hw * 0.7, ih = big ? 0.2 : 0.12, iz = rz + 0.06, iy = big ? ry - rh / 2 + 0.06 : ry + 0.02, ix = big ? 0 : -hw * 0.45;
    if (!ctx.rear) { mk(new THREE.BoxGeometry(iw, ih, 0.06), M(big ? 'radCoreA' : 'radCore'), ix, iy, iz, icG);
      for (const s of [-1, 1]) mk(rbox(0.07, ih + 0.03, 0.08, 0.015), big ? M('polAlu') : M('castAlu'), ix + s * (iw / 2 + 0.035), iy, iz, icG);
      if (big) mk(new THREE.PlaneGeometry(0.16, 0.035), lblMat('FMIC · 600 HP', { bg: '#0d0d0f', fg: '#5fd0ff', size: 70 }), 0, iy + ih / 2 + 0.001, iz, icG, -Math.PI / 2);
      icIn = V(ix + iw / 2 + 0.035, iy + ih / 2 + 0.03, iz); icOut = V(ix - iw / 2 - 0.035, iy + ih / 2 + 0.03, iz); }
  } else if (ctx.holo && !ic && !ctx.rear) { mk(new THREE.BoxGeometry(hw * 1.7, 0.2, 0.06), M('holo'), 0, ry - rh / 2 + 0.06, rz + 0.06, icG); }
  // ---- filtre / boîte à air + conduit vers papillon ou turbo
  const al = lv.admission | 0, fside = ctx.transverse ? (ctx.gbOnRight ? 1 : -1) * -1 : 1;
  const fpos = V(fside * (hw - 0.17), top - 0.16, zf - 0.24);
  const thIn = toBay(A.inlet);
  const target = turbos.length ? toBay(turbos[0].g.localToWorld(turbos[0].inlet.clone()).applyMatrix4(new THREE.Matrix4().copy(eng.matrixWorld).invert())) : thIn;
  let fOut;
  if (al === 0) { mk(rbox(0.26, 0.15, 0.22, 0.03), M('plast'), fpos.x, fpos.y, fpos.z, adm.parent === eng ? reg('admission') : reg('admission'));
    mk(rbox(0.27, 0.02, 0.23, 0.01), M('plastGrey'), fpos.x, fpos.y + 0.03, fpos.z, reg('admission'));
    for (const s of [-1, 1]) mk(new THREE.BoxGeometry(0.03, 0.02, 0.02), M('steel'), fpos.x + s * 0.135, fpos.y + 0.03, fpos.z + 0.05, reg('admission'));
    fOut = fpos.clone().add(V(-fside * 0.13, 0.02, -0.03)); }
  else if (al === 1) { const fg = grp(reg('admission'), fpos.x, fpos.y - 0.01, fpos.z); fg.rotation.y = fside > 0 ? -Math.PI / 2 - 0.4 : Math.PI / 2 + 0.4;
    mk(cylG(0.055, 0.085, 0.17, 28, 1), M('red'), 0, 0, 0.0, fg, Math.PI / 2); for (let i = 0; i < 18; i++) { const b = mk(new THREE.BoxGeometry(0.006, 0.17, 0.006), M('rubber'), 0, 0, 0, fg, Math.PI / 2); b.position.set(Math.cos(i * TAU / 18) * 0.072, Math.sin(i * TAU / 18) * 0.072, 0); }
    cylAx(0.09, 0.09, 0.012, M('polAlu'), V(0, 0, -0.09), 'z', fg, 28); cylAx(0.06, 0.06, 0.012, M('polAlu'), V(0, 0, 0.09), 'z', fg, 28);
    fg.updateMatrixWorld(true); fOut = V(0, 0, 0.1).applyMatrix4(fg.matrix); }
  else { const fg = grp(reg('admission'), fpos.x, fpos.y, fpos.z); mk(rbox(0.26, 0.14, 0.22, 0.045, 3), M('carbon'), 0, 0, 0, fg); mk(rbox(0.19, 0.008, 0.15, 0.03), M('polAlu'), 0, 0.072, 0, fg);
    mk(new THREE.PlaneGeometry(0.15, 0.04), lblMat('COLD AIR', { bg: '#0b0b0c', fg: '#e8322b', size: 72, it: 1 }), 0, 0.0765, 0, fg, -Math.PI / 2);
    pipe(fg, [[0, -0.02, 0.11], [0, -0.03, 0.2], [0, -0.08, 0.27]], 0.04, M('carbon')); fOut = fpos.clone().add(V(-fside * 0.15, 0.03, -0.05)); }
  const inletPipeM = al === 2 ? M('carbon') : al === 1 ? M('polAlu') : M('plast');
  const midA = fOut.clone().lerp(target, 0.5).add(V(0, 0.08, 0));
  pipe(reg('admission'), [fOut, fOut.clone().lerp(midA, 0.4).add(V(0, 0.03, 0)), midA, target.clone().lerp(midA, 0.3).add(V(0, 0.02, 0)), target], al ? 0.036 : 0.04, inletPipeM, al > 0, al === 2 ? M('redSil') : M('blueSil'));
  // conduites de suralimentation : compresseur → (échangeur) → papillon
  for (const t of turbos) { const co = toBay(t.g.localToWorld(t.outlet.clone()).applyMatrix4(new THREE.Matrix4().copy(eng.matrixWorld).invert()));
    const cm = tl >= 2 ? M('polAlu') : M('hose'), cpl = tl >= 2 ? M('blueSil') : M('hose');
    const holder = ic ? reg('intercooler') : reg('turbo');
    if (icIn) { const side = Math.abs(co.x - icIn.x) < Math.abs(co.x - icOut.x) ? icIn : icOut; pipe(holder, [co, co.clone().add(V(0, 0.05, 0.02)), V(co.x, co.y + 0.03, lerp(co.z, side.z, 0.55)), V(side.x, side.y + 0.06, side.z - 0.07), side], 0.028, cm, true, cpl); t.icSide = side; }
    else pipe(holder, [co, co.clone().add(V(0, 0.1, 0)), co.clone().lerp(thIn, 0.5).add(V(0, 0.14, 0)), thIn.clone().add(V(0, 0.04, 0)), thIn], 0.03, cm, true, cpl);
    if (tl === 3) { const bp = co.clone().add(V(0, 0.09, 0)); const bov = grp(reg('turbo'), bp.x + 0.04, bp.y + 0.03, bp.z); cylAx(0.028, 0.028, 0.05, M('redAno'), V(0, 0, 0), 'y', bov, 20); cylAx(0.02, 0.02, 0.02, M('polAlu'), V(0, 0.035, 0), 'y', bov, 16); } }
  if (icOut && turbos.length) { const o2 = turbos[0].icSide === icIn ? icOut : icIn; pipe(reg('intercooler'), [o2, V(o2.x, o2.y + 0.07, o2.z - 0.07), V(lerp(o2.x, thIn.x, 0.5), thIn.y + 0.03, lerp(o2.z, thIn.z, 0.6)), thIn.clone().add(V(0, 0, 0.0)).lerp(o2, 0.12), thIn], 0.03, (lv.intercooler | 0) ? M('polAlu') : M('hose'), true, (lv.intercooler | 0) ? M('blueSil') : M('hose')); }
  // ---- boîte de vitesses (embrayage + volant visibles en écorché)
  const gb = grp(reg('boite')); eng.add(gb); gb.position.set(L / 2, 0, 0); gb.userData.slot = 'boite';
  const bl = lv.boite | 0, gbM = bl === 2 ? M('goldAno') : bl === 1 ? M('castDark') : M('castAlu');
  const bell = mk(cylG(0.2, 0.16, 0.12, 32, 1), gbM, 0.06, -0.02, 0, gb, 0, 0, -Math.PI / 2); bell.userData.bell = 1;
  bell.material = bell.material.clone(); bell.material.transparent = true; bell.material.side = THREE.DoubleSide;
  mk(rbox(0.26, 0.26, 0.24, 0.04), gbM, 0.25, -0.04, 0.0, gb);
  for (let i = 0; i < 5; i++) mk(rbox(0.012, 0.24, 0.25, 0.004), gbM, 0.15 + i * 0.05, -0.04, 0, gb);
  if (bl === 2) { const sh = grp(gb, 0.3, 0.12, 0.05); cylAx(0.03, 0.03, 0.06, M('polAlu'), V(0, 0, 0), 'y', sh, 16); mk(rbox(0.12, 0.02, 0.03, 0.008), M('blueAno'), 0.05, 0.03, 0, sh); pipe(gb, [[0.36, 0.14, 0.05], [0.42, 0.2, 0.1], [0.4, 0.26, 0.2]], 0.006, M('braid')); mk(new THREE.PlaneGeometry(0.12, 0.03), lblMat('SEQ-6', { bg: '#0b0b0c', fg: '#f2c200', size: 80, it: 1 }), 0.25, 0.0905, 0, gb, -Math.PI / 2); }
  else if (bl === 1) { cylAx(0.025, 0.025, 0.04, M('redAno'), V(0.3, 0.11, 0.06), 'y', gb, 16); }
  else cylAx(0.022, 0.022, 0.03, M('plast'), V(0.3, 0.1, 0.06), 'y', gb, 16);
  // volant moteur
  const fw = grp(reg('volant_moteur')); eng.add(fw); fw.position.set(L / 2 + 0.03, -0.02, 0); fw.userData.slot = 'volant_moteur';
  const fl = lv.volant_moteur | 0;
  cylAx(0.15, 0.15, fl ? 0.02 : 0.035, fl ? M('chrome') : M('iron'), V(0, 0, 0), 'x', fw, 40);
  const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.012, 0.008), M('steel'), 60); for (let i = 0; i < 60; i++) { const a = i * TAU / 60, o = new THREE.Object3D(); o.position.set(0, Math.cos(a) * 0.155, Math.sin(a) * 0.155); o.rotation.x = -a; o.updateMatrix(); teeth.setMatrixAt(i, o.matrix); } fw.add(teeth);
  if (fl) for (let i = 0; i < 8; i++) { const a = i * TAU / 8; cylAx(0.022, 0.022, 0.025, M('rubber'), V(0.001, Math.cos(a) * 0.09, Math.sin(a) * 0.09), 'x', fw, 16); }
  // embrayage
  const cl = grp(reg('embrayage')); eng.add(cl); cl.position.set(L / 2 + 0.07, -0.02, 0); cl.userData.slot = 'embrayage';
  const el = lv.embrayage | 0;
  if (el === 1) { cylAx(0.04, 0.04, 0.01, M('steel'), V(0, 0, 0), 'x', cl, 20); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; mk(rbox(0.012, 0.06, 0.05, 0.01), M('puck'), 0, Math.cos(a) * 0.085, Math.sin(a) * 0.085, cl, a); } }
  else if (el === 2) { for (const dx of [-0.012, 0.012]) cylAx(0.09, 0.09, 0.008, M('puck'), V(dx, 0, 0), 'x', cl, 32); }
  else cylAx(0.115, 0.115, 0.012, M('friction'), V(0, 0, 0), 'x', cl, 36);
  cylAx(0.125, 0.125, 0.02, el === 2 ? M('redAno') : M('steel'), V(0.025, 0, 0), 'x', cl, 36);
  for (let i = 0; i < 18; i++) { const a = i * TAU / 18; const f = mk(new THREE.BoxGeometry(0.004, 0.07, 0.014), M('chrome'), 0.037, Math.cos(a) * 0.06, Math.sin(a) * 0.06, cl, a); }
  // ---- calculateur
  const eg = reg('ecu'), ex = ctx.transverse ? (ctx.gbOnRight ? -1 : 1) * -(hw - 0.12) : -(hw - 0.12), ez = zr + 0.13, ey = top - 0.12, ecl = lv.ecu | 0;
  const ecg = grp(eg, ex * (ctx.transverse ? -1 : 1), ey, ez);
  if (ecl === 0) { mk(rbox(0.18, 0.05, 0.14, 0.012), M('plast'), 0, 0, 0, ecg); mk(rbox(0.06, 0.03, 0.05, 0.006), M('plastGrey'), 0.05, 0.035, -0.05, ecg); }
  else if (ecl === 1) { mk(rbox(0.16, 0.04, 0.12, 0.01), M('brushed'), 0, 0, 0, ecg); for (const s of [-1, 1]) mk(rbox(0.012, 0.05, 0.13, 0.006), M('blueAno'), s * 0.085, 0, 0, ecg); mk(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: '#3cff6a' }), 0.05, 0.022, 0.04, ecg); }
  else { mk(rbox(0.2, 0.05, 0.15, 0.01), M('redAno'), 0, 0, 0, ecg); for (let i = -4; i <= 4; i++) mk(new THREE.BoxGeometry(0.006, 0.018, 0.14), M('redAno'), i * 0.02, 0.03, 0, ecg);
    mk(rbox(0.09, 0.012, 0.055, 0.004), M('gloss'), -0.04, 0.045, 0.03, ecg); mk(new THREE.PlaneGeometry(0.08, 0.045), new THREE.MeshBasicMaterial({ map: label('AFR 12.8\n9 200 tr', { bg: '#041a10', fg: '#3cff6a', size: 46 }), toneMapped: false }), -0.04, 0.052, 0.03, ecg, -Math.PI / 2);
    for (let k = 0; k < 2; k++) mk(new THREE.BoxGeometry(0.04, 0.025, 0.03), M('yellow'), 0.05 + k * 0.045, 0.0, -0.085, ecg); }
  const harn = ecg.position.clone(), hEnd = toBay(V(L * 0.42, A.plen.y + 0.03, E.v ? 0 : A.plen.z + 0.04));
  pipe(eg, [harn.clone().add(V(0, 0, -0.08)), V(harn.x, top - 0.09, zr + 0.05), V(lerp(harn.x, hEnd.x, 0.6), top - 0.1, zr + 0.05), V(hEnd.x, hEnd.y + 0.02, lerp(zr + 0.05, hEnd.z, 0.6)), hEnd], ecl === 2 ? 0.012 : 0.01, ecl === 2 ? M('braid') : M('rubber'));
  // ---- accessoires non achetables : batterie, servo-frein, vases, boîte à fusibles
  const bx = ctx.transverse ? (ctx.gbOnRight ? -1 : 1) * (hw - 0.17) : (hasT ? 1 : -1) * (hw - 0.16), bz = ctx.transverse ? zf - 0.22 : mid + 0.04;
  const bat = grp(deco, bx, top - 0.16, bz); mk(rbox(0.24, 0.17, 0.16, 0.01), M('plast'), 0, 0, 0, bat); mk(rbox(0.245, 0.02, 0.165, 0.006), M('plastGrey'), 0, 0.09, 0, bat);
  cylAx(0.012, 0.012, 0.02, M('red'), V(0.08, 0.1, 0.05), 'y', bat, 10); cylAx(0.012, 0.012, 0.02, M('plast'), V(-0.08, 0.1, 0.05), 'y', bat, 10);
  if (!ctx.rear) { const sv = grp(deco, -fside * -(hw - 0.24), top - 0.16, zr + 0.11); cylAx(0.12, 0.12, 0.09, M('castDark'), V(0, 0, 0), 'z', sv, 36); mk(rbox(0.07, 0.06, 0.08, 0.01), M('castAlu'), 0, 0, 0.08, sv);
    mk(rbox(0.09, 0.05, 0.05, 0.015), M('milky'), 0, 0.06, 0.08, sv); cylAx(0.02, 0.02, 0.02, M('yellow'), V(0.02, 0.095, 0.08), 'y', sv, 16); }
  const ct = grp(deco, fside * (hw - 0.1), top - 0.13, mid - 0.02); mk(rbox(0.1, 0.12, 0.16, 0.03), M('milky'), 0, 0, 0, ct); cylAx(0.025, 0.025, 0.025, M('plast'), V(0, 0.07, 0.03), 'y', ct, 20);
  mk(rbox(0.1, 0.05, 0.13, 0.02), M('plast'), -fside * (hw - 0.12), top - 0.1, zr + 0.3, deco); // boîte à fusibles
  // faisceaux / durites décor
  pipe(deco, [[-hw + 0.05, top - 0.12, zr + 0.05], [-hw * 0.3, top - 0.09, zr + 0.05], [hw * 0.3, top - 0.09, zr + 0.04], [hw - 0.05, top - 0.13, zr + 0.06]], 0.012, M('rubber'));
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, slots, eng };
}

// ------------------------------------------------------------------ vue châssis (carrosserie en transparence) : freins, ressorts, différentiel, pneus, aileron
function buildChassis(ctx, lv, wheels, sgnZ) {
  const root = new THREE.Group(), slots = {}; const reg = s => { if (!slots[s]) { slots[s] = new THREE.Group(); slots[s].userData.slot = s; root.add(slots[s]); } return slots[s]; };
  const fl = lv.freins | 0, sl = lv.suspension | 0;
  for (const w of wheels) { const p = w.pos, s = Math.sign(p.x) || 1, R = w.R;
    // disque + étrier
    const dr = R * [0.6, 0.6, 0.76][fl]; const dg = grp(reg('freins'), p.x - s * 0.06, p.y, p.z);
    cylAx(dr, dr, 0.026, M('disc'), V(0, 0, 0), 'x', dg, 40);
    if (fl === 2) cylAx(dr * 0.55, dr * 0.55, 0.05, M('goldAno'), V(s * 0.015, 0, 0), 'x', dg, 32); else cylAx(dr * 0.45, dr * 0.45, 0.04, M('steel'), V(s * 0.012, 0, 0), 'x', dg, 24);
    if (fl === 1) pipe(dg, [[0, dr * 0.95, -0.02], [s * 0.05, dr * 1.25, 0.05], [s * 0.1, dr * 1.5, 0.02]], 0.007, M('braid'));
    if (fl === 2) for (let i = 0; i < 24; i++) { const a = i * TAU / 24, r = dr * (0.7 + (i % 3) * 0.08); cylAx(0.005, 0.005, 0.028, M('rubber'), V(0, Math.cos(a) * r, Math.sin(a) * r), 'x', dg, 6); }
    if (fl === 2) for (let i = 0; i < 12; i++) { const a = i * TAU / 12; mk(new THREE.BoxGeometry(0.028, 0.003, dr * 0.3), M('rubber'), 0, Math.cos(a) * dr * 0.78, Math.sin(a) * dr * 0.78, dg, -a); }
    const cal = grp(dg, 0, dr * 0.75, -0.06 * Math.sign(p.z || 1) * sgnZ); cal.rotation.x = 0.5 * Math.sign(p.z);
    mk(rbox(0.07 + (fl > 1) * 0.02, 0.06 + (fl > 1) * 0.02, 0.12 + (fl > 1) * 0.09, 0.02), [M('castDark'), M('red'), M('goldAno')][fl], 0, 0, 0, cal);
    if (fl) mk(new THREE.PlaneGeometry(0.06 + fl * 0.02, 0.02), lblMat(fl === 2 ? 'BIG BRAKE 4P' : 'SPORT', { bg: fl === 2 ? '#d6a73a' : '#c8141a', fg: fl === 2 ? '#111' : '#fff', size: 80 }), s * 0.037, 0, 0, cal, 0, s * Math.PI / 2);
    // ressort / amortisseur
    const sg = grp(reg('suspension'), p.x - s * 0.16, p.y + 0.08, p.z);
    const hh = 0.38, col = [M('rubber'), M('red'), M('red')][sl], dmp = sl === 2 ? M('blueAno') : M('steel');
    cylAx(0.028, 0.028, hh, dmp, V(0, hh / 2, 0), 'y', sg, 16);
    const pts = []; const turns = sl ? 5 : 6.5, h0 = sl === 1 ? 0.07 : 0.05, h1 = sl === 1 ? hh * 0.75 : hh * 0.88; for (let i = 0; i <= 160; i++) { const t = i / 160, a = t * turns * TAU; pts.push(V(Math.cos(a) * 0.06, h0 + t * (h1 - h0), Math.sin(a) * 0.06)); }
    mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.009, 8, false), col, 0, 0, 0, sg);
    if (sl === 2) { mk(new THREE.TorusGeometry(0.066, 0.01, 8, 24), M('goldAno'), 0, h0 - 0.01, 0, sg, Math.PI / 2); mk(new THREE.TorusGeometry(0.066, 0.01, 8, 24), M('goldAno'), 0, h0 - 0.03, 0, sg, Math.PI / 2); cylAx(0.016, 0.016, 0.03, M('redAno'), V(0, hh + 0.02, 0), 'y', sg, 12); }
    // pneus : marquage du flanc
    if (lv.pneus) { const sw = new THREE.Mesh(new THREE.RingGeometry(R * 0.72, R * 0.98, 64), new THREE.MeshBasicMaterial({ map: sidewall(lv.pneus === 2 ? 'R-COMPOUND · SEMI SLICK' : 'SPORT 240 · HIGH GRIP', lv.pneus === 2 ? '#ffffff' : '#f2c200'), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
      sw.position.set(p.x + s * (w.W / 2 + 0.004), p.y, p.z); sw.rotation.y = s * Math.PI / 2; reg('pneus').add(sw); }
    else if (ctx.holoTyre) { }
  }
  // barre antiroulis avant
  const fw = wheels.filter(w => w.front); if (fw.length === 2) { const a = fw[0].pos, b = fw[1].pos, y = a.y - 0.08, z = a.z - 0.22 * sgnZ;
    mk(tubeG([[a.x - Math.sign(a.x) * 0.15, y + 0.05, a.z - 0.02 * sgnZ], [a.x - Math.sign(a.x) * 0.25, y, z], [b.x - Math.sign(b.x) * 0.25, y, z], [b.x - Math.sign(b.x) * 0.15, y + 0.05, b.z - 0.02 * sgnZ]], lv.barres ? 0.017 : 0.012, 48, 10), lv.barres ? M('blueAno') : M('iron'), 0, 0, 0, reg('barres')); }
  // différentiel (essieu moteur)
  const dl = lv.lsd | 0, dw = wheels.filter(w => ctx.drive === 'FWD' ? w.front : !w.front); if (dw.length === 2) { const a = dw[0].pos, b = dw[1].pos, c = a.clone().lerp(b, 0.5);
    const dg = grp(reg('lsd'), c.x, c.y, c.z); mk(new THREE.SphereGeometry(0.13, 24, 16), [M('iron'), M('castDark'), M('castDark')][dl], 0, 0, 0, dg);
    const cov = cylAx(0.11, 0.11, 0.04, [M('iron'), M('gloss'), M('redAno')][dl], V(0, 0, -0.11 * sgnZ * (ctx.drive === 'FWD' ? -1 : 1)), 'z', dg, 28);
    if (dl) for (let i = -3; i <= 3; i++) mk(new THREE.BoxGeometry(0.008, 0.18, 0.04), [M('iron'), M('gloss'), M('redAno')][dl], i * 0.025, 0, cov.position.z - 0.02 * sgnZ, dg);
    for (const p of [a, b]) { const dir = p.clone().sub(c); mk(tubeG([V(0, 0, 0), dir.clone().multiplyScalar(0.92)], 0.022, 6, 10), M('steel'), 0, 0, 0, dg); } }
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return { root, slots };
}

// ------------------------------------------------------------------ découpe du capot dans la carrosserie
const CUT_GLSL = `
  { float zz = vOrig.z * uBox.w; float t = clamp((zz - uBox.y) / (uBox.z - uBox.y), 0.0, 1.0) * 3.0;
    float yc = t < 1.0 ? mix(uY.x, uY.y, t) : t < 2.0 ? mix(uY.y, uY.z, t - 1.0) : mix(uY.z, uY.w, t - 2.0);
    yc -= 0.05 + 0.3 * vOrig.x * vOrig.x;
    bool inB = abs(vOrig.x) < uBox.x && zz > uBox.y && zz < uBox.z;
  #if CUTM == 1
    if (inB && vOrig.y > uF) discard;
  #else
    if (!(inB && vOrig.y > yc)) discard;
  #endif
  }`;
function cutInject(sh, U, orig) { sh.uniforms.uOrig = { value: orig }; sh.uniforms.uBox = U.box; sh.uniforms.uY = U.y; sh.uniforms.uF = U.f;
  sh.vertexShader = 'uniform mat4 uOrig;\nvarying vec3 vOrig;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOrig = (uOrig * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = 'uniform vec4 uBox;\nuniform vec4 uY;\nuniform float uF;\nvarying vec3 vOrig;\n' + sh.fragmentShader.replace('void main() {', 'void main() {' + CUT_GLSL); }
function cutMat(base, mode, U, orig) { const c = base.clone(); c.defines = Object.assign({}, c.defines, { CUTM: mode }); c.onBeforeCompile = sh => cutInject(sh, U, orig); c.userData = {}; return c; }
function cutDepth(mode, U, orig) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.defines = { CUTM: mode }; d.onBeforeCompile = sh => cutInject(sh, U, orig); return d; }
function cutHood(car, rear) {
  const ud = car.userData, src = ud.glb || ud.body, sg = rear ? -1 : 1;
  car.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(car.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  const meshes = []; src.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.geometry.attributes.position) meshes.push(o); });
  let nose = -1e9, tail = 1e9, maxX = 0, maxY = 0;
  for (const o of meshes) { m4.multiplyMatrices(inv, o.matrixWorld); const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m4); const zz = v.z * sg; if (zz > nose) nose = zz; if (zz < tail) tail = zz; if (Math.abs(v.x) > maxX) maxX = Math.abs(v.x); if (v.y > maxY) maxY = v.y; } }
  // carte des hauteurs 2D du dessus de la carrosserie (triangles échantillonnés : les grands triangles n'ont des sommets qu'aux bords)
  const CX = 0.04, CZ = 0.02, NX = Math.ceil(2 * maxX / CX) + 1, NZ = Math.ceil((nose - tail) / CZ) + 1, H = new Float32Array(NX * NZ).fill(-1);
  const cx = x => clamp(Math.floor((x + maxX) / CX), 0, NX - 1), cz = zz => clamp(Math.floor((nose - zz) / CZ), 0, NZ - 1);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), q = new THREE.Vector3();

  for (const o of meshes) { const g = o.geometry, p = g.attributes.position; m4.multiplyMatrices(inv, o.matrixWorld); const idx = g.index ? g.index.array : null, nt = (idx ? idx.length : p.count) / 3;
    const T = new Float32Array(9);
    for (let t = 0; t < nt; t++) { const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
      a.fromBufferAttribute(p, i0).applyMatrix4(m4); b.fromBufferAttribute(p, i1).applyMatrix4(m4); c.fromBufferAttribute(p, i2).applyMatrix4(m4);
      a.toArray(T, t * 9); b.toArray(T, t * 9 + 3); c.toArray(T, t * 9 + 6);
      const ext = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), k = Math.min(24, Math.ceil(ext / 0.025));
      for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) { const u = i / k, w = j / k; q.copy(a).multiplyScalar(1 - u - w).addScaledVector(b, u).addScaledVector(c, w);
        const id = cz(q.z * sg) * NX + cx(q.x); if (q.y > H[id]) H[id] = q.y; } } }
  const hAt = (x, zz) => H[cz(zz) * NX + cx(x)];
  const topAt = zz => { let m = -1; for (let x = -0.24; x <= 0.24; x += CX) m = Math.max(m, hAt(x, zz)); return m; };
  const L = nose - tail;
  // base du pare-brise : là où le dessus remonte franchement
  let zRear = nose - 0.4 * L;
  for (let zz = nose - 0.16 * L; zz > nose - 0.5 * L; zz -= CZ) { const s0 = (topAt(zz - 0.1) - topAt(zz)) / 0.1; if (s0 > 0.42) { zRear = zz - 0.01; break; } }
  zRear = clamp(zRear, nose - 0.46 * L, nose - 0.2 * L);
  // bord avant du capot : là où le dessus plonge vers la calandre
  const hRef = topAt(zRear + 0.12); let zFront = nose - 0.05;
  for (let zz = zRear + 0.15; zz < nose; zz += CZ) { if (topAt(zz) < hRef - 0.06 - (zz - zRear) * 0.12) { zFront = zz - 0.01; break; } }
  // largeur : là où le dessus tombe sur les côtés (ailes plus basses) ou reste dans 62 % de la largeur
  let hw = maxX * 0.62; { const zm = lerp(zRear, zFront, 0.5), y0 = topAt(zm); for (let x = 0.2; x < maxX * 0.75; x += CX) { if (hAt(x, zm) < y0 - 0.09 || hAt(-x, zm) < y0 - 0.09) { hw = Math.max(0.42, x - 0.02); break; } } }
  hw = Math.min(hw, maxX * 0.66);
  const samples = [0.1, 0.3, 0.5, 0.7, 0.9].map(t => lerp(zRear, zFront, t)); const yMinTop = Math.min(...samples.map(zz => Math.min(hAt(hw * 0.8, zz), hAt(-hw * 0.8, zz), topAt(zz))));
  const floorY = 0.12;
  const hingeY = topAt(zRear + 0.03);
  const hinge = new THREE.Group(); hinge.position.set(0, hingeY, zRear * sg); car.add(hinge); hinge.updateMatrixWorld(true);
  const hInv = new THREE.Matrix4().copy(hinge.matrixWorld).invert();
  // découpe au pixel (shader) : la carrosserie perd tout ce qui est dans la boîte du capot au-dessus du plancher, la copie sur charnière ne garde que la peau du capot
  const knots = [0, 1 / 3, 2 / 3, 1].map(t => { const zz = lerp(zRear + 0.03, zFront - 0.03, t); return topAt(zz); });
  const U = { box: { value: new THREE.Vector4(hw, zRear, zFront, sg) }, y: { value: new THREE.Vector4(...knots) }, f: { value: 0.1 } };
  const hoodMeshes = [];
  for (const o of meshes) { const orig = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(orig);
    const hits = bb.max.y > 0.1 && Math.min(bb.max.x, hw) > Math.max(bb.min.x, -hw) && (sg > 0 ? bb.max.z > zRear && bb.min.z < zFront : -bb.min.z > zRear && -bb.max.z < zFront);
    if (!hits) continue;
    const base = o.material;
    o.material = cutMat(base, 1, U, orig); o.customDepthMaterial = cutDepth(1, U, orig);
    const hm = new THREE.Mesh(o.geometry, cutMat(base, 2, U, orig)); hm.material.side = THREE.DoubleSide; hm.castShadow = true; hm.customDepthMaterial = cutDepth(2, U, orig);
    hm.userData.base = base; hm.userData.orig = orig; hm.userData.U = U;
    hm.matrixAutoUpdate = false; hm.matrix.multiplyMatrices(hInv, o.matrixWorld); hinge.add(hm); hoodMeshes.push(hm); }
  // doublure du capot (tôle intérieure + isolant), sous les triangles d'origine : contour propre vu de dessous
  { const NXh = 22, NZh = 26, pos = [], uv = [], ind = [], hx = hw - 0.015, z0 = zRear + 0.015, z1 = zFront - 0.015;
    const hs = (x, zz) => { let s = 0, k = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const h = hAt(x + i * CX, zz + j * CZ); if (h > 0) { s += h; k++; } } return k ? s / k : hingeY; };
    for (let j = 0; j <= NZh; j++) for (let i = 0; i <= NXh; i++) { const u = i / NXh, w = j / NZh; let x = lerp(-hx, hx, u); const zz = lerp(z0, z1, w);
      const r = 0.09, ex = Math.max(0, Math.abs(x) - (hx - r)), ez = Math.max(0, zz - (z1 - r)); if (ex > 0 && ez > 0) { const d = Math.hypot(ex, ez); if (d > r) x = Math.sign(x) * (hx - r + ex * r / d * 0.98); }
      const y = hs(x, zz) - 0.03; pos.push(x, y, zz * sg); uv.push(u * 3, w * 3); }
    for (let j = 0; j < NZh; j++) for (let i = 0; i < NXh; i++) { const a0 = j * (NXh + 1) + i, a1 = a0 + 1, a2 = a0 + NXh + 1, a3 = a2 + 1; ind.push(a0, a2, a1, a1, a2, a3); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); lg.setIndex(ind); lg.computeVertexNormals();
    const liner = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: '#55585f', roughness: 0.9, map: T.hex(), side: THREE.DoubleSide, envMapIntensity: 0.4 }));
    liner.castShadow = true; liner.matrixAutoUpdate = false; liner.matrix.multiplyMatrices(hInv, car.matrixWorld.clone().invert().multiply(car.matrixWorld)); liner.matrix.copy(hInv).multiply(car.matrixWorld);
    hinge.add(liner); liner.userData.liner = 1; }
  return { hinge, hoodMeshes, zRear, zFront, hw, nose, tail, top: yMinTop, hingeY, maxX, sg, hAt };
}

// ------------------------------------------------------------------ interface (styles)
const CSS = `
#atl{position:fixed;inset:0;z-index:60;background:#0d0e11;opacity:0;transition:opacity .35s;font-family:Barlow,system-ui,sans-serif;color:#f4f2ee;user-select:none}
#atl.on{opacity:1}#atl canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}#atl canvas.pt{cursor:pointer}
#atl .a-top{position:absolute;left:24px;top:18px;display:flex;gap:16px;align-items:center;pointer-events:none}
#atl .a-top>*{pointer-events:auto}#atl .a-back{background:rgba(20,21,26,.85);border:1px solid rgba(255,255,255,.14);color:#fff;font:600 15px Barlow;padding:9px 16px;border-radius:8px;cursor:pointer}
#atl .a-back:hover{background:var(--acc,#ff8a1a);color:#111}
#atl .a-ttl small{display:block;font:600 11px Barlow;letter-spacing:.32em;color:var(--acc,#ff8a1a)}#atl .a-ttl b{font:italic 800 30px "Barlow Condensed",Impact,sans-serif;text-transform:uppercase}
#atl .a-coins{position:absolute;right:24px;top:20px;background:rgba(20,21,26,.85);border:1px solid rgba(255,214,90,.35);border-radius:20px;padding:6px 14px 6px 8px;font:700 17px Barlow;display:flex;gap:8px;align-items:center}
#atl .a-coin{width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#f2c200 45%,#a27800);display:inline-grid;place-items:center;font:italic 900 12px "Barlow Condensed";color:#6a4a00}
#atl .a-side{position:absolute;right:20px;top:70px;bottom:20px;width:min(380px,40vw);background:rgba(14,15,19,.9);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:16px;overflow:auto;backdrop-filter:blur(6px)}
#atl .a-grp{font:600 11px Barlow;letter-spacing:.28em;color:#8d8f96;text-transform:uppercase;margin:14px 2px 6px}
#atl .a-row{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:rgba(255,255,255,.035);border:1px solid transparent;border-left:3px solid rgba(255,255,255,.12);color:#eee;padding:8px 10px;border-radius:7px;margin:3px 0;cursor:pointer;font:600 15px Barlow}
#atl .a-row:hover,#atl .a-row.hov{background:rgba(255,255,255,.08);border-left-color:var(--acc,#ff8a1a)}#atl .a-row.sel{border-color:var(--acc,#ff8a1a);background:color-mix(in srgb,var(--acc,#ff8a1a) 18%,transparent)}
#atl .a-row span{flex:1}#atl .a-row i{font-style:normal;font-size:12px;color:#aaa}#atl .a-dots{display:flex;gap:3px}#atl .a-dots b{width:8px;height:8px;border-radius:2px;background:rgba(255,255,255,.15)}#atl .a-dots b.o{background:#8d8f96}#atl .a-dots b.e{background:var(--acc,#ff8a1a)}
#atl .a-det h3{font:italic 800 28px "Barlow Condensed",Impact,sans-serif;margin:4px 0 2px;text-transform:uppercase}#atl .a-det p{color:#a7a8ad;margin:0 0 10px;font-size:14px}
#atl .a-lv{display:block;width:100%;text-align:left;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 12px;margin:7px 0;color:#eee;cursor:pointer;font:14px Barlow;position:relative}
#atl .a-lv:hover{border-color:rgba(255,255,255,.35);background:rgba(255,255,255,.07)}#atl .a-lv.eq{border-color:var(--acc,#ff8a1a);box-shadow:inset 0 0 0 1px var(--acc,#ff8a1a)}
#atl .a-lv b{font:700 16px Barlow;display:block;padding-right:96px}#atl .a-lv small{color:#a7a8ad;display:block;margin-top:2px}#atl .a-lv em{position:absolute;right:10px;top:10px;font:700 12px Barlow;font-style:normal;padding:3px 8px;border-radius:12px;background:rgba(255,255,255,.1)}
#atl .a-lv em.buy{background:#f2c200;color:#2a2000}#atl .a-lv em.eq{background:var(--acc,#ff8a1a);color:#111}#atl .a-lv em.lock{background:transparent;color:#777;border:1px solid #444}#atl .a-lv em.own{background:#2a6b3c;color:#dfffe6}
#atl .a-msg{min-height:20px;font-size:13px;color:#ffd75a;margin:6px 0}
#atl .a-stats{position:absolute;left:24px;bottom:22px;display:flex;gap:10px}#atl .a-stats div{background:rgba(20,21,26,.85);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px 14px;min-width:86px}
#atl .a-stats small{display:block;font:600 10px Barlow;letter-spacing:.2em;color:#8d8f96;text-transform:uppercase}#atl .a-stats b{font:italic 800 24px "Barlow Condensed",Impact}#atl .a-stats i{font-style:normal;font-size:12px;margin-left:6px;color:#3cff6a}#atl .a-stats i.n{color:#ff6b5a}
#atl .a-tip{position:absolute;pointer-events:none;background:rgba(10,11,14,.92);border:1px solid var(--acc,#ff8a1a);padding:5px 10px;border-radius:6px;font:600 13px Barlow;transform:translate(14px,-130%);white-space:nowrap;display:none}
#atl .a-hint{position:absolute;left:24px;top:238px;max-width:170px;color:#a7a8ad;font-size:13px;background:rgba(14,15,19,.7);padding:6px 14px;border-radius:14px;pointer-events:none}
#atl .a-views{position:absolute;left:24px;top:80px;display:flex;flex-direction:column;gap:6px}#atl .a-views button{background:rgba(20,21,26,.85);border:1px solid rgba(255,255,255,.12);color:#ddd;font:600 13px Barlow;padding:7px 12px;border-radius:7px;cursor:pointer;text-align:left}
#atl .a-views button.on{border-color:var(--acc,#ff8a1a);color:#fff}
@media (max-width:760px){#atl .a-side{left:10px;right:10px;width:auto;top:auto;height:44vh;bottom:10px}#atl .a-stats{bottom:calc(44vh + 20px);left:10px}#atl .a-views{top:64px;left:10px}#atl .a-hint{display:none}}`;

// ------------------------------------------------------------------ l'atelier
// reflets : atelier sombre avec deux rampes de néons et une baie vitrée (pas le studio blanc du garage, trop lumineux sous le capot)
function shopEnv(renderer) {
  const sc = new THREE.Scene(), g = new THREE.SphereGeometry(40, 32, 16), col = [], c = new THREE.Color(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 40; c.set(y > 0 ? '#2a2e36' : '#0d0e11').lerp(new THREE.Color('#15171c'), 1 - Math.abs(y)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const add = (w, h, x, y, z, k, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col || '#ffffff').multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
  for (const x of [-6, 0, 6]) add(1.2, 16, x, 14, 0, 2.2); add(18, 5, 0, 6, -30, 0.9, '#cfe0ff'); add(10, 4, 28, 4, 8, 0.5, '#ffd9b0');
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(sc, 0.03); pm.dispose(); g.dispose(); return rt.texture;
}
const A = { on: false };
let R = null; // état de la session ouverte
function api() { return window.Tuning || null; }
function coins() { try { return window.ECO && ECO.W ? ECO.W.c | 0 : 0; } catch (e) { return 0; } }
const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const nf = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function open(carId, color) {
  if (R) return; const G = window.__game; if (!G) return;
  const spec = (G.CARS || []).find(c => c.id === carId); if (!spec) return;
  const Tu = api(); if (!Tu || (Tu.can && !Tu.can(carId))) return;
  if (!document.getElementById('atlCss')) { const st = document.createElement('style'); st.id = 'atlCss'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.id = 'atl';
  el.innerHTML = `<canvas></canvas><div class="a-top"><button class="a-back">← Garage</button><div class="a-ttl"><small>ATELIER · CAPOT OUVERT</small><b></b></div></div>
    <div class="a-coins"><span class="a-coin">S</span><span class="a-c"></span></div><div class="a-views"><button data-v="bay" class="on">Compartiment moteur</button><button data-v="chassis">Châssis</button><button data-v="ext">Vue d'ensemble</button></div>
    <div class="a-side"></div><div class="a-stats"></div><div class="a-tip"></div><div class="a-hint">Clique sur une pièce du moteur · glisse pour tourner · molette pour zoomer</div>`;
  document.body.appendChild(el); el.querySelector('.a-ttl b').textContent = spec.name;
  const canvas = el.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, (G.GX && G.GX.preset <= 1) ? 1 : 1.75)); renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.physicallyCorrectLights = false;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#121418'); scene.fog = new THREE.Fog('#121418', 9, 22);
  try { scene.environment = shopEnv(renderer); } catch (e) { console.warn(e); }
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#2a2620', 0.3));
  const key = new THREE.DirectionalLight('#fff6ea', 1.05); key.position.set(1.8, 6, 2.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); const sc = key.shadow.camera; sc.left = -3; sc.right = 3; sc.top = 3; sc.bottom = -3; sc.near = 1; sc.far = 14; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; scene.add(key);
  const fill = new THREE.DirectionalLight('#b9d0ff', 0.4); fill.position.set(-4, 3, -2); scene.add(fill);
  const lamp = new THREE.PointLight('#fff1d6', 0.7, 2.6, 2); scene.add(lamp); // baladeuse au-dessus du moteur
  // sol d'atelier
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshStandardMaterial({ color: '#2b2e34', roughness: 0.85, metalness: 0.05 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.16, 96), new THREE.MeshBasicMaterial({ color: '#ff8a1a', transparent: true, opacity: 0.5 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003; scene.add(ring);
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.03, 60);

  // voiture
  if (!color) { try { const se = G.sel(); if (se && se.car && se.car.id === carId) color = se.color; } catch (e) {} }
  const car = new G.Car(spec, color || spec.color, false);
  const P = { a: car.a, b: car.b, tw: car.P.tw, R: car.P.R };
  const carRoot = new THREE.Group(); scene.add(carRoot);
  const rear = spec.style === 'mid' || spec.style === 'super' || spec.engineType === 'flat6';
  const st = { spec, car, P, rear, carRoot, mesh: null, cut: null, bay: null, chassis: null, lv: {}, preview: null, hood: 0, hoodDir: 1, sel: null, hov: null, view: 'ext', t: 0 };
  R = { el, renderer, scene, camera, key, lamp, ring, st, raf: 0, cam: { yaw: 0, pitch: 0, dist: 1, ty: 0, tgt: V(0, 0.6, 0), pos: V(4, 1.6, 4), wantT: V(0, 0.6, 0), wantP: V(4, 1.6, 4) }, drag: null };
  A.on = true; window.ATELIER_ON = true;
  requestAnimationFrame(() => el.classList.add('on'));
  buildCar();
  wire(); refreshLevels(); renderSide(); sound('open');
  let last = performance.now();
  const loop = now => { if (!R) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; frame(dt); R.raf = requestAnimationFrame(loop); };
  R.raf = requestAnimationFrame(loop);
  const rs = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; rs(); R.onResize = rs; addEventListener('resize', rs);
  R.onModel = e => { if (R && e.detail === spec.id && R.st.mesh && !R.st.mesh.userData.glb) buildCar(); }; addEventListener('carmodel', R.onModel);
  R.onTuning = e => { if (!e.detail || e.detail.car === spec.id) { refreshLevels(); rebuild(); renderSide(); } }; addEventListener('tuning', R.onTuning);
}

function buildCar() {
  const s = R.st; if (s.mesh) { s.carRoot.remove(s.mesh); }
  const m = window.CarModels.build(s.spec, s.car.color, Object.assign({}, s.P));
  if (m.userData.blob) m.userData.blob.visible = false;
  s.mesh = m; s.carRoot.add(m); s.cut = null; s.bay = null; s.chassis = null; s.ghost = false;
  tryCut();
}
function tryCut() {
  const s = R.st, ud = s.mesh.userData;
  if (!ud.glb && window.CarModels.GLB && window.CarModels.GLB[s.spec.id]) return; // le modèle 3D arrive (événement 'carmodel')
  // copie des matériaux (pour la transparence en vue châssis sans toucher au garage/course)
  (ud.glb || ud.body).traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(x => x.clone()) : o.material.clone(); });
  s.cut = cutHood(s.mesh, s.rear);
  s.paint = null; (ud.glb || ud.body).traverse(o => { if (!s.paint && o.isMesh && o.material && o.material.name === 'PAINT') s.paint = o.material; });
  const pc = s.paint && !s.paint.map ? s.paint.color.clone() : new THREE.Color(s.car.color).convertSRGBToLinear();
  s.bayPaint = new THREE.MeshStandardMaterial({ color: pc.clone().multiplyScalar(0.72), roughness: 0.5, metalness: 0.3, envMapIntensity: 0.6 });
  s.wheels = (ud.wheels || []).map(w => { w.piv.updateMatrixWorld(true); const p = new THREE.Vector3(); w.piv.getWorldPosition(p); s.mesh.worldToLocal(p); return { pos: p, front: w.front, R: s.P.R || 0.31, W: 0.22 }; });
  rebuild(); setView('ext', true); setTimeout(() => { if (R && R.st === s) { setHood(1); setTimeout(() => { if (R && R.st === s && s.view === 'ext') setView('bay'); }, 650); } }, 500);
}
function bayCtx(lv) {
  const s = R.st, c = s.cut, Tu = api() || {}, sw = (lv.swap | 0) > 0 && Tu.SWAPS ? Tu.SWAPS[s.spec.id] : null;
  const E = engineInfo(sw ? sw.engineType : s.spec.engineType, sw ? sw.turbo : s.spec.turbo, s.spec);
  if (E.rot) E.rotors = sw && /tri|20b/i.test(sw.n || '') ? 3 : 2;
  const transverse = s.spec.drive === 'FWD' || s.spec.style === 'mid';
  const zr = c.zRear + 0.02, zf = c.zFront - 0.12, len = zf - zr, floorY = Math.max(0.12, (s.P.R || 0.3) - 0.12);
  const top = c.top - 0.02;
  let L = E.rot ? 0.17 * E.rotors + 0.04 : (E.v ? E.n / 2 : E.n) * E.p + 0.07; L += 0.15;
  const avail = transverse ? (c.hw * 2 - 0.12) / (L + 0.42) : (len - 0.25) / (L + 0.1), hAvail = (top - floorY + 0.12) / 0.7;
  const engScale = clamp(Math.min(avail, hAvail, 1.2), 0.55, 1.2);
  const wz = s.wheels && s.wheels.length ? s.wheels.filter(w => w.front !== s.rear).map(w => w.pos.z * c.sg) : [];
  const towerZ = clamp(wz.length ? wz.reduce((a, b) => a + b, 0) / wz.length : zr + len * 0.4, zr + 0.1, zf - 0.15);
  return { hw: c.hw, zr, zf, top, floor: floorY, E, transverse, engScale, towerZ, rear: s.rear, holo: true, gbOnRight: false, drive: s.spec.drive };
}
function rebuild() {
  const s = R.st; if (!s.cut) return;
  const lv = Object.assign({}, s.lv, s.preview || {});
  // carrosserie : capot carbone / ouïes (allègement), aileron (aéro)
  const al = lv.allegement | 0;
  s.cut.hoodMeshes.forEach(h => { const b = h.userData.base, want = al >= 2 && b.name === 'PAINT' ? 'carbon' : 'orig'; if (h.userData.skin !== want) { h.userData.skin = want; h.material = cutMat(want === 'carbon' ? M('carbon') : b, 2, h.userData.U, h.userData.orig); h.material.side = THREE.DoubleSide; } });
  if (s.extra) { s.mesh.remove(s.extra); } s.extra = new THREE.Group(); s.mesh.add(s.extra);
  if (al >= 3) { const c = s.cut, hg = s.cut.hinge; for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const z = (c.zFront - c.zRear) * (0.35 + i * 0.045); mk(new THREE.BoxGeometry(0.26, 0.012, 0.018), M('gloss'), sx * c.hw * 0.45, 0.012 - z * 0.06, z * 0.98 * c.sg, hg, -0.25 * c.sg).userData.louver = 1; } }
  for (const o of [...s.cut.hinge.children]) if (o.userData.louver && al < 3) s.cut.hinge.remove(o);
  if (al < 3) for (const o of [...s.cut.hinge.children]) if (o.userData.louver) s.cut.hinge.remove(o);
  if (lv.aero) { const tail = s.cut.tail * s.cut.sg, y = 1.12, w = s.cut.maxX * 1.7; const wg = grp(s.extra, 0, y, tail + 0.22 * Math.sign(-tail)); wg.userData.slot = 'aero';
    const blade = mk(rbox(w, 0.025, 0.28, 0.012), M('carbon'), 0, 0.17, 0, wg, 0.12 * Math.sign(-tail)); for (const sx of [-1, 1]) { mk(rbox(0.012, 0.16, 0.36, 0.005), M('carbon'), sx * w / 2, 0.17, 0, wg); mk(rbox(0.03, 0.2, 0.08, 0.01), M('gloss'), sx * w * 0.32, 0.06, 0, wg); } }
  // compartiment moteur
  if (s.bay) { s.mesh.remove(s.bay.root); disposeTree(s.bay.root); }
  const ctx = bayCtx(lv); s.ctx = ctx;
  s.bay = buildBay(ctx, lv, s.bayPaint); if (s.rear) s.bay.root.rotation.y = Math.PI; s.mesh.add(s.bay.root);
  // vue châssis
  if (s.chassis) { s.mesh.remove(s.chassis.root); disposeTree(s.chassis.root); }
  s.chassis = buildChassis(ctx, lv, s.wheels || [], 1); s.mesh.add(s.chassis.root); s.chassis.root.visible = s.view === 'chassis' || (s.sel && !BAY_SLOTS.has(s.sel));
  // matériaux propres à chaque pièce (surbrillance)
  for (const part of [s.bay, s.chassis]) part.root.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); } });
  if (s.extra) s.extra.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
  highlight();
}
function disposeTree(o) { o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); } }); }
function slotOf(o) { for (let p = o; p; p = p.parent) { if (p.userData && p.userData.slot) return p.userData.slot; if (p.userData && p.userData.deco) return null; } return null; }
function meshesOf(slot) { const s = R.st, out = []; for (const part of [s.bay, s.chassis, { root: s.extra }]) if (part && part.root) part.root.traverse(o => { if (o.isMesh && slotOf(o) === slot) out.push(o); }); return out; }
function highlight() {
  const s = R.st; const hs = s.hov, ss = s.sel, pulse = 0.5 + 0.5 * Math.sin(s.t * 5);
  for (const part of [s.bay, s.chassis, { root: s.extra }]) if (part && part.root) part.root.traverse(o => { if (!o.isMesh || !o.material.emissive) return; const sl = slotOf(o);
    const k = sl && sl === hs && !s.preview ? 0.16 : 0; o.material.emissive.setRGB(k * 1.0, k * 0.5, k * 0.1); });
  // écorché du carter d'embrayage
  if (s.bay) s.bay.root.traverse(o => { if (o.userData.bell) { const open = ss === 'embrayage' || ss === 'volant_moteur' || hs === 'embrayage' || hs === 'volant_moteur'; o.material.opacity = open ? 0.18 : 1; o.material.depthWrite = !open; } });
}
function setHood(dir) { const s = R.st; s.hoodDir = dir; if (dir > 0) sound('latch'); }
function frame(dt) {
  const s = R.st; s.t += dt; const c = R.cam;
  // capot : même courbe que la 106 (aller 1,33 s)
  s.hood = clamp(s.hood + s.hoodDir * dt / HOOD_T, 0, 1);
  if (s.cut) s.cut.hinge.rotation.x = -s.cut.sg * HOOD_ANG * hoodEase(s.hood);
  if (s.view === 'chassis' || (s.sel && !BAY_SLOTS.has(s.sel) && s.sel !== 'aero')) ghost(true); else ghost(false);
  if (s.chassis) s.chassis.root.visible = s.ghostOn;
  // caméra amortie
  c.tgt.x = damp(c.tgt.x, c.wantT.x, 4, dt); c.tgt.y = damp(c.tgt.y, c.wantT.y, 4, dt); c.tgt.z = damp(c.tgt.z, c.wantT.z, 4, dt);
  c.pos.x = damp(c.pos.x, c.wantP.x, 3.2, dt); c.pos.y = damp(c.pos.y, c.wantP.y, 3.2, dt); c.pos.z = damp(c.pos.z, c.wantP.z, 3.2, dt);
  const off = c.pos.clone().sub(c.tgt), sph = new THREE.Spherical().setFromVector3(off); sph.theta += c.yaw; sph.phi = clamp(sph.phi + c.pitch, 0.08, 1.52); sph.radius *= c.dist;
  R.camera.position.copy(c.tgt).add(new THREE.Vector3().setFromSpherical(sph)); R.camera.lookAt(c.tgt);
  R.lamp.position.set(c.tgt.x, c.tgt.y + 0.9, c.tgt.z + 0.2);
  R.ring.material.opacity = 0.35 + 0.15 * Math.sin(s.t * 2);
  if (s.sel || s.hov) highlight();
  R.renderer.render(R.scene, R.camera);
}
function ghost(on) { const s = R.st; if (s.ghostOn === on || !s.mesh) return; s.ghostOn = on; const ud = s.mesh.userData;
  const set = o => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.userData.t0 == null) { m.userData.t0 = m.transparent; m.userData.o0 = m.opacity; m.userData.d0 = m.depthWrite; }
      m.transparent = on || m.userData.t0; m.opacity = on ? Math.min(m.userData.o0, 0.14) : m.userData.o0; m.depthWrite = on ? false : m.userData.d0; m.needsUpdate = true; } };
  (ud.glb || ud.body).traverse(set); if (s.cut) s.cut.hinge.traverse(set); if (s.bay) s.bay.root.traverse(o => { if (o.isMesh && slotOf(o) === null) o.visible = !on; });
  for (const w of ud.wheels || []) w.piv.traverse(o => { if (o.isMesh && o.visible) { for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.userData.t0 == null) { m.userData.t0 = m.transparent; m.userData.o0 = m.opacity; } m.transparent = on || m.userData.t0; m.opacity = on ? 0.35 : m.userData.o0; m.needsUpdate = true; } } }); }

// ------------------------------------------------------------------ caméra
function bayTarget() { const s = R.st, c = s.ctx; if (!c) return V(0, 0.7, 1.2); const zz = (c.zr + c.zf) / 2; return V(0, c.top - 0.2, zz * s.cut.sg); }
function setView(v, snap) {
  const s = R.st, c = R.cam; s.view = v; R.el.querySelectorAll('.a-views button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  c.yaw = 0; c.pitch = 0; c.dist = 1; const sg = s.cut ? s.cut.sg : 1;
  if (v === 'ext') { c.wantT.set(0, 0.55, 0.3 * sg); c.wantP.set(3.4, 1.55, 3.9 * sg); }
  else if (v === 'bay') { const t = bayTarget(); c.wantT.copy(t); c.wantP.copy(t).add(V(0, 1.32, 0.62 * sg)); }
  else if (v === 'chassis') { const w = (s.wheels || []).find(w => w.front && w.pos.x > 0) || { pos: V(0.75, 0.3, 1.3) }; c.wantT.copy(w.pos).add(V(-0.35, 0.05, -0.25 * sg)); c.wantP.copy(w.pos).add(V(2.3, 0.75, 1.45 * sg)); }
  if (snap) { c.tgt.copy(c.wantT); c.pos.copy(c.wantP); }
}
function focus(slot) {
  const s = R.st, c = R.cam; const ms = meshesOf(slot);
  if (!BAY_SLOTS.has(slot) || (slot === 'boite' || slot === 'embrayage' || slot === 'volant_moteur') && !s.ctx.transverse) {
    if (slot === 'aero') { setView('ext'); return; }
    const box = new THREE.Box3(); ms.forEach(m => box.expandByObject(m)); s.view = 'chassis'; R.el.querySelectorAll('.a-views button').forEach(b => b.classList.toggle('on', b.dataset.v === 'chassis'));
    const t = box.isEmpty() ? V(0, 0.4, 0) : box.getCenter(new THREE.Vector3()); if (slot === 'freins' || slot === 'pneus' || slot === 'suspension') { const w = (s.wheels || []).find(w => w.front && w.pos.x > 0); if (w) t.copy(w.pos).add(V(-0.08, 0.06, 0)); }
    c.yaw = 0; c.pitch = 0; c.dist = 1; c.wantT.copy(t); c.wantP.copy(t).add(V(1.6, 0.8, 1.0 * s.cut.sg)); return; }
  if (s.view !== 'bay') setView('bay');
  const box = new THREE.Box3(); ms.forEach(m => { m.updateMatrixWorld(true); box.expandByObject(m); }); if (box.isEmpty()) return;
  const t = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const bt = bayTarget(); c.wantT.copy(t.clone().lerp(bt, 0.35));
  const d = clamp(size * 1.6 + 0.45, 0.75, 1.35); c.wantP.copy(c.wantT).add(V((t.x - bt.x) * 0.6, 0.92 * d, 0.5 * d * s.cut.sg)); c.yaw = 0; c.pitch = 0; c.dist = 1;
}

// ------------------------------------------------------------------ données de tuning
function refreshLevels() { const s = R.st, Tu = api(); s.parts = []; s.lv = {};
  try { s.parts = Tu.parts(s.spec.id) || []; } catch (e) { console.warn(e); }
  for (const p of s.parts) s.lv[p.slot || p.id] = p.equipped | 0;
  try { const st = Tu.stats(s.spec.id); s.baseEngine = st && st.stock && st.stock.engineName ? 'Moteur ' + st.stock.engineName + ', ' + st.stock.hp + ' ch.' : null; } catch (e) {} }
function partOf(slot) { return (R.st.parts || []).find(p => (p.slot || p.id) === slot); }
function statsHtml() { const Tu = api(); let st = null; try { st = Tu.stats ? Tu.stats(R.st.spec.id) : null; } catch (e) {} if (!st) return '';
  const a = st.stock || {}, b = st.tuned || {}; const row = (k, lab, unit, neg) => { if (b[k] == null && a[k] == null) return ''; const v = b[k] != null ? b[k] : a[k], d = (v - (a[k] || v)); const good = neg ? d < 0 : d > 0;
    return `<div><small>${lab}</small><b>${nf(v)}</b> ${unit}${Math.abs(d) >= 1 ? `<i class="${good ? '' : 'n'}">${d > 0 ? '+' : '−'}${nf(Math.abs(d))}</i>` : ''}</div>`; };
  return (b.engineName ? `<div><small>Moteur</small><b style="font-size:18px">${esc(b.engineName)}</b></div>` : '') + row('hp', 'Puissance', 'ch') + row('torque', 'Couple', 'Nm') + row('kg', 'Masse', 'kg', 1) + (b.t100 ? `<div><small>0-100</small><b>${String(b.t100.toFixed(1)).replace('.', ',')}</b> s${a.t100 && Math.abs(b.t100 - a.t100) >= 0.05 ? `<i class="${b.t100 < a.t100 ? '' : 'n'}">${b.t100 < a.t100 ? '−' : '+'}${Math.abs(b.t100 - a.t100).toFixed(1).replace('.', ',')}</i>` : ''}</div>` : ''); }
function renderSide() {
  const s = R.st, side = R.el.querySelector('.a-side'); R.el.querySelector('.a-c').textContent = nf(coins()); R.el.querySelector('.a-stats').innerHTML = statsHtml();
  if (!s.sel) {
    let h = '<div class="a-det"><h3>Pièces</h3><p>Choisis une pièce ici ou clique directement dessus dans le moteur.</p></div>', g0 = null;
    for (const p of s.parts || []) { const sl = p.slot || p.id, g = p.grp || 'Pièces'; if (g !== g0) { h += `<div class="a-grp">${esc(g)}</div>`; g0 = g; }
      const n = (p.niveaux || []).length, eq = p.equipped | 0, ow = p.owned | 0;
      h += `<button class="a-row${s.hov === sl ? ' hov' : ''}" data-s="${sl}"><span>${esc(p.nom || SLOT_FR[sl] || sl)}</span><i>${eq ? 'Niv. ' + eq : 'Origine'}</i><em class="a-dots">${Array.from({ length: n }, (_, i) => `<b class="${i < eq ? 'e' : i < ow ? 'o' : ''}"></b>`).join('')}</em></button>`; }
    side.innerHTML = h;
  } else {
    const sl = s.sel, p = partOf(sl) || { niveaux: [] }, eq = p.equipped | 0, ow = p.owned | 0, des = DESIGN[sl] || [];
    let h = `<button class="a-back" data-back="1">← Toutes les pièces</button><div class="a-det"><h3>${p.nom || SLOT_FR[sl] || sl}</h3><p>${BAY_SLOTS.has(sl) && !(R.st.ctx && !R.st.ctx.transverse && ['boite', 'embrayage', 'volant_moteur'].includes(sl)) ? 'Survole un niveau pour voir la pièce montée dans le moteur.' : 'Vue châssis : la carrosserie passe en transparence.'}</p></div>`;
    const lvls = [{ lvl: 0, nom: (sl === 'swap' ? 'Moteur d\'origine' : des[0]) || 'Origine', prix: 0, desc: sl === 'swap' ? (R.st.baseEngine || 'Pièce d\'origine.') : 'Pièce d\'origine.' }].concat(p.niveaux || []);
    for (const n of lvls) { const L = n.lvl | 0, owned = L === 0 || ow >= L || n.owned, eqd = eq === L, locked = !owned && L > ow + 1;
      const tag = eqd ? '<em class="eq">Monté</em>' : owned ? '<em class="own">Monter</em>' : locked ? '<em class="lock">Niv. ' + (L - 1) + ' requis</em>' : `<em class="buy">${nf(n.prix || 0)} S</em>`;
      h += `<button class="a-lv${eqd ? ' eq' : ''}" data-l="${L}"><b>${L ? 'Niv. ' + L + ' · ' : ''}${esc(n.nom || des[L] || '')}</b><small>${esc(n.desc || '')}</small>${tag}</button>`; }
    h += '<div class="a-msg"></div>'; side.innerHTML = h;
  }
}
async function act(L) {
  const s = R.st, sl = s.sel, Tu = api(), p = partOf(sl); if (!p) return; const msg = R.el.querySelector('.a-msg');
  const ow = p.owned | 0, n = (p.niveaux || []).find(x => (x.lvl | 0) === L);
  try {
    if (L === 0 || ow >= L || (n && n.owned)) { if ((p.equipped | 0) === L) return; await Tu.equip(s.spec.id, sl, L); sound('wrench'); }
    else if (L > ow + 1) { if (msg) msg.textContent = 'Achète d\'abord le niveau ' + (L - 1) + '.'; return; }
    else { if (coins() < (n.prix || 0)) { if (msg) msg.textContent = 'Pas assez de speedcoins.'; sound('nope'); return; }
      const ok = await Tu.buy(s.spec.id, sl, L); if (!ok) { if (msg) msg.textContent = 'Achat refusé.'; sound('nope'); return; } sound('buy'); }
  } catch (e) { console.warn(e); if (msg) msg.textContent = 'Erreur : ' + (e.message || e); return; }
  s.preview = null; refreshLevels(); rebuild(); renderSide(); focus(sl);
}
function wire() {
  const el = R.el, cv = el.querySelector('canvas'), tip = el.querySelector('.a-tip'), ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  el.querySelector('.a-back').onclick = close;
  el.querySelectorAll('.a-views button').forEach(b => b.onclick = () => { R.st.sel = null; R.st.preview = null; rebuild(); renderSide(); setView(b.dataset.v); });
  const side = el.querySelector('.a-side');
  side.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.back) { R.st.sel = null; R.st.preview = null; rebuild(); renderSide(); setView(R.st.view === 'chassis' ? 'chassis' : 'bay'); return; }
    if (b.dataset.s) { select(b.dataset.s); return; }
    if (b.dataset.l != null) act(+b.dataset.l); });
  side.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) { R.st.hov = b.dataset.s; highlight(); }
    if (b.dataset.l != null && R.st.sel) { const L = +b.dataset.l; if (((R.st.preview || {})[R.st.sel]) !== L) { R.st.preview = { [R.st.sel]: L }; rebuild(); } } });
  side.addEventListener('mouseleave', () => { R.st.hov = null; if (R.st.preview) { R.st.preview = null; rebuild(); } highlight(); });
  const pick = e => { const r = cv.getBoundingClientRect(); nd.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(nd, R.camera);
    const s = R.st, objs = []; for (const part of [s.bay, s.ghostOn ? s.chassis : null, { root: s.extra }]) if (part && part.root && part.root.visible) part.root.traverse(o => { if (o.isMesh && o.visible) objs.push(o); });
    const hit = ray.intersectObjects(objs, false).find(h => slotOf(h.object) && (!h.object.material.opacity || h.object.material.opacity > 0.2 || h.object.material === undefined)); return hit ? slotOf(hit.object) : null; };
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.abs(dx) + Math.abs(dy) > 4) down.moved = true; if (down.moved) { R.cam.yaw = clamp(R.cam.yaw - dx * 0.006, -1.6, 1.6); R.cam.pitch = clamp(R.cam.pitch - dy * 0.004, -0.9, 0.6); down.x = e.clientX; down.y = e.clientY; } return; }
    const sl = R.st.hood > 0.6 ? pick(e) : null; if (sl !== R.st.hov) { R.st.hov = sl; highlight(); side.querySelectorAll('.a-row').forEach(b => b.classList.toggle('hov', b.dataset.s === sl)); }
    cv.classList.toggle('pt', !!sl); tip.style.display = sl ? 'block' : 'none'; if (sl) { const p = partOf(sl); tip.textContent = (p && p.nom || SLOT_FR[sl] || sl) + ' · ' + ((p && p.equipped) ? 'Niv. ' + p.equipped : 'Origine'); tip.style.left = e.clientX + 'px'; tip.style.top = e.clientY + 'px'; } });
  cv.addEventListener('pointerup', e => { if (down && !down.moved) { const sl = pick(e); if (sl && partOf(sl)) select(sl); } down = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); R.cam.dist = clamp(R.cam.dist * (e.deltaY > 0 ? 1.08 : 0.92), 0.45, 2.2); }, { passive: false });
  R.onKey = e => { if (!R || R.closing) return; if (e.code === 'Escape') { e.stopPropagation(); if (R.st.sel) { R.st.sel = null; R.st.preview = null; rebuild(); renderSide(); setView('bay'); } else close(); } }; addEventListener('keydown', R.onKey, true);
}
function select(sl) { const s = R.st; s.sel = sl; s.preview = null; rebuild(); renderSide(); focus(sl); sound('tick'); }
function close() {
  if (!R || R.closing) return; const r = R; r.closing = true; r.st.sel = null; r.st.preview = null; r.el.querySelector('.a-side').style.opacity = '0.4';
  r.st.hoodDir = -1; setView('ext'); // le capot se referme (même courbe, à l'envers), puis claque
  setTimeout(() => sound('close'), HOOD_T * 1000 * Math.max(0.2, r.st.hood) - 60);
  setTimeout(() => { r.el.classList.remove('on'); }, HOOD_T * 1000 * Math.max(0.2, r.st.hood) + 200);
  setTimeout(() => { cancelAnimationFrame(r.raf); removeEventListener('resize', r.onResize); removeEventListener('carmodel', r.onModel); removeEventListener('tuning', r.onTuning); removeEventListener('keydown', r.onKey, true);
    try { if (r.st.bay) disposeTree(r.st.bay.root); if (r.st.chassis) disposeTree(r.st.chassis.root); r.renderer.dispose(); if (r.renderer.forceContextLoss) r.renderer.forceContextLoss(); } catch (e) {}
    r.el.remove(); if (R === r) { R = null; A.on = false; window.ATELIER_ON = false; } try { window.dispatchEvent(new CustomEvent('atelier-close')); } catch (e) {} }, HOOD_T * 1000 * Math.max(0.2, r.st.hood) + 600);
}
// petits bruits mécaniques (Web Audio, synthétisés)
let AC = null;
function sound(k) { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime, o = AC.createGain(); o.connect(AC.destination);
  const noise = (d, f, q, g) => { const b = AC.createBuffer(1, AC.sampleRate * d, AC.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3); const s = AC.createBufferSource(); s.buffer = b; const bf = AC.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f; bf.Q.value = q; const gg = AC.createGain(); gg.gain.value = g; s.connect(bf); bf.connect(gg); gg.connect(o); s.start(t); };
  const tone = (f, d, g, ty) => { const s = AC.createOscillator(), gg = AC.createGain(); s.type = ty || 'sine'; s.frequency.value = f; gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(gg); gg.connect(o); s.start(t); s.stop(t + d); };
  o.gain.value = 0.5;
  if (k === 'latch') { noise(0.08, 1800, 4, 0.9); setTimeout(() => sound('strut'), 120); }
  else if (k === 'strut') { const s = AC.createOscillator(), g = AC.createGain(); s.type = 'sawtooth'; s.frequency.setValueAtTime(90, AC.currentTime); s.frequency.linearRampToValueAtTime(60, AC.currentTime + 1.2); g.gain.setValueAtTime(0.0001, AC.currentTime); g.gain.linearRampToValueAtTime(0.03, AC.currentTime + 0.2); g.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 1.3); s.connect(g); g.connect(o); s.start(); s.stop(AC.currentTime + 1.35); }
  else if (k === 'close') { noise(0.18, 400, 1.2, 1.4); }
  else if (k === 'tick') { noise(0.03, 3200, 6, 0.4); }
  else if (k === 'wrench') { for (let i = 0; i < 4; i++) setTimeout(() => { if (AC) { const tt = AC.currentTime; const s = AC.createBufferSource(), b = AC.createBuffer(1, 1200, AC.sampleRate), a = b.getChannelData(0); for (let j = 0; j < a.length; j++) a[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / a.length, 4); s.buffer = b; const bf = AC.createBiquadFilter(); bf.type = 'highpass'; bf.frequency.value = 2500; s.connect(bf); bf.connect(o); s.start(tt); } }, i * 90); }
  else if (k === 'buy') { tone(880, 0.12, 0.15, 'triangle'); setTimeout(() => sound('wrench'), 120); }
  else if (k === 'nope') { tone(180, 0.18, 0.12, 'square'); } } catch (e) {} }

Object.assign(A, { open, close, _snap() { if (R) { R.cam.tgt.copy(R.cam.wantT); R.cam.pos.copy(R.cam.wantP); R.st.hood = R.st.hoodDir > 0 ? 1 : 0; } }, _build: { buildBay, buildChassis, cutHood, engineInfo } }); Object.defineProperty(A, 'state', { get: () => R });
window.Atelier = A;
})();
