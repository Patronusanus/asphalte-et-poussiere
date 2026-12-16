// Asphalte & Poussière : customisation esthétique des voitures (peinture, livrées, jantes, aileron, kits carrosserie, vitres, néons, assiette) + presets.
// Purement visuel : la physique ne change pas. Fonctionne sur les vrais modèles 3D (.glb) comme sur les carrosseries procédurales de secours.
// Branchements (patches/custo.py, marqueur CUSTO) : game.js makeCarMesh → Custo.pre(c) / Custo.decorate(c, root) ; cars3d.js attachGLB → Custo.glb(root) ;
// net.js myInfo → Custo.info() (présence p.cu) et voiture distante → c.netLook ; eco.js priceOf/rules → Custo.priceOf / Custo.ruleItems.
// API pour le race pass : Custo.items(), Custo.item(id), Custo.owned(id), Custo.passItems('s1'), Custo.label(id), Custo.swatch(id), Custo.open(carId).
(() => {
'use strict';
const G = window.__game; if (!G || !window.THREE || !window.CarModels) return;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const nf = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const HEX = /^[0-9a-f]{6}$/;

// ------------------------------------------------------------------ catalogue
// k = clé courte (présence réseau), price 0 = offert, pass = exclusif race pass (pas de prix, crédité par passe.js dans l'inventaire)
const CAT = [
  // finitions de peinture
  { id: 'cos_paint_brillant', t: 'paint', k: 'br', name: 'Brillant', price: 0, f: { me: 0.15, ro: 0.2, cc: 1 }, d: 'Vernis classique, reflets nets.' },
  { id: 'cos_paint_metal', t: 'paint', k: 'me', name: 'Métallisé', price: 0, f: { me: 0.62, ro: 0.3, cc: 1 }, d: 'Paillettes métalliques sous le vernis.' },
  { id: 'cos_paint_satin', t: 'paint', k: 'sa', name: 'Satiné', price: 0, f: { me: 0.35, ro: 0.5, cc: 0.2 }, d: 'Entre le brillant et le mat.' },
  { id: 'cos_paint_mat', t: 'paint', k: 'ma', name: 'Mat', price: 300, f: { me: 0.08, ro: 0.82, cc: 0 }, d: 'Aucun reflet, look covering.' },
  { id: 'cos_paint_nacre', t: 'paint', k: 'na', name: 'Nacré', price: 600, f: { me: 0.4, ro: 0.24, cc: 1, fx: 1 }, d: 'Reflets irisés sur les arêtes.' },
  { id: 'cos_paint_cameleon', t: 'paint', k: 'ca', name: 'Caméléon', price: 1200, f: { me: 0.6, ro: 0.24, cc: 1, fx: 2 }, two: 1, d: 'Change de couleur selon l’angle (couleur 2).' },
  { id: 'cos_paint_chrome', t: 'paint', k: 'ch', name: 'Chrome', price: 2000, f: { me: 1, ro: 0.05, cc: 0.4, lift: 1 }, d: 'Miroir teinté de ta couleur.' },
  { id: 'cos_paint_holo', t: 'paint', k: 'ho', name: 'Holographique', pass: 's1', f: { me: 0.85, ro: 0.16, cc: 1, fx: 3 }, d: 'Arc-en-ciel qui défile avec la lumière.' },
  { id: 'cos_paint_magma', t: 'paint', k: 'mg', name: 'Magma', pass: 's1', f: { me: 0.1, ro: 0.7, cc: 0.3, fx: 4 }, d: 'Roche sombre et fissures de lave incandescentes.' },
  { id: 'cos_paint_chromenoir', t: 'paint', k: 'cn', name: 'Chrome fumé noir', pass: 's1', f: { me: 1, ro: 0.13, cc: 0.6, fix: '1b1c21' }, d: 'Chrome noir fumé.' },
  // livrées (couleur 2)
  { id: 'cos_livery_aucune', t: 'livery', k: 'no', name: 'Unie', price: 0, n: 0 },
  { id: 'cos_livery_bandes', t: 'livery', k: 'bd', name: 'Doubles bandes', price: 0, n: 1, d: 'Deux bandes racing de l’avant à l’arrière.' },
  { id: 'cos_livery_centrale', t: 'livery', k: 'ce', name: 'Bande centrale', price: 0, n: 2 },
  { id: 'cos_livery_bicolore', t: 'livery', k: 'bi', name: 'Bas de caisse bicolore', price: 0, n: 3 },
  { id: 'cos_livery_toit', t: 'livery', k: 'to', name: 'Toit contrasté', price: 200, n: 4 },
  { id: 'cos_livery_laterale', t: 'livery', k: 'la', name: 'Bande latérale', price: 300, n: 5 },
  { id: 'cos_livery_degrade', t: 'livery', k: 'dg', name: 'Dégradé', price: 600, n: 6, d: 'Fondu de la couleur 1 vers la couleur 2.' },
  { id: 'cos_livery_camo', t: 'livery', k: 'cm', name: 'Camouflage digital', price: 800, n: 7 },
  { id: 'cos_livery_flammes', t: 'livery', k: 'fl', name: 'Flammes', price: 900, n: 8 },
  { id: 'cos_livery_s1', t: 'livery', k: 's1', name: 'Damier Saison 1', pass: 's1', n: 9, d: 'Damier qui se dissout vers l’avant.' },
  // jantes
  { id: 'cos_rim_origine', t: 'rim', k: 'or0', name: 'D’origine', price: 0, r: 'stock', d: 'Les jantes du modèle. Leur couleur se change en dessous.' },
  { id: 'cos_rim_sport', t: 'rim', k: 'sp', name: '6 branches course', price: 0, r: 'sport', m: 'sport', w: 0.954, hb: -0.178 },
  { id: 'cos_rim_multi', t: 'rim', k: 'mu', name: 'Multi-rayons', price: 0, r: 'multi', m: 'multi', w: 1.079, hb: -0.038 },
  { id: 'cos_rim_retro', t: 'rim', k: 're', name: 'Rétro 8 branches', price: 0, r: 'sport', m: 'retro', w: 1.034, hb: 0.084 },
  { id: 'cos_rim_star', t: 'rim', k: 'st', name: 'Étoile à rebord riveté', price: 0, r: 'multi', m: 'star', w: 0.956, hb: -0.308 },
  { id: 'cos_rim_rallye', t: 'rim', k: 'ra', name: 'Rallye ajourées', price: 300, r: 'rallye', m: 'rallye', w: 0.968, hb: 0.334 },
  { id: 'cos_rim_aero', t: 'rim', k: 'ae', name: 'Disques aéro', price: 500, r: 'aero', m: 'aero', w: 0.87, hb: 0.168 },
  { id: 'cos_rim_mesh', t: 'rim', k: 'ms', name: 'Rayons en Y', price: 600, r: 'mesh', m: 'mesh', w: 0.804, hb: 0.24 },
  { id: 'cos_rim_yspoke', t: 'rim', k: 'ys', name: 'Fines croisées', price: 0, r: 'mesh', m: 'yspoke', w: 0.938, hb: 0.048 },
  { id: 'cos_rim_concave', t: 'rim', k: 'cc', name: 'Concaves 10 rayons', price: 0, r: 'multi', m: 'concave', w: 0.955, hb: 0.145 },
  { id: 'cos_rim_deep', t: 'rim', k: 'dp', name: 'Deep dish 3 pièces', price: 800, r: 'deep', m: 'deep', w: 1.12, hb: 0.257 },
  { id: 'cos_rim_turbine', t: 'rim', k: 'tu', name: 'Turbine', pass: 's1', r: 'turbine', m: 'turbine', w: 1.286, hb: 0.042 },
  { id: 'cos_rim_or', t: 'rim', k: 'go', name: 'Croisillons dorés', pass: 's1', r: 'mesh', m: 'or', w: 1.222, hb: 0.408, gold: 1 },
  // aileron
  { id: 'cos_wing_origine', t: 'wing', k: 'o', name: 'D’origine', price: 0 },
  { id: 'cos_wing_aucun', t: 'wing', k: 'x', name: 'Sans aileron', price: 0, d: 'Retire l’aileron d’origine.' },
  { id: 'cos_wing_becquet', t: 'wing', k: 'lp', name: 'Becquet', price: 0 },
  { id: 'cos_wing_ducktail', t: 'wing', k: 'dk', name: 'Ducktail', price: 300 },
  { id: 'cos_wing_touge', t: 'wing', k: 'tg', name: 'Aileron sur pieds', price: 500, m: 'w_touge', px: 0.31 },
  { id: 'cos_wing_swan', t: 'wing', k: 'sw', name: 'Col de cygne', price: 1200 },
  { id: 'cos_wing_gt', t: 'wing', k: 'gt', name: 'Aileron GT carbone', pass: 's1', m: 'w_gt', px: 0.15 },
  // kits carrosserie
  { id: 'cos_kit_origine', t: 'kit', k: 'o', name: 'D’origine', price: 0 },
  { id: 'cos_kit_lame', t: 'kit', k: 'lm', name: 'Lame avant', price: 0 },
  { id: 'cos_kit_street', t: 'kit', k: 'st', name: 'Street (lame, bas de caisse, diffuseur)', price: 600 },
  { id: 'cos_kit_rallye', t: 'kit', k: 'rl', name: 'Rallye (bavettes, rampe de phares)', price: 400 },
  { id: 'cos_kit_wide', t: 'kit', k: 'wd', name: 'Wide body riveté', price: 1500, d: 'Élargisseurs d’ailes + kit Street, voies élargies.' },
  { id: 'cos_kit_s1', t: 'kit', k: 's1', name: 'Kit élargi « Saison 1 »', pass: 's1', d: 'Wide body, canards, filets couleur 2.' },
  // vitres
  { id: 'cos_glass_origine', t: 'glass', k: 'o', name: 'D’origine', price: 0, g: null },
  { id: 'cos_glass_leger', t: 'glass', k: 'l', name: 'Teinte légère', price: 0, g: [0.62, '20262c'] },
  { id: 'cos_glass_fonce', t: 'glass', k: 'f', name: 'Teinte foncée', price: 200, g: [0.86, '0c0e11'] },
  { id: 'cos_glass_limo', t: 'glass', k: 'm', name: 'Limousine', price: 400, g: [0.96, '050607'] },
  { id: 'cos_glass_iridium', t: 'glass', k: 'i', name: 'Iridium bleuté', price: 700, g: [0.82, '0b2a4a'], iri: 1 },
  // néons sous caisse
  { id: 'cos_neon_aucun', t: 'neon', k: 'o', name: 'Aucun', price: 0 },
  { id: 'cos_neon', t: 'neon', k: 'n', name: 'Néons sous caisse', price: 800, d: 'Halo coloré sous la voiture, visible de tous en ligne.' },
];
const BY = new Map(CAT.map(x => [x.id, x]));
// aileron d'origine : retirable proprement seulement sur ces modèles (vérifié au rendu) ; sur les autres modèles à aileron, on garde celui d'origine
const WING_CUT = new Set(['strada', 'kitsune', 's15']);
const WINGED = new Set(['lynx', 'hayate', 'mirage', 'celica', 'lionne', 'granit', 'sable', 'taiga', 'quattro', 'cayman', 'r8lms', 'hgt3', 'r32', 'onesixty', 'nova', 'boreal', 'impreza', 'stratos']);
const wingFree = id => !WINGED.has(id);
const TYPES = { paint: 'Peinture', livery: 'Livrée', rim: 'Jantes', wing: 'Aileron', kit: 'Carrosserie', glass: 'Vitres', neon: 'Néons' };
const DEF = { p: 'cos_paint_brillant', l: 'cos_livery_aucune', r: 'cos_rim_origine', w: 'cos_wing_origine', k: 'cos_kit_origine', g: 'cos_glass_origine', n: 'cos_neon_aucun', c: '', c2: '111214', rk: '', ca: 'e8322b', nc: '00e5ff', wc: 0, h: 0, cb: 0 };
const SLOT_OF = { paint: 'p', livery: 'l', rim: 'r', wing: 'w', kit: 'k', glass: 'g', neon: 'n' };
const PALETTE = ['e8322b', 'b3141c', 'ff7a1a', 'ffcc33', 'f2f2f2', 'c9ccd1', '8d939c', '4a4e57', '1c1d21', '050506', '2f6fe0', '0b3d91', '00b3d6', '1f8a70', '2fd06a', '5a6e2a', '7a2be2', 'ff5fa2', 'c69c6d', '6b3b1e'];
const RIMCOL = ['', 'c9ccd1', 'e8e9eb', '6b6e75', '2a2c31', '0d0d0f', 'f4f4f4', 'b08d57', 'd9b44a', 'e8322b', '2f6fe0'];
const NEONCOL = ['00e5ff', '2f6fe0', '7a2be2', 'ff2bd6', 'e8322b', 'ff7a1a', 'ffe14a', '2fff7a', 'ffffff'];
const WFIN = ['Carbone', 'Couleur caisse', 'Noir satiné'];

const ls = { get(k, d) { try { const v = localStorage.getItem('ap_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('ap_' + k, JSON.stringify(v)); } catch (e) {} } };
const store = ls.get('custo', null) || { looks: {}, presets: [] };
if (!store.looks) store.looks = {}; if (!Array.isArray(store.presets)) store.presets = [];
function save() { ls.set('custo', store); }

function owned(id) { const it = BY.get(id); if (!it) return false; if (!it.pass && !it.price) return true; try { return !!(window.ECO && ECO.owns(id)); } catch (e) { return false; } }
function priceOf(id) { const it = BY.get(id); return it && !it.pass && it.price > 0 ? it.price : null; }
function norm(l) { // look complet et valide
  const o = Object.assign({}, DEF);
  if (l && typeof l === 'object') for (const k in DEF) if (l[k] != null) o[k] = l[k];
  for (const t in SLOT_OF) { const s = SLOT_OF[t], it = BY.get(o[s]); if (!it || it.t !== t) o[s] = DEF[s]; }
  if (l && l.rk == null && l.rc && String(l.rc).toLowerCase() !== 'c9ccd1') o.rk = l.rc; // ancienne clé (couleur des jantes perso)
  for (const k of ['c', 'c2', 'rk', 'ca', 'nc']) { o[k] = String(o[k] || '').toLowerCase().replace('#', ''); if (!HEX.test(o[k])) o[k] = k === 'c' || k === 'rk' ? '' : DEF[k]; }
  o.wc = clamp(o.wc | 0, 0, 2); o.h = clamp(Math.round(+o.h || 0), 0, 6); o.cb = clamp(Math.round(+o.cb || 0), 0, 8);
  return o;
}
function ownedOnly(l) { const o = norm(l); for (const t in SLOT_OF) { const s = SLOT_OF[t]; if (!owned(o[s])) o[s] = DEF[s]; } return o; }
function getLook(carId) { return ownedOnly(store.looks[carId]); }
function setLook(carId, look) { store.looks[carId] = ownedOnly(look); save(); fire(carId); }
function isDefault(l) { const o = norm(l); return Object.keys(DEF).every(k => o[k] === DEF[k]); }
function fire(carId) { try { dispatchEvent(new CustomEvent('carlook', { detail: carId })); } catch (e) {} try { dispatchEvent(new CustomEvent('custo', { detail: carId })); } catch (e) {} }

// encodage compact (présence réseau, codes de presets) : « p.me|c.e8322b|… »
function enc(l) { const o = norm(l), out = [];
  for (const k in DEF) { if (o[k] === DEF[k]) continue; const it = BY.get(o[k]); out.push(k + '.' + (it ? it.k : o[k])); }
  return out.join('|'); }
function dec(s) { const o = {}; if (typeof s !== 'string' || s.length > 400) return norm(o);
  for (const part of s.split('|')) { const i = part.indexOf('.'); if (i < 1) continue; let k = part.slice(0, i); const v = part.slice(i + 1); if (k === 'rc') { if (v === 'c9ccd1') continue; k = 'rk'; } if (!(k in DEF)) continue;
    const t = Object.keys(SLOT_OF).find(x => SLOT_OF[x] === k);
    if (t) { const it = CAT.find(x => x.t === t && x.k === v); if (it) o[k] = it.id; } else o[k] = v; }
  return norm(o); }

// ------------------------------------------------------------------ matériaux
let TIER_OVR = null;
function tier() { if (TIER_OVR != null) return TIER_OVR; const g = G.GX; return g && g.mat != null ? g.mat : 2; }
function lin(hex) { return new THREE.Color('#' + hex).convertSRGBToLinear(); }
const TEX = {};
function canvasTex(key, w, h, draw, rep) { if (TEX[key]) return TEX[key]; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; if (rep) t.repeat.set(rep, rep); return (TEX[key] = t); }
const carbonTex = () => canvasTex('carbon', 64, 64, (g, w, h) => { g.fillStyle = '#121316'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const on = (x + y) % 2 === 0, gr = g.createLinearGradient(x * 8, y * 8, x * 8 + (on ? 8 : 0), y * 8 + (on ? 0 : 8)); gr.addColorStop(0, '#16171a'); gr.addColorStop(0.5, '#2a2c32'); gr.addColorStop(1, '#131417'); g.fillStyle = gr; g.fillRect(x * 8 + 0.5, y * 8 + 0.5, 7, 7); } }, 1);
const glowTex = () => canvasTex('neon', 128, 256, (g, w, h) => { const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = Math.max(0, Math.abs(x - w / 2 + 0.5) / (w / 2) - 0.55) / 0.45, dy = Math.max(0, Math.abs(y - h / 2 + 0.5) / (h / 2) - 0.72) / 0.28, d = Math.min(1, Math.hypot(dx, dy)), a = Math.pow(1 - d, 2.2) * (d > 0 ? 1 : 0.55);
    const i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255; }
  g.putImageData(im, 0, 0); });
function mkMat(o, t) { // matériau au bon niveau graphique (0 Lambert, 1 Standard, 2 Physique) : simplify() de game.js le laisse tel quel
  t = t == null ? tier() : t;
  if (t === 0) { const m = new THREE.MeshLambertMaterial({ color: o.color, map: o.map || null, emissive: o.emissive || 0x000000, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity, side: o.side || THREE.FrontSide, depthWrite: o.depthWrite !== false });
    if (o.me > 0.5) m.color.multiplyScalar(0.75); return m; }
  const p = { color: o.color, map: o.map || null, metalness: o.me || 0, roughness: o.ro == null ? 0.5 : o.ro, envMapIntensity: o.env || 1, emissive: o.emissive || 0x000000, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity, side: o.side || THREE.FrontSide, depthWrite: o.depthWrite !== false };
  if (t === 1 || !THREE.MeshPhysicalMaterial) return new THREE.MeshStandardMaterial(p);
  return new THREE.MeshPhysicalMaterial(Object.assign(p, { clearcoat: o.cc || 0, clearcoatRoughness: 0.05 }));
}
// injection : position « voiture » (attribut cpos) pour les livrées, les effets de peinture et la découpe de l'aileron d'origine
const GLSL_FUN = `
varying vec3 vCp; uniform vec4 uDim; uniform float uYmax; uniform vec3 uC2; uniform float uLiv; uniform vec4 uCut; uniform sampler2D uCutT;
float cuH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float cuN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cuH(i), cuH(i + vec3(1,0,0)), f.x), mix(cuH(i + vec3(0,1,0)), cuH(i + vec3(1,1,0)), f.x), f.y), mix(mix(cuH(i + vec3(0,0,1)), cuH(i + vec3(1,0,1)), f.x), mix(cuH(i + vec3(0,1,1)), cuH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float cuStep(float e, float x) { float w = max(fwidth(x), 1e-4); return smoothstep(e - w, e + w, x); }
vec4 cuLivery(vec3 p) { // x = position latérale (-1..1), y = arrière→avant (0..1), z = hauteur (0..1) ; renvoie (masque couleur 2, assombrissement)
  vec3 q = vec3(p.x / uDim.x, (p.z - uDim.y) / max(0.1, uDim.z - uDim.y), (p.y - uDim.w) / max(0.1, uYmax - uDim.w));
  float L = uLiv, s = abs(q.x), m = 0.0, dk = 0.0;
  if (L < 1.5) m = cuStep(0.07, s) * (1.0 - cuStep(0.2, s));
  else if (L < 2.5) m = 1.0 - cuStep(0.17, s);
  else if (L < 3.5) m = 1.0 - cuStep(0.33, q.z);
  else if (L < 4.5) m = cuStep(0.8, q.z);
  else if (L < 5.5) m = cuStep(0.55, s) * cuStep(0.4, q.z) * (1.0 - cuStep(0.475, q.z));
  else if (L < 6.5) m = smoothstep(0.7, 0.2, q.y);
  else if (L < 7.5) { float a = cuH(floor(p * 7.0)), b = cuH(floor(p * 3.5) + 7.0); m = b > 0.55 ? 1.0 : 0.0; dk = a > 0.62 ? 0.45 : 0.0; }
  else if (L < 8.5) { float d = 1.0 - q.y, b = 0.2 + 0.26 * pow(0.5 + 0.5 * sin(q.z * 26.0 + 1.3), 2.5) + 0.05 * cuN(p * 9.0); m = (1.0 - cuStep(b, d)) * (1.0 - cuStep(0.78, q.z)); dk = -0.35 * smoothstep(b - 0.12, b, d) * m; }
  else { float sq = 0.11, c = mod(floor(p.x / sq) + floor(p.y / sq) + floor(p.z / sq), 2.0), r = cuH(floor(p / sq)); m = c * (1.0 - step(0.3 + 0.25 * r, q.y)); }
  return vec4(m, dk, 0.0, 0.0);
}`;
// découpe : boîte au-dessus de l'arrière + hauteur de coupe par colonne (texture), pour suivre la forme du coffre ou du hayon
const CUT_GLSL = 'if (vCp.x > uCut.x && vCp.x < uCut.y && vCp.z > uCut.z && vCp.z < uCut.w) { float ch = texture2D(uCutT, vec2((vCp.x - uCut.x) / (uCut.y - uCut.x), (vCp.z - uCut.z) / (uCut.w - uCut.z))).r; if (ch < 0.99 && vCp.y > ch * 2.4) discard; }';
function inject(m, o) { // o : { liv, fx, cut }
  const D = {}; if (o.liv) D.CU_LIV = 1; if (o.fx) D.CU_FX = o.fx; if (o.cut) D.CU_CUT = 1;
  m.defines = Object.assign({}, m.defines, D); m.extensions = Object.assign({}, m.extensions, { derivatives: true });
  const U = m.userData.cuU = { uDim: { value: new THREE.Vector4(1, -2, 2, 0) }, uYmax: { value: 1.3 }, uC2: { value: new THREE.Color() }, uLiv: { value: 0 }, uCut: { value: new THREE.Vector4(0, 0, 0, 0) }, uCutT: { value: null } };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec3 cpos;\nvarying vec3 vCp;\nvarying vec3 vCuN;\nvarying vec3 vCuV;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCp = cpos;').replace('#include <project_vertex>', '#include <project_vertex>\nvCuN = normalize(normalMatrix * objectNormal); vCuV = -mvPosition.xyz;');
    sh.fragmentShader = 'varying vec3 vCuN;\nvarying vec3 vCuV;\n' + GLSL_FUN + '\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n#ifdef CU_CUT\n' + CUT_GLSL + '\n#endif')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef CU_LIV\n{ vec4 lv = cuLivery(vCp); diffuseColor.rgb = mix(diffuseColor.rgb, uC2, lv.x) * (1.0 - lv.y); }\n#endif')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#if defined(CU_FX)
{ vec3 vw = normalize(vCuV); float fr = 1.0 - clamp(abs(dot(normalize(vCuN), vw)), 0.0, 1.0);
#if CU_FX == 1
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, 0.94, 1.12) + vec3(0.1, 0.08, 0.14), fr * fr);
#elif CU_FX == 2
  diffuseColor.rgb = mix(diffuseColor.rgb, uC2, smoothstep(0.12, 0.8, fr));
#elif CU_FX == 3
  vec3 hc = 0.5 + 0.5 * cos(6.2831 * (fr * 1.6 + dot(vCp, vec3(0.05, 0.09, 0.04)) + vec3(0.0, 0.33, 0.67)));
  diffuseColor.rgb = mix(vec3(0.78, 0.8, 0.84), hc, 0.25 + 0.6 * smoothstep(0.05, 0.7, fr));
#elif CU_FX == 4
  float n = cuN(vCp * 6.0) * 0.65 + cuN(vCp * 15.0) * 0.35, cr = 1.0 - smoothstep(0.0, 0.045, abs(n - 0.5));
  diffuseColor.rgb = mix(vec3(0.045, 0.035, 0.03), vec3(0.11, 0.07, 0.05), cuN(vCp * 30.0)) * (1.0 - cr);
  totalEmissiveRadiance += vec3(1.0, 0.32, 0.04) * cr * 1.6 + vec3(0.5, 0.08, 0.0) * smoothstep(0.42, 0.5, n) * (1.0 - smoothstep(0.5, 0.58, n)) * 0.4;
#endif
}
#endif`);
  };
  m.customProgramCacheKey = () => 'cu' + JSON.stringify(D);
  return U;
}
function cutDepthMat(U) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.defines = { CU_CUT: 1 };
  d.onBeforeCompile = sh => { sh.uniforms.uCut = U.uCut; sh.uniforms.uCutT = U.uCutT;
    sh.vertexShader = 'attribute vec3 cpos;\nvarying vec3 vCp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCp = cpos;');
    sh.fragmentShader = 'varying vec3 vCp; uniform vec4 uCut; uniform sampler2D uCutT;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + CUT_GLSL); };
  d.customProgramCacheKey = () => 'cudepth'; return d; }

// ------------------------------------------------------------------ analyse de la carrosserie (dans le repère de la voiture)
const relM = (o, root) => { const m = new THREE.Matrix4(), inv = new THREE.Matrix4(); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert(); return m.multiplyMatrices(inv, o.matrixWorld); };
function bodyMeshes(tgt) { const out = []; tgt.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position && !o.userData.cuPart) out.push(o); }); return out; }
const AN = new Map(); // clé : géométries → analyse
const CS = 0.04, YB = 0.03, NY = 80; // cellule 4 cm, tranches de 3 cm, 2,4 m de haut
function analyze(root, tgt) {
  const meshes = bodyMeshes(tgt); if (!meshes.length) return null;
  const key = meshes.map(m => m.geometry.uuid).join(',') + '|' + (tgt.parent && tgt.parent.userData ? '' : '');
  const mats = meshes.map(m => relM(m, root));
  const mk = key + mats.map(m => m.elements.map(v => v.toFixed(3)).join(',')).join(';');
  if (AN.has(mk)) return AN.get(mk);
  // boîte englobante
  const box = new THREE.Box3(), v = V3(0, 0, 0);
  meshes.forEach((m, i) => { const p = m.geometry.attributes.position; for (let k = 0; k < p.count; k += 3) { v.fromBufferAttribute(p, k).applyMatrix4(mats[i]); box.expandByPoint(v); } });
  const x0 = Math.min(box.min.x, -box.max.x) - CS, nx = Math.ceil(-x0 * 2 / CS) + 1, z0 = box.min.z - CS, nz = Math.ceil((box.max.z - z0) / CS) + 2;
  const top = new Float32Array(nx * nz).fill(-9), bot = new Float32Array(nx * nz).fill(9), occ = new Uint8Array(nx * nz * NY);
  const put = (x, y, z) => { const ix = Math.floor((x - x0) / CS), iz = Math.floor((z - z0) / CS); if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return; const c = iz * nx + ix;
    if (y > top[c]) top[c] = y; if (y < bot[c]) bot[c] = y; const iy = Math.floor(y / YB); if (iy >= 0 && iy < NY) occ[c * NY + iy] = 1; };
  const a = V3(0, 0, 0), b = V3(0, 0, 0), c = V3(0, 0, 0);
  meshes.forEach((m, i) => { const g = m.geometry, p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count, M = mats[i];
    for (let t = 0; t + 2 < n; t += 3) {
      a.fromBufferAttribute(p, idx ? idx.getX(t) : t).applyMatrix4(M); b.fromBufferAttribute(p, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(M); c.fromBufferAttribute(p, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(M);
      const L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), s = Math.min(40, Math.ceil(L / 0.025));
      for (let u = 0; u <= s; u++) for (let w = 0; w <= s - u; w++) { const fu = u / s, fw = w / s, fv = 1 - fu - fw; put(a.x * fv + b.x * fu + c.x * fw, a.y * fv + b.y * fu + c.y * fw, a.z * fv + b.z * fu + c.z * fw); } } });
  const cell = (x, z) => { const ix = Math.floor((x - x0) / CS), iz = Math.floor((z - z0) / CS); return ix < 0 || iz < 0 || ix >= nx || iz >= nz ? -1 : iz * nx + ix; };
  const X = ix => x0 + (ix + 0.5) * CS, Z = iz => z0 + (iz + 0.5) * CS;
  const A = { box, x0, z0, nx, nz, top, bot, occ, cell, X, Z };
  A.topAt = (x, z, r) => { r = r || 0.06; let y = -9; for (let dx = -r; dx <= r + 1e-6; dx += CS) for (let dz = -r; dz <= r + 1e-6; dz += CS) { const k = cell(x + dx, z + dz); if (k >= 0 && top[k] > y) y = top[k]; } return y; };
  A.halfAt = (z, yMin) => { let h = 0; const iz = Math.floor((z - z0) / CS); for (let d = -1; d <= 1; d++) { const r = iz + d; if (r < 0 || r >= nz) continue; for (let ix = 0; ix < nx; ix++) { const k = r * nx + ix; if (top[k] > (yMin || -1)) h = Math.max(h, Math.abs(X(ix)) + CS / 2); } } return h; };
  // toit : point haut au milieu de la voiture
  const zm = (box.min.z + box.max.z) / 2; let roof = 0; for (let iz = 0; iz < nz; iz++) if (Math.abs(Z(iz) - zm) < 0.7) for (let ix = 0; ix < nx; ix++) { const k = iz * nx + ix; if (Math.abs(X(ix)) < 0.4 && top[k] > roof) roof = top[k]; }
  A.roof = roof || box.max.y; A.half = Math.max(-box.min.x, box.max.x); A.ymin = Math.max(0, box.min.y);
  // extrémités de la caisse « basse » (pare-chocs), sans aileron ni pièces qui dépassent en hauteur
  let zlo = 9, zhi = -9; const yl = A.ymin + (A.roof - A.ymin) * 0.45;
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) { const k = iz * nx + ix; if (bot[k] < yl && top[k] > -8) { const z = Z(iz); if (z < zlo) zlo = z; if (z > zhi) zhi = z; } }
  A.zlo = zlo < 8 ? zlo - CS / 2 : box.min.z; A.zhi = zhi > -8 ? zhi + CS / 2 : box.max.z;
  A.halfMid = A.halfAt(zm, A.ymin + 0.1) || A.half;
  // hauteur du dessus en (x, z), en ignorant ce qui est au-dessus de la découpe d'aileron
  A.deckAt = (x, z, r, cut) => { if (!cut) return A.topAt(x, z, r); r = r || 0.06; let y = -9;
    for (let dx = -r; dx <= r + 1e-6; dx += CS) for (let dz = -r; dz <= r + 1e-6; dz += CS) { const xx = x + dx, zz = z + dz, k = cell(xx, zz); if (k < 0) continue;
      const ci = Math.floor((xx - cut.x0) / CS), cj = Math.floor((zz - cut.z0) / CS), hc = ci >= 0 && cj >= 0 && ci < cut.gx && cj < cut.gz ? cut.H[cj * cut.gx + ci] : -1;
      if (hc >= 0) { for (let iy = Math.min(NY - 1, Math.floor(hc / YB)); iy >= 0; iy--) if (occ[k * NY + iy]) { y = Math.max(y, (iy + 1) * YB); break; } }
      else if (top[k] > y) y = top[k]; }
    return y; };
  AN.set(mk, A); if (AN.size > 30) AN.delete(AN.keys().next().value); return A;
}
// aileron d'origine : colonnes à l'arrière où une couche mince flotte au-dessus d'une surface (coffre, lunette) séparée par du vide
function wingCut(A, P) {
  if (A.wing !== undefined) return A.wing;
  const zR = -P.b, deckMin = P.R * 1.55, cols = [];
  for (let iz = 0; iz < A.nz; iz++) { const z = A.Z(iz); if (z > zR + 0.15) continue;
    for (let ix = 0; ix < A.nx; ix++) { const c = iz * A.nx + ix, base = c * NY, runs = [];
      for (let y = NY - 1; y >= 0; y--) if (A.occ[base + y]) { let y0 = y; while (y0 > 0 && A.occ[base + y0 - 1]) y0--; runs.push([y0, y]); y = y0; }
      if (!runs.length || runs[0][1] - runs[0][0] > 6) continue;
      // aile à plusieurs plans : on descend tant que les couches minces sont rapprochées
      let i = 0; while (i + 1 < runs.length && runs[i][0] - runs[i + 1][1] - 1 <= 2 && runs[i + 1][1] - runs[i + 1][0] <= 6) i++;
      if (i + 1 >= runs.length) continue;
      const gap = runs[i][0] - runs[i + 1][1] - 1, d = runs[i + 1][1] + 1;
      if (gap < 3 || d * YB < deckMin) continue;
      cols.push({ x: A.X(ix), z, t0: runs[i][0], top: runs[0][1], d }); } }
  A.wing = null; if (cols.length < 18) return null;
  // la vraie aile = la grappe la plus haute (le dessus du coffre peut aussi passer le test)
  const hs = cols.map(c => c.t0).sort((a, b) => a - b), ref = hs[Math.floor(hs.length * 0.85)];
  let keep = cols.filter(c => Math.abs(c.t0 - ref) <= 6); if (keep.length < 14) return null;
  // bande de corde (≤ 0,5 m en z) qui couvre le plus de largeur
  let best = null, bn = 0; for (const c0 of keep) { const xs = new Set(); for (const c of keep) if (c.z >= c0.z && c.z <= c0.z + 0.6) xs.add(Math.round(c.x / CS)); if (xs.size > bn) { bn = xs.size; best = c0.z; } }
  keep = keep.filter(c => c.z >= best - 0.02 && c.z <= best + 0.62); if (bn * CS < A.halfMid * 1.1) return null;
  let xa = 9, xb = -9, za = 9, zb = -9, cy = 0, wy = 9;
  for (const c of keep) { xa = Math.min(xa, c.x); xb = Math.max(xb, c.x); za = Math.min(za, c.z); zb = Math.max(zb, c.z); cy = Math.max(cy, c.d * YB); wy = Math.min(wy, c.t0 * YB); }
  if (xb - xa < 0.5) return null;
  // hauteur de coupe par colonne : juste au-dessus de la surface sous l'aile ; étendue de 2 cellules (pieds, dérives)
  const X0 = xa - 0.14, Z0 = za - 0.14, gx = Math.ceil((xb - xa + 0.28) / CS) + 1, gz = Math.ceil((zb - za + 0.28) / CS) + 1, H = new Float32Array(gx * gz).fill(-1);
  for (const c of keep) { const i = Math.round((c.x - X0) / CS - 0.5), j = Math.round((c.z - Z0) / CS - 0.5); if (i >= 0 && j >= 0 && i < gx && j < gz) H[j * gx + i] = Math.max(H[j * gx + i], c.d * YB + 0.012); }
  for (let it = 0; it < 3; it++) { const H2 = H.slice(); for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { if (H[j * gx + i] >= 0) continue; let m = -1; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < gx && jj < gz) m = Math.max(m, H[jj * gx + ii]); } H2[j * gx + i] = m; } H.set(H2); }
  const data = new Uint8Array(gx * gz * 4); for (let k = 0; k < gx * gz; k++) { const v = H[k] < 0 ? 255 : Math.min(250, Math.round(H[k] / 2.4 * 255)); data[k * 4] = data[k * 4 + 1] = data[k * 4 + 2] = v; data[k * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, gx, gz, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  A.wing = { x0: X0, x1: X0 + gx * CS, z0: Z0, z1: Z0 + gz * CS, y: cy, tex, H, gx, gz };
  return A.wing;
}

// ------------------------------------------------------------------ jantes procédurales
const GEO = new Map();
function ring(pts, r, a0, a1, n) { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); } }
function holes(design, rr) {
  const H = [], TAU = Math.PI * 2;
  const sector = (N, rIn, rOut, sw, twist) => { for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, pts = [], steps = 10;
      for (let k = 0; k <= steps; k++) { const r = rOut, tw = (twist || 0); pts.push(new THREE.Vector2(Math.cos(a0 + sw / r + tw + (a1 - a0 - 2 * sw / r) * k / steps) * r, Math.sin(a0 + sw / r + tw + (a1 - a0 - 2 * sw / r) * k / steps) * r)); }
      for (let k = steps; k >= 0; k--) { const r = rIn, span = Math.max(0.02, a1 - a0 - 2 * sw / r); pts.push(new THREE.Vector2(Math.cos(a0 + sw / r + span * k / steps) * r, Math.sin(a0 + sw / r + span * k / steps) * r)); }
      H.push(pts); } };
  const circ = (N, rc, rh, n) => { for (let i = 0; i < N; i++) { const a = i / N * TAU + TAU / N / 2, cx = Math.cos(a) * rc, cy = Math.sin(a) * rc, pts = []; for (let k = n; k >= 0; k--) { const b = k / n * TAU; pts.push(new THREE.Vector2(cx + Math.cos(b) * rh, cy + Math.sin(b) * rh)); } H.push(pts); } };
  if (design === 'sport') sector(5, rr * 0.34, rr * 0.86, rr * 0.13);
  else if (design === 'multi') sector(10, rr * 0.32, rr * 0.88, rr * 0.045);
  else if (design === 'deep') sector(6, rr * 0.3, rr * 0.74, rr * 0.1);
  else if (design === 'rallye') circ(6, rr * 0.58, rr * 0.2, 20);
  else if (design === 'aero') { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, pts = []; ring(pts, rr * 0.82, a, a + 0.42, 6); ring(pts, rr * 0.66, a + 0.42, a, 6); H.push(pts.reverse()); } }
  else if (design === 'turbine') { const N = 14; for (let i = 0; i < N; i++) { const a = i / N * TAU, pts = [], st = 8; for (let k = 0; k <= st; k++) { const r = rr * (0.3 + 0.56 * k / st), tw = 0.75 * k / st; pts.push(new THREE.Vector2(Math.cos(a + tw) * r, Math.sin(a + tw) * r)); }
      for (let k = st; k >= 0; k--) { const r = rr * (0.3 + 0.56 * k / st), tw = 0.75 * k / st + (TAU / N) * (0.5 + 0.12 * k / st); pts.push(new THREE.Vector2(Math.cos(a + tw) * r, Math.sin(a + tw) * r)); } H.push(pts.reverse()); } }
  else if (design === 'mesh') { const N = 10, rIn = rr * 0.33, rOut = rr * 0.86, rM = (rIn + rOut) / 2;
    for (let i = 0; i < 2 * N; i++) { const a0 = i / (2 * N) * TAU, a1 = (i + 1) / (2 * N) * TAU, am = (a0 + a1) / 2, out = i % 2 === 0;
      const P = out ? [[rOut, a0], [rOut, a1], [rM * 0.92, am]] : [[rIn, a0], [rM * 1.08, am], [rIn, a1]];
      const cx = P.reduce((s, p) => s + Math.cos(p[1]) * p[0], 0) / 3, cy = P.reduce((s, p) => s + Math.sin(p[1]) * p[0], 0) / 3, k = 0.62;
      const pts = P.map(p => new THREE.Vector2(cx + (Math.cos(p[1]) * p[0] - cx) * k, cy + (Math.sin(p[1]) * p[0] - cy) * k)); H.push(out ? pts.reverse() : pts); }
    sector(5, rr * 0.18, rr * 0.3, rr * 0.05); }
  return H;
}
function faceGeo(design, rr, depth) {
  const key = 'f' + design + rr.toFixed(3) + depth; if (GEO.has(key)) return GEO.get(key);
  const sh = new THREE.Shape(); sh.absarc(0, 0, rr * (design === 'deep' ? 0.76 : 0.97), 0, Math.PI * 2, false);
  for (const h of holes(design, rr)) sh.holes.push(new THREE.Path(h));
  const bore = new THREE.Path(); bore.absarc(0, 0, rr * 0.09, 0, Math.PI * 2, true); sh.holes.push(bore);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 36 });
  g.rotateY(Math.PI / 2); // extrusion le long de +x (vers l'extérieur)
  GEO.set(key, g); return g;
}
function tireGeo(R, rr, tw) { const key = 't' + R.toFixed(3) + rr.toFixed(3) + tw.toFixed(3); if (GEO.has(key)) return GEO.get(key);
  const h = tw / 2, rb = Math.min(0.04, (R - rr) * 0.4), pts = [new THREE.Vector2(rr, -h * 0.92)];
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + k / 6 * Math.PI / 2; pts.push(new THREE.Vector2(R - rb + Math.cos(a + Math.PI / 2 * 0) * 0 + rb * Math.cos(a), -h + rb + rb * Math.sin(a))); }
  for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2; pts.push(new THREE.Vector2(R - rb + rb * Math.cos(a), h - rb + rb * Math.sin(a))); }
  pts.push(new THREE.Vector2(rr, h * 0.92));
  const g = new THREE.LatheGeometry(pts, 40).rotateZ(-Math.PI / 2); GEO.set(key, g); return g; }
function rimGroup(it, look, R, tw) {
  const g = new THREE.Group(); g.userData.cuPart = 1; g.name = 'cuRim';
  const rr = R * 0.7, design = it.r, col = it.gold ? 'd9b44a' : look.rk || 'c9ccd1', t = tier();
  const rim = mkMat({ color: lin(col), me: it.gold ? 1 : 0.82, ro: it.gold ? 0.22 : 0.3, cc: 0.6 });
  const dark = mkMat({ color: lin('17181b'), me: 0.6, ro: 0.45 });
  const tire = mkMat({ color: lin('141416'), me: 0, ro: 0.92, side: THREE.DoubleSide });
  const add = (geo, m, x) => { const o = new THREE.Mesh(geo, m); o.position.x = x || 0; o.castShadow = t > 0; o.userData.cuPart = 1; g.add(o); return o; };
  add(tireGeo(R, rr * 0.97, tw), tire);
  const mdl = rimModel(it, look, rr, tw);
  if (mdl) { g.add(mdl); g.userData.hubX = mdl.userData.hubX; // disque derrière le voile de la jante (jantes creuses : bien en retrait)
    const dk = 'd' + rr.toFixed(3); if (!GEO.has(dk)) GEO.set(dk, new THREE.CylinderGeometry(rr * 0.8, rr * 0.8, 0.024, 32).rotateZ(Math.PI / 2));
    add(GEO.get(dk), cmat('disc' + tier(), () => mkMat({ color: lin('8a8c91'), me: 0.9, ro: 0.42 })), g.userData.hubX - 0.032);
    return g; }
  const bk = 'b' + rr.toFixed(3) + tw.toFixed(3); if (!GEO.has(bk)) GEO.set(bk, new THREE.CylinderGeometry(rr, rr, tw * 0.9, 36, 1, true).rotateZ(Math.PI / 2));
  add(GEO.get(bk), mkMat({ color: lin('3a3c42'), me: 0.8, ro: 0.4, side: THREE.DoubleSide }));
  const deep = design === 'deep', fx = deep ? tw * 0.02 : tw * 0.3;
  add(faceGeo(design, rr, 0.026), rim, fx);
  if (deep) { const lk = 'l' + rr.toFixed(3); if (!GEO.has(lk)) { const s = new THREE.Shape(); s.absarc(0, 0, rr, 0, Math.PI * 2, false); const hp = new THREE.Path(); hp.absarc(0, 0, rr * 0.74, 0, Math.PI * 2, true); s.holes.push(hp); GEO.set(lk, new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 40 }).rotateY(Math.PI / 2)); }
    add(GEO.get(lk), mkMat({ color: lin('e9ebee'), me: 1, ro: 0.12 }), tw * 0.4);
    const ck = 'c' + rr.toFixed(3) + tw.toFixed(3); if (!GEO.has(ck)) GEO.set(ck, new THREE.CylinderGeometry(rr * 0.75, rr * 0.75, tw * 0.38, 36, 1, true).rotateZ(Math.PI / 2));
    add(GEO.get(ck), mkMat({ color: lin('e9ebee'), me: 1, ro: 0.15, side: THREE.DoubleSide }), tw * 0.21); }
  // moyeu + écrous
  const hk = 'h' + rr.toFixed(3); if (!GEO.has(hk)) GEO.set(hk, new THREE.CylinderGeometry(rr * 0.1, rr * 0.12, 0.03, 16).rotateZ(Math.PI / 2));
  add(GEO.get(hk), it.gold ? rim : dark, fx + 0.03);
  const nk = 'n'; if (!GEO.has(nk)) GEO.set(nk, new THREE.CylinderGeometry(0.009, 0.009, 0.02, 6).rotateZ(Math.PI / 2));
  const nut = mkMat({ color: lin('cfd2d6'), me: 1, ro: 0.2 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, o = add(GEO.get(nk), nut, fx + 0.03); o.position.y = Math.cos(a) * rr * 0.16; o.position.z = Math.sin(a) * rr * 0.16; }
  // disque de frein (tourne avec la roue)
  const dk = 'd' + rr.toFixed(3); if (!GEO.has(dk)) GEO.set(dk, new THREE.CylinderGeometry(rr * 0.8, rr * 0.8, 0.024, 32).rotateZ(Math.PI / 2));
  add(GEO.get(dk), mkMat({ color: lin('8a8c91'), me: 0.9, ro: 0.42 }), -tw * 0.18);
  return g;
}
// ------------------------------------------------------------------ vrais modèles (jantes, ailerons) : cars/rims/<nom>.glb, licences dans cars/CREDITS.md
const RIMB = (window.CAR_GLB_BASE || 'cars/') + 'rims/';
const ASSET = new Map(), WAIT = new Set();
function asset(name) { let e = ASSET.get(name); if (e) return e;
  e = { s: null, ok: false, fail: false }; ASSET.set(name, e);
  if (!THREE.GLTFLoader || window.CAR_GLB_EXT) { e.fail = true; return e; } // artifact claude.ai : pas de fichiers .glb → pièces dessinées
  new THREE.GLTFLoader().load(RIMB + name + '.glb', g => { g.scene.traverse(o => { if (o.isMesh) { if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); if (name[0] === 'w') boxUV(o.geometry, CSC * 1.5); } }); e.s = g.scene; e.ok = true; flush(); }, undefined, er => { console.warn('pièce 3D indisponible', name, er && er.message || er); e.fail = true; flush(); });
  return e; }
function want(name, root) { const e = asset(name); if (!e.ok && !e.fail) WAIT.add(root); return e.ok ? e : null; }
function flush() { const l = [...WAIT]; WAIT.clear(); for (const r of l) try { if (r.userData && r.userData.cu) apply(r); } catch (er) { console.warn(er); } }
const CREDIT = {"rallye":"jpepe","concave":"jonver87","or":"Lexyc16","deep":"alexanderlyreo","retro":"UzairAnis","aero":"ivan_","turbine":"l-odin","yspoke":"jonver87","sport":"blakebella","mesh":"Serjogasan","multi":"flathat3d","w_gt":"the_86_guy","star":"Juff22","w_touge":"the_86_guy"}; // auteurs des modèles (CC BY 4.0, détail dans cars/CREDITS.md)
const MATC = new Map();
function cmat(key, mk) { let m = MATC.get(key); if (!m) { m = mk(); MATC.set(key, m); if (MATC.size > 120) MATC.delete(MATC.keys().next().value); } return m; }
function rimModel(it, look, rr, tw) { const e = it.m && want(it.m, CUR); if (!e) return null;
  const t = tier(), col = it.gold ? 'd9b44a' : look.rk || 'c9ccd1', k = t + '|' + col + '|' + (it.gold ? 1 : 0);
  const M = { RIM_PAINT: cmat('rp' + k, () => mkMat({ color: lin(col), me: it.gold ? 1 : 0.72, ro: it.gold ? 0.22 : 0.3, cc: 0.7 }, t)),
    RIM_LIP: cmat('rl' + k, () => mkMat({ color: lin(it.gold ? 'e6c76a' : 'eceef1'), me: 1, ro: 0.1, cc: 0.5 }, t)),
    RIM_DARK: cmat('rd' + t, () => mkMat({ color: lin('1c1d21'), me: 0.55, ro: 0.42 }, t)) };
  const g = e.s.clone(true); g.traverse(o => { if (o.isMesh) { o.material = M[o.material && o.material.name] || M.RIM_PAINT; o.castShadow = t > 0; o.userData.cuPart = 1; } });
  const sx = clamp(tw * 0.86 / (it.w * rr), 0.7, 1.35) * rr; g.scale.set(sx, rr, rr); g.userData.cuPart = 1; g.userData.hubX = (it.hb || 0) * sx; // face d'appui du moyeu
  return g; }
// jante d'origine : position et largeur réelles du pneu (sommets de la bande de roulement, dans le repère de la roue)
function measure(w) { if (w.cuMg === w.glbWheel && w.cuM !== undefined) return w.cuM; w.cuMg = w.glbWheel; w.cuM = null;
  const pts = [], v = V3(0, 0, 0); let rmax = 0, tire = false;
  w.glbWheel.traverse(o => { if (o.isMesh && [].concat(o.material).some(m => m && TIRE_RE.test(m.name || ''))) tire = true; });
  w.glbWheel.traverse(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; if (tire && ![].concat(o.material).some(m => m && TIRE_RE.test(m.name || ''))) return; const m = relM(o, w.spin), p = o.geometry.attributes.position, st = Math.max(1, Math.floor(p.count / 4000));
    for (let i = 0; i < p.count; i += st) { v.fromBufferAttribute(p, i).applyMatrix4(m); const r = Math.hypot(v.y, v.z); pts.push(v.x, r); if (r > rmax) rmax = r; } });
  let x0 = 9, x1 = -9; for (let i = 0; i < pts.length; i += 2) if (pts[i + 1] > rmax * 0.86) { if (pts[i] < x0) x0 = pts[i]; if (pts[i] > x1) x1 = pts[i]; }
  if (x1 > x0) w.cuM = { cx: (x0 + x1) / 2, tw: clamp(x1 - x0, 0.15, 0.38), R: rmax };
  return w.cuM; }
// matériaux de jante des modèles d'origine (le reste de la roue : pneu, disque, écrous… ne change pas)
const TIRE_RE = /tire|tyre|pneu|rubber|reifen/i;
const RIM_MAT = { kaze: /^Material\.051$/, vortex: /^material$/, hayate: /^Aluminium$/, brisa: /^ae_rim_colour$/, strada: /^Material\.012$/, furia: /^material$/, lynx: /^Material\.005$/,
  mirage: /^Material\.017$/, kitsune: /^Material\.014$/, tengu: /^(Metal|PAINT)$/, akuma: /^Material\.(005|014|019)$/, sora: /^Material\.015$/, hachi: /^Material\.003$/, granit: /^Material_691$/,
  boreal: /^Rims_Material$/, sable: /^material$/, taiga: /^rim_2$/, r106: /^chrome$/, celica: /^supra_drift_rims$/, e36: /^MainColor\.001$/, cayman: /^Tyre_Rim_Texture$/, nsx: /^Material\.023$/,
  corvette: /^material$/, r8lms: /^EXT_Rim$/, hgt3: /^Material\.056$/, s14: /^Material\.022$/, rx8: /^(chrome|metal)$/, onesixty: /^ssrgartmaier$/, chaser: /^material$/, s15: /^wheel_1$/,
  eg6: /^velg$/, db8: /^Material\.056$/, s2000: /^material$/, fc: /^Material\.005$/, r32: /^wheel_metal$/, nova: /^MatWheel$/,
  lionne: null, impreza: null, quattro: null, stratos: null };
const stockRimOk = id => RIM_MAT[id] !== null;
const rimRe = id => RIM_MAT[id] === undefined ? /rim|jante|velg|felge|alu|chrome/i : RIM_MAT[id];
// morceaux de roue fondus dans la carrosserie du modèle (faces de jante, pneus) : sommets presque tous autour d'un moyeu
function wheelish(o, root, ctr, R) { const c = o.userData.cuWh; if (c && c.n === ctr.length) return c;
  const p = o.geometry && o.geometry.attributes.position; let v = false, out = 0;
  if (p && ctr.length) { const M = relM(o, root), q = V3(0, 0, 0), st = Math.max(1, Math.floor(p.count / 2000)); let n = 0, k = 0;
    for (let i = 0; i < p.count; i += st) { q.fromBufferAttribute(p, i).applyMatrix4(M); n++; let best = 9; for (const c2 of ctr) if (Math.abs(q.x - c2.x) < 0.42) best = Math.min(best, Math.hypot(q.y - c2.y, q.z - c2.z)); if (best < R * 1.15) { k++; out = Math.max(out, best); } }
    v = n > 0 && k / n > 0.92; }
  return (o.userData.cuWh = { n: ctr.length, v, tread: out > R * 0.93 }); }
function bodyWheels(root, ud, rimId, custom, hex) { const re = rimRe(rimId); if (!re && !custom) return;
  const W = new Set((ud.wheels || []).map(w => w.glbWheel).filter(Boolean)), ctr = (ud.wheels || []).map(w => V3(0, 0, 0).setFromMatrixPosition(relM(w.piv, root))), R = (ud.cu.P.R || 0.31);
  const inW = o => { for (let p = o; p; p = p.parent) if (W.has(p)) return true; return false; };
  ud.glb.traverse(o => { if (!o.isMesh || !o.visible || o.userData.cuPart || inW(o)) return; const arr = [].concat(o.material);
    const isRim = m => m && re && re.test(m.name || ''), isTire = m => m && TIRE_RE.test(m.name || '');
    if (custom) { if (arr.every(m => isRim(m) || isTire(m)) && wheelish(o, root, ctr, R).v) { o.visible = false; ud.cuHid.push(o); } return; }
    const wh = arr.some(isRim) && wheelish(o, root, ctr, R); if (!wh || !wh.v) return;
    const out = arr.map(m => isRim(m) ? tint(m, hex, wh.tread) : m); ud.cuMats.push([o, o.material, o.customDepthMaterial]); o.material = Array.isArray(o.material) ? out : out[0]; }); }
const LUM = new WeakMap();
function texLum(t) { const im = t && t.image; if (!im) return 1; if (LUM.has(im)) return LUM.get(im); let l = 1;
  try { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; s += Math.pow((0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255, 2.2); n++; } l = n ? s / n : 1; } catch (e) {}
  LUM.set(im, l); return l; }
function tint(m, hex, keep) { return cmat('st' + m.uuid + hex, () => { const c = m.clone(); c.color = lin(hex); if (c.map) c.color.multiplyScalar(clamp(0.55 / Math.max(0.02, texLum(c.map)), 1, 5)); if (c.metalness != null) { c.metalness = Math.max(c.metalness, 0.6); c.roughness = Math.min(c.roughness == null ? 0.3 : c.roughness, 0.35); } return c; }); }
function meshR(o, ref) { if (o.userData.cuR != null) return o.userData.cuR; const p = o.geometry && o.geometry.attributes.position; let r = 0;
  if (p) { const M = relM(o, ref), v = V3(0, 0, 0), st = Math.max(1, Math.floor(p.count / 1500)); for (let i = 0; i < p.count; i += st) { v.fromBufferAttribute(p, i).applyMatrix4(M); r = Math.max(r, Math.hypot(v.y, v.z)); } }
  return (o.userData.cuR = r); }
function stockRim(w, id, hex, ud) { const re = rimRe(id); if (!re || !w.glbWheel) return; const m0 = measure(w), R = m0 ? m0.R : 0;
  w.glbWheel.traverse(o => { if (!o.isMesh || !o.material) return; const arr = Array.isArray(o.material) ? o.material : [o.material]; let ch = false;
    const out = arr.map(m => { if (!m || !re.test(m.name || '')) return m; ch = true;
      return tint(m, hex, R && meshR(o, w.spin) > R * 0.93); }); // matériau qui couvre aussi le pneu : on garde sa texture
    if (ch) { ud.cuMats.push([o, o.material, o.customDepthMaterial]); o.material = Array.isArray(o.material) ? out : out[0]; } }); }
let CUR = null; // voiture en cours d'habillage (pour relancer quand un modèle arrive)
function caliper(look, R, tw) { const rr = R * 0.7, k = 'cal' + rr.toFixed(3);
  if (!GEO.has(k)) { const s = new THREE.Shape(); s.absarc(0, 0, rr * 0.86, 0.35, 1.25, false); s.absarc(0, 0, rr * 0.58, 1.25, 0.35, true);
    GEO.set(k, new THREE.ExtrudeGeometry(s, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 10 }).rotateY(Math.PI / 2).translate(-0.04, 0, 0)); }
  const m = new THREE.Mesh(GEO.get(k), mkMat({ color: lin(look.ca), me: 0.2, ro: 0.38, cc: 0.8 })); m.userData.cuPart = 1; m.name = 'cuCal'; return m; }

// ------------------------------------------------------------------ pièces de carrosserie
function partMats(look, paintCol) {
  const t = tier();
  return { carbon: mkMat({ color: new THREE.Color(1, 1, 1), map: carbonTex(), me: 0.4, ro: 0.28, cc: 1 }, t),
    black: mkMat({ color: lin('141518'), me: 0.25, ro: 0.55 }, t),
    paint: mkMat({ color: paintCol, me: 0.4, ro: 0.3, cc: 1 }, t),
    accent: mkMat({ color: lin(look.c2), me: 0.3, ro: 0.35, cc: 1 }, t),
    lens: new THREE.MeshStandardMaterial({ color: '#e8eef5', emissive: '#fff6e0', emissiveIntensity: 0.9, roughness: 0.05 }),
    rubber: mkMat({ color: lin('1a1b1e'), me: 0, ro: 0.9, side: THREE.DoubleSide }, t) };
}
function boxUV(g, sc) { g.computeBoundingBox(); const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * sc; uv[i * 2 + 1] = v * sc; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
const CSC = 12; // échelle du carbone (motifs ~1 cm)
function profile(pts, span) { // profil (z, y) extrudé sur la largeur (x)
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: span, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
  g.rotateY(-Math.PI / 2); g.translate(span / 2, 0, 0); return boxUV(g, CSC); }
function airfoil(chord, th) { const pts = [], n = 12; for (let i = 0; i <= n; i++) { const x = i / n; pts.push([chord / 2 - x * chord, th * (0.2 + 1.2 * Math.sqrt(x) * (1 - x)) + 0.02 * chord * x]); }
  for (let i = n; i >= 0; i--) { const x = i / n; pts.push([chord / 2 - x * chord, -th * 0.5 * Math.sqrt(x) * (1 - x) + 0.02 * chord * x]); } return pts; }
function plate(pts, th) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(th / 2, 0, 0); return boxUV(g, CSC); }
function buildWing(grp, it, look, A, P, M, cut) {
  const zR = A.zlo, mat = [M.carbon, M.paint, M.black][look.wc] || M.carbon;
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.userData.cuPart = 1; grp.add(o); return o; };
  if (it.k === 'lp' || it.k === 'dk') { const big = it.k === 'dk', z = zR + (big ? 0.2 : 0.1), y = A.deckAt(0, z + 0.04, 0.08, cut), hw = Math.min(A.halfAt(z, y - 0.18), A.halfMid) * 0.86;
    const pts = big ? [[0.1, -0.01], [-0.12, 0.1], [-0.15, 0.095], [-0.12, -0.02]] : [[0.05, -0.005], [-0.07, 0.045], [-0.085, 0.04], [-0.06, -0.012]];
    add(profile(pts, hw * 2), look.wc === 0 ? M.carbon : look.wc === 2 ? M.black : M.paint, 0, y, z); return; }
  const e = it.m && want(it.m, CUR);
  if (e) { // vrai modèle : envergure ≈ largeur de caisse, pieds posés sur le coffre
    const zc0 = zR + 0.24, yb0 = A.deckAt(0, zc0, 0.12, cut), half = Math.min(A.halfAt(zc0, yb0 - 0.06) || A.halfMid, A.halfMid), span = clamp(half * 2 * (it.k === 'gt' ? 0.96 : 0.9), 1.0, 1.6);
    const zc = zR + 0.12 * span + 0.17, px = it.px * span; let yd = 9; for (const sd of [1, -1]) yd = Math.min(yd, A.deckAt(sd * px, zc, 0.06, cut));
    if (yd > 8) yd = A.deckAt(0, zc, 0.12, cut);
    const g = e.s.clone(true), t = tier(); g.traverse(o => { if (o.isMesh) { o.material = o.material && o.material.name === 'WING_POST' ? M.black : mat; o.castShadow = t > 0; o.userData.cuPart = 1; } });
    g.scale.setScalar(span); g.position.set(0, yd - 0.012, zc); g.userData.cuPart = 1; grp.add(g); return; }
  const spec = { tg: { ch: 0.24, th: 0.04, h: 0.17, sp: 0.88, zo: 0.2 }, sw: { ch: 0.3, th: 0.05, h: 0.3, sp: 0.95, zo: 0.12 }, gt: { ch: 0.34, th: 0.055, h: 0.31, sp: 1.02, zo: 0.13 } }[it.k];
  if (!spec) return;
  const zc = zR + spec.zo, yb = A.deckAt(0, zc + 0.05, 0.12, cut), half = Math.min(A.halfAt(zc + 0.1, yb - 0.2), A.halfMid), span = Math.max(1.0, half * 2 * spec.sp), y = yb + spec.h;
  add(profile(airfoil(spec.ch, spec.th), span), mat, 0, y, zc);
  if (it.k === 'gt') { add(profile([[spec.ch / 2 - 0.26, 0.04], [-spec.ch / 2, 0.06], [-spec.ch / 2 - 0.01, 0.1], [spec.ch / 2 - 0.25, 0.07]], span * 0.98), mat, 0, y + 0.03, zc); // second volet
    for (const sd of [1, -1]) add(plate([[0.2, -0.12], [-0.22, -0.1], [-0.24, 0.16], [0.12, 0.13]], 0.012), mat, sd * (span / 2 + 0.008), y, zc); }
  else for (const sd of [1, -1]) add(plate([[0.13, -0.06], [-0.14, -0.05], [-0.15, 0.08], [0.1, 0.07]], 0.008), mat, sd * (span / 2 + 0.006), y, zc);
  // pieds
  const sx = Math.min(half * 0.5, span * 0.3);
  for (const sd of [1, -1]) {
    const yd = A.deckAt(sd * sx, zc + 0.02, 0.05, cut), hgt = y - yd;
    if (it.k === 'sw') { // col de cygne : le pied passe par-dessus et tient l'aile par le haut
      const pts = []; const n = 10; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([0.04 + 0.1 * Math.sin(t * Math.PI * 0.9) - 0.05 * t, hgt * 1.12 * t]); }
      for (let i = n; i >= 0; i--) { const t = i / n; pts.push([0.04 + 0.1 * Math.sin(t * Math.PI * 0.9) - 0.05 * t - 0.06, hgt * 1.12 * t]); }
      add(plate(pts, 0.016), M.black, sd * sx, yd - 0.01, zc - 0.04);
    } else add(plate([[0.06, 0], [-0.06, 0], [-0.04, hgt + 0.01], [0.04, hgt + 0.01]], 0.018), M.black, sd * sx, yd - 0.01, zc);
  }
}
function buildKit(grp, it, look, A, P, M, wheels) {
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; o.userData.cuPart = 1; grp.add(o); return o; };
  const k = it.k, zF = A.zhi, zRr = A.zlo, R = P.R;
  const wide = k === 'wd' || k === 's1', street = k === 'st' || wide, lame = k === 'lm' || street;
  // pare-chocs avant : contour réel (cellules basses les plus en avant)
  let yB = 9; for (let iz = 0; iz < A.nz; iz++) { const z = A.Z(iz); if (z < zF - 0.35) continue; for (let ix = 0; ix < A.nx; ix++) { const c = iz * A.nx + ix; if (A.bot[c] < 9 && Math.abs(A.X(ix)) < A.half * 0.6) yB = Math.min(yB, A.bot[c]); } }
  if (yB > 2) yB = R * 0.5;
  if (lame) {
    const hf = A.halfAt(zF - 0.25, yB + 0.05) * 0.94, pts = [], n = 16;
    for (let i = 0; i <= n; i++) { const x = -hf + 2 * hf * i / n; let zf = -9; for (let iz = A.nz - 1; iz >= 0; iz--) { const c = A.cell(x, A.Z(iz)); if (c >= 0 && A.bot[c] < yB + 0.18) { zf = A.Z(iz); break; } } if (zf < -8) zf = zF - 0.15; pts.push([x, zf + (wide ? 0.07 : 0.045)]); }
    for (let i = n; i >= 0; i--) pts.push([pts[i][0] * 0.98, zF - 0.32]);
    const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false }); g.rotateX(Math.PI / 2); boxUV(g, CSC);
    add(g, M.carbon, 0, yB + 0.012, 0);
    if (wide) for (const sd of [1, -1]) add(plate([[0.06, 0], [-0.08, 0], [-0.08, 0.025], [0.02, 0.02]], 0.16).rotateZ(sd * 0.12), M.carbon, sd * (hf - 0.12), yB + 0.17, zF - 0.1);
  }
  if (street) { // bas de caisse : bas de porte réel (tranche basse la plus à l'extérieur), rangée par rangée
    const z0 = -P.b + R + 0.12, z1 = P.a - R - 0.12; if (z1 > z0 + 0.3) {
      const xsA = [], ysA = [];
      for (let iz = 0; iz < A.nz; iz++) { const z = A.Z(iz); if (z < z0 || z > z1) continue; let yb = 9;
        for (let ix = 0; ix < A.nx; ix++) { const c = iz * A.nx + ix; if (Math.abs(A.X(ix)) > A.halfMid * 0.6 && A.bot[c] < yb) yb = A.bot[c]; }
        if (yb > 2) continue; const b0 = Math.max(0, Math.floor(yb / YB)), b1 = Math.min(NY - 1, Math.floor((yb + 0.12) / YB)); let mx = 0;
        for (let ix = 0; ix < A.nx; ix++) { const c = iz * A.nx + ix; for (let y = b0; y <= b1; y++) if (A.occ[c * NY + y]) { mx = Math.max(mx, Math.abs(A.X(ix)) + CS / 2); break; } }
        if (mx > 0) { xsA.push(mx); ysA.push(yb); } }
      if (xsA.length > 4) { const med = a => a.slice().sort((p, q) => p - q)[a.length >> 1], xs = med(xsA), ys = med(ysA);
        for (const sd of [1, -1]) { add(boxUV(new THREE.BoxGeometry(0.045, 0.09, z1 - z0), CSC), M.paint, sd * (xs - 0.02), ys + 0.035, (z0 + z1) / 2);
          add(boxUV(new THREE.BoxGeometry(0.05, 0.018, z1 - z0), CSC), k === 's1' ? M.accent : M.carbon, sd * (xs - 0.012), ys - 0.012, (z0 + z1) / 2); } } }
    // diffuseur
    let yR = 9; for (let iz = 0; iz < A.nz; iz++) { const z = A.Z(iz); if (z > zRr + 0.4) continue; for (let ix = 0; ix < A.nx; ix++) { const c = iz * A.nx + ix; if (A.bot[c] < 9 && Math.abs(A.X(ix)) < A.half * 0.5) yR = Math.min(yR, A.bot[c]); } }
    if (yR > 2) yR = R * 0.6; const hw = A.halfAt(zRr + 0.2, yR) * 0.7;
    add(boxUV(new THREE.BoxGeometry(hw * 2, 0.018, 0.42), CSC), M.carbon, 0, yR + 0.01, zRr + 0.24);
    for (let i = -2; i <= 2; i++) add(plate([[0.2, 0], [-0.2, 0], [-0.2, 0.12], [0.1, 0.02]], 0.01), M.carbon, i * hw * 0.4, yR + 0.01, zRr + 0.24);
  }
  if (wide) for (const w of wheels) { // élargisseurs riveté autour des passages de roue
    const sd = w.piv.position.x > 0 ? 1 : -1, zc = w.piv.position.z, half = A.halfAt(zc, R * 0.9);
    const s = new THREE.Shape(), r1 = R + 0.035, r2 = R + 0.12, a0 = 0.12, a1 = Math.PI - 0.12; // half : largeur de caisse au droit de la roue
    s.absarc(0, 0, r2, a0, a1, false); s.absarc(0, 0, r1, a1, a0, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2, curveSegments: 24 });
    g.rotateY(Math.PI / 2); // profil dans le plan (z, y), épaisseur vers +x
    const o = add(g, M.paint, sd > 0 ? half - 0.05 : -half - 0.04, R, zc); if (sd < 0) o.scale.x = 1;
    // rivets
    const rv = new THREE.SphereGeometry(0.008, 6, 4);
    for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8, rad = r2 - 0.02; add(rv, M.black, sd > 0 ? half + 0.06 : -half - 0.06, R + Math.sin(a) * rad, zc + Math.cos(a) * rad); }
    if (k === 's1') { const s2 = new THREE.Shape(); s2.absarc(0, 0, r2 + 0.004, a0, a1, false); s2.absarc(0, 0, r2 - 0.012, a1, a0, true); const g2 = new THREE.ExtrudeGeometry(s2, { depth: 0.1, bevelEnabled: false, curveSegments: 24 }); g2.rotateY(Math.PI / 2); add(g2, M.accent, sd > 0 ? half - 0.045 : -half - 0.05, R, zc); }
  }
  if (k === 'rl') { // bavettes derrière chaque roue + rampe de phares
    for (const w of wheels) { const sd = w.piv.position.x > 0 ? 1 : -1, zc = w.piv.position.z; add(boxUV(new THREE.BoxGeometry(0.26, 0.3, 0.012), CSC), M.rubber, sd * Math.abs(w.piv.position.x), 0.2, zc - R - 0.09); }
    const yL = yB + 0.28, zL = zF + 0.015, bar = add(boxUV(new THREE.BoxGeometry(A.half * 1.1, 0.03, 0.03), CSC), M.black, 0, yL - 0.1, zL);
    const cyl = new THREE.CylinderGeometry(0.075, 0.085, 0.08, 18).rotateX(Math.PI / 2), lensG = new THREE.CircleGeometry(0.068, 18);
    for (let i = -1.5; i <= 1.5; i++) { add(cyl, M.black, i * 0.24, yL, zL + 0.04); add(lensG, M.lens, i * 0.24, yL, zL + 0.081); }
  }
}

// ------------------------------------------------------------------ application sur une voiture
function restore(root) { const ud = root.userData;
  for (const o of ud.cuParts || []) if (o.parent) o.parent.remove(o); ud.cuParts = [];
  for (const [o, m, dm] of (ud.cuMats || []).slice().reverse()) { o.material = m; o.customDepthMaterial = dm; } ud.cuMats = [];
  for (const o of ud.cuHid || []) o.visible = true; ud.cuHid = [];
  for (const w of ud.wheels || []) { if (w.cuX != null) w.piv.position.x = w.cuX; w.piv.rotation.z = 0; if (w.glbWheel) w.glbWheel.visible = true; }
  for (const [o, y] of ud.cuY || []) o.position.y = y; ud.cuY = [];
}
const CPOS = new Map();
function withCpos(o, root) { const M = relM(o, root), key = o.geometry.uuid + '|' + M.elements.map(v => v.toFixed(4)).join(',');
  let g = CPOS.get(key); if (!g) { const src = o.geometry; g = new THREE.BufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); if (src.index) g.setIndex(src.index);
    for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex); g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox; const p = g.attributes.position, a = new Float32Array(p.count * 3), v = V3(0, 0, 0);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
    g.setAttribute('cpos', new THREE.BufferAttribute(a, 3)); CPOS.set(key, g); if (CPOS.size > 80) CPOS.delete(CPOS.keys().next().value); }
  return g; }
function apply(root) {
  const ud = root.userData, cu = ud && ud.cu; if (!cu) return;
  restore(root);
  const look = cu.look, spec = cu.spec, P = cu.P; CUR = root;
  const isGlb = !!(ud.glb && ud.glb.name === 'glb'); if (ud.glb && !isGlb) return; // modèle importé par le joueur : on n'y touche pas
  const tgt = isGlb ? ud.glb : ud.body; if (!tgt) return;
  const pIt = BY.get(look.p), lIt = BY.get(look.l), f = pIt.f, baseHex = f.fix || look.c || (cu.color || '').replace('#', '') || 'ffffff';
  const paintCol = lin(baseHex); if (f.lift) paintCol.lerp(new THREE.Color(1, 1, 1), 0.35);
  const A = analyze(root, tgt); ud.cuA = A;
  const wIt = BY.get(wingFree(spec.id) || WING_CUT.has(spec.id) ? look.w : DEF.w), kIt = BY.get(look.k), gIt = BY.get(look.g), cut = A && isGlb && wIt.k !== 'o' && WING_CUT.has(spec.id) ? wingCut(A, P) : null;
  const t = tier(), liv = lIt.n > 0, fxN = f.fx || 0, needPaint = look.p !== DEF.p || liv || look.c;
  const paintMat = needPaint ? mkMat({ color: paintCol, me: f.me, ro: f.ro, cc: f.cc, env: 1.1 }, t) : null;
  const U = paintMat ? inject(paintMat, { liv, fx: fxN, cut: !!cut }) : null;
  const setU = U2 => { if (!A) return; U2.uDim.value.set(Math.max(0.3, A.half), A.box.min.z, A.box.max.z, A.ymin); U2.uYmax.value = A.roof; U2.uC2.value.copy(lin(look.c2)); U2.uLiv.value = lIt.n;
    if (cut) { U2.uCut.value.set(cut.x0, cut.x1, cut.z0, cut.z1); U2.uCutT.value = cut.tex; } };
  if (U) setU(U);
  const cutCache = new Map(), depth = cut ? (() => { const Ud = { uCut: { value: new THREE.Vector4(cut.x0, cut.x1, cut.z0, cut.z1) }, uCutT: { value: cut.tex } }; return cutDepthMat(Ud); })() : null;
  const glassFor = new Map();
  const isPaintM = m => m && (m.name === 'PAINT' || m === ud.paint || (!isGlb && m.isMeshPhysicalMaterial && m.clearcoat > 0.5 && m.map && m.map.isCanvasTexture));
  const isGlass = m => m && (/glass|window|vitre|windshield|wind_|screen/i.test(m.name || '') || (m.transparent && m.opacity < 0.9 && m.opacity > 0.05)) && m.name !== 'PAINT';
  ud.cuMats = [];
  for (const o of bodyMeshes(tgt)) {
    const arr = Array.isArray(o.material) ? o.material : [o.material];
    let changed = false; const out = arr.map(m => {
      if (paintMat && isPaintM(m)) { changed = true; return paintMat; }
      if (gIt.g && isGlass(m)) { let g2 = glassFor.get(m); if (!g2) { g2 = m.clone(); g2.transparent = true; g2.opacity = gIt.g[0]; g2.color = lin(gIt.g[1]); if (g2.metalness != null) { g2.metalness = gIt.iri ? 0.9 : 0.3; g2.roughness = 0.05; } if (cut) inject(g2, { cut: true }) && setU(g2.userData.cuU); glassFor.set(m, g2); } changed = true; return g2; }
      if (cut) { let c2 = cutCache.get(m); if (!c2) { c2 = m.clone(); inject(c2, { cut: true }); setU(c2.userData.cuU); cutCache.set(m, c2); } changed = true; return c2; }
      return m; });
    if (!changed) continue;
    ud.cuMats.push([o, o.material, o.customDepthMaterial]);
    if (paintMat || cut) o.geometry = withCpos(o, root);
    o.material = Array.isArray(o.material) ? out : out[0];
    if (depth) o.customDepthMaterial = depth;
  }
  // pièces ajoutées : suivent la caisse (cachées en vue cockpit avec le modèle détaillé)
  const grp = new THREE.Group(); grp.name = 'cuParts'; grp.userData.cuPart = 1;
  // le groupe est placé dans le repère de la voiture, sous la cible (qui peut être décalée / mise à l'échelle) : on compense
  const inv = new THREE.Matrix4().copy(relM(tgt, root)).invert(); grp.applyMatrix4(inv);
  tgt.add(grp); ud.cuParts.push(grp);
  if (A) {
    const M = partMats(look, paintCol);
    if (fxN === 4 || fxN === 3) M.paint = paintMat || M.paint;
    if (wIt.k !== 'o' && wIt.k !== 'x') buildWing(grp, wIt, look, A, P, M, cut);
    if (kIt.k !== 'o') buildKit(grp, kIt, look, A, P, M, ud.wheels);
    if (look.n !== DEF.n) { const len = A.box.max.z - A.box.min.z, nm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#' + look.nc), map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95, fog: true });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(A.half * 2 + 0.7, len + 0.6).rotateX(-Math.PI / 2), nm); pl.position.set(0, 0.035, (A.box.max.z + A.box.min.z) / 2); pl.renderOrder = 2; pl.userData.cuPart = 1;
      root.add(pl); ud.cuParts.push(pl);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(A.half * 1.5, 0.02, len * 0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#' + look.nc) })); strip.position.set(0, A.ymin + 0.03, pl.position.z); strip.userData.cuPart = 1; root.add(strip); ud.cuParts.push(strip); }
  }
  // assiette : caisse abaissée (visuel), carrossage, voies élargies
  if (look.h) { ud.cuY.push([tgt, tgt.position.y]); tgt.position.y -= look.h * 0.01; if (isGlb && ud.body) { ud.cuY.push([ud.body, ud.body.position.y]); ud.body.position.y -= look.h * 0.01; } }
  const rIt = BY.get(look.r), wide = kIt.k === 'wd' || kIt.k === 's1';
  for (const w of ud.wheels || []) {
    const sd = w.piv.position.x > 0 ? 1 : -1; if (w.cuX == null) w.cuX = w.piv.position.x; w.cuX0 = w.piv.position.x;
    if (wide) w.piv.position.x += sd * 0.04;
    if (look.cb) w.piv.rotation.z = sd * look.cb * Math.PI / 180;
    if (rIt.r !== 'stock') { // jante perso : même pneu (rayon, largeur, déport) que la roue d'origine
      const m = w.glbWheel ? measure(w) : null, R0 = P.R || ud.R || 0.31, tw = m ? m.tw : 0.24, cx = m ? m.cx : 0, Rw = m && m.R > R0 * 0.85 && m.R < R0 * 1.2 ? m.R : R0;
      if (w.glbWheel) w.glbWheel.visible = false;
      for (const o of [...w.spin.children, ...w.piv.children]) if (o !== w.spin && !o.userData.cuPart && o !== w.glbWheel) o.visible = false;
      const rg = rimGroup(rIt, look, Rw, tw); rg.position.x = cx; if (sd < 0) rg.rotation.y = Math.PI; w.spin.add(rg); ud.cuParts.push(rg);
      const cal = caliper(look, Rw, tw); cal.position.x = cx + sd * (rg.userData.hubX != null ? rg.userData.hubX - 0.026 : -(tw * 0.18 - 0.012)); if (sd < 0) cal.rotation.y = Math.PI; w.piv.add(cal); ud.cuParts.push(cal);
    } else if (look.rk && isGlb) stockRim(w, spec.id, look.rk, ud);
  }
  if (isGlb && (rIt.r !== 'stock' || look.rk)) bodyWheels(root, ud, spec.id, rIt.r !== 'stock', look.rk);
}

// ------------------------------------------------------------------ branchements avec le jeu
function lookForCar(c) {
  if (!c || !c.spec) return null;
  if (c.remote) return c.netLook ? dec(c.netLook) : null;
  if (c.cuLook) return norm(c.cuLook);
  if (c.isPlayer || c.aiSkill == null) { const l = getLook(c.spec.id); return isDefault(l) ? null : l; }
  return null;
}
const Custo = {
  CAT, TYPES,
  pre(c) { const l = lookForCar(c); if (l && l.c) c.color = '#' + l.c; },
  decorate(c, root) { const l = lookForCar(c); if (!l || !root || !root.userData || !root.userData.wheels) return;
    root.userData.cu = { look: l, spec: c.spec, P: { a: c.a, b: c.b, tw: c.P.tw, R: c.P.R }, color: c.color }; apply(root); },
  glb(root) { const ud = root && root.userData; if (ud && ud.cu) try { for (const w of ud.wheels || []) w.cuX = null; apply(root); } catch (e) { console.warn(e); } },
  info(carId) { const l = getLook(carId); return isDefault(l) ? {} : { cu: enc(l) }; },
  priceOf, owned, getLook, setLook, enc, dec,
  items: () => CAT.map(x => ({ id: x.id, type: x.t, typeName: TYPES[x.t], name: x.name, price: x.pass ? null : x.price, pass: x.pass || null, desc: x.d || '' })),
  item: id => { const x = BY.get(id); return x ? { id: x.id, type: x.t, typeName: TYPES[x.t], name: x.name, price: x.pass ? null : x.price, pass: x.pass || null, desc: x.d || '' } : null; },
  passItems: s => CAT.filter(x => x.pass && (!s || x.pass === s)).map(x => x.id),
  label: id => { const x = BY.get(id); return x ? TYPES[x.t] + ' · ' + x.name : id; },
  swatch: id => swatchHtml(BY.get(id)),
  ruleItems: () => CAT.filter(x => !x.pass && x.price > 0).map(x => [x.id, x.price]),
  open: carId => openEditor(carId || (G.sel().car || {}).id),
  presets: () => store.presets.slice(),
  _ed: () => E,
};
window.Custo = Custo;

// ------------------------------------------------------------------ vignettes (catalogue, race pass)
function rimSvg(design, gold, col) { const rr = 40, h = holes(design, rr), c = gold ? '#d9b44a' : '#' + (col || 'c9ccd1');
  const path = h.map(pts => 'M' + pts.map(p => (p.x + 50).toFixed(1) + ' ' + (50 - p.y).toFixed(1)).join('L') + 'Z').join('');
  const face = design === 'deep' ? 30.4 : 38.8;
  return `<svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="49" fill="#141416"/><circle cx="50" cy="50" r="${rr}" fill="${design === 'deep' ? '#e9ebee' : '#3a3c42'}"/><path d="M${50 - face} 50a${face} ${face} 0 1 0 ${face * 2} 0a${face} ${face} 0 1 0 ${-face * 2} 0Z${path}" fill="${c}" fill-rule="evenodd"/><circle cx="50" cy="50" r="4" fill="#17181b"/></svg>`; }
function wingSvg(k) { const car = '<path d="M6 70 Q10 52 30 48 L46 34 Q60 30 74 36 L88 50 Q96 54 95 70 Z" fill="#555a63"/><circle cx="26" cy="72" r="9" fill="#141416"/><circle cx="78" cy="72" r="9" fill="#141416"/>';
  const w = { o: '<text x="50" y="22" fill="#9aa" font-size="12" text-anchor="middle">origine</text>', x: '<path d="M70 22 L92 38 M92 22 L70 38" stroke="#e8322b" stroke-width="5"/>', lp: '<path d="M8 49 L4 44 L14 46 Z" fill="#ffcc33"/>', dk: '<path d="M10 50 L2 40 L6 39 L18 47 Z" fill="#ffcc33"/>',
    tg: '<path d="M4 34 L22 33 L22 36 L4 37 Z M10 37 L10 48 M16 37 L16 48" stroke="#ffcc33" stroke-width="3" fill="#ffcc33"/>', sw: '<path d="M2 26 L24 25 L24 29 L2 30 Z" fill="#ffcc33"/><path d="M12 48 Q8 36 16 26" stroke="#ffcc33" stroke-width="3" fill="none"/>', gt: '<path d="M0 24 L28 22 L28 28 L0 30 Z M-1 18 L4 18 L4 34 L-1 34 Z" fill="#ffcc33"/><path d="M10 48 L12 30 M18 48 L20 30" stroke="#ffcc33" stroke-width="3"/>' }[k] || '';
  return `<svg viewBox="0 0 100 90" width="100%" height="100%">${car}${w}</svg>`; }
function swatchHtml(it) { if (!it) return '';
  if (it.t === 'paint') { const fx = { 1: 'linear-gradient(135deg,#fff,#e8d8ff 40%,#9fd8ff 70%,#fff)', 2: 'linear-gradient(135deg,#7a2be2,#00b3d6 55%,#2fd06a)', 3: 'conic-gradient(#ff5fa2,#ffcc33,#2fd06a,#00b3d6,#7a2be2,#ff5fa2)', 4: 'radial-gradient(circle at 30% 30%,#ff7a1a 0 6%,transparent 7%),radial-gradient(circle at 70% 60%,#ffb02a 0 5%,transparent 6%),linear-gradient(135deg,#1a1210,#3a1a0a)' }[it.f.fx];
    const bg = fx || (it.f.fix ? 'linear-gradient(135deg,#55575e,#0d0d10 60%,#3a3c42)' : it.f.me >= 1 ? 'linear-gradient(135deg,#fafafa,#8d939c 45%,#f2f2f2 55%,#555)' : it.f.ro > 0.7 ? '#e8322b' : `linear-gradient(135deg,#ff8a80,#e8322b ${it.f.me > 0.5 ? 35 : 55}%,#8a1010)`);
    return `<i class="cu-sw" style="background:${bg}"></i>`; }
  if (it.t === 'rim') return it.m && !window.CAR_GLB_EXT ? `<i class="cu-sw img"><img src="${RIMB}${it.m}.png" alt="" loading="lazy" onerror="this.parentNode.className='cu-sw svg';this.parentNode.innerHTML=${esc(JSON.stringify(rimSvg(it.r, it.gold)).replace(/"/g, "'"))}"></i>` : `<i class="cu-sw svg">${rimSvg(it.r === 'stock' ? 'sport' : it.r, it.gold)}</i>`;
  if (it.t === 'wing') return `<i class="cu-sw svg">${wingSvg(it.k)}</i>`;
  if (it.t === 'livery') { const m = { 0: '#e8322b', 1: 'linear-gradient(90deg,#e8322b 30%,#fff 30% 42%,#e8322b 42% 58%,#fff 58% 70%,#e8322b 70%)', 2: 'linear-gradient(90deg,#e8322b 36%,#fff 36% 64%,#e8322b 64%)', 3: 'linear-gradient(#e8322b 60%,#fff 60%)', 4: 'linear-gradient(#fff 30%,#e8322b 30%)', 5: 'linear-gradient(#e8322b 45%,#fff 45% 58%,#e8322b 58%)', 6: 'linear-gradient(90deg,#e8322b,#fff)', 7: 'repeating-conic-gradient(#4a5a2a 0 25%,#2a3318 0 50%) 0 0/18px 18px', 8: 'radial-gradient(ellipse at 0 50%,#ffcc33 0 22%,#ff7a1a 23% 38%,#e8322b 39%)', 9: 'repeating-conic-gradient(#111 0 25%,#fff 0 50%) 0 0/14px 14px' }[it.n];
    return `<i class="cu-sw" style="background:${m}"></i>`; }
  if (it.t === 'glass') return `<i class="cu-sw" style="background:linear-gradient(135deg,rgba(160,200,230,${it.g ? 1 - it.g[0] * 0.9 : 0.6}),#${it.g ? it.g[1] : '6a8aa0'})"></i>`;
  if (it.t === 'neon') return `<i class="cu-sw" style="background:${it.k === 'o' ? '#222' : 'radial-gradient(ellipse at 50% 80%,#00e5ff,#7a2be2 50%,#111 75%)'}"></i>`;
  const kicon = { o: '🚗', lm: '▁', st: '▂▁▂', rl: '◉◉◉', wd: '◖▬◗', s1: '◖★◗' }[it.k] || '🚗';
  return `<i class="cu-sw txt">${kicon}</i>`; }

// ------------------------------------------------------------------ éditeur (atelier esthétique)
const CSS = `
#cuEd{position:fixed;inset:0;z-index:61;background:#0e0f13;opacity:0;transition:opacity .3s;font-family:Barlow,system-ui,sans-serif;color:#f4f2ee;user-select:none}
#cuEd.on{opacity:1}#cuEd canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}
#cuEd .cu-top{position:absolute;left:22px;top:16px;display:flex;gap:16px;align-items:center}
#cuEd .cu-btn{background:rgba(20,21,26,.88);border:1px solid rgba(255,255,255,.14);color:#fff;font:600 15px Barlow;padding:9px 16px;border-radius:8px;cursor:pointer}
#cuEd .cu-btn:hover{background:var(--acc,#ff8a1a);color:#111}
#cuEd .cu-ttl small{display:block;font:600 11px Barlow;letter-spacing:.32em;color:var(--acc,#ff8a1a)}#cuEd .cu-ttl b{font:italic 800 30px "Barlow Condensed",Impact,sans-serif;text-transform:uppercase}
#cuEd .cu-coins{position:absolute;right:22px;top:18px;background:rgba(20,21,26,.88);border:1px solid rgba(255,214,90,.35);border-radius:20px;padding:6px 14px 6px 8px;font:700 17px Barlow;display:flex;gap:8px;align-items:center}
#cuEd .cu-coin{width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#f2c200 45%,#a27800);display:inline-grid;place-items:center;font:italic 900 12px "Barlow Condensed";color:#6a4a00}
#cuEd .cu-side{position:absolute;right:18px;top:66px;bottom:18px;width:min(410px,42vw);background:rgba(14,15,19,.92);border:1px solid rgba(255,255,255,.1);border-radius:14px;display:flex;flex-direction:column;backdrop-filter:blur(6px)}
#cuEd .cu-tabs{display:flex;flex-wrap:wrap;gap:4px;padding:10px 10px 6px;border-bottom:1px solid rgba(255,255,255,.08)}
#cuEd .cu-tabs button{flex:1 0 auto;background:rgba(255,255,255,.04);border:1px solid transparent;color:#cfd0d4;font:600 13px Barlow;padding:7px 9px;border-radius:7px;cursor:pointer}
#cuEd .cu-tabs button.on{border-color:var(--acc,#ff8a1a);color:#fff;background:color-mix(in srgb,var(--acc,#ff8a1a) 18%,transparent)}
#cuEd .cu-body{flex:1;overflow:auto;padding:10px 12px 14px}
#cuEd .cu-h{font:600 11px Barlow;letter-spacing:.26em;color:#8d8f96;text-transform:uppercase;margin:12px 2px 6px}
#cuEd .cu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:7px}
#cuEd .cu-it{position:relative;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px;color:#eee;cursor:pointer;text-align:left;font:600 13px Barlow;display:flex;flex-direction:column;gap:6px;min-height:104px}
#cuEd .cu-it:hover{border-color:rgba(255,255,255,.35)}#cuEd .cu-it.eq{border-color:var(--acc,#ff8a1a);box-shadow:inset 0 0 0 1px var(--acc,#ff8a1a)}#cuEd .cu-it.pv{border-color:#ffd75a;border-style:dashed}
#cuEd .cu-it em{font-style:normal;font:700 11px Barlow;padding:2px 7px;border-radius:10px;align-self:flex-start;background:rgba(255,255,255,.1)}
#cuEd .cu-it em.buy{background:#f2c200;color:#2a2000}#cuEd .cu-it em.pass{background:linear-gradient(90deg,#7a2be2,#ff5fa2);color:#fff}#cuEd .cu-it em.eq{background:var(--acc,#ff8a1a);color:#111}#cuEd .cu-it em.free{background:#2a6b3c;color:#dfffe6}
#cuEd .cu-cols button.orig{background:repeating-linear-gradient(135deg,#2a2c31 0 5px,#3a3d44 5px 10px);color:#fff;font:700 15px/1 Barlow,sans-serif}#cuEd .cu-sw.img{background:radial-gradient(circle at 50% 45%,#2c2e35,#15161a 70%);padding:2px}#cuEd .cu-sw.img img{width:100%;height:100%;object-fit:contain;display:block}#cuEd .cu-cr{color:#8d8f96;font-size:11px;margin:4px 2px 0}#cuEd .cu-sw{display:block;height:48px;border-radius:8px;border:1px solid rgba(255,255,255,.12)}#cuEd .cu-sw.svg{background:#1a1b20;padding:3px}#cuEd .cu-sw.txt{display:grid;place-items:center;font:800 18px Barlow;color:#ffcc33;background:#1a1b20;font-style:normal;letter-spacing:2px}
#cuEd .cu-cols{display:flex;flex-wrap:wrap;gap:5px;align-items:center}#cuEd .cu-cols button{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.15);cursor:pointer;padding:0}
#cuEd .cu-cols button.on{border-color:#fff;box-shadow:0 0 0 2px var(--acc,#ff8a1a)}#cuEd .cu-cols input{width:34px;height:28px;border:none;background:none;padding:0;cursor:pointer}
#cuEd .cu-seg{display:flex;gap:4px}#cuEd .cu-seg button{flex:1;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);color:#ddd;font:600 13px Barlow;padding:6px;border-radius:7px;cursor:pointer}#cuEd .cu-seg button.on{border-color:var(--acc,#ff8a1a);color:#fff}
#cuEd .cu-rng{display:flex;align-items:center;gap:10px;font:600 14px Barlow}#cuEd .cu-rng input{flex:1;accent-color:var(--acc,#ff8a1a)}
#cuEd .cu-msg{min-height:18px;font-size:13px;color:#ffd75a;margin:2px 14px 8px}
#cuEd .cu-pv{position:absolute;left:50%;top:18px;transform:translateX(-50%);background:rgba(20,21,26,.92);border:1px dashed #ffd75a;color:#ffd75a;font:600 14px Barlow;padding:8px 14px;border-radius:10px;display:none;gap:10px;align-items:center}
#cuEd .cu-pv button{background:#f2c200;color:#2a2000;border:none;border-radius:8px;font:700 14px Barlow;padding:6px 12px;cursor:pointer}
#cuEd .cu-pre{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:7px 9px;margin:5px 0}
#cuEd .cu-pre b{flex:1;font:600 14px Barlow}#cuEd .cu-pre small{color:#8d8f96}#cuEd .cu-pre button{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);color:#eee;border-radius:7px;font:600 12px Barlow;padding:5px 8px;cursor:pointer}
#cuEd .cu-pre button:hover{border-color:var(--acc,#ff8a1a)}#cuEd input.cu-in{background:#1a1b20;border:1px solid rgba(255,255,255,.15);color:#fff;border-radius:7px;padding:7px 9px;font:14px Barlow;flex:1;min-width:0}
#cuEd .cu-hint{position:absolute;left:22px;bottom:18px;color:#a7a8ad;font-size:13px;background:rgba(14,15,19,.7);padding:6px 14px;border-radius:14px;pointer-events:none}
@media (max-width:760px){#cuEd .cu-side{left:8px;right:8px;width:auto;top:auto;height:50vh;bottom:8px}#cuEd .cu-hint{display:none}#cuEd .cu-pv{top:64px}}`;
const TABS = [['paint', 'Peinture'], ['livery', 'Livrée'], ['rim', 'Jantes'], ['wing', 'Aileron'], ['kit', 'Carrosserie'], ['det', 'Détails'], ['pre', 'Presets']];
const BUILTIN = [
  { name: 'Touge de nuit', look: { p: 'cos_paint_metal', c: 'f2f2f2', l: 'cos_livery_bicolore', c2: '1c1d21', r: 'cos_rim_mesh', rk: 'd9b44a', w: 'cos_wing_touge', wc: 0, k: 'cos_kit_lame', g: 'cos_glass_fonce', h: 3, cb: 2 } },
  { name: 'Rallye 90', look: { p: 'cos_paint_brillant', c: 'f2f2f2', l: 'cos_livery_laterale', c2: '0b3d91', r: 'cos_rim_rallye', rk: 'd9b44a', w: 'cos_wing_origine', k: 'cos_kit_rallye', g: 'cos_glass_origine' } },
  { name: 'Street néon', look: { p: 'cos_paint_cameleon', c: '7a2be2', c2: '00b3d6', l: 'cos_livery_aucune', r: 'cos_rim_deep', rk: '0d0d0f', w: 'cos_wing_swan', wc: 0, k: 'cos_kit_wide', g: 'cos_glass_limo', n: 'cos_neon', nc: 'ff2bd6', h: 5, cb: 6 } },
  { name: 'Course classique', look: { p: 'cos_paint_brillant', c: '0b3d91', l: 'cos_livery_bandes', c2: 'f2f2f2', r: 'cos_rim_sport', rk: 'c9ccd1', w: 'cos_wing_becquet', wc: 1, k: 'cos_kit_street' } },
];
let E = null;
function coins() { try { return window.ECO && ECO.W ? ECO.W.c | 0 : 0; } catch (e) { return 0; } }
function openEditor(carId) {
  if (E || !carId) return; const spec = (G.CARS || []).find(c => c.id === carId); if (!spec) return;
  if (!$('cuCss')) { const st = document.createElement('style'); st.id = 'cuCss'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.id = 'cuEd';
  el.innerHTML = `<canvas></canvas><div class="cu-top"><button class="cu-btn cu-back">← Garage</button><div class="cu-ttl"><small>ATELIER ESTHÉTIQUE</small><b></b></div></div>
    <div class="cu-coins"><span class="cu-coin">S</span><span class="cu-c"></span></div><div class="cu-pv"><span></span><button>Acheter</button></div>
    <div class="cu-side"><div class="cu-tabs">${TABS.map(([k, n], i) => `<button data-tab="${k}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div><div class="cu-body"></div><div class="cu-msg"></div></div>
    <div class="cu-hint">Glisse pour tourner · molette pour zoomer · Échap pour revenir</div>`;
  document.body.appendChild(el); el.querySelector('.cu-ttl b').textContent = spec.name;
  const canvas = el.querySelector('canvas'), q = G.GX && G.GX.preset <= 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !q, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, q ? 1 : 1.75)); renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#15171c'); scene.fog = new THREE.Fog('#15171c', 10, 26);
  try { scene.environment = window.CarModels.makeEnv ? window.CarModels.makeEnv(renderer, '#9aa4b4', '#16181d', '#ffffff', true) : null; } catch (e) { console.warn(e); }
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#2a2620', 0.45));
  const key = new THREE.DirectionalLight('#fff6ea', 1.1); key.position.set(2.5, 6, 3); key.castShadow = true; key.shadow.mapSize.set(q ? 1024 : 2048, q ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 1, far: 15 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; scene.add(key);
  const fill = new THREE.DirectionalLight('#b9d0ff', 0.45); fill.position.set(-4, 3, -3); scene.add(fill);
  // studio : sol sombre brillant, plateau tournant, bandeaux lumineux
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.6, metalness: 0.1, envMapIntensity: 0.25 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.25, 0.06, 72), new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.45, metalness: 0.3, envMapIntensity: 0.35 })); disc.position.y = -0.03; disc.receiveShadow = true; scene.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.018, 8, 120), new THREE.MeshBasicMaterial({ color: getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#ff8a1a' })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.005; scene.add(ring);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(6, 0.06, 0.25), new THREE.MeshBasicMaterial({ color: '#ffffff' })); b.position.set(0, 4.2, -1.6 + i * 1.6); scene.add(b); }
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.05, 80);
  const turn = new THREE.Group(); scene.add(turn);
  const saved = getLook(carId);
  E = { el, renderer, scene, camera, turn, spec, carId, look: norm(saved), prev: {}, tab: 'paint', mesh: null, raf: 0, yaw: 0.65, pitch: 0.22, dist: 7, wantYaw: 0.65, wantPitch: 0.22, wantDist: 7, tgtY: 0.55, auto: true, conf: null, t: 0 };
  const base = G.sel(); E.baseColor = (base && base.car && base.car.id === carId ? base.color : spec.color) || '#e8322b';
  if (!E.look.c) E.look.c = E.baseColor.replace('#', '').toLowerCase();
  requestAnimationFrame(() => el.classList.add('on'));
  rebuildCar(); renderSide(); wireEditor();
  let last = performance.now();
  const loop = now => { if (!E) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; frameEd(dt); E.raf = requestAnimationFrame(loop); };
  E.raf = requestAnimationFrame(loop);
  const rs = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; const nar = innerWidth < 760; if (nar) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.22, innerWidth, innerHeight); else camera.setViewOffset(innerWidth, innerHeight, Math.min(innerWidth * 0.16, 215), 0, innerWidth, innerHeight); camera.updateProjectionMatrix(); }; rs(); E.onResize = rs; addEventListener('resize', rs);
  E.onModel = e => { if (E && e.detail === spec.id) rebuildCar(); }; addEventListener('carmodel', E.onModel);
}
function view() { return norm(Object.assign({}, E.look, E.prev)); }
function rebuildCar() {
  if (!E) return; if (E.mesh) { E.turn.remove(E.mesh); E.mesh = null; }
  const c = new G.Car(E.spec, '#' + (view().c || 'e8322b'), false); c.cuLook = view();
  Custo.pre(c);
  const m = window.CarModels.build(c.spec, c.color, { a: c.a, b: c.b, tw: c.P.tw, R: c.P.R });
  if (m.userData.blob) m.userData.blob.visible = true;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  TIER_OVR = 2; try { Custo.decorate(c, m); } finally { TIER_OVR = null; } E.mesh = m; E.turn.add(m);
  E.pvList = Object.keys(E.prev).filter(k => E.prev[k] && BY.has(E.prev[k]) && !owned(E.prev[k]));
  const pv = E.el.querySelector('.cu-pv');
  if (E.pvList.length) { const it = BY.get(E.prev[E.pvList[0]]); pv.style.display = 'flex'; pv.querySelector('span').textContent = 'Aperçu : ' + it.name + (it.pass ? ' · à gagner dans le race pass' : '');
    const b = pv.querySelector('button'); b.style.display = it.pass ? 'none' : ''; b.innerHTML = `Acheter · ${nf(it.price)}`; b.onclick = () => buy(it.id); }
  else pv.style.display = 'none';
}
let rbT = 0; function rebuildSoon() { clearTimeout(rbT); rbT = setTimeout(rebuildCar, 90); }
function focusTab(tab) { const v = { paint: [0.65, 0.22, 7, 0.55], livery: [0.9, 0.55, 7.2, 0.5], rim: [1.25, 0.08, 3.8, 0.35], wing: [2.55, 0.3, 6.4, 0.7], kit: [0.4, 0.1, 6.6, 0.35], det: [1.1, 0.12, 6.8, 0.4], pre: [0.65, 0.22, 7.4, 0.55] }[tab] || [0.65, 0.22, 7, 0.55];
  E.wantYaw = v[0]; E.wantPitch = v[1]; E.wantDist = v[2]; E.tgtY = v[3]; E.auto = false; }
function frameEd(dt) {
  E.t += dt; const k = 1 - Math.exp(-dt * 3.2);
  if (E.auto) E.wantYaw += dt * 0.12;
  E.yaw += (E.wantYaw - E.yaw) * k; E.pitch += (E.wantPitch - E.pitch) * k; E.dist += (E.wantDist - E.dist) * k;
  const cy = Math.cos(E.pitch), c = E.camera; c.position.set(Math.sin(E.yaw) * cy * E.dist, 0.25 + Math.sin(E.pitch) * E.dist, Math.cos(E.yaw) * cy * E.dist); c.lookAt(0, E.tgtY, 0);
  E.renderer.render(E.scene, c);
}
function credit(id) { const it = BY.get(id); return it && it.m && CREDIT[it.m] && !window.CAR_GLB_EXT ? `<p class="cu-cr">Modèle 3D : ${esc(CREDIT[it.m])} · CC BY 4.0</p>` : ''; }
function colRow(field, list, label) { const v = E.look[field];
  return `<div class="cu-h">${label}</div><div class="cu-cols">${list.map(c => c ? `<button data-col="${field}" data-v="${c}" style="background:#${c}" class="${v === c ? 'on' : ''}" aria-label="#${c}"></button>` : `<button data-col="${field}" data-v="" class="orig ${v === c ? 'on' : ''}" title="D’origine" aria-label="D’origine">↺</button>`).join('')}<input type="color" data-colin="${field}" value="#${v || 'ffffff'}" title="Couleur personnalisée"></div>`; }
function tile(it) { const slot = SLOT_OF[it.t], eq = E.look[slot] === it.id, pv = E.prev[slot] === it.id, own = owned(it.id);
  const tag = eq ? '<em class="eq">Équipé</em>' : own ? (it.price || it.pass ? '<em>Débloqué</em>' : '<em class="free">Offert</em>') : it.pass ? '<em class="pass">Race pass</em>' : `<em class="buy">S ${nf(it.price)}</em>`;
  return `<button class="cu-it ${eq ? 'eq' : ''} ${pv ? 'pv' : ''}" data-it="${it.id}" title="${esc(it.d || it.name)}">${swatchHtml(it)}<span>${esc(it.name)}</span>${tag}</button>`; }
function grid(t) { const lock = t === 'wing' && !wingFree(E.spec.id) && !WING_CUT.has(E.spec.id);
  return (lock ? '<p style="color:#ffd75a;font-size:13px;margin:4px 2px 8px">Cette voiture garde son aileron d’origine (il fait partie du modèle 3D).</p>' : '') + `<div class="cu-grid">${CAT.filter(x => x.t === t && !(lock && x.id !== DEF.w)).map(tile).join('')}</div>`; }
function renderSide() {
  if (!E) return; const b = E.el.querySelector('.cu-body'), L = E.look, tab = E.tab; let h = '';
  E.el.querySelector('.cu-c').textContent = nf(coins());
  E.el.querySelectorAll('.cu-tabs button').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  if (tab === 'paint') { h = colRow('c', PALETTE, 'Couleur') + '<div class="cu-h">Finition</div>' + grid('paint'); if (BY.get(L.p).two || E.prev.p === 'cos_paint_cameleon') h += colRow('c2', PALETTE, 'Couleur 2 (caméléon)'); }
  else if (tab === 'livery') h = grid('livery') + colRow('c2', PALETTE, 'Couleur 2 de la livrée');
  else if (tab === 'rim') { const st = E.look.r === DEF.r, ok = !st || stockRimOk(E.spec.id);
    h = grid('rim') + credit(E.look.r) + colRow('rk', RIMCOL, st ? 'Couleur des jantes d’origine' : 'Couleur des jantes') + (ok ? '' : '<p style="color:#ffd75a;font-size:13px;margin:2px 2px 8px">Sur ce modèle, la jante d’origine est peinte dans la même texture que la caisse : choisis une autre jante pour changer sa couleur.</p>') + colRow('ca', PALETTE, 'Étriers de frein (jantes personnalisées)'); }
  else if (tab === 'wing') h = grid('wing') + credit(L.w) + `<div class="cu-h">Matière de l'aileron / du becquet</div><div class="cu-seg">${WFIN.map((n, i) => `<button data-wc="${i}" class="${L.wc === i ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  else if (tab === 'kit') h = grid('kit') + '<p class="tag" style="font-size:13px;color:#a7a8ad;margin:10px 2px">Les pièces sont ajustées au dessin de chaque voiture. Purement esthétique : la tenue de route ne change pas.</p>';
  else if (tab === 'det') h = '<div class="cu-h">Vitres</div>' + grid('glass') + '<div class="cu-h">Néons</div>' + grid('neon') + colRow('nc', NEONCOL, 'Couleur des néons')
    + `<div class="cu-h">Assiette (visuel)</div><div class="cu-rng">Hauteur −<input type="range" min="0" max="6" step="1" data-rng="h" value="${L.h}"><b>${L.h} cm</b></div><div class="cu-rng">Carrossage<input type="range" min="0" max="8" step="1" data-rng="cb" value="${L.cb}"><b>${L.cb}°</b></div>`;
  else if (tab === 'pre') {
    h = `<div class="cu-h">Enregistrer ce look</div><div class="cu-pre"><input class="cu-in" maxlength="24" placeholder="Nom du preset" id="cuPreName"><button data-psave="1">Enregistrer</button></div>`;
    h += '<div class="cu-h">Mes presets</div>' + (store.presets.length ? store.presets.map((p, i) => `<div class="cu-pre"><b>${esc(p.name)}</b><button data-papply="${i}">Appliquer</button><button data-pcode="${i}" title="Copier le code pour le partager">Code</button><button data-pdel="${i}" title="Supprimer">✕</button></div>`).join('') : '<p style="color:#8d8f96;font-size:13px;margin:4px 2px">Aucun preset pour l’instant. Un preset garde tout le look et s’applique à n’importe quelle voiture.</p>');
    h += '<div class="cu-h">Looks prêts à l’emploi</div>' + BUILTIN.map((p, i) => `<div class="cu-pre"><b>${esc(p.name)}</b><small>${lockedIn(p.look)}</small><button data-pbuilt="${i}">Essayer</button></div>`).join('');
    h += `<div class="cu-h">Code de preset d’un pote</div><div class="cu-pre"><input class="cu-in" id="cuCode" placeholder="Colle le code ici"><button data-pimport="1">Importer</button></div>`;
  }
  b.innerHTML = h;
}
function lockedIn(look) { const n = Object.values(SLOT_OF).filter(s => look[s] && !owned(look[s])).length; return n ? `${n} à débloquer` : 'tout débloqué'; }
function msg(t) { const m = E && E.el.querySelector('.cu-msg'); if (m) { m.textContent = t || ''; clearTimeout(msg.t); if (t) msg.t = setTimeout(() => { if (E) m.textContent = ''; }, 4000); } }
function commit() { const clean = norm(E.look), same = clean.c === E.baseColor.replace('#', '').toLowerCase() && isDefault(Object.assign({}, clean, { c: '' }));
  store.looks[E.carId] = same ? Object.assign({}, clean, { c: '' }) : clean; save(); fire(E.carId); }
function pick(id) { const it = BY.get(id); if (!it) return; const slot = SLOT_OF[it.t];
  if (owned(id)) { E.look[slot] = id; delete E.prev[slot]; commit(); msg(''); }
  else { E.prev = {}; E.prev[slot] = id; msg(it.pass ? 'Objet exclusif du race pass : aperçu seulement.' : 'Aperçu. Achète-le pour le garder.'); }
  rebuildCar(); renderSide(); }
async function buy(id) { const it = BY.get(id), p = priceOf(id); if (!it || p == null) return;
  if (!window.ECO || !ECO.buy) { msg('Boutique indisponible.'); return; }
  if (coins() < p) { msg('Pas assez de speedcoins.'); return; }
  if (E.conf !== id) { E.conf = id; const b = E.el.querySelector('.cu-pv button'); b.textContent = 'Confirmer l’achat ?'; return; }
  E.conf = null; let ok = false; try { ok = await ECO.buy(id); } catch (e) { ok = false; }
  if (!E) return;
  if (ok) { const slot = SLOT_OF[it.t]; E.look[slot] = id; delete E.prev[slot]; commit(); msg(it.name + ' débloqué !'); sfx(); }
  else msg('Achat impossible (connexion ou boutique hors ligne).');
  rebuildCar(); renderSide(); }
let AC = null; function sfx() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime; for (const [f, d] of [[660, 0], [990, 0.08]]) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25); o.connect(g).connect(AC.destination); o.start(t + d); o.stop(t + d + 0.3); } } catch (e) {} }
function wireEditor() {
  const el = E.el, cv = el.querySelector('canvas');
  el.querySelector('.cu-back').onclick = closeEditor;
  el.querySelector('.cu-tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; E.tab = b.dataset.tab; focusTab(E.tab); renderSide(); };
  const body = el.querySelector('.cu-body');
  body.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.it) return pick(d.it);
    if (d.col) { E.look[d.col] = d.v; commit(); rebuildCar(); renderSide(); return; }
    if (d.wc != null) { E.look.wc = +d.wc; commit(); rebuildCar(); renderSide(); return; }
    if (d.psave) { const n = ($('cuPreName').value || '').trim().slice(0, 24) || ('Preset ' + (store.presets.length + 1)); store.presets.unshift({ name: n, look: enc(view()) }); store.presets = store.presets.slice(0, 20); save(); msg('Preset « ' + n + ' » enregistré.'); renderSide(); return; }
    if (d.papply != null) { const p = store.presets[+d.papply]; if (p) applyLook(dec(p.look), p.name); return; }
    if (d.pbuilt != null) { const p = BUILTIN[+d.pbuilt]; if (p) applyLook(norm(p.look), p.name); return; }
    if (d.pdel != null) { store.presets.splice(+d.pdel, 1); save(); renderSide(); return; }
    if (d.pcode != null) { const p = store.presets[+d.pcode]; if (!p) return; const code = 'AP1:' + btoa(unescape(encodeURIComponent(p.name + '\n' + p.look))); try { navigator.clipboard.writeText(code); msg('Code copié : envoie-le à un pote.'); } catch (er) { prompt('Code du preset', code); } return; }
    if (d.pimport) { const raw = ($('cuCode').value || '').trim(); try { if (!raw.startsWith('AP1:')) throw 0; const [n, l] = decodeURIComponent(escape(atob(raw.slice(4)))).split('\n'); const look = dec(l); store.presets.unshift({ name: String(n || 'Preset importé').slice(0, 24), look: enc(look) }); save(); applyLook(look, n); } catch (er) { msg('Code illisible.'); } return; } });
  body.addEventListener('input', e => { const t = e.target;
    if (t.dataset.colin) { E.look[t.dataset.colin] = t.value.replace('#', '').toLowerCase(); commit(); rebuildSoon(); return; }
    if (t.dataset.rng) { E.look[t.dataset.rng] = +t.value; t.nextElementSibling.textContent = t.value + (t.dataset.rng === 'h' ? ' cm' : '°'); commit(); rebuildSoon(); } });
  body.addEventListener('change', e => { if (e.target.dataset.colin) renderSide(); });
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; E.auto = false; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = { x: e.clientX, y: e.clientY }; E.wantYaw -= dx * 0.008; E.wantPitch = clamp(E.wantPitch + dy * 0.005, 0.02, 1.2); });
  cv.addEventListener('pointerup', () => { down = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); E.wantDist = clamp(E.wantDist * (e.deltaY > 0 ? 1.08 : 0.92), 2.6, 11); }, { passive: false });
  E.onKey = e => { if (!E) return; if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); closeEditor(); } else if (!/INPUT/.test((e.target && e.target.tagName) || '')) e.stopPropagation(); };
  addEventListener('keydown', E.onKey, true);
  E.onEco = () => { if (E) renderSide(); }; addEventListener('eco', E.onEco);
}
function applyLook(look, name) { const keep = E.look.c; E.prev = {}; const L = norm(look); if (!L.c) L.c = keep;
  for (const s of Object.values(SLOT_OF)) if (!owned(L[s])) { E.prev[s] = L[s]; L[s] = E.look[s]; }
  E.look = L; commit(); rebuildCar(); renderSide();
  const n = Object.keys(E.prev).length; msg(n ? `« ${name} » appliqué. ${n} élément(s) en aperçu à débloquer.` : `« ${name} » appliqué.`); }
function closeEditor() {
  if (!E) return; const r = E; E = null; commit2(r);
  r.el.classList.remove('on'); cancelAnimationFrame(r.raf);
  removeEventListener('resize', r.onResize); removeEventListener('carmodel', r.onModel); removeEventListener('keydown', r.onKey, true); removeEventListener('eco', r.onEco);
  setTimeout(() => { try { r.renderer.dispose(); if (r.renderer.forceContextLoss) r.renderer.forceContextLoss(); } catch (e) {} r.el.remove(); }, 320);
}
function commit2(r) { const prev = E; E = r; try { commit(); } finally { E = prev; } }

// ------------------------------------------------------------------ bouton dans le garage + raccord avec les pastilles de couleur
function mountButton() {
  const sw = $('swatches'); if (!sw || $('cuOpen')) return;
  const row = document.createElement('div'); row.className = 'row'; row.id = 'cuRow';
  row.innerHTML = '<button id="cuOpen" style="flex:1">🎨 Personnaliser l’apparence</button><span class="chip" id="cuSum" style="align-self:center"></span>';
  sw.parentNode.insertBefore(row, sw.nextSibling);
  $('cuOpen').onclick = () => { const s = G.sel(); if (s && s.car) openEditor(s.car.id); };
  // une pastille du garage change la couleur de base du look de cette voiture
  sw.addEventListener('click', e => { const b = e.target.closest('button[data-c]'); if (!b) return; const s = G.sel(); if (!s || !s.car) return; const l = store.looks[s.car.id]; if (l && l.c) { l.c = ''; save(); } }, true);
  const upd = () => { const s = G.sel(); if (!s || !s.car || !$('cuSum')) return; const l = getLook(s.car.id), n = Object.values(SLOT_OF).filter(k => l[k] !== DEF[k]).length + (l.h || l.cb ? 1 : 0); $('cuSum').textContent = n ? n + ' élément' + (n > 1 ? 's' : '') + ' perso' : 'Look d’origine'; };
  addEventListener('carlook', upd); new MutationObserver(upd).observe($('carName'), { childList: true, characterData: true, subtree: true }); upd();
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mountButton); else mountButton();
setTimeout(() => { const id = ((G.sel() || {}).car || {}).id; if (id && store.looks[id] && !isDefault(getLook(id))) fire(id); }, 0); // le garage se reconstruit avec le look enregistré
})();
