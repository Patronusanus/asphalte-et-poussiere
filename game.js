// Asphalte & Poussière — moteur de jeu (Three.js r128, physique maison)
(function () {
'use strict';
const { CARS, CATS, THEMES, SURF, TYRE_MU, MAPS, MODES, COLORS } = window.GAME_DATA;
const { CLASSES, clsOf } = window.GAME_DATA; /*CLS-GAME*/ // catégories réelles (data.js)
const NETH = window.NETH = window.NETH || {}; // points d'accroche du multijoueur (net.js)
const G = 9.81, DT = 1 / 240, TAU = Math.PI * 2;
const $ = id => document.getElementById(id);

// CHIC3D : accessoires de chicane en vrais modèles 3D (Objaverse / Sketchfab, CC BY 4.0 : voir cars/CREDITS.md)
const PROPS = { g: {}, p: null };
function loadProps() {
  if (PROPS.p) return PROPS.p;
  const base = window.CAR_GLB_BASE || 'cars/', ext = window.CAR_GLB_EXT || '.glb';
  PROPS.p = Promise.all(['barrier', 'tyres', 'bale', 'cone'].map(k => new Promise(ok => {
    if (!THREE.GLTFLoader) return ok();
    new THREE.GLTFLoader().load(base + 'prop_' + k + ext, g => { const parts = []; g.scene.updateMatrixWorld(true);
      g.scene.traverse(o => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const m = o.material; if (m.map) m.map.anisotropy = 4; parts.push([geo, m]); } });
      PROPS.g[k] = parts; ok(); }, undefined, () => ok()); })));
  return PROPS.p;
}
try { loadProps(); } catch (e) {}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const fmt = t => { if (!isFinite(t)) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi; const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v); }
function fbm(x, z) { return vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17; }

// ---------------- Réglages ----------------
const store = { get(k, d) { try { const v = localStorage.getItem('ap_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ap_' + k, JSON.stringify(v)); } catch (e) {} } };
try { if (store.get('recv', 0) < 2) { /*RECV*/ // records remis à zéro (pénalités barrières/cuts, 2026-12-11)
  for (const k of Object.keys(localStorage)) if (/^ap_(best_|lbme_|lbrank_|lbq$)/.test(k)) localStorage.removeItem(k); store.set('recv', 2); } } catch (e) {}
const S = Object.assign({ qual: 1, gear: 'auto', assist: 0.5, abs: 1, tc: 1, diff: 0.94, sound: 1, music: 1, fps: 0 }, store.get('opts', {}));
S.diff = +S.diff; if (!(S.diff >= 0.8 && S.diff <= 1.1)) S.diff = 0.94; /*IA-DIFF*/
if (!Array.isArray(S.fov) || S.fov.length !== 4) S.fov = [62, 62, 58, 66]; // FOV de base par vue : poursuite, poursuite lointaine, capot, cockpit
const CAM_FR = ['Poursuite', 'Poursuite lointaine', 'Capot', 'Cockpit'];
if (!S.ckv) { if (S.fov[3] <= 56) S.fov[3] = 66; S.ckv = 1; } // vue intérieure : FOV plus large par défaut
function nextCam() { camMode = (camMode + 1) % 4; msg('Caméra : ' + CAM_FR[camMode] + ' · FOV ' + S.fov[camMode] + '°', 1200); }
function fovStep(d) { S.fov[camMode] = clamp(S.fov[camMode] + d, 35, 100); store.set('opts', S); msg(CAM_FR[camMode] + ' · FOV ' + S.fov[camMode] + '°', 1200); }
if ((S.v || 0) < 5) { S.assist = 1; S.abs = 1; S.tc = 1; S.gear = 'auto'; S.v = 5; } // v5 : aides fortes par défaut
// ---------------- Réglages graphiques (préréglages + options séparées) ----------------
const GFX_KEYS = ['res', 'dyn', 'shadow', 'dist', 'dens', 'mat', 'refl', 'fx', 'aa'];
const GFX_PRESETS = [ // 0 Très bas, 1 Bas, 2 Moyen, 3 Haut, 4 Ultra
  { res: 0.5, dyn: 1, shadow: 0, dist: 0.45, dens: 0.15, mat: 0, refl: 0, fx: 0, aa: 0 },
  { res: 0.7, dyn: 1, shadow: 0, dist: 0.6, dens: 0.35, mat: 1, refl: 0, fx: 1, aa: 0 },
  { res: 1, dyn: 1, shadow: 2, dist: 0.85, dens: 0.7, mat: 2, refl: 1, fx: 2, aa: 1 },
  { res: 1.25, dyn: 1, shadow: 3, dist: 1, dens: 1, mat: 2, refl: 1, fx: 2, aa: 1 },
  { res: 1.5, dyn: 0, shadow: 4, dist: 1.2, dens: 1.3, mat: 2, refl: 1, fx: 2, aa: 1 },
  { res: 0.3, dyn: 1, shadow: 0, dist: 0.3, dens: 0, mat: 0, refl: 0, fx: 0, aa: 0 }]; /*GFX-MINI*/ // 5 Minimum : PC sans carte graphique (GX.preset reste 0, Minimum = dens 0)
const PRESET_FR = ['Très bas', 'Bas', 'Moyen', 'Haut', 'Ultra', 'Minimum'];
const presetName = () => GX.dens === 0 && GX.preset === 0 ? 'Minimum' : PRESET_FR.concat('Perso')[GX.preset < 0 ? 6 : GX.preset];
function gpuName() { let n = ''; try { const c = document.createElement('canvas'), gl = c.getContext('webgl') || c.getContext('experimental-webgl');
  if (gl) { const e = gl.getExtension('WEBGL_debug_renderer_info'); n = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } } catch (e) {} return n; }
function gpuShort(n) { n = n || 'inconnue'; const m = /^ANGLE \(([^,]+), (.+?)(, [^,]*)?\)$/.exec(n); if (m) n = m[2]; return n.replace(/ (Direct3D|vs_|OpenGL|Metal|\(0x).*$/i, '').replace(/\((R|TM)\)/g, '').trim(); }
function guessPreset(name) { // PC faible (GPU intégré ancien, peu de cœurs/mémoire, rendu logiciel) → préréglage bas
  const n = (name || '').toLowerCase(), cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  const mobile = /android|iphone|ipad|mobile/i.test(navigator.userAgent);
  let p;
  if (/swiftshader|llvmpipe|softpipe|basic render|software|virtualbox|vmware/.test(n)) p = 0;
  else if (/geforce|nvidia|quadro|rtx|gtx|radeon ?rx|radeon pro|\barc\b|apple m\d (pro|max|ultra)/.test(n)) p = /\b(mx|gt) ?\d/.test(n) ? 2 : 3;
  else if (/iris|apple|adreno.{0,8}[6-9]\d\d|radeon|mali-g[7-9]|xclipse/.test(n)) p = 2;
  else if (/intel|uhd|hd graphics|mali|adreno|powervr|videocore|sgx/.test(n)) p = 1;
  else p = cores >= 8 ? 2 : 1;
  if (p > 0 && (cores <= 2 || mem <= 2)) p--;
  if (p === 2 && mem <= 4 && !/geforce|nvidia|radeon ?rx/.test(n)) p = 1;
  if (p === 1 && /intel|uhd|hd graphics|radeon/.test(n) && (cores <= 4 || mem <= 4)) p = 0; // ordis de lycée / portables d'entrée de gamme
  if (mobile) p = Math.min(p, 1);
  return p;
}
const GPU = gpuName();
if (!S.gfx) { const had = store.get('opts', null); const p = had ? [1, 2, 3][S.qual] ?? 2 : guessPreset(GPU); S.gfx = Object.assign({ preset: p, cap: 0, hint: 1, auto: !had }, GFX_PRESETS[p]); if (!had) S.fps = p === 0 ? 1 : S.fps; }
const GX = S.gfx; for (const k of GFX_KEYS) if (GX[k] == null) GX[k] = GFX_PRESETS[2][k];
const lobbyQ = () => GX.shadow === 0 || !GX.refl ? 0 : GX.shadow >= 3 ? 2 : 1; // qualité du garage 3D
S.qual = lobbyQ();

// ---------------- Rendu ----------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !!GX.aa, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.shadowMap.type = GX.shadow === 1 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.physicallyCorrectLights = false;
let pixelRatio = 1, basePR = 1;
function applyQuality() { // résolution de rendu : 100 % = l'écran (plafonné à 1,5 px par pixel CSS)
  const dpr = window.devicePixelRatio || 1;
  basePR = pixelRatio = clamp(GX.res * Math.min(dpr, 1.5), 0.25, 2.5);
  renderer.setPixelRatio(pixelRatio); resize(); applyDist();
}
let raceFog = 0;
function applyDist() { // distance d'affichage : brouillard + plan lointain de la caméra
  if (!scene || !scene.fog || !raceFog || state === 'menu') return; const f = raceFog * GX.dist;
  scene.fog.near = f * 0.3; scene.fog.far = f * 1.1; camera.far = f + 300; camera.updateProjectionMatrix(); }
// matériaux simplifiés : 0 = Lambert (éclairage par sommet, très rapide), 1 = sans vernis, 2 = complets
const matCache = new Map();
function simplifyMat(m, lvl) {
  if (!m || lvl >= 2 || m.isShaderMaterial || m.isMeshBasicMaterial || !m.isMeshStandardMaterial) return m;
  if (lvl === 1 && !m.isMeshPhysicalMaterial) return m;
  const key = m.uuid + lvl; let r = matCache.get(key); if (r) return r;
  if (lvl === 1) r = new THREE.MeshStandardMaterial().copy(m);
  else { r = new THREE.MeshLambertMaterial({ color: m.color.clone(), map: m.map, vertexColors: m.vertexColors, emissive: m.emissive.clone(), emissiveIntensity: m.emissiveIntensity, emissiveMap: m.emissiveMap,
      transparent: m.transparent, opacity: m.opacity, side: m.side, depthWrite: m.depthWrite, depthTest: m.depthTest, alphaTest: m.alphaTest, fog: m.fog,
      polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
    if (m.metalness > 0.5) r.color.multiplyScalar(0.75); r.name = m.name; /*CUSTO*/ }
  matCache.set(key, r); return r; }
function simplify(root) { if (GX.mat >= 2 || !root) return root; root.traverse(o => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(x => simplifyMat(x, GX.mat)) : simplifyMat(o.material, GX.mat); }); return root; }
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1500);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (fx.smokeMat) fx.smokeMat.uniforms.scale.value = innerHeight * pixelRatio * 0.5 / Math.tan(camera.fov * Math.PI / 360); }
addEventListener('resize', resize);

// ---------------- Textures procédurales ----------------
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; if (rep) t.repeat.set(rep[0], rep[1]); return t; }
function speckle(g, w, h, base, n, amp, r) { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(Math.random() * w, Math.random() * h, r, r); } }
function roadTex(kind, lines, markings=true) {
  const scale=GX.mat>0 && (kind==="asphalt"||kind==="concrete")?2:1;
  return canvasTex(256*scale,512*scale,(g,w,h)=>{
    if (kind === 'dirt' || kind === 'sand') {
      const base = kind === 'dirt' ? '#7a5e3f' : '#c47a45';
      speckle(g, w, h, base, 9000, 0.35, 2);
      g.globalAlpha = 0.22; g.fillStyle = '#2b1d10';
      for (const u of [0.28, 0.72]) for (let y = 0; y < h; y += 2) g.fillRect(u * w - 14 + Math.sin(y * 0.05) * 3, y, 28, 2);
      g.globalAlpha = 1;
    } else {
      const random=rng(507), asphalt=kind==='asphalt';
      speckle(g,w,h,asphalt?'#48494b':'#868789',w*h*.17,.26,1.35);
      // Grain, bandes de roulement et fissures de reprise.
      for(const u of [.15,.37,.63,.85]){
        const band=g.createLinearGradient(w*(u-.075),0,w*(u+.075),0);
        band.addColorStop(0,'rgba(20,19,17,0)');
        band.addColorStop(.5,'rgba(20,19,17,.19)');
        band.addColorStop(1,'rgba(20,19,17,0)');
        g.fillStyle=band;g.fillRect(w*(u-.075),0,.15*w,h);
      }
      for(let j=0;j<90;j++){
        g.fillStyle=j%3?'rgba(26,24,22,.074)':'rgba(218,215,198,.065)';
        g.fillRect(random()*w,random()*h,.5+random()*2,random()*h*.18);
      }
      for(let k=0;k<6;k++){
        let x=random()*w,y=random()*h;
        g.beginPath();g.moveTo(x,y);
        for(let i=0;i<14;i++){x+=(random()-.42)*8;y+=random()*6;g.lineTo(x,y);}
        g.strokeStyle='rgba(20,21,23,.46)';g.lineWidth=.85;g.stroke();
      }
      if(!asphalt){g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,0,w,2);g.fillRect(w/2-1,0,2,h);}
      if(!markings)return;
      g.fillStyle='#deddd2';g.fillRect(w*.024,0,w*.016,h);g.fillRect(w*.96,0,w*.016,h);
      if(lines){g.fillStyle='#e7c764';for(let y=0;y<h;y+=h/4)g.fillRect(w*.493,y,w*.014,h*.133);}
      g.fillStyle='rgba(44,40,36,.37)';
      for(let i=0;i<900;i++)g.fillRect(([.024,.493,.96][i%3]+random()*.016)*w,random()*h,random()*2,random()*4);

    }
  });
}
const TEX = {};
function makeTextures() {
  TEX.kerb = canvasTex(64, 64, (g) => { g.fillStyle = '#d8231c'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#f2f2f2'; g.fillRect(0, 32, 64, 32); });
  TEX.checker = canvasTex(64, 64, (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 8, j * 8, 8, 8); } });
  TEX.tires = canvasTex(64, 32, (g) => { g.fillStyle = '#16171a'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#d8231c'; g.fillRect(0, 12, 32, 8); g.fillStyle = '#eee'; g.fillRect(32, 12, 32, 8); });
  TEX.windows = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#0d0f16'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 16) for (let x = 6; x < w; x += 14) { const r = Math.random(); g.fillStyle = r < 0.45 ? (r < 0.15 ? '#ffd27a' : r < 0.3 ? '#9fd4ff' : '#ffe9b8') : '#141822'; g.fillRect(x, y, 8, 10); } });
  TEX.blob = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 4, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  TEX.blob.encoding = THREE.LinearEncoding;
}

// ---------------- Géométrie utilitaire ----------------
function mergeColored(parts) { // parts: [geometry, color]
  let total = 0; const arrs = parts.map(([g, col]) => { const ng = g.index ? g.toNonIndexed() : g; ng.computeVertexNormals(); total += ng.attributes.position.count; return [ng, new THREE.Color(col)]; });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), colA = new Float32Array(total * 3); let o = 0;
  for (const [g, c] of arrs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.attributes.position.count; i++) { colA[(o + i) * 3] = c.r; colA[(o + i) * 3 + 1] = c.g; colA[(o + i) * 3 + 2] = c.b; } o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(colA, 3)); return out;
}

// immeubles fusionnés : les UV suivent la taille réelle de chaque façade (fenêtres de 2,7 m × 3 m partout, au lieu d'une texture étirée)
function facadeGeo(items) { // items: [x, y, z, yaw, largeur, hauteur, profondeur]
  const parts = []; let total = 0;
  for (const [x, y, z, yaw, w, h, d] of items) {
    const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(), uv = b.attributes.uv;
    for (let f = 0; f < 6; f++) { const fw = f < 2 ? d : w; // faces ±x : profondeur ; ±z : largeur ; ±y : toit (sombre)
      for (let k = 0; k < 6; k++) { const i = f * 6 + k; if (f === 2 || f === 3) uv.setXY(i, 0.02, 0.98); else uv.setXY(i, uv.getX(i) * fw / 24, uv.getY(i) * h / 48); } }
    b.translate(0, h / 2, 0); b.rotateY(yaw); b.translate(x, y, z); parts.push(b); total += b.attributes.position.count;
  }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uvs = new Float32Array(total * 2); let o = 0;
  for (const b of parts) { pos.set(b.attributes.position.array, o * 3); nor.set(b.attributes.normal.array, o * 3); uvs.set(b.attributes.uv.array, o * 2); o += b.attributes.position.count; b.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); return out;
}

// ---------------- Piste ----------------
const NO_SOLIDS = [];
class Track {
  constructor(map) {
    this.map = map; this.closed = map.closed; this.w = map.width; this.edge = map.width / 2 + map.runoff;
    this.wallD = this.edge + (map.wall === 'none' ? 45 : 0);
    const g = map.gen; let pts;
    if (g.kind === 'road') pts = this.genRoad(g);
    else {
      const ctrl = [];
      if (g.kind === 'polar') { const N = 64, R = rng(g.seed); for (let k = 0; k < N; k++) { const th = k / N * TAU; let r = 1; for (const [h, a, p] of g.harm) r += a * Math.sin(h * th + p);
        r += (R() - 0.5) * 0.015; ctrl.push(new THREE.Vector3(Math.cos(th) * g.R * r, g.elev * (0.5 + 0.5 * Math.sin(th * 2 + g.seed)), Math.sin(th) * g.R * r)); } }
      if (g.kind === 'points') pts = fillet(g.pts, g.r || 30);
      else { const curve = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', g.kind === 'points' ? 0.2 : 0.5);
      const n = Math.round(curve.getLength() / 2); pts = curve.getSpacedPoints(n); pts.pop();
      pts = pts.map(p => [p.x, p.y + 0.2, p.z]); }
    }
    const n = this.n = pts.length;
    this.X = new Float32Array(n); this.Y = new Float32Array(n); this.Z = new Float32Array(n);
    this.TX = new Float32Array(n); this.TZ = new Float32Array(n); this.K = new Float32Array(n); this.S = new Float32Array(n); this.GR = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.X[i] = pts[i][0]; this.Y[i] = pts[i][1]; this.Z[i] = pts[i][2]; }
    let s = 0; const hd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.idx(i - 1), b = this.idx(i + 1);
      let tx = this.X[b] - this.X[a], tz = this.Z[b] - this.Z[a]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; this.TX[i] = tx; this.TZ[i] = tz; hd[i] = Math.atan2(tx, tz);
      this.GR[i] = (this.Y[b] - this.Y[a]) / l;
      if (i > 0) s += Math.hypot(this.X[i] - this.X[i - 1], this.Z[i] - this.Z[i - 1]); this.S[i] = s;
    }
    this.len = s + (this.closed ? Math.hypot(this.X[0] - this.X[n - 1], this.Z[0] - this.Z[n - 1]) : 0);
    const kr = new Float32Array(n);
    for (let i = 0; i < n; i++) { let d = hd[this.idx(i + 1)] - hd[this.idx(i - 1)]; d = Math.atan2(Math.sin(d), Math.cos(d)); kr[i] = d / 4; }
    for (let i = 0; i < n; i++) { let a = 0; for (let k = -3; k <= 3; k++) a += kr[this.idx(i + k)]; this.K[i] = a / 7; }
    this.startI = this.closed ? 0 : 20; this.finishI = this.closed ? 0 : n - 80;
    this.buildGrid(); this.buildProfile(); this.buildNotes(); this.fitPlane();
    this.lakes = [];
    if (map.lakes) { const R = rng(77); this.lakes = []; // lacs : cuvettes à niveau constant, loin de la piste
      for (let tries = 0; tries < 400 && this.lakes.length < 9; tries++) { const i = Math.floor(R() * n), sd = R() < 0.5 ? -1 : 1, r = 35 + R() * 55, off = this.edge + r + 25 + R() * 40;
        const x = this.X[i] - this.TZ[i] * sd * off, z = this.Z[i] + this.TX[i] * sd * off;
        if (this.nearest(x, z, 8).d < r + 22 || this.lakes.some(L => Math.hypot(L.x - x, L.z - z) < L.r + r + 10)) continue;
        this.lakes.push({ x, z, r, y: 0 }); }
      for (const L of this.lakes) { const keep = this.lakes; this.lakes = []; L.y = this.terrainH(L.x, L.z) - 1.2; this.lakes = keep; } }
  }
  idx(i) { const n = this.n; return this.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1); }
  genSeq(g) { /*MONTAGNES : tracé scripté (S = droite, L/R = virage rayon/angle, G = pente)*/
    const P = []; let x = 0, z = 0, h = (g.h0 != null ? g.h0 : 90) * Math.PI / 180, s = 0, y = 0, gr = g.grade || 0, lastS = 0;
    const step = () => { x += Math.sin(h) * 2; z += Math.cos(h) * 2; y += gr * 2; s += 2; P.push([x, z, s, y]); };
    for (const t of g.seq) {
      if (t[0] === 'S') { for (let d = 0; d < t[1]; d += 2) step(); lastS = t[1]; }
      else if (t[0] === 'G') gr = t[1];
      else { const ang = t[2] * Math.PI / 180 * (t[0] === 'L' ? 1 : -1), st = Math.max(2, Math.round(Math.abs(ang) * t[1] / 2)), dh = ang / st; for (let k = 0; k < st; k++) { h += dh; step(); } lastS = 0; }
    }
    const finishS = s - Math.max(lastS, 160), jumps = [];
    if (g.jumps) { const Rj = rng(g.seed || 7), nJ = g.jumps; for (let k = 0; k < nJ; k++) jumps.push(300 + (finishS - 500) * (k + 0.2 + Rj() * 0.6) / nJ); }
    this.jumps = jumps;
    return P.map(([px, pz, ps, py]) => { let yy = py + (g.wave || 0) * (Math.sin(ps / 83) + 0.6 * Math.sin(ps / 37 + 1));
      for (const j of jumps) yy += (g.jumpH || 2.6) * Math.exp(-(((ps - j) / 13) ** 2)); return [px, yy + 60, pz]; });
  }
  genRoad(g) {
    if (g.seq) return this.genSeq(g);
    const minSep = this.w * 2 + 24;
    for (let att = 0; att < 200; att++) {
      const R = rng(g.seed * 977 + att);
      const P = []; let x = 0, z = 0, h = Math.PI / 2, s = 0, lastHP = 0;
      const straight = L => { for (let d = 0; d < L; d += 2) { x += Math.sin(h) * 2; z += Math.cos(h) * 2; P.push([x, z, s]); s += 2; } };
      const arc = (r, ang) => { const steps = Math.max(2, Math.round(Math.abs(ang) * r / 2)); const dh = ang / steps; for (let k = 0; k < steps; k++) { h += dh; x += Math.sin(h) * 2; z += Math.cos(h) * 2; P.push([x, z, s]); s += 2; } };
      straight(50);
      while (s < g.len) {
        const t = R();
        if (t < g.hairpin * 0.5 && s - lastHP > 220) {
          straight(20 + R() * 30);
          const sg = Math.cos(h + Math.PI / 2) > Math.cos(h - Math.PI / 2) ? 1 : -1;
          arc(18 + R() * 8, sg * Math.PI * (0.92 + R() * 0.1)); lastHP = s;
        } else if (t < 0.72) {
          let ang = (0.34 + R() * 1.32) * (R() < 0.5 ? 1 : -1); const r = 25 + Math.pow(R(), 1.45) * 117;
          if (Math.cos(h + ang) < -0.25 || (x > 280 && Math.sin(h + ang) > 0.3) || (x < -280 && Math.sin(h + ang) < -0.3)) ang = -ang;
          if (Math.cos(h + ang) < -0.5) ang *= 0.3;
          arc(r, ang);
        } else straight(20 + R() * 68);
      }
      const finishS = s; straight(170);
      // validation : pas de croisement
      let ok = true;
      for (let i = 0; i < P.length && ok; i += 4) for (let j = i + 60; j < P.length; j += 4) { const dx = P[i][0] - P[j][0], dz = P[i][1] - P[j][1]; if (dx * dx + dz * dz < minSep * minSep) { ok = false; break; } }
      if (!ok) continue;
      const jumps = []; if (g.jumps) { const Rj = rng(g.seed + 5); const nJ = g.jumps > 1 ? g.jumps : 5; for (let k = 0; k < nJ; k++) jumps.push(300 + (finishS - 500) * (k + Rj() * 0.6) / nJ); }
      this.jumps = jumps;
      return P.map(([px, pz, ps]) => { let y = g.grade * ps + g.wave * (Math.sin(ps / 83) + 0.6 * Math.sin(ps / 37 + 1));
        for (const j of jumps) y += (g.jumpH || 2.6) * Math.exp(-(((ps - j) / 13) ** 2)); return [px, y + 60, pz]; });
    }
    throw new Error('route impossible');
  }
  buildGrid() { this.cell = 20; this.grid = new Map(); for (let i = 0; i < this.n; i++) { const k = Math.floor(this.X[i] / 20) + ',' + Math.floor(this.Z[i] / 20); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(i); } }
  nearest(x, z, maxRing = 4) {
    const cx = Math.floor(x / 20), cz = Math.floor(z / 20); let bi = -1, bd = 1e18;
    for (let r = 0; r <= maxRing; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = this.grid.get((cx + i) + ',' + (cz + j)); if (!a) continue;
        for (const k of a) { const d = (x - this.X[k]) ** 2 + (z - this.Z[k]) ** 2; if (d < bd) { bd = d; bi = k; } } }
      if (bi >= 0 && Math.sqrt(bd) < r * 20) break;
    }
    return { i: bi, d: bi < 0 ? 1e9 : Math.sqrt(bd) };
  }
  locate(o) {
    let bi = -1, bd = 1e18;
    for (let k = -12; k <= 30; k++) { const j = this.idx(o.ti + k); const d = (o.x - this.X[j]) ** 2 + (o.z - this.Z[j]) ** 2; if (d < bd) { bd = d; bi = j; } }
    if (bd > 900) { const q = this.nearest(o.x, o.z, 8); if (q.i >= 0) bi = q.i; }
    const i = bi, dx = o.x - this.X[i], dz = o.z - this.Z[i];
    o.ti = i; o.along = dx * this.TX[i] + dz * this.TZ[i]; o.lat = dx * -this.TZ[i] + dz * this.TX[i];
    o.gy = this.Y[i] + this.GR[i] * o.along;
  }
  buildProfile() {
    const n = this.n, v = this.vp = new Float32Array(n), mu = SURF[this.map.surface].mu * TYRE_MU;
    for (let i = 0; i < n; i++) v[i] = Math.min(95, Math.sqrt(mu * G * (SURF[this.map.surface].dirt ? 0.7 : 0.9) / Math.max(Math.abs(this.K[i]), 1e-4)));
    const acc = 7.5 * mu;
    for (let pass = 0; pass < (this.closed ? 2 : 1); pass++) for (let i = n - 2 + (this.closed ? 1 : 0); i >= 0; i--) { const nx = this.idx(i + 1); v[i] = Math.min(v[i], Math.sqrt(v[nx] * v[nx] + 2 * acc * 2)); }
  }
  buildNotes() {
    const notes = this.notes = []; const n = this.n; let i = 0;
    while (i < n) {
      if (Math.abs(this.K[i]) > 1 / 160) { let j = i, mk = 0, sgn = Math.sign(this.K[i]); while (j < n && Math.abs(this.K[j]) > 1 / 200 && Math.sign(this.K[j]) === sgn) { mk = Math.max(mk, Math.abs(this.K[j])); j++; }
        const R = 1 / mk; const sev = R < 24 ? 'épingle' : R < 38 ? '1' : R < 55 ? '2' : R < 80 ? '3' : R < 110 ? '4' : '5';
        if (j - i > 4) notes.push({ i, text: (sgn > 0 ? 'Gauche ' : 'Droite ') + sev, sev: R }); i = j + 1; }
      else i++;
    }
    for (const js of (this.jumps || [])) { let k = 0; while (k < n - 1 && this.S[k] < js - 20) k++; notes.push({ i: k, text: 'Saut !', sev: 0 }); }
    notes.sort((a, b) => a.i - b.i);
  }
  fitPlane() {
    if (this.closed) { let m = 0; for (let i = 0; i < this.n; i++) m += this.Y[i]; this.plane = [m / this.n - 1.2, 0, 0]; return; }
    let sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0, N = this.n;
    for (let i = 0; i < N; i++) { const x = this.X[i], z = this.Z[i], y = this.Y[i]; sx += x; sz += z; sy += y; sxx += x * x; szz += z * z; sxz += x * z; sxy += x * y; szy += z * y; }
    const A = [[N, sx, sz], [sx, sxx, sxz], [sz, sxz, szz]], B = [sy, sxy, szy];
    const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D0 = det(A), r = [];
    for (let c = 0; c < 3; c++) { const M = A.map((row, k) => row.map((v, j) => j === c ? B[k] : v)); r.push(det(M) / D0); }
    this.plane = [r[0] - 2, r[1], r[2]];
  }
  addSolid(x, z, r) { // obstacle cylindrique (tronc, rocher, maison...) rangé dans une grille de 8 m
    const S = this.solids || (this.solids = new Map()), c0 = Math.floor((x - r) / 8), c1 = Math.floor((x + r) / 8), d0 = Math.floor((z - r) / 8), d1 = Math.floor((z + r) / 8), o = { x, z, r };
    for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) { const k = a * 100003 + b; let L = S.get(k); if (!L) S.set(k, L = []); L.push(o); }
  }
  farDist(x, z) { // CARTES-VEG : distance approchée à la piste (grille de 25 m, propagation du point le plus proche)
    let F = this._fd;
    if (!F) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < this.n; i++) { a = Math.min(a, this.X[i]); b = Math.max(b, this.X[i]); c = Math.min(c, this.Z[i]); d = Math.max(d, this.Z[i]); }
      const cs = 25, x0 = a - 1800, z0 = c - 1800, nx = Math.ceil((b - a + 3600) / cs) + 1, nz = Math.ceil((d - c + 3600) / cs) + 1, P = new Int32Array(nx * nz).fill(-1);
      F = this._fd = { cs, x0, z0, nx, nz, P };
      const dist = (k, i) => { const px = x0 + (k % nx) * cs, pz = z0 + Math.floor(k / nx) * cs; return (px - this.X[i]) ** 2 + (pz - this.Z[i]) ** 2; };
      for (let i = 0; i < this.n; i += 2) { const gx = Math.round((this.X[i] - x0) / cs), gz = Math.round((this.Z[i] - z0) / cs), k = gx + gz * nx; if (P[k] < 0 || dist(k, i) < dist(k, P[k])) P[k] = i; }
      const relax = (k, k2) => { const j = P[k2]; if (j >= 0 && (P[k] < 0 || dist(k, j) < dist(k, P[k]))) P[k] = j; };
      for (let pass = 0; pass < 2; pass++) {
        for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) { const k = gx + gz * nx; if (gx > 0) relax(k, k - 1); if (gz > 0) { relax(k, k - nx); if (gx > 0) relax(k, k - nx - 1); if (gx < nx - 1) relax(k, k - nx + 1); } }
        for (let gz = nz - 1; gz >= 0; gz--) for (let gx = nx - 1; gx >= 0; gx--) { const k = gx + gz * nx; if (gx < nx - 1) relax(k, k + 1); if (gz < nz - 1) { relax(k, k + nx); if (gx < nx - 1) relax(k, k + nx + 1); if (gx > 0) relax(k, k + nx - 1); } } } }
    const gx = clamp(Math.round((x - F.x0) / F.cs), 0, F.nx - 1), gz = clamp(Math.round((z - F.z0) / F.cs), 0, F.nz - 1), i = F.P[gx + gz * F.nx];
    return i < 0 ? 1e4 : Math.hypot(x - this.X[i], z - this.Z[i]);
  }
  solidAt(x, z) { const S = this.solids; if (!S) return NO_SOLIDS; return S.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)) || NO_SOLIDS; }
  meshH(x, z, out) { // hauteur et normale du maillage de terrain (mêmes triangles que l'affichage)
    const G = this.hgrid; if (!G) return null;
    const gx = (x - G.x0) / G.dx, gz = (z - G.z0) / G.dz; let ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix < 0 || iz < 0 || ix >= G.nx || iz >= G.nz) return null;
    const fx = gx - ix, fz = gz - iz, W = G.nx + 1, H = G.H;
    const ha = H[ix + W * iz], hb = H[ix + W * (iz + 1)], hc = H[ix + 1 + W * (iz + 1)], hd = H[ix + 1 + W * iz];
    let y, sxs, szs;
    if (fx + fz <= 1) { y = ha + (hd - ha) * fx + (hb - ha) * fz; sxs = (hd - ha) / G.dx; szs = (hb - ha) / G.dz; }
    else { y = hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz); sxs = (hc - hb) / G.dx; szs = (hc - hd) / G.dz; }
    const l = Math.hypot(sxs, 1, szs); out.y = y; out.nx = -sxs / l; out.ny = 1 / l; out.nz = -szs / l; return out;
  }
  terrainH(x, z) {
    const q = this.nearest(x, z, 5), sc = this.map.scenery, qd = q.i < 0 ? this.farDist(x, z) : q.d; /*CARTES-VEG : plus de falaise à 100 m*/
    const inner = this.edge + (this.flatW || 20), bw = sc === 'mountain' ? 40 : 55; /*route-au-sol*/
    let base = this.plane[0] + this.plane[1] * x + this.plane[2] * z;
    const amp = sc === 'mountain' ? 14 : sc === 'forest' ? 7 : sc === 'desert' ? 5 : sc === 'city' || sc === 'industrial' ? 0 : 3;
    base += (fbm(x / 90, z / 90) - 0.5) * 2 * amp;
    if (sc === 'desert') base += sstep(90, 200, qd) * (35 + 40 * fbm(x / 60, z / 60));
    if (sc === 'mountain') base += sstep(60, 300, qd) * 30 * fbm(x / 140 + 3, z / 140);
    if (sc === 'industrial') base -= sstep(this.edge + 78, this.edge + 84, qd) * 7; // quai : au-delà, la mer
    if (q.i < 0) return base;
    const drop = 0.1; // terrain au ras de la route (l'accotement fait le raccord)
    let sag = 0; for (let o = -4; o <= 4; o += 4) { const kc = this.idx(q.i + o), ka = this.idx(kc - 6), kb = this.idx(kc + 6); sag = Math.max(sag, (this.Y[ka] + this.Y[kb]) / 2 - this.Y[kc]); } sag *= 1.2; // creux (réceptions de saut) : la corde du maillage passerait au-dessus
    if (q.d <= this.edge - 0.5) return this.Y[q.i] - 0.3 - sag; // sous la chaussée : marge
    if (q.d <= inner) return this.Y[q.i] - drop - sag;
    let h = lerp(this.Y[q.i] - drop, base, sstep(inner, inner + bw, q.d));
    if (this.lakes) for (const L of this.lakes) { const d = Math.hypot(x - L.x, z - L.z); if (d < L.r * 1.25) h = lerp(L.y - 2.5, h, sstep(L.r * 0.8, L.r * 1.25, d)); }
    return h;
  }
}

// Tracé urbain : lignes droites + arcs de raccord, rééchantillonné tous les 2 m
function fillet(P, R0) {
  const n = P.length, dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n];
    let d1x = p1[0] - p0[0], d1z = p1[1] - p0[1], d2x = p2[0] - p1[0], d2z = p2[1] - p1[1];
    const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z); d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    const th = Math.acos(clamp(d1x * d2x + d1z * d2z, -1, 1)), cr = d1x * d2z - d1z * d2x;
    if (th < 0.01) { dense.push([p1[0], p1[1]]); continue; }
    let t = R0 * Math.tan(th / 2); t = Math.min(t, 0.48 * Math.min(l1, l2)); const r = t / Math.tan(th / 2);
    const ax = p1[0] - d1x * t, az = p1[1] - d1z * t, sg = cr > 0 ? 1 : -1;
    const cx = ax - d1z * r * sg, cz = az + d1x * r * sg, a0 = Math.atan2(ax - cx, az - cz);
    const steps = Math.max(4, Math.ceil(th * r / 1.5));
    for (let k = 0; k <= steps; k++) { const a = a0 - sg * th * k / steps; dense.push([cx + Math.sin(a) * r, cz + Math.cos(a) * r]); }
  }
  // rééchantillonnage
  const out = []; let acc = 0; dense.push(dense[0]);
  out.push([dense[0][0], 0.2, dense[0][1]]);
  for (let i = 1; i < dense.length; i++) { const [x0, z0] = dense[i - 1], [x1, z1] = dense[i]; const L = Math.hypot(x1 - x0, z1 - z0); let d = 2 - acc;
    while (d <= L) { const f = d / L; out.push([x0 + (x1 - x0) * f, 0.2, z0 + (z1 - z0) * f]); d += 2; } acc = L - (d - 2); }
  if (Math.hypot(out[out.length - 1][0] - out[0][0], out[out.length - 1][2] - out[0][2]) < 1) out.pop();
  return out;
}

// ---------------- Monde (décor) ----------------
function stdMat(o) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0, envMapIntensity: 0.35 }, o)); }
function buildWorld(map, T) {
  const WD = map.wall === 'none' ? T.edge + 7 : T.wallD; // distance du décor (indépendante du mur physique)
  const th = THEMES[map.theme], grp = new THREE.Group(), q = [0, 1, 1, 2, 2][GX.shadow], dens = GX.dens;
  const n = T.n, closed = T.closed, segs = closed ? n : n - 1;
  // CARTES-VEG : vrais modèles de végétation (vegetation.js), détail selon la qualité graphique
  const VG = window.Veg; if (VG) { VG.reset(); window.__vegLow = () => GX.dens < 0.5; }
  const vNear = GX.dens < 0.5 ? 0 : Math.round(30 + 80 * GX.dens), vFar = THEMES[map.theme].fogFar * GX.dist * 1.1 + 60;
  let peaks = []; const RV = rng(map.id.length * 977 + 3), RF = rng(map.id.length * 131 + 17); // générateurs à part : ne décalent pas le reste du décor
  // Ruban générique le long de la piste
  function ribbon(l0, l1, y0, y1, mat, uScale, vLen, filter) {
    const pos = [], uv = [], ind = [];
    for (let i = 0; i <= segs; i++) { const k = T.idx(i), rx = -T.TZ[k], rz = T.TX[k], s = i === n ? T.len : T.S[k];
      pos.push(T.X[k] + rx * l0, T.Y[k] + y0, T.Z[k] + rz * l0, T.X[k] + rx * l1, T.Y[k] + y1, T.Z[k] + rz * l1); uv.push(0, s / vLen, uScale, s / vLen); }
    for (let i = 0; i < segs; i++) { if (filter && !filter(i)) continue; const a = i * 2; ind.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ind); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = q > 0; grp.add(m); return m;
  }
  const w2 = T.w / 2, sc = map.scenery;
  const roadKind = map.surface === 'asphalt' ? 'asphalt' : map.surface;
  const rt = roadTex(roadKind, sc === 'mountain' || sc === 'city');
  const pOff = (m, u) => { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = u; return m; };
  ribbon(w2, -w2, 0, 0, pOff(stdMat({ map: rt, bumpMap: GX.mat>1 && roadKind==='asphalt'?rt:null, bumpScale:.024, roughness: roadKind === 'asphalt' ? 0.82 : 1 }), -4), 1, 20).userData.dk = 'road'; /*DECOR-METEO*/
  // Dépôt de gomme à la corde et au freinage, sans modifier la surface physique.
  if (GX.mat>0 && (roadKind==='asphalt'||roadKind==='concrete')) {
    const rubber=canvasTex(128,64,(ctx,w,h)=>{
      for(const center of [.2,.8]){
        const x=center*w,grad=ctx.createLinearGradient(x-20,0,x+20,0);
        grad.addColorStop(0,'rgba(0,0,0,0)');
        grad.addColorStop(.5,'rgba(0,0,0,.24)');
        grad.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=grad;ctx.fillRect(x-20,0,40,h);
      }
    });
    const tireLine=ribbon(1.34,-1.34,0,0,pOff(new THREE.MeshBasicMaterial({
      map:rubber,transparent:true,depthWrite:false
    }),-6),1,12);
    const p=tireLine.geometry.attributes.position;
    for(let i=0;i<=segs;i++){
      const k=T.idx(i);
      const bend=(T.K[T.idx(k-6)]+2*T.K[k]+T.K[T.idx(k+6)])/4;
      const braking=Math.abs(T.K[T.idx(k+12)]);
      const center=-Math.tanh(53*bend)*(w2-1.65);
      const width=1.34*sstep(.003,.018,Math.abs(bend)+braking*.44);
      for(let j=0;j<2;j++){
        const l=center+(j?-width:width);
        p.setXYZ(i*2+j,T.X[k]-T.TZ[k]*l,T.Y[k],T.Z[k]+T.TX[k]*l);
      }
    }
    tireLine.receiveShadow=false;
  }
  const runCol = { circuit: '#4f7d32', city: '#6b6d72', industrial: '#6f7176', mountain: '#6a6254', forest: '#5a4a32', desert: '#b06a3a' }[sc];
  if (map.runoff > 0.2) { const rm = pOff(stdMat({ color: runCol }), -3); ribbon(-w2, -T.edge, -0.03, -0.05, rm, 1, 10); ribbon(T.edge, w2, -0.05, -0.03, rm, 1, 10); }
  // bords de dalle
  // accotement couleur du sol : la route est au niveau du terrain (plus de dalle surélevée)
  const vg = pOff(new THREE.MeshLambertMaterial({ vertexColors: true }), -2), vgc = new THREE.Color(th.ground), vgr = new THREE.Color(sc === 'desert' ? '#8a4a28' : '#77736b');
  for (const vm of [ribbon(-T.edge, -T.edge - 3, -0.03, -0.26, vg, 1, 10), ribbon(T.edge + 3, T.edge, -0.26, -0.03, vg, 1, 10)]) { // mêmes teintes que le terrain
    const pa = vm.geometry.attributes.position, ca = new Float32Array(pa.count * 3), cc = new THREE.Color();
    for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), z = pa.getZ(k); cc.copy(vgc).multiplyScalar(0.8 + fbm(x / 40, z / 40) * 0.4); if (sc === 'mountain' || sc === 'desert') cc.lerp(vgr, sstep(0.55, 0.8, fbm(x / 70 + 9, z / 70)) * 0.8); ca[k * 3] = cc.r; ca[k * 3 + 1] = cc.g; ca[k * 3 + 2] = cc.b; }
    vm.geometry.setAttribute('color', new THREE.BufferAttribute(ca, 3)); vm.receiveShadow = q > 1; }
  if (window.Veg && (sc === 'circuit' || sc === 'forest' || sc === 'mountain')) { vg.map = window.Veg.groundTex(0.5, 10 / 6); vg.color.setScalar(window.Veg.GROUND_GAIN); } // CARTES-VEG
  const slab = stdMat({ color: runCol }); ribbon(-T.edge, -T.edge - 0.05, -0.04, -0.5, slab, 1, 10); ribbon(T.edge + 0.05, T.edge, -0.5, -0.04, slab, 1, 10);
  if (sc === 'circuit') { const km = stdMat({ map: TEX.kerb }); TEX.kerb.repeat.set(1, 1); const f = i => Math.abs(T.K[T.idx(i)]) > 1 / 260;
    ribbon(-w2 - 1.3, -w2 + 0.1, 0.06, 0.02, km, 1, 2, f).userData.dk = 'kerb'; ribbon(w2 - 0.1, w2 + 1.3, 0.02, 0.06, km, 1, 2, f).userData.dk = 'kerb'; } /*DECOR-METEO*/
  // murs
  if (map.wall !== 'none') {
    const wm = map.wall === 'tires' ? stdMat({ map: TEX.tires, side: THREE.DoubleSide }) : map.wall === 'rail' ? stdMat({ color: '#b9bec4', metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }) : stdMat({ color: '#a9a8a3', side: THREE.DoubleSide });
    const top = map.wall === 'rail' ? 0.85 : map.wall === 'tires' ? 0.9 : 1.15, bot = map.wall === 'rail' ? 0.45 : -0.3;
    for (const sd of [-1, 1]) { const l = sd * WD, pos = [], uv = [], ind = [];
      for (let i = 0; i <= segs; i++) { const k = T.idx(i), rx = -T.TZ[k], rz = T.TX[k], x = T.X[k] + rx * l, z = T.Z[k] + rz * l, s = i === n ? T.len : T.S[k];
        pos.push(x, T.Y[k] + bot, z, x, T.Y[k] + top, z); uv.push(s / 4, 0, s / 4, 1); }
      for (let i = 0; i < segs; i++) { const a = i * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ind); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, wm); m.castShadow = q > 1; grp.add(m); m.userData.dk = 'wall'; } /*DECOR-METEO*/
    if (map.wall === 'rail') { // poteaux
      const cnt = Math.floor(segs / 3) * 2, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1, 0.12), stdMat({ color: '#6d7177' }), cnt), m4 = new THREE.Matrix4(); let c = 0;
      for (let i = 0; i < segs && c < cnt; i += 3) for (const sd of [-1, 1]) { const rx = -T.TZ[i], rz = T.TX[i]; m4.makeTranslation(T.X[i] + rx * sd * (WD + 0.1), T.Y[i] + 0.4, T.Z[i] + rz * sd * (WD + 0.1)); im.setMatrixAt(c++, m4); }
      im.count = c; grp.add(im); im.userData.dk = 'wallpost'; } /*DECOR-METEO*/
  }
  // ligne de départ / arrivée + portique
  function gantry(i, label) {
    const rx = -T.TZ[i], rz = T.TX[i], yaw = Math.atan2(T.TX[i], T.TZ[i]);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(T.w, 2), stdMat({ map: TEX.checker })); TEX.checker.repeat.set(6, 1);
    line.rotation.set(-Math.PI / 2, 0, yaw); line.position.set(T.X[i], T.Y[i] + 0.03, T.Z[i]); grp.add(line);
    const gm = stdMat({ color: '#1b1c20' }), bm = new THREE.Mesh(new THREE.BoxGeometry(T.w + 4, 1.4, 0.5), stdMat({ color: label ? '#e8322b' : '#1b1c20', emissive: label ? '#4a0a08' : '#000' }));
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), gm); p.position.set(T.X[i] + rx * sd * (T.w / 2 + 2), T.Y[i] + 3.5, T.Z[i] + rz * sd * (T.w / 2 + 2)); grp.add(p); }
    bm.position.set(T.X[i], T.Y[i] + 6.5, T.Z[i]); bm.rotation.y = yaw; bm.castShadow = q > 0; grp.add(bm);
  }
  gantry(T.startI, true); if (!closed) gantry(T.finishI, false);
  // terrain
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < n; i++) { mnx = Math.min(mnx, T.X[i]); mxx = Math.max(mxx, T.X[i]); mnz = Math.min(mnz, T.Z[i]); mxz = Math.max(mxz, T.Z[i]); }
  const M = 380, step = [13, 10, 8][q], sx = mxx - mnx + 2 * M, sz = mxz - mnz + 2 * M, nx = Math.ceil(sx / step), nz = Math.ceil(sz / step);
  T.flatW = step * 1.5 + 1; const tg = new THREE.PlaneGeometry(sx, sz, nx, nz); tg.rotateX(-Math.PI / 2); tg.translate((mnx + mxx) / 2, 0, (mnz + mxz) / 2);
  const tp = tg.attributes.position, tc = new Float32Array(tp.count * 3), gc = new THREE.Color(th.ground), c2 = new THREE.Color();
  const rockC = new THREE.Color(sc === 'desert' ? '#8a4a28' : '#77736b');
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i), h = T.terrainH(x, z); tp.setY(i, h);
    const nv = fbm(x / 40, z / 40); c2.copy(gc).multiplyScalar(0.8 + nv * 0.4); if (sc === 'mountain' || sc === 'desert') c2.lerp(rockC, sstep(0.55, 0.8, fbm(x / 70 + 9, z / 70)) * 0.8);
    tc[i * 3] = c2.r; tc[i * 3 + 1] = c2.g; tc[i * 3 + 2] = c2.b; }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.computeVertexNormals();
  { const H = new Float32Array(tp.count); for (let i = 0; i < tp.count; i++) H[i] = tp.getY(i); T.hgrid = { x0: (mnx + mxx) / 2 - sx / 2, z0: (mnz + mxz) / 2 - sz / 2, dx: sx / nx, dz: sz / nz, nx, nz, H }; } // relief exact pour la physique hors piste
  const terrMat = new THREE.MeshLambertMaterial({ vertexColors: true }); /*CARTES-VEG : texture de détail*/
  if (VG && (sc === 'circuit' || sc === 'forest' || sc === 'mountain')) { terrMat.map = VG.groundTex(sx / 6, sz / 6); terrMat.color.setScalar(VG.GROUND_GAIN); }
  const terr = new THREE.Mesh(tg, terrMat); terr.receiveShadow = q > 1; grp.add(terr);
  // décor en instances
  const R = rng(map.id.length * 31 + 7), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function inst(geo, mat, items, shadow, solid) { // items: [x, y, z, yaw, sx, sy, sz, color?] ; solid = rayon d'obstacle (à l'échelle 1)
    if (solid) for (const it of items) T.addSolid(it[0], it[2], solid * (it[4] || 1));
    if (!items.length) return null; const im = new THREE.InstancedMesh(geo, mat, items.length); const e = new THREE.Euler();
    items.forEach((it, k) => { qt.setFromEuler(e.set(0, it[3] || 0, 0)); m4.compose(v3.set(it[0], it[1], it[2]), qt, sc3.set(it[4] || 1, it[5] || it[4] || 1, it[6] || it[4] || 1)); im.setMatrixAt(k, m4); if (it[7]) im.setColorAt(k, new THREE.Color(it[7])); });
    im.castShadow = !!shadow && q > 1; grp.add(im); return im;
  }
  const ctrX = (mnx + mxx) / 2, ctrZ = (mnz + mxz) / 2, halfD = Math.hypot(mxx - mnx, mxz - mnz) / 2;
  function farClear(x, z, r) { const r2 = r * r; for (let i = 0; i < n; i += 3) if ((x - T.X[i]) ** 2 + (z - T.Z[i]) ** 2 < r2) return false; return true; }
  // Structures proches de la chaussée, réunies en un seul lot de volumes.
  function streetFronts(items,pits=false){
    const details=[];
    for(const [x,y,z,yaw,w,h,d] of items){
      const cs=Math.cos(yaw),sn=Math.sin(yaw);
      const put=(u,v,t,a,b,c,color)=>details.push([x+cs*u+sn*t,y+v,z-sn*u+cs*t,yaw,a,b,c,color]);
      const trim=pits?'#87909a':'#414858',stone=pits?'#d3d5d9':'#737685';
      put(0,h+.14,0,w+.55,.29,d+.55,trim);
      put(-w*.17,h+1.06,0,w*.31,1.9,d*.44,stone);
      if(GX.mat>0)put(w*.29,h+.64,-d*.22,2.4,1.1,2.9,trim);
      for(const s of [-1,1]){
        const face=s*(d*.5+.14), count=pits?12:Math.max(3,Math.round(w/5));
        put(0,pits?5.7:4.15,face,w+.4,.28,1.8,trim);
        for(let k=0;k<=count;k++){
          put(w*(k/count-.5),pits?3.4:2.41,face,.27,pits?6.8:4.82,.48,stone);
        }
        if(!pits&&GX.mat>0){
          for(let floor=6;floor<h;floor+=GX.mat>1?6:12)
            put(0,floor,face,w,.24,.46,trim);
          if(GX.mat>=2)for(let y=6;y<h-1.6;y+=GX.shadow>=3?3:6){
            const rail=s*(d*.5+1.36), width=Math.min(w*.38,7);
            for(const sign of [-1,1]){
              const u=sign*w*.26;
              put(u,y+.12,face+s*.59,width,.22,1.46,stone);
              put(u,y+1.14,rail,width,.085,.09,trim);
              for(const post of [-1,0,1])put(u+post*(width*.5-.06),y+.65,rail,.082,.97,.082,stone);
              if(GX.shadow>=4)put(u,y+.52,rail,width,.52,.06,'#354658');
            }
          }
          for(const side of [-1,1])put(side*(w*.5-.24),h*.5,face,.47,h,.43,stone);
        }
      }
    }
    inst(new THREE.BoxGeometry(),stdMat({roughness:.63,metalness:.16}),details,true);
  }
  function scatterFar(geo, mat, count, sMin, sMax, opts) { // CARTES-VEG : silhouettes lointaines (montagnes, buttes) loin de toute la piste
    const items = [], rad = opts.rad || 1.15, r0 = Math.max(opts.far[0], halfD * 0.75), r1 = r0 + (opts.far[1] - opts.far[0]);
    for (let tries = 0; items.length < count && tries < count * 40; tries++) {
      const a = RF() * TAU, r = r0 + RF() * (r1 - r0) + (tries > count * 20 ? 300 : 0), x = ctrX + Math.cos(a) * r, z = ctrZ + Math.sin(a) * r, s = sMin + RF() * (sMax - sMin);
      if (!farClear(x, z, s * rad + 150)) continue;
      let sy = opts.yScale ? s * (opts.yScale[0] + RF() * (opts.yScale[1] - opts.yScale[0])) : s, sx = s;
      { let D = 1e9; for (let i = 0; i < n; i += 3) { const d = (x - T.X[i]) ** 2 + (z - T.Z[i]) ** 2; if (d < D) D = d; } D = Math.sqrt(D); // MONT-LOIN : jamais une pente géante devant la route
        const need = sx * rad + 3 * sy + 120; if (D < need) { const f = (D - 120) / (sx * rad + 3 * sy); if (f < 0.3) continue; sx *= f; sy *= f; } }
      items.push([x, T.terrainH(x, z) - 2, z, RF() * TAU, sx, sy, sx]); }
    const im = inst(geo, mat, items); if (im) { im.castShadow = false; } return items;
  }
  function scatter(geo, mat, count, minOff, maxOff, sMin, sMax, opts = {}) {
    if (opts.far) return scatterFar(geo, mat, count, sMin, sMax, opts);
    const veg = opts.veg && VG ? [] : null;
    const im = veg ? null : new THREE.InstancedMesh(geo, mat, count); let c = 0, tries = 0;
    while (c < count && tries++ < count * 6) {
      const i = Math.floor(R() * n), sd = R() < 0.5 ? -1 : 1, off = WD + minOff + R() * (maxOff - minOff), x = T.X[i] - T.TZ[i] * sd * off, z = T.Z[i] + T.TX[i] * sd * off;
      const nq = T.nearest(x, z, 3); if (nq.d < WD + minOff - 0.5) continue;
      const s = sMin + R() * (sMax - sMin), y = T.terrainH(x, z), yaw = R() * TAU;
      sc3.set(s, opts.yScale ? s * (opts.yScale[0] + R() * (opts.yScale[1] - opts.yScale[0])) : s, s);
      if (veg) { if (T.lakes && T.lakes.some(L => Math.hypot(x - L.x, z - L.z) < L.r * 1.1)) { c++; continue; } veg.push([x, y - 0.05, z, yaw, s * opts.vh * (0.85 + RV() * 0.3), 1]); }
      else { qt.setFromAxisAngle(up, yaw); m4.compose(v3.set(x, y + (opts.yOff || 0) * sc3.y, z), qt, sc3); im.setMatrixAt(c, m4); }
      if (opts.colors) { const col = opts.colors[Math.floor(R() * opts.colors.length)]; if (im) im.setColorAt(c, new THREE.Color(col)); }
      if (opts.solid) T.addSolid(x, z, opts.solid * s);
      c++;
    }
    if (veg) { const keys = [].concat(opts.veg), by = keys.map(() => []); for (const it of veg) by[Math.floor(RV() * keys.length)].push(it);
      keys.forEach((k, j) => VG.add(grp, k, by[j], { near: vNear, far: vFar, shadow: q > 1 && !opts.noShadow, fb: [geo, mat, opts.fbH || 8] })); return null; }
    im.count = c; im.castShadow = q > 1 && !opts.noShadow; im.receiveShadow = false; grp.add(im); return im;
  }
  const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
  const pine = mergeColored([[new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6).translate(0, 1.1, 0), '#4a3220'], [new THREE.ConeGeometry(2.2, 5, 7).translate(0, 4, 0), '#24502a'], [new THREE.ConeGeometry(1.6, 4, 7).translate(0, 6.6, 0), '#2c5f31']]);
  const leafy = mergeColored([[new THREE.CylinderGeometry(0.3, 0.4, 2.6, 6).translate(0, 1.3, 0), '#5a3d25'], [new THREE.IcosahedronGeometry(2.6, 0).translate(0, 4.4, 0), '#3f7a2c']]);
  const rock = new THREE.DodecahedronGeometry(1, 0); rock.userData.dk = 'rock'; /*DECOR-METEO*/
  const farMount = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
  if (sc === 'circuit') {
    scatter(leafy, vc, Math.round(500 * dens), 6, 90, 0.8, 1.5, { solid: 0.45, veg: 'chene', vh: 9, fbH: 6.8 });
    // tribunes
    const stand = mergeColored([[new THREE.BoxGeometry(40, 2, 8).translate(0, 1, 0), '#8e9299'], [new THREE.BoxGeometry(40, 2, 6).translate(0, 3, 1), '#2f6fe0'], [new THREE.BoxGeometry(40, 2, 4).translate(0, 5, 2), '#e8322b'], [new THREE.BoxGeometry(42, 0.4, 10).translate(0, 9, 0), '#dddddd']]);
    for (const k of [10, 40, Math.floor(n / 2)]) { const i = T.idx(k), sd = 1, off = WD + 9; const m = new THREE.Mesh(stand, vc); m.position.set(T.X[i] - T.TZ[i] * sd * off, T.Y[i] - 0.3, T.Z[i] + T.TX[i] * sd * off); m.rotation.y = Math.atan2(T.TX[i], T.TZ[i]) + Math.PI / 2; m.castShadow = q > 0; grp.add(m); }
    scatter(farMount, stdMat({ color: '#6c8aa8' }), 14, 0, 0, 120, 260, { far: [800, 1000], yScale: [0.4, 0.8], noShadow: 1, rad: 1 });
  } else if (sc === 'city') {
    const bmat = stdMat({ map: TEX.windows, emissiveMap: TEX.windows, emissive: '#ffffff', emissiveIntensity: 0.9, color: '#2a2e3a' });
    const blds = []; for (let k = 0, tries = 0; k < Math.round(260 * dens) && tries < 3000; tries++) { const i = Math.floor(R() * n), sd = R() < 0.5 ? -1 : 1, off = WD + 8 + R() * 62, x = T.X[i] - T.TZ[i] * sd * off, z = T.Z[i] + T.TX[i] * sd * off;
      const s = 14 + R() * 12; if (T.nearest(x, z, 3).d < WD + 7.5) continue; blds.push([x, T.terrainH(x, z) - 0.5, z, R() * TAU, s, s * (1.2 + R() * 3.3), s * (0.8 + R() * 0.4)]); k++; }
    grp.add(new THREE.Mesh(facadeGeo(blds), bmat));
    const lamp = mergeColored([[new THREE.CylinderGeometry(0.12, 0.15, 7, 5).translate(0, 3.5, 0), '#3a3d44'], [new THREE.BoxGeometry(0.5, 0.25, 1.6).translate(0, 7, 0.6), '#ffe7a8']]);
    const lm = new THREE.InstancedMesh(lamp, new THREE.MeshBasicMaterial({ vertexColors: true }), Math.ceil(n / 15) * 2); let c = 0;
    for (let i = 0; i < n; i += 15) for (const sd of [-1, 1]) { const off = WD + 1; m4.makeRotationY(Math.atan2(-T.TZ[i] * sd, T.TX[i] * sd) + Math.PI); m4.setPosition(T.X[i] - T.TZ[i] * sd * off, T.Y[i], T.Z[i] + T.TX[i] * sd * off); lm.setMatrixAt(c++, m4); }
    lm.count = c; grp.add(lm);
    // halos de lumière au sol
    const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, g => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,200,120,.55)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), Math.ceil(n / 15) * 2); c = 0;
    for (let i = 0; i < n; i += 15) for (const sd of [-1, 1]) { m4.makeTranslation(T.X[i] - T.TZ[i] * sd * (T.w / 2 - 1), T.Y[i] + 0.05, T.Z[i] + T.TX[i] * sd * (T.w / 2 - 1)); glow.setMatrixAt(c++, m4); }
    glow.count = c; grp.add(glow);
  } else if (sc === 'industrial') {
    scatter(new THREE.BoxGeometry(40, 14, 30).translate(0, 7, 0), stdMat({ color: '#8d9198' }), Math.round(22 * dens), 30, 62, 1, 1.4, { solid: 12 });
    // la mer autour du port, et la ville de l'autre côté de la baie (silhouettes dans la brume)
    let ys = 0; for (let i = 0; i < n; i += 10) ys += T.Y[i]; ys /= Math.ceil(n / 10);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), stdMat({ color: '#2c3c48', roughness: 0.18, metalness: 0.5 }));
    sea.position.set((mnx + mxx) / 2, ys - 2.6, (mnz + mxz) / 2); sea.receiveShadow = false; grp.add(sea);
    const sky = []; for (let k = 0; k < 90; k++) { const a = R() * TAU, r = 620 + R() * 160, w = 18 + R() * 40; sky.push([(mnx + mxx) / 2 + Math.cos(a) * r, ys - 3, (mnz + mxz) / 2 + Math.sin(a) * r, a, w, 25 + R() * R() * 150, 18 + R() * 30]); }
    grp.add(new THREE.Mesh(facadeGeo(sky.filter(b => farClear(b[0], b[2], Math.max(b[4], b[6]) + 40))), stdMat({ color: '#7c8691', map: TEX.windows, emissiveMap: TEX.windows, emissive: '#ffffff', emissiveIntensity: 0.25 })));
  } else if (sc === 'mountain') {
    scatter(pine, vc, Math.round(900 * dens), 4, 120, 0.8, 1.6, { solid: 0.4, veg: ['pin', 'sapin'], vh: 11, fbH: 8.6 });
    scatter(rock, stdMat({ color: '#7d7a72', flatShading: true }), Math.round(120 * dens), 2, 50, 0.6, 2.6, { yOff: 0.2, solid: 0.8 });
    peaks = scatter(farMount, stdMat({ color: '#6d7f99', flatShading: true }), 22, 0, 0, 200, 420, { far: [900, 1300], yScale: [0.5, 1], noShadow: 1, rad: 1 });
  } else if (sc === 'forest') {
    scatter(pine, vc, Math.round(1600 * dens), 0.5, 26, 0.8, 1.7, { solid: 0.4, veg: ['pin', 'sapin'], vh: 11, fbH: 8.6 });
    scatter(pine, vc, Math.round(700 * dens), 26, 140, 0.9, 1.8, { noShadow: 1, solid: 0.4, veg: ['pin', 'sapin'], vh: 11, fbH: 8.6 });
    scatter(rock, stdMat({ color: '#7a776e', flatShading: true }), Math.round(80 * dens), 1, 20, 0.4, 1.4, { yOff: 0.2, solid: 0.8 });
  } else if (sc === 'desert') {
    scatter(rock, stdMat({ color: '#a6582f', flatShading: true }), Math.round(260 * dens), 2, 80, 0.6, 4, { yOff: 0.2, solid: 0.8 });
    scatter(new THREE.CylinderGeometry(1, 1.15, 1, 8).translate(0, 0.5, 0), stdMat({ color: '#b5633a', flatShading: true }), 20, 0, 0, 50, 120, { far: [500, 900], yScale: [0.4, 1.2], noShadow: 1 });
  }
  // ======== détails de décor (v3) ========
  const lat = (i, l) => [T.X[i] - T.TZ[i] * l, T.Z[i] + T.TX[i] * l]; // l > 0 : à droite dans le sens de la course
  const faceYaw = i => Math.atan2(-T.TX[i], -T.TZ[i]); // face aux voitures qui arrivent
  const alongYaw = i => Math.atan2(T.TX[i], T.TZ[i]);
  const clearOf = (x, z, d) => T.nearest(x, z, 4).d >= d;
  const sideOut = i => { const j = T.idx(i + 4), dx = T.TX[j] - T.TX[i], dz = T.TZ[j] - T.TZ[i]; return (dx * -T.TZ[i] + dz * T.TX[i]) > 0 ? -1 : 1; }; // extérieur du virage
  const sharp = []; for (let i = 0; i < n; i += 1) if (Math.abs(T.K[i]) > 1 / 55 && (!sharp.length || i - sharp[sharp.length - 1] > 30)) sharp.push(i);
  // panneaux de virage (chevrons) à l'extérieur des virages serrés
  if (sc !== 'city' && sc !== 'industrial') {
    if (!TEX.chev) TEX.chev = canvasTex(128, 48, g => { g.fillStyle = sc === 'circuit' ? '#e8322b' : '#ffd21a'; g.fillRect(0, 0, 128, 48); g.fillStyle = sc === 'circuit' ? '#fff' : '#111';
      for (let k = 0; k < 3; k++) { const x = 14 + k * 40; g.beginPath(); g.moveTo(x, 6); g.lineTo(x + 18, 6); g.lineTo(x + 36, 24); g.lineTo(x + 18, 42); g.lineTo(x, 42); g.lineTo(x + 18, 24); g.fill(); } });
    const chevM = stdMat({ map: TEX.chev, side: THREE.DoubleSide, emissive: '#222', emissiveMap: TEX.chev }), chevG = new THREE.PlaneGeometry(1.8, 0.68), posts = [];
    for (const i0 of sharp) { const so = sideOut(i0); for (const dk of [-6, 0, 6]) { const i = T.idx(i0 + dk), [x, z] = lat(i, so * (WD + 0.9)), y = T.Y[i] + 1.3;
      const m = new THREE.Mesh(chevG, chevM); m.position.set(x, y, z); m.rotation.y = faceYaw(i); m.scale.x = so > 0 ? -1 : 1; grp.add(m); posts.push([x, y - 0.65, z, 0, 0.08, 1.3, 0.08]); } }
    inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#55585e' }), posts);
  }
  // balises réfléchissantes
  if (sc === 'mountain' || sc === 'forest' || sc === 'desert') { const it = []; for (let i = 0; i < n; i += 12) for (const sd of [-1, 1]) { const [x, z] = lat(i, sd * (T.edge + 0.6)); it.push([x, T.terrainH(x, z) + 0.5, z, alongYaw(i), 1]); }
    const pg = mergeColored([[new THREE.BoxGeometry(0.12, 1, 0.12), '#f2f2f2'], [new THREE.BoxGeometry(0.13, 0.18, 0.13).translate(0, 0.3, 0), '#111'], [new THREE.BoxGeometry(0.14, 0.06, 0.06).translate(0, 0.3, 0), '#ff8a00']]); inst(pg, vc, it); }
  // spectateurs aux virages
  function crowd(i0, so, num, dist) { const bodies = [], heads = [], cols = ['#e8322b', '#2f6fe0', '#ffcc33', '#f2f2f2', '#1f8a70', '#ff7a1a', '#222', '#7a2be2'];
    for (let k = 0; k < num; k++) { const i = T.idx(i0 + Math.floor((R() - 0.5) * 24)), d = WD + dist + R() * 5, [x, z] = lat(i, so * d); if (!clearOf(x, z, WD + dist - 0.5)) continue; const y = T.terrainH(x, z), s = 0.9 + R() * 0.2;
      T.addSolid(x, z, 0.3); bodies.push([x, y + 0.75 * s, z, R() * 6, 0.45 * s, 1.5 * s, 0.3 * s, cols[Math.floor(R() * cols.length)]]); heads.push([x, y + 1.62 * s, z, 0, 0.13 * s]); }
    return [bodies, heads]; }
  if (sc === 'forest' || sc === 'mountain' || sc === 'desert' || sc === 'circuit') { let B = [], H = [];
    for (const i0 of sharp) { if (R() > (sc === 'circuit' ? 0.5 : 0.7)) continue; const [b, h] = crowd(i0, sideOut(i0), Math.round(22 * dens), sc === 'circuit' ? 6 : 3); B = B.concat(b); H = H.concat(h); }
    inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#ffffff' }), B); inst(new THREE.SphereGeometry(1, 8, 6), stdMat({ color: '#d9a882' }), H);
    if (sc === 'forest' || sc === 'desert') { // rubalise et bottes de paille
      const tape = [], bales = []; for (const i0 of sharp) { const so = sideOut(i0); for (let dk = -10; dk <= 10; dk += 2) { const i = T.idx(i0 + dk), [x, z] = lat(i, so * (WD + 1.8)); tape.push([x, T.terrainH(x, z) + 0.9, z, alongYaw(i), 0.04, 0.12, 4.2]); }
        for (let dk = -3; dk <= 3; dk++) { const i = T.idx(i0 + dk), [x, z] = lat(i, so * (T.edge + 1.2)); bales.push([x, T.terrainH(x, z) + 0.45, z, alongYaw(i), 1]); } }
      inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#e8322b', emissive: '#300' }), tape);
      inst(new THREE.CylinderGeometry(0.6, 0.6, 1.2, 12).rotateZ(Math.PI / 2), stdMat({ color: '#d8b45a' }), bales, true, 0.75); }
  }
  // végétation basse (touffes, buissons)
  if (sc === 'circuit' || sc === 'mountain' || sc === 'forest') {
    const tuft = new THREE.ConeGeometry(0.35, 0.7, 5).translate(0, 0.3, 0);
    scatter(tuft, stdMat({ color: sc === 'forest' ? '#46602c' : '#5d7a35', flatShading: true }), Math.round(1400 * dens), 0.3, 40, 0.6, 1.6, { noShadow: 1, veg: 'herbe', vh: 0.6, fbH: 0.7 });
    scatter(new THREE.IcosahedronGeometry(1, 0), stdMat({ color: '#3d5f27', flatShading: true }), Math.round(260 * dens), 1, 45, 0.6, 1.4, { yScale: [0.6, 0.9], noShadow: 1, veg: 'buisson', vh: 1.6, fbH: 1.6 });
  }
  if (sc === 'circuit') {
    // stands des stands : bâtiment, garages, muret
    const pitFronts=[];
    const i0 = T.startI, so = -1;
    if (!TEX.pits) TEX.pits = canvasTex(512, 64, g => { g.fillStyle = '#d9dbe0'; g.fillRect(0, 0, 512, 64); for (let k = 0; k < 12; k++) { g.fillStyle = '#2a2d33'; g.fillRect(6 + k * 42, 14, 34, 50); g.fillStyle = '#3a3e46'; for (let y = 18; y < 64; y += 6) g.fillRect(8 + k * 42, y, 30, 2); } g.fillStyle = '#e8322b'; g.fillRect(0, 0, 512, 8); });
    for (let k = -2; k <= 2; k++) { const i = T.idx(i0 + k * 18), [x, z] = lat(i, so * (WD + 14)), y = T.terrainH(x, z);
      const b = new THREE.Mesh(new THREE.BoxGeometry(36, 7, 14), [stdMat({ color: '#cfd2d8' }), stdMat({ color: '#cfd2d8' }), stdMat({ color: '#8e939b' }), stdMat({ color: '#cfd2d8' }), stdMat({ map: TEX.pits }), stdMat({ map: TEX.pits })]);
      b.position.set(x, y + 3.5, z); b.rotation.y = alongYaw(i) + Math.PI / 2; b.castShadow = q > 0; grp.add(b);
      pitFronts.push([x,y,z,b.rotation.y,36,7,14]);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(38, 0.5, 18), stdMat({ color: '#2a2d33' })); roof.position.set(x, y + 7.2, z); roof.rotation.y = b.rotation.y; grp.add(roof); }
    streetFronts(pitFronts,true);
    // panneaux publicitaires (marques inventées)
    const brands = [['TURBOLUX', '#e8322b', '#fff'], ['KAIJU TYRES', '#111', '#ffcc33'], ['VELOCE OIL', '#1d4fb8', '#fff'], ['NITRO-K', '#ffcc33', '#111'], ['APEX GEAR', '#1f8a70', '#fff'], ['ROTORA', '#f2f2f2', '#e8322b']];
    const bm = brands.map(([t, bg, fg]) => { const tex = canvasTex(256, 64, g => { g.fillStyle = bg; g.fillRect(0, 0, 256, 64); g.fillStyle = fg; g.font = 'italic 900 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, 34); }); return stdMat({ map: tex, emissive: '#333', emissiveMap: tex }); });
    const bg = new THREE.PlaneGeometry(10, 2.4);
    for (let i = 20, k = 0; i < n; i += Math.max(40, Math.floor(n / 26)), k++) { if (Math.abs(T.K[i]) > 1 / 90) continue; const sd = k % 2 ? 1 : -1, [x, z] = lat(i, sd * (WD + 2.5)), y = T.terrainH(x, z);
      const m = new THREE.Mesh(bg, bm[k % bm.length]); m.position.set(x, y + 1.8, z); m.rotation.y = alongYaw(i) + sd * Math.PI / 2; grp.add(m);
      const back = new THREE.Mesh(new THREE.BoxGeometry(10.2, 2.6, 0.2), stdMat({ color: '#2a2d33' })); back.position.set(x - T.TZ[i] * sd * 0.12, y + 1.8, z + T.TX[i] * sd * 0.12); back.rotation.y = m.rotation.y; grp.add(back); }
    // grillage de sécurité au-dessus des murs de pneus
    if (!TEX.fence) { TEX.fence = canvasTex(32, 32, g => { g.clearRect(0, 0, 32, 32); g.strokeStyle = 'rgba(200,205,210,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(32, 32); g.moveTo(32, 0); g.lineTo(0, 32); g.stroke(); }); TEX.fence.wrapS = TEX.fence.wrapT = THREE.RepeatWrapping; }
    const fm = new THREE.MeshStandardMaterial({ map: TEX.fence, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 });
    for (const sd of [-1, 1]) { const l = sd * (WD + 0.6), pos = [], uv = [], ind = [];
      for (let i = 0; i <= segs; i++) { const k = T.idx(i), [x, z] = lat(k, l), s = i === n ? T.len : T.S[k]; pos.push(x, T.Y[k] + 0.9, z, x, T.Y[k] + 4, z); uv.push(s / 1.2, 0, s / 1.2, 2.6); }
      for (let i = 0; i < segs; i++) { const a = i * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ind); geo.computeVertexNormals(); grp.add(new THREE.Mesh(geo, fm));
      const po = []; for (let i = 0; i < n; i += 4) { const [x, z] = lat(i, l); po.push([x, T.Y[i] + 2.4, z, 0, 0.1, 3.2, 0.1]); } inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#9aa0a8', metalness: 0.6, roughness: 0.4 }), po); }
    // piles de pneus à l'extérieur des virages + postes de commissaires
    const tires = [], posts2 = []; for (const i0 of sharp) { const so = sideOut(i0); for (let dk = -8; dk <= 8; dk += 2) for (let h = 0; h < 3; h++) { const i = T.idx(i0 + dk), [x, z] = lat(i, so * (WD - 0.6)); tires.push([x, T.Y[i] + 0.15 + h * 0.3, z, 0, 1]); }
      const i = T.idx(i0 - 25), [x, z] = lat(i, so * (WD + 3)); posts2.push([x, T.terrainH(x, z) + 1.2, z, alongYaw(i), 2.2, 2.4, 2.2, '#f2f2f2']); }
    inst(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 10), stdMat({ color: '#1a1b1e' }), tires);
    inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#ffffff' }), posts2, true);
  } else if (sc === 'city') {
    // façades alignées le long des rues + enseignes néon
    const bmat2 = stdMat({ map: TEX.windows, emissiveMap: TEX.windows, emissive: '#ffffff', emissiveIntensity: 0.8, color: '#3a3f4c' }), items = [], neons = [];
    const neonCols = ['#ff2d95', '#22e1ff', '#ffd21a', '#7a5cff', '#ff5a1f', '#39ff7a'];
    for (let i = 0; i < n; i += 11) for (const sd of [-1, 1]) { const depth = 14 + R() * 10, wdt = 18 + R() * 8, off = WD + 4 + depth / 2, [x, z] = lat(i, sd * off);
      if (!clearOf(x, z, WD + depth / 2 + 2) || Math.abs(T.K[i]) > 1 / 50) continue; const h = 14 + R() * 48, y = T.terrainH(x, z);
      items.push([x, y - 0.5, z, alongYaw(i) + Math.PI / 2, wdt, h, depth]);
      if (R() < 0.55) { const [nx, nz] = lat(i, sd * (WD + 3.9)); neons.push([nx, y + 5 + R() * 6, nz, alongYaw(i) + Math.PI / 2, 5 + R() * 5, 1 + R() * 1.2, 0.15, neonCols[Math.floor(R() * neonCols.length)]]); } }
    for (const it of items) T.addSolid(it[0], it[2], Math.min(it[4], it[6]) * 0.5);
    grp.add(new THREE.Mesh(facadeGeo(items), bmat2));
    streetFronts(items);
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), neons);
    // trottoirs et plots
    const cones = []; for (const i0 of sharp) { const so = sideOut(i0); for (let dk = -5; dk <= 5; dk += 2) { const i = T.idx(i0 + dk), [x, z] = lat(i, so * (WD - 0.5)); cones.push([x, T.Y[i] + 0.35, z, 0, 1]); } }
    inst(mergeColored([[new THREE.ConeGeometry(0.22, 0.7, 10), '#ff6a00'], [new THREE.CylinderGeometry(0.15, 0.17, 0.1, 10).translate(0, 0.05, 0), '#ffffff']]), vc, cones);
  } else if (sc === 'industrial') {
    // portiques de levage
    const yel = stdMat({ color: '#e3a12f', metalness: 0.4, roughness: 0.5 });
    for (let k = 0; k < 5; k++) { const i = Math.floor((k + 0.5) / 5 * n), sd = k % 2 ? 1 : -1, [x, z] = lat(i, sd * (WD + 30)); if (!clearOf(x, z, WD + 20)) continue; const y = T.terrainH(x, z), g = new THREE.Group();
      for (const a of [-1, 1]) for (const b of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 34, 1.2), yel); leg.position.set(a * 9, 17, b * 6); g.add(leg); }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2, 2.5, 60), yel); beam.position.set(0, 34, -12); g.add(beam); const cab = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 4), stdMat({ color: '#d9d9d9' })); cab.position.set(0, 31, -8); g.add(cab);
      g.position.set(x, y, z); g.rotation.y = alongYaw(i); g.traverse(o => { o.castShadow = q > 1; }); grp.add(g); }
    // conteneurs rangés en blocs (rangées alignées, empilés sur 1 à 4 niveaux), comme dans un vrai terminal
    if (!TEX.cont) TEX.cont = canvasTex(64, 32, (g2, w, h) => { g2.fillStyle = '#fff'; g2.fillRect(0, 0, w, h); g2.fillStyle = 'rgba(0,0,0,.28)'; for (let x = 0; x < w; x += 4) g2.fillRect(x, 0, 2, h); g2.fillStyle = 'rgba(0,0,0,.4)'; g2.fillRect(0, 0, w, 2); g2.fillRect(0, h - 2, w, 2); });
    const ccols = ['#b8342c', '#2a6db0', '#e3a12f', '#3d8a4a', '#7c7f84', '#d9d9d9', '#8a4b2a', '#1f7f86'], cont = [];
    for (let i0 = 0; i0 < n; i0 += 22) for (const sd of [-1, 1]) { if (R() < 0.25) continue;
      const rows = 2 + Math.floor(R() * 4), cols = 2 + Math.floor(R() * 3), off0 = WD + 6 + R() * 25, yaw = alongYaw(i0);
      const [cx, cz] = lat(i0, sd * (off0 + rows * 1.5)); if (!clearOf(cx, cz, WD + 4 + rows * 1.5)) continue;
      const fx = T.TX[i0], fz = T.TZ[i0], rx = -T.TZ[i0] * sd, rz = T.TX[i0] * sd, y0 = T.terrainH(cx, cz);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const h = 1 + Math.floor(R() * R() * 4);
        const x = cx + rx * (r - rows / 2) * 2.7 + fx * (c - cols / 2) * 12.6, z = cz + rz * (r - rows / 2) * 2.7 + fz * (c - cols / 2) * 12.6;
        for (let e = -2; e <= 2; e++) T.addSolid(x + fx * e * 2.45, z + fz * e * 2.45, 1.3);
        for (let k = 0; k < h; k++) cont.push([x, y0 + k * 2.6, z, yaw, 1, 1, 1, ccols[Math.floor(R() * ccols.length)]]); }
    }
    inst(new THREE.BoxGeometry(2.45, 2.6, 12.2).translate(0, 1.3, 0), stdMat({ map: TEX.cont, roughness: 0.6, metalness: 0.3 }), cont, true);
    // mâts d'éclairage
    const mast = []; for (let i = 0; i < n; i += 45) { const sd = (i / 45) % 2 ? 1 : -1, [x, z] = lat(i, sd * (WD + 2)); mast.push([x, T.terrainH(x, z), z, faceYaw(i), 1]); }
    inst(mergeColored([[new THREE.CylinderGeometry(0.25, 0.4, 22, 8).translate(0, 11, 0), '#7c7f84'], [new THREE.BoxGeometry(3, 1.2, 0.6).translate(0, 22, 0), '#ffefc0']]), vc, mast);
    // plots béton
    scatter(new THREE.BoxGeometry(1.2, 0.8, 2.4).translate(0, 0.4, 0), stdMat({ color: '#b9b8b2' }), Math.round(120 * dens), 0.5, 6, 1, 1, { solid: 0.8 });
  } else if (sc === 'mountain') {
    // chalets et sommets enneigés
    const house = mergeColored([[new THREE.BoxGeometry(8, 4, 6).translate(0, 2, 0), '#c9b28c'], [new THREE.CylinderGeometry(0.01, 5.2, 2.6, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, 0.85).translate(0, 5.3, 0), '#5a2e22'], [new THREE.BoxGeometry(1.2, 2, 0.1).translate(0, 1, 3.02), '#4a3220']]);
    scatter(house, vc, Math.round(18 * dens), 18, 110, 0.9, 1.2, { solid: 4 });
    inst(new THREE.ConeGeometry(0.37, 0.36, 7).translate(0, 0.825, 0), stdMat({ color: '#f4f6fa', flatShading: true }), peaks.map(p => p.slice()));
    // murets de pierre côté montagne
    scatter(new THREE.BoxGeometry(3, 0.9, 0.6).translate(0, 0.3, 0), stdMat({ color: '#8b877d', flatShading: true }), Math.round(150 * dens), 0.4, 3, 0.8, 1.3, {});
  } else if (sc === 'forest') {
    scatter(new THREE.CylinderGeometry(0.25, 0.25, 4, 8).rotateZ(Math.PI / 2).translate(0, 0.25, 0), stdMat({ color: '#6b4a2e' }), Math.round(140 * dens), 1, 25, 0.8, 1.4, { noShadow: 1 });
    scatter(new THREE.IcosahedronGeometry(1, 0), stdMat({ color: '#2f5524', flatShading: true }), Math.round(500 * dens), 0.6, 30, 0.5, 1.3, { yScale: [0.6, 1], noShadow: 1, veg: 'buisson', vh: 1.6, fbH: 1.6 });
  } else if (sc === 'desert') {
    const cactus = mergeColored([[new THREE.CylinderGeometry(0.35, 0.4, 5, 8).translate(0, 2.5, 0), '#4f7a3a'], [new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8).rotateZ(Math.PI / 2).translate(0.8, 2, 0), '#4f7a3a'], [new THREE.CylinderGeometry(0.25, 0.25, 1.8, 8).translate(1.4, 2.8, 0), '#4f7a3a'], [new THREE.CylinderGeometry(0.22, 0.22, 1.2, 8).rotateZ(Math.PI / 2).translate(-0.7, 3, 0), '#4f7a3a'], [new THREE.CylinderGeometry(0.22, 0.22, 1.4, 8).translate(-1.2, 3.6, 0), '#4f7a3a']]);
    scatter(cactus, vc, Math.round(160 * dens), 3, 90, 0.6, 1.2, { solid: 0.4, veg: ['cactus', 'cactus2'], vh: 5.5, fbH: 5 });
    scatter(new THREE.IcosahedronGeometry(1, 0), stdMat({ color: '#8a7a4a', flatShading: true }), Math.round(300 * dens), 1, 60, 0.3, 0.7, { yScale: [0.5, 0.8], noShadow: 1, veg: 'herbe_seche', vh: 1.6, fbH: 1 });
    const mesa = mergeColored([[new THREE.CylinderGeometry(1, 1.12, 0.35, 9).translate(0, 0.175, 0), '#a5552e'], [new THREE.CylinderGeometry(0.97, 1, 0.3, 9).translate(0, 0.5, 0), '#c98a52'], [new THREE.CylinderGeometry(0.94, 0.97, 0.35, 9).translate(0, 0.82, 0), '#9a4b29']]);
    scatter(mesa, vc, 14, 0, 0, 80, 160, { far: [750, 1050], yScale: [0.6, 1.4], noShadow: 1 });
  }
  // ======== MONTAGNES : col japonais (miroirs de virage, caniveaux, flèches à neige, panneaux de lacets, parking du sommet) ========
  if (map.jp) {
    const RJ = rng(map.id.length * 7919 + 41); // générateur à part : ne décale pas R()
    const hp = []; for (let i = 0; i < n; i++) if (Math.abs(T.K[i]) > 1 / 32 && (!hp.length || i - hp[hp.length - 1] > 45)) hp.push(i); // épingles
    // miroirs de virage orange à l'extérieur des épingles et virages serrés
    const mPole = [], mHead = [];
    for (const i0 of sharp) { const so = sideOut(i0), i = T.idx(i0 - 4), [x, z] = lat(i, so * (WD + 0.7)), y = T.terrainH(x, z), yw = faceYaw(i) + so * 0.5;
      mPole.push([x, y, z, yw, 1]); mHead.push([x, y + 2.75, z, yw, 1]); }
    inst(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6).translate(0, 1.3, 0), stdMat({ color: '#e8731c' }), mPole);
    inst(mergeColored([[new THREE.CylinderGeometry(0.42, 0.42, 0.08, 18).rotateX(Math.PI / 2), '#e8731c'], [new THREE.CylinderGeometry(0.36, 0.36, 0.02, 18).rotateX(Math.PI / 2).translate(0, 0, 0.045), '#c9d6e4']]),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.6, envMapIntensity: 1 }), mHead);
    // caniveaux en béton à l'intérieur des virages serrés (le célèbre « passage dans le caniveau »)
    if (map.surface === 'asphalt') { const gut = [];
      for (let i = 2; i < n - 2; i++) if (Math.abs(T.K[i]) > 1 / 70) { const si = -sideOut(i), [x, z] = lat(i, si * (w2 + 0.32)); gut.push([x, T.Y[i] - 0.02, z, alongYaw(i), 1]); }
      inst(mergeColored([[new THREE.BoxGeometry(0.62, 0.05, 2.06).translate(0, -0.1, 0), '#55565a'], [new THREE.BoxGeometry(0.1, 0.12, 2.06).translate(-0.26, -0.04, 0), '#a7a59d'], [new THREE.BoxGeometry(0.1, 0.12, 2.06).translate(0.26, -0.04, 0), '#a7a59d']]), vc, gut); }
    // flèches à neige rouges et blanches au-dessus des bords de route
    if (!TEX.snowArrow) TEX.snowArrow = canvasTex(16, 64, g => { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#f2f2f2' : '#d8231c'; g.fillRect(0, k * 8, 16, 8); } });
    const ar = []; for (let i = 10; i < n - 10; i += 22) { const sd = (Math.floor(i / 22) % 2) ? 1 : -1, [x, z] = lat(i, sd * (WD + 0.4)), y = T.terrainH(x, z); ar.push([x, y, z, alongYaw(i) + (sd > 0 ? 0 : Math.PI), 1]); }
    inst(new THREE.BoxGeometry(0.07, 4.2, 0.07).translate(0, 2.1, 0), stdMat({ map: TEX.snowArrow }), ar);
    inst(new THREE.ConeGeometry(0.2, 0.5, 3).rotateZ(Math.PI).translate(0, 4.45, 0), stdMat({ color: '#d8231c', emissive: '#3a0000' }), ar);
    // panneaux bleus numérotés à chaque épingle
    const nb = hp.length;
    hp.forEach((i0, k) => { const so = sideOut(i0), i = T.idx(i0 - 26), [x, z] = lat(i, so * (WD + 0.9)), y = T.terrainH(x, z);
      const tx = canvasTex(64, 64, g => { g.fillStyle = '#1d4fb8'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(3, 3, 58, 58); g.fillStyle = '#fff'; g.textAlign = 'center';
        g.font = 'bold 30px sans-serif'; g.fillText(String(k + 1), 32, 36); g.font = 'bold 12px sans-serif'; g.fillText('/ ' + nb, 32, 54); g.font = '9px sans-serif'; g.fillText('LACET', 32, 13); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), stdMat({ map: tx, side: THREE.DoubleSide, emissive: '#333', emissiveMap: tx })); m.position.set(x, y + 1.9, z); m.rotation.y = faceYaw(i); grp.add(m);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6).translate(0, 0.8, 0), stdMat({ color: '#9aa0a8' })); p.position.set(x, y, z); grp.add(p); });
    // parking du sommet (ou du départ) : dalle, distributeurs de boissons éclairés, abri, lampadaires
    { const i = Math.min(n - 1, 6), sd = 1, off = WD + 9, [x, z] = lat(i, sd * off), y = T.Y[i] + 0.02, yw = alongYaw(i);
      if (T.nearest(x, z, 4).d > WD + 3) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(14, 0.3, 26), stdMat({ color: '#3a3b3e', roughness: 0.95 })); pad.position.set(x, y - 0.12, z); pad.rotation.y = yw; grp.add(pad);
        const fx = Math.sin(yw), fz = Math.cos(yw), rx = -Math.cos(yw) * sd, rz = Math.sin(yw) * sd, vm = [], vmCol = ['#e8322b', '#f2f2f2', '#2f6fe0'];
        for (let k = 0; k < 3; k++) vm.push([x + rx * 6 + fx * (-3 + k * 1.1), y, z + rz * 6 + fz * (-3 + k * 1.1), yw - Math.PI / 2 * sd, 1, 1, 1, vmCol[k]]);
        inst(new THREE.BoxGeometry(1, 1.85, 0.8).translate(0, 0.925, 0), stdMat({ color: '#ffffff', emissive: '#fff4d8', emissiveIntensity: 0.55, roughness: 0.4 }), vm, true);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(5, 0.15, 3), stdMat({ color: '#6b6e73' })); roof.position.set(x + rx * 5.6, y + 2.6, z + rz * 5.6); roof.rotation.y = yw; grp.add(roof);
        const lp = []; for (const k of [-10, 10]) lp.push([x + fx * k - rx * 5, y, z + fz * k - rz * 5, yw, 1]);
        inst(mergeColored([[new THREE.CylinderGeometry(0.08, 0.12, 6, 6).translate(0, 3, 0), '#7c7f84'], [new THREE.BoxGeometry(0.4, 0.15, 0.9).translate(0, 6, 0.3), '#7c7f84']]), vc, lp);
        inst(new THREE.BoxGeometry(0.3, 0.05, 0.6).translate(0, 5.9, 0.35), new THREE.MeshBasicMaterial({ color: '#ffe2a8' }), lp);
        T.addSolid(x + rx * 6, z + rz * 6, 2.2);
      } }
    // cèdres serrés au bord de la route (la forêt qui enferme le col)
    scatter(pine, vc, Math.round(500 * dens), 1.5, 22, 0.9, 1.5, { solid: 0.4, veg: ['sapin', 'pin'], vh: 13, fbH: 9 });
  }
  // ======== habillage « spéciale de rallye » ========
  if (map.rally) {
    const RT = map.rally, cols = ['#e8322b', '#2f6fe0', '#ffcc33', '#f2f2f2', '#1f8a70', '#ff7a1a', '#222', '#7a2be2'];
    // lacs
    for (const L of (T.lakes || [])) { const wm = new THREE.Mesh(new THREE.CircleGeometry(L.r * 1.02, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3d6f8f', roughness: 0.08, metalness: 0.3, envMapIntensity: 1.4 })); wm.position.set(L.x, L.y, L.z); grp.add(wm);
      const reeds = []; for (let k = 0; k < 40; k++) { const a = R() * TAU, rr = L.r * (0.95 + R() * 0.15), x = L.x + Math.cos(a) * rr, z = L.z + Math.sin(a) * rr; reeds.push([x, L.y + 0.2, z, R() * 6, 0.6 + R() * 0.5]); }
      inst(new THREE.ConeGeometry(0.4, 1.6, 5).translate(0, 0.6, 0), stdMat({ color: '#6b7a3a', flatShading: true }), reeds); }
    // panneaux kilométriques (tous les 500 m)
    const kmTex = {};
    for (let s = 500, k = 1; s < T.len - 200; s += 500, k++) { let i = 0; while (i < n - 1 && T.S[i] < s) i++; const [x, z] = lat(i, T.edge + 1.6), y = T.terrainH(x, z);
      const lbl = (s / 1000).toFixed(1).replace('.', ',') + ' km'; const tex = kmTex[lbl] || (kmTex[lbl] = canvasTex(128, 64, gg => { gg.fillStyle = '#ffd21a'; gg.fillRect(0, 0, 128, 64); gg.fillStyle = '#111'; gg.font = 'bold 34px sans-serif'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText(lbl, 64, 34); }));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), stdMat({ map: tex, side: THREE.DoubleSide })); m.position.set(x, y + 1.4, z); m.rotation.y = faceYaw(i); grp.add(m);
      const po = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 0.08), stdMat({ color: '#555' })); po.position.set(x, y + 0.7, z); grp.add(po); }
    // arches gonflables de partenaires (inventés), au-dessus de la route
    const archBrands = [['KAIJU TYRES', '#111', '#ffcc33'], ['TURBOLUX', '#e8322b', '#fff'], ['GRAVEL PRO', '#1f8a70', '#fff']];
    const archMats = archBrands.map(([t, bg, fg]) => { const tex = canvasTex(256, 48, gg => { gg.fillStyle = bg; gg.fillRect(0, 0, 256, 48); gg.fillStyle = fg; gg.font = 'italic 900 28px sans-serif'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText(t, 128, 26); }); return [stdMat({ color: bg }), stdMat({ map: tex, side: THREE.DoubleSide })]; });
    for (let s = 900, k = 0; s < T.len - 300; s += 1100, k++) { let i = 0; while (i < n - 1 && T.S[i] < s) i++; if (Math.abs(T.K[i]) > 1 / 120) continue; const [mat, bmat] = archMats[k % archMats.length], g2 = new THREE.Group(), half = T.w / 2 + 1.5;
      for (const sd of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 6.5, 12), mat); leg.position.set(sd * half, 3.25, 0); g2.add(leg); const [lx, lz] = lat(i, sd * half); T.addSolid(lx, lz, 0.65); }
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, half * 2 + 1.2, 12).rotateZ(Math.PI / 2), mat); top.position.y = 6.6; g2.add(top);
      for (const sz of [-1, 1]) { const bn = new THREE.Mesh(new THREE.PlaneGeometry(half * 1.6, 1.0), bmat); bn.position.set(0, 6.6, sz * 0.62); if (sz < 0) bn.rotation.y = Math.PI; g2.add(bn); }
      g2.position.set(T.X[i], T.Y[i], T.Z[i]); g2.rotation.y = alongYaw(i) + Math.PI / 2; g2.rotation.y -= Math.PI / 2; g2.traverse(o => { o.castShadow = q > 1; }); grp.add(g2); }
    // public, voitures garées et drapeaux près des virages et des sauts
    const hot = sharp.slice(); for (const js of (T.jumps || [])) { let i = 0; while (i < n - 1 && T.S[i] < js) i++; hot.push(i); }
    let B = [], H = [], parked = [], flags = [], tents = [];
    for (const i0 of hot) { const so = sharp.includes(i0) ? sideOut(i0) : (R() < 0.5 ? -1 : 1), [b, h] = crowd(i0, so, Math.round(30 * dens), 3); B = B.concat(b); H = H.concat(h);
      for (let k = 0; k < 4; k++) { const i = T.idx(i0 + Math.floor((R() - 0.5) * 40)), [x, z] = lat(i, so * (WD + 10 + R() * 14)); if (!clearOf(x, z, T.edge + 8)) continue; parked.push([x, T.terrainH(x, z) + 0.6, z, R() * 6, 1, 1, 1, cols[Math.floor(R() * cols.length)]]); }
      for (let k = 0; k < 3; k++) { const i = T.idx(i0 + Math.floor((R() - 0.5) * 20)), [x, z] = lat(i, so * (WD + 4 + R() * 4)); flags.push([x, T.terrainH(x, z) + 2.6, z, R() * 6, 1, 1, 1, cols[Math.floor(R() * cols.length)]]); }
      if (R() < 0.5) { const [x, z] = lat(i0, so * (WD + 9)); if (clearOf(x, z, T.edge + 6)) tents.push([x, T.terrainH(x, z), z, alongYaw(i0), 1, 1, 1, cols[Math.floor(R() * cols.length)]]); } }
    inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#fff' }), B); inst(new THREE.SphereGeometry(1, 8, 6), stdMat({ color: '#d9a882' }), H);
    inst(mergeColored([[new THREE.BoxGeometry(1.75, 0.7, 4.2), '#ffffff'], [new THREE.BoxGeometry(1.6, 0.55, 2.2).translate(0, 0.6, -0.2), '#20252c']]), stdMat({ color: '#fff', vertexColors: true }), parked, true, 1.6);
    inst(new THREE.PlaneGeometry(0.9, 0.6).translate(0.45, 0, 0), stdMat({ color: '#fff', side: THREE.DoubleSide }), flags);
    inst(new THREE.CylinderGeometry(0.03, 0.03, 3, 5).translate(0, -1.2, 0), stdMat({ color: '#888' }), flags.map(f => [f[0], f[1], f[2], 0, 1]));
    inst(mergeColored([[new THREE.BoxGeometry(3, 0.08, 3).translate(0, 2.4, 0), '#ffffff'], [new THREE.CylinderGeometry(0.04, 0.04, 2.4, 4).translate(1.45, 1.2, 1.45), '#999'], [new THREE.CylinderGeometry(0.04, 0.04, 2.4, 4).translate(-1.45, 1.2, 1.45), '#999'], [new THREE.CylinderGeometry(0.04, 0.04, 2.4, 4).translate(1.45, 1.2, -1.45), '#999'], [new THREE.CylinderGeometry(0.04, 0.04, 2.4, 4).translate(-1.45, 1.2, -1.45), '#999']]), stdMat({ color: '#fff', vertexColors: true }), tents);
    // poteaux électriques le long d'un côté
    const poles = []; for (let i = 10; i < n; i += 22) { const [x, z] = lat(i, (WD + 6)); if (!clearOf(x, z, T.edge + 4)) continue; poles.push([x, T.terrainH(x, z), z, alongYaw(i), 1]); }
    inst(mergeColored([[new THREE.CylinderGeometry(0.12, 0.16, 8, 6).translate(0, 4, 0), '#5a4330'], [new THREE.BoxGeometry(1.6, 0.12, 0.12).translate(0, 7.4, 0), '#5a4330']]), stdMat({ color: '#fff', vertexColors: true }), poles, false, 0.2);
    if (RT === 'tarmac') {
      // murets de pierre, coupes de virage gravillonnées, maisons de village
      const walls = []; for (let i = 0; i + 2 < n; i += 2) for (const sd of [-1, 1]) { if (((i / 40) | 0) % 4 === 3) continue; // segments jointifs qui suivent la courbe
        const [x0, z0] = lat(i, sd * (T.edge + 1.4)), [x1, z1] = lat(i + 2, sd * (T.edge + 1.4)), L = Math.hypot(x1 - x0, z1 - z0), xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
        walls.push([xm, Math.min(T.terrainH(x0, z0), T.terrainH(x1, z1)) + 0.28, zm, Math.atan2(x1 - x0, z1 - z0), 0.55, 0.75 + 0.08 * Math.sin(i * 1.7), L + 0.25]);
        for (let k = 0; k < 4; k++) T.addSolid(x0 + (x1 - x0) * k / 4, z0 + (z1 - z0) * k / 4, 0.45); }
      inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#8c8473', roughness: 1 }), walls, false);
      const cuts = []; for (let i = 0; i < n; i += 3) if (Math.abs(T.K[i]) > 1 / 70) { const si = -sideOut(i), [x, z] = lat(i, si * (T.w / 2 + 0.2)); cuts.push([x, T.Y[i] + 0.025, z, alongYaw(i), 1.6, 1, 3.4]); }
      inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a6448', roughness: 1, transparent: true, opacity: 0.75, depthWrite: false }), cuts);
      const house = mergeColored([[new THREE.BoxGeometry(7, 5, 6).translate(0, 2.5, 0), '#d8c7a5'], [new THREE.CylinderGeometry(0.01, 5, 2.2, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 0.9).translate(0, 6.1, 0), '#b4532e'], [new THREE.BoxGeometry(1, 1.3, 0.1).translate(-1.6, 3, 3.02), '#3d5a7a'], [new THREE.BoxGeometry(1, 1.3, 0.1).translate(1.6, 3, 3.02), '#3d5a7a'], [new THREE.BoxGeometry(1.2, 2.2, 0.1).translate(0, 1.1, 3.02), '#5a3b22']]);
      const hs = []; for (let v = 0; v < 4; v++) { const i0 = Math.floor((v + 0.4) / 4 * n); for (let k = 0; k < 8; k++) { const i = T.idx(i0 + k * 8), sd = k % 2 ? 1 : -1, [x, z] = lat(i, sd * (T.edge + 9 + R() * 6)); if (!clearOf(x, z, T.edge + 6)) continue; hs.push([x, T.terrainH(x, z) - 0.2, z, alongYaw(i) + (sd > 0 ? Math.PI : 0), 1]); } }
      inst(house, stdMat({ color: '#fff', vertexColors: true }), hs, true, 3.6);
      scatter(mergeColored([[new THREE.CylinderGeometry(0.15, 0.2, 1, 5).translate(0, 0.5, 0), '#5a4330'], [new THREE.ConeGeometry(0.9, 6, 7).translate(0, 3.6, 0), '#2e4a24']]), vc, Math.round(140 * dens), 3, 40, 0.8, 1.3, { solid: 0.3, veg: 'cypres', vh: 9, fbH: 6.6 }); // cyprès
    } else {
      // gravier : flaques, tas de bois, clôtures, bouleaux
      const pud = []; for (let k = 0; k < Math.round(n / 25); k++) { const i = Math.floor(R() * n), l = (R() - 0.5) * T.w * 0.5, rmax = Math.max(0.5, T.w / 2 - Math.abs(l) - 0.3), [x, z] = lat(i, l); const rx = Math.min(rmax, 0.8 + R() * 1.4); pud.push([x, T.Y[i] + 0.03, z, alongYaw(i), rx, 1, Math.min(4, rx * (1.5 + R()))]); }
      if (false) inst(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3a2f22', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 0.8 }), pud);
      const fence = []; for (let i = 0; i < n; i += 3) { if ((i / 60 | 0) % 3) continue; const [x, z] = lat(i, -(WD + 3)); fence.push([x, T.terrainH(x, z) + 0.55, z, alongYaw(i), 0.06, 0.08, 6]); fence.push([x, T.terrainH(x, z) + 0.95, z, alongYaw(i), 0.06, 0.08, 6]); }
      inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#7a5a3a' }), fence);
      if (RT === 'gravel') scatter(mergeColored([[new THREE.CylinderGeometry(0.15, 0.2, 5, 6).translate(0, 2.5, 0), '#e8e4da'], [new THREE.IcosahedronGeometry(1.8, 0).translate(0, 5.6, 0), '#7fa03c']]), vc, Math.round(500 * dens), 2, 60, 0.7, 1.3, { solid: 0.25, veg: 'bouleau', vh: 11, fbH: 7.4 }); // bouleaux
    }

    // ======== RALLYE-PLUS : chicanes (mode Rallye), gués, piles de pneus, panneaux officiels de spéciale ========
    { const rallyMode = mode && mode.id === 'rallye', tar = RT === 'tarmac', sand = RT === 'sand';
      const gy = (i, l) => { const [x, z] = lat(i, l); return Math.abs(l) <= T.edge ? T.Y[i] : T.terrainH(x, z); }; // sur la route : niveau de la route, hors route : le sol
      const nearJump = s => (T.jumps || []).some(j => Math.abs(j - s) < 140);
      const sign = (txt, bg, fg, w2, h2, draw) => canvasTex(256, Math.round(256 * h2 / w2), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12); if (draw) draw(g, W, H); if (txt) { g.fillStyle = fg; g.font = 'bold ' + Math.round(H * 0.3) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H * (draw ? 0.78 : 0.52)); } });
      const chequer = (g, W, H) => { const c = 12, s0 = W * 0.3, y0 = H * 0.14, sz = (W * 0.4) / 5; for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) { g.fillStyle = (a + b) % 2 ? '#111' : '#fff'; g.fillRect(s0 + a * sz, y0 + b * sz, sz, sz); } };
      const boards = [], postsB = [];
      function board(i, l, tex, w, h, up) { const [x, z] = lat(i, l), y = T.terrainH(x, z); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stdMat({ map: tex, side: THREE.DoubleSide, emissive: '#151515', emissiveMap: tex })); m.position.set(x, y + up, z); m.rotation.y = faceYaw(i); grp.add(m); postsB.push([x, y + (up - h / 2) / 2, z, 0, 0.08, up - h / 2, 0.08]); T.addSolid(x, z, 0.12); }
      // --- départ : cabane de chronométrage + feu de départ + panneau rouge
      if (!closed) { const i = T.idx(T.startI + 2), [hx, hz] = lat(i, -(T.edge + 4.2)), hy = T.terrainH(hx, hz);
        const hut = mergeColored([[new THREE.BoxGeometry(2.4, 2.3, 2.2).translate(0, 1.15, 0), '#e9e4d8'], [new THREE.BoxGeometry(2.7, 0.15, 2.5).translate(0, 2.38, 0), '#c0392b'], [new THREE.BoxGeometry(0.06, 0.8, 1.4).translate(1.21, 1.45, 0), '#2b3a4a']]);
        const hm = new THREE.Mesh(hut, stdMat({ color: '#fff', vertexColors: true })); hm.position.set(hx, hy, hz); hm.rotation.y = alongYaw(i) + Math.PI / 2; hm.castShadow = q > 1; grp.add(hm); T.addSolid(hx, hz, 1.5);
        const [lx, lz] = lat(i, -(T.edge + 1.6)), ly = T.terrainH(lx, lz), tree = new THREE.Group(); tree.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 0.1), stdMat({ color: '#444' })).translateY(0.95));
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.2), stdMat({ color: '#111' })); box.position.y = 2.2; tree.add(box);
        for (const [k, c] of [[0, '#ff2a1a'], [1, '#ff2a1a'], [2, '#28ff5a']]) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), new THREE.MeshBasicMaterial({ color: c })); b.position.set(0, 2.5 - k * 0.28, -0.11); b.rotation.y = Math.PI; tree.add(b); }
        tree.position.set(lx, ly, lz); tree.rotation.y = alongYaw(i); grp.add(tree); T.addSolid(lx, lz, 0.2);
        board(T.idx(T.startI - 6), -(T.edge + 2.2), sign('DÉPART', '#d01818', '#fff', 1.2, 0.8), 1.2, 0.8, 1.9);
        // arrivée lancée : panneau jaune 100 m avant, rouge à la ligne
        let f100 = T.finishI; while (f100 > 0 && T.S[T.finishI] - T.S[f100] < 100) f100--;
        const yel = sign('', '#ffd21a', '#111', 1.2, 0.8, chequer), red = sign('', '#d01818', '#fff', 1.2, 0.8, chequer);
        for (const sd of [-1, 1]) { board(f100, sd * (T.edge + 2.2), yel, 1.2, 0.8, 1.9); board(T.finishI, sd * (T.edge + 2.2), red, 1.2, 0.8, 1.9); }
        T.notes.push({ i: Math.max(0, f100 - 30), text: 'Arrivée lancée, à fond !', sev: 0 }); }
      // --- points radio / SOS tous les ~1,5 km
      { const radio = sign('', '#1f5fbf', '#fff', 1, 1, (g, W, H) => { g.strokeStyle = '#fff'; g.lineWidth = 9; for (let r = 1; r <= 3; r++) { g.beginPath(); g.arc(W / 2, H * 0.62, r * 26, -Math.PI * 0.8, -Math.PI * 0.2); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(W / 2, H * 0.62, 10, 0, TAU); g.fill(); });
        for (let s = 750; s < T.len - 300; s += 1500) { let i = 0; while (i < n - 1 && T.S[i] < s) i++; board(i, -(WD + 2.4), radio, 0.8, 0.8, 1.7); } }
      // --- piles de pneus (asphalte) / bottes de paille (terre) à l'extérieur des virages serrés
      const tyreStack = mergeColored([[new THREE.CylinderGeometry(0.42, 0.42, 0.24, 14).translate(0, 0.13, 0), '#17181b'], [new THREE.CylinderGeometry(0.42, 0.42, 0.24, 14).translate(0, 0.38, 0), '#f2f2f2'], [new THREE.CylinderGeometry(0.42, 0.42, 0.24, 14).translate(0, 0.63, 0), '#17181b'], [new THREE.CylinderGeometry(0.2, 0.2, 0.02, 10).translate(0, 0.76, 0), '#050505']]);
      const tyres = [], sq = [], P3 = { barrier: [], bale: [], cone: [] }; /*CHIC3D listes*/
      if (tar) for (const i0 of sharp) { const so = sideOut(i0); for (let dk = -4; dk <= 4; dk += 2) { const i = T.idx(i0 + dk), l = so * (T.edge + 0.5), [x, z] = lat(i, l); tyres.push([x, T.terrainH(x, z), z, R() * 6, 1]); T.addSolid(x, z, 0.44); } }
      // --- chicanes artificielles sur les lignes droites rapides (mode Rallye uniquement : pas d'IA dans ce mode)
      const chic = [];
      if (rallyMode) { const nMax = Math.max(1, Math.round(T.len / 1300)), cand = [];
        for (let i = 60; i < n - 60; i += 3) { if (!closed && (i < T.startI + 90 || i > T.finishI - 110)) continue; if (nearJump(T.S[i])) continue; // portions les plus droites (≈ 110 m)
          let mk = 0; for (let k = -20; k <= 26; k++) { const j = T.idx(i + k); mk = Math.max(mk, Math.abs(T.K[j]), Math.abs(T.GR[j]) > 0.15 ? 1 : 0); } if (mk < 1 / 95) cand.push([mk, i]); }
        cand.sort((a, b) => a[0] - b[0]); const sep = Math.min(600, T.len / (nMax + 1));
        for (const [, i] of cand) { if (chic.length >= nMax) break; if (chic.some(c => { const d = Math.abs(T.S[c] - T.S[i]); return Math.min(d, closed ? T.len - d : d) < sep; })) continue; chic.push(i); }
        chic.sort((a, b) => a - b);
        const span = T.w * 0.56; /*CHIC3D*/
        let hs = 0; for (const ch of String(map.id)) hs = (hs * 31 + ch.charCodeAt(0)) | 0;
        for (const i0 of chic) { const Rc = rng(hs + i0 * 7919), sA = Rc() < 0.5 ? 1 : -1; // même tirage chez tous les joueurs (ne dépend pas des réglages graphiques)
          for (const [dk, sd] of [[0, sA], [11, -sA]]) { const i = T.idx(i0 + dk); // une porte : du bord extérieur (hors route) jusqu'à 56 % de la largeur
            const lOut = sd * (T.edge + 2.5), lIn = sd * (T.w / 2 - span), yaw = alongYaw(i);
            if (tar) { // barrières plastique rouges lestées, piles de pneus au bout
              const cnt = Math.max(1, Math.round(Math.abs(lOut - lIn) / 1.36));
              for (let k = 0; k < cnt; k++) { const l = lIn + sd * (0.68 + 1.36 * k) + (Rc() - 0.5) * 0.06, [x, z] = lat(i, l); P3.barrier.push([x, gy(i, l), z, yaw + (Rc() - 0.5) * 0.08, 1]); }
              for (let k = 0; k * 0.5 <= Math.abs(lOut - lIn); k++) { const [x, z] = lat(i, lIn + sd * k * 0.5); T.addSolid(x, z, 0.42); }
              for (const dl of [-0.62, 0.62]) { const [x, z] = lat(T.idx(i + (dl > 0 ? 1 : 0)), lIn - sd * 0.35); const ii = T.idx(i + (dl > 0 ? 1 : 0)); tyres.push([x, gy(ii, lIn - sd * 0.35), z, Rc() * 6, 1]); T.addSolid(x, z, 0.32); }
            } else { // grosses bottes de paille (terre, sable)
              const cnt = Math.max(1, Math.round(Math.abs(lOut - lIn) / 2.3));
              for (let k = 0; k < cnt; k++) { const l = lIn + sd * (1.15 + 2.3 * k), [x, z] = lat(i, l), y = gy(i, l), a = yaw + Math.PI / 2 + (Rc() - 0.5) * 0.1;
                P3.bale.push([x, y, z, a, 1]); if (k % 2 === 1 || k === 0) P3.bale.push([x, y + 0.8, z, a + (Rc() - 0.5) * 0.12, 0.98]); }
              for (let k = 0; k * 0.6 <= Math.abs(lOut - lIn); k++) { const [x, z] = lat(i, lIn + sd * (0.3 + k * 0.6)); T.addSolid(x, z, 0.62); } }
            // cône au bout de la porte
            const [cx, cz] = lat(i, lIn - sd * 0.25); P3.cone.push([cx, gy(i, lIn), cz, Rc() * 6, 1]); }
          // panneau d'annonce 120 m avant + note du copilote + quelques spectateurs
          let pi = i0; while (pi > 0 && T.S[i0] - T.S[pi] < 120) pi--;
          const first = sA > 0 ? 'gauche' : 'droite', second = sA > 0 ? 'droite' : 'gauche';
          const arrow = sign('CHICANE', '#d01818', '#fff', 1.4, 1, (g, W, H) => { g.strokeStyle = '#fff'; g.lineWidth = 16; g.lineJoin = 'round'; g.beginPath(); const d = sA > 0 ? -1 : 1; g.moveTo(W / 2 - d * 70, H * 0.55); g.lineTo(W / 2 - d * 20, H * 0.55); g.lineTo(W / 2 + d * 20, H * 0.18); g.lineTo(W / 2 + d * 70, H * 0.18); g.stroke(); });
          for (const sd of [-1, 1]) board(pi, sd * (T.edge + 2), arrow, 1.4, 1, 1.8);
          T.notes.push({ i: T.idx(pi - 10), text: 'Chicane ' + first + '-' + second + ' !', sev: 0 });
          const [b, h] = crowd(i0 + 5, sA, Math.round(14 * dens), 4); inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#fff' }), b); inst(new THREE.SphereGeometry(1, 8, 6), stdMat({ color: '#d9a882' }), h); } }
      T.chicanes = chic;
      { // CHIC3D : vrais modèles (pneus, barrières, bottes, cônes) ; repli procédural le temps du chargement
        const fb = [inst(tyreStack, stdMat({ color: '#fff', vertexColors: true, roughness: 0.85 }), tyres, true)];
        if (P3.barrier.length) fb.push(inst(new THREE.BoxGeometry(1.3, 0.8, 0.5).translate(0, 0.4, 0), stdMat({ color: '#d42020' }), P3.barrier, true));
        if (P3.bale.length) fb.push(inst(new THREE.BoxGeometry(1.1, 0.8, 2.3).translate(0, 0.4, 0), stdMat({ color: '#d9b75c', roughness: 1 }), P3.bale, true));
        if (P3.cone.length) fb.push(inst(new THREE.ConeGeometry(0.22, 0.72, 10).translate(0, 0.36, 0), stdMat({ color: '#ff6a10' }), P3.cone, false));
        const lists = { tyres, barrier: P3.barrier, bale: P3.bale, cone: P3.cone };
        const swap = () => { if (!grp.parent) return; let ok = true; for (const k in lists) if (lists[k].length && !PROPS.g[k]) ok = false; if (!ok) return;
          for (const m of fb) if (m) grp.remove(m);
          for (const k in lists) { const it = lists[k]; if (!it.length) continue;
            for (const [geo, mat] of PROPS.g[k]) { const mm = GX.mat >= 2 ? mat.clone() : simplifyMat(mat.clone(), GX.mat);
              const im = new THREE.InstancedMesh(geo, mm, it.length);
              it.forEach((t, n) => { qt.setFromAxisAngle(up, t[3] || 0); m4.compose(v3.set(t[0], t[1], t[2]), qt, sc3.set(t[4] || 1, t[4] || 1, t[4] || 1)); im.setMatrixAt(n, m4); });
              im.castShadow = q > 1; im.receiveShadow = q > 1; grp.add(im); } } };
        if (tyres.length + P3.barrier.length + P3.bale.length + P3.cone.length) { if (PROPS.p) PROPS.p.then(swap); } }
      if (sq.length) { const st = canvasTex(64, 32, (g, W, H) => { speckle(g, W, H, '#d9b75c', 400, 60, 1); g.fillStyle = 'rgba(90,60,20,.5)'; g.fillRect(0, 9, W, 2); g.fillRect(0, 22, W, 2); });
        inst(new THREE.BoxGeometry(1.2, 0.5, 0.55), stdMat({ map: st, roughness: 1 }), sq, true); }
      // --- gués (terre) : passage dans l'eau, ralentit et éclabousse
      if (!tar && !sand) { const wet = T.wet = new Uint8Array(n), nG = Math.min(3, Math.max(1, Math.round(T.len / 1800))), got = [];
        const cg = []; for (let i0 = 120; i0 < n - 200; i0 += 3) { const s = T.S[i0]; if (nearJump(s) || chic.some(c => Math.abs(T.S[c] - s) < 110)) continue; // gués : dans les creux les plus plats
          let ok = true, mg = 0; for (let k = -5; k <= 12 && ok; k++) { const j = T.idx(i0 + k); if (Math.abs(T.K[j]) > 1 / 120) ok = false; mg = Math.max(mg, Math.abs(T.GR[j])); } if (ok && mg < 0.08) cg.push([mg - (T.Y[T.idx(i0 - 20)] + T.Y[T.idx(i0 + 25)] - 2 * T.Y[T.idx(i0 + 3)]) * 0.01, i0]); }
        cg.sort((a, b) => a[0] - b[0]); for (const [, i0] of cg) { if (got.length >= nG) break; if (got.some(g => Math.abs(T.S[g] - T.S[i0]) < 600)) continue; got.push(i0); }
        const wmat = new THREE.MeshStandardMaterial({ color: '#26343a', roughness: 0.3, metalness: 0, transparent: true, opacity: 0.9, envMapIntensity: 0.25, depthWrite: false, side: THREE.DoubleSide });
        const stones = [];
        for (const i0 of got) { const L = 7, half = T.edge + 3; for (let k = 0; k < L; k++) wet[T.idx(i0 + k)] = 1;
          const pos = [], ind = []; for (let k = 0; k <= L; k++) { const i = T.idx(i0 + k), rx = -T.TZ[i], rz = T.TX[i], y = T.Y[i] + 0.09; pos.push(T.X[i] - rx * half, y, T.Z[i] - rz * half, T.X[i] + rx * half, y, T.Z[i] + rz * half); if (k < L) { const a = k * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
          const gw = new THREE.BufferGeometry(); gw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gw.setIndex(ind); gw.computeVertexNormals(); grp.add(new THREE.Mesh(gw, wmat));
          for (let k = 0; k < 16; k++) { const i = T.idx(i0 + Math.floor(R() * L)), sd = R() < 0.5 ? -1 : 1, l = sd * (T.edge + 0.5 + R() * 2.5), [x, z] = lat(i, l); stones.push([x, T.terrainH(x, z) + 0.1, z, R() * 6, 0.3 + R() * 0.4, 0.2 + R() * 0.2, 0.3 + R() * 0.4]); }
          T.notes.push({ i: T.idx(i0 - 35), text: 'Gué, attention !', sev: 0 });
          const [b, h] = crowd(i0 + 3, R() < 0.5 ? 1 : -1, Math.round(16 * dens), 3); inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#fff' }), b); inst(new THREE.SphereGeometry(1, 8, 6), stdMat({ color: '#d9a882' }), h); }
        inst(new THREE.IcosahedronGeometry(1, 0), stdMat({ color: '#6d6a62', flatShading: true }), stones); }
      inst(new THREE.BoxGeometry(1, 1, 1), stdMat({ color: '#666' }), postsB);
      T.notes.sort((a, b) => a.i - b.i); }
    // panneau STOP après l'arrivée
    if (!closed) { const i = T.idx(T.finishI + 45), [x, z] = lat(i, T.w / 2 + 2), y = T.terrainH(x, z);
      const st = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), stdMat({ map: canvasTex(64, 64, gg => { gg.fillStyle = '#d01818'; gg.fillRect(0, 0, 64, 64); gg.fillStyle = '#fff'; gg.font = 'bold 22px sans-serif'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText('STOP', 32, 33); }), side: THREE.DoubleSide }));
      st.position.set(x, y + 1.8, z); st.rotation.y = faceYaw(i); grp.add(st); }
  }
  // CARTES-VEG : herbe 3D le long de la route (tapis d'herbe près de la caméra, touffes sèches en terrain aride)
  if (VG && GX.dens >= 0.3 && sc !== 'city' && sc !== 'industrial') {
    const D = GX.dens, tar = map.rally === 'tarmac', arid = sc === 'desert', band = 5 + 5 * D, green = [], dry = [];
    const l0 = sc === 'circuit' ? w2 + 1.7 : map.wall === 'none' ? T.edge + 0.4 : WD + 0.8, per = arid ? 1.4 * D : band / 5;
    const gc = new THREE.Color(th.ground), tint = new THREE.Color(gc.r / 0.1 * 1.1, gc.g / 0.1 * 1.1, gc.b / 0.035 * 1.1); // texture d'herbe ≈ (0,10 ; 0,10 ; 0,035) en linéaire : même teinte que le sol
    let acc = 0;
    for (let i = 0; i < segs; i++) { acc += per; while (acc >= 1) { acc--;
      const sd = RV() < 0.5 ? -1 : 1, l = l0 + 0.9 + RV() * band, a = RV() * 2 - 1, h = RV(), yaw = RV() * TAU, dr = RV();
      const x = T.X[i] - T.TZ[i] * sd * l + T.TX[i] * a, z = T.Z[i] + T.TX[i] * sd * l + T.TZ[i] * a;
      if (T.nearest(x, z, 2).d < l0 + 0.5) continue;
      if (T.lakes && T.lakes.some(L => Math.hypot(x - L.x, z - L.z) < L.r * 1.1)) continue;
      const y = (l <= T.edge ? T.Y[i] - 0.05 : T.terrainH(x, z)) - 0.04;
      if (arid || (sc === 'mountain' && (tar || dr < 0.25))) dry.push([x, y, z, yaw, 0.5 + h * 0.4, 1]); else green.push([x, y, z, yaw, 0.55 + h * 0.3, 2.2]); } }
    const gNear = Math.round(4 + 10 * D), gFar = Math.round(18 + 45 * D);
    VG.add(grp, 'prairie', green, { grass: 1, near: D < 0.5 ? 0 : gNear, far: gFar, tint, size: 36 });
    VG.add(grp, 'herbe_seche', dry, { grass: 1, near: gNear, far: gFar + 20 });
  }
  { const mm = new THREE.Matrix4(), pp = new THREE.Vector3(), qq = new THREE.Quaternion(), ss = new THREE.Vector3();
    grp.traverse(o => { if (!o.isInstancedMesh || !o.count || (o.geometry.boundingSphere && o.geometry.userData.fit)) return;
      const g0 = o.geometry; if (!g0.boundingSphere) g0.computeBoundingSphere(); const b0 = g0.boundingSphere;
      let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], smax = 0; const P = [];
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, mm); mm.decompose(pp, qq, ss); const sm = Math.max(ss.x, ss.y, ss.z); smax = Math.max(smax, sm); P.push(pp.x, pp.y, pp.z);
        a = [Math.min(a[0], pp.x), Math.min(a[1], pp.y), Math.min(a[2], pp.z)]; b = [Math.max(b[0], pp.x), Math.max(b[1], pp.y), Math.max(b[2], pp.z)]; }
      const c = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); let r = 0;
      for (let k = 0; k < P.length; k += 3) r = Math.max(r, Math.hypot(P[k] - c.x, P[k + 1] - c.y, P[k + 2] - c.z));
      const g = new THREE.BufferGeometry(); g.index = g0.index; g.attributes = g0.attributes; g.groups = g0.groups; g.userData.fit = 1;
      g.boundingSphere = new THREE.Sphere(c, r + (b0.radius + b0.center.length()) * smax); o.geometry = g; }); } // r128 : sinon la sphère est celle d'UN seul objet à l'origine → tout le groupe disparaît selon l'angle de vue
  return grp;
}

// ---------------- Voitures (modèles 3D) ----------------
const PROFILES = { // [longueur, largeur, hauteur caisse, hauteur toit, pare-brise avant, haut pare-brise, fin toit, bas lunette]
  coupe: [4.35, 1.75, 0.62, 1.28, 0.55, 0.05, -0.9, -1.45],
  muscle: [4.7, 1.9, 0.68, 1.32, 0.45, -0.05, -0.85, -1.45],
  gt: [4.55, 1.92, 0.6, 1.24, 0.45, -0.15, -1.0, -1.7],
  super: [4.5, 1.98, 0.55, 1.12, 0.75, 0.05, -0.75, -1.7],
  sedan: [4.7, 1.82, 0.68, 1.42, 0.65, 0.2, -0.85, -1.4],
  hatch: [4.0, 1.75, 0.66, 1.45, 0.75, 0.25, -1.55, -1.85],
  mid: [4.05, 1.75, 0.6, 1.18, 0.35, -0.2, -0.9, -1.45],
  roadster: [3.95, 1.72, 0.6, 1.0, 0.25, 0.0, -0.35, -0.6],
  rally: [4.05, 1.82, 0.72, 1.48, 0.75, 0.25, -1.55, -1.85],
  rallysedan: [4.55, 1.82, 0.72, 1.45, 0.65, 0.2, -0.9, -1.45]
};
const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.26, 16).rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.27, 8).rotateZ(Math.PI / 2);
const tireMat = stdMat({ color: '#141414', roughness: 0.95 }), rimMat = stdMat({ color: '#b5b8bd', metalness: 0.7, roughness: 0.35 });
const glassMat = stdMat({ color: '#0f141b', roughness: 0.15, metalness: 0.5 });
const darkMat = stdMat({ color: '#1a1b1e', roughness: 0.7 });
const headMat = new THREE.MeshBasicMaterial({ color: '#fff4d6' }), tailMat = new THREE.MeshBasicMaterial({ color: '#ff2a1f' });
function buildCarMesh(spec, color) {
  const [L, W, Hb, Hr, ws0, ws1, re1, re0] = PROFILES[spec.style];
  const cl = spec.cat === 'rally' ? 0.26 : 0.16, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = stdMat({ color, metalness: 0.35, roughness: 0.38 });
  const h2 = L / 2, shp = new THREE.Shape();
  const nose = spec.style === 'super' || spec.style === 'mid' ? 0.3 : 0.42;
  shp.moveTo(-h2, cl + 0.05); shp.lineTo(h2 - 0.15, cl + 0.05); shp.lineTo(h2, cl + 0.22); shp.lineTo(h2 - 0.05, cl + nose);
  shp.lineTo(ws0 + 0.15, Hb); shp.lineTo(re0, Hb + 0.02); shp.lineTo(-h2 + 0.05, Hb - 0.02); shp.lineTo(-h2, cl + 0.25); shp.lineTo(-h2, cl + 0.05);
  const bg = new THREE.ExtrudeGeometry(shp, { depth: W, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 1 });
  bg.translate(0, 0, -W / 2); bg.rotateY(-Math.PI / 2);
  const bm = new THREE.Mesh(bg, paint); bm.castShadow = true; body.add(bm);
  if (spec.style !== 'roadster') {
    const cs = new THREE.Shape(); cs.moveTo(ws0, Hb); cs.lineTo(ws1, Hr); cs.lineTo(re1, Hr); cs.lineTo(re0, Hb); cs.lineTo(ws0, Hb);
    const cg = new THREE.ExtrudeGeometry(cs, { depth: W * 0.84, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }); cg.translate(0, 0, -W * 0.42); cg.rotateY(-Math.PI / 2);
    const cm = new THREE.Mesh(cg, glassMat); cm.castShadow = true; body.add(cm);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.05, Math.abs(ws1 - re1) * 0.92), paint); roof.position.set(0, Hr + 0.03, (ws1 + re1) / 2); body.add(roof);
  } else { const scr = new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, 0.4, 0.05), glassMat); scr.position.set(0, Hb + 0.18, ws0 - 0.1); scr.rotation.x = -0.5; body.add(scr);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.35, 0.6), darkMat); seat.position.set(0, Hb, -0.2); body.add(seat); }
  for (const sd of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.06), headMat); hl.position.set(sd * (W / 2 - 0.3), cl + nose - 0.06, h2 - 0.02); body.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.06), tailMat); tl.position.set(sd * (W / 2 - 0.3), Hb - 0.12, -h2 - 0.03); body.add(tl);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.55, 0.14, 0.05), darkMat); grille.position.set(0, cl + 0.2, h2 + 0.01); body.add(grille);
  if (spec.wing) { const ww = new THREE.Mesh(new THREE.BoxGeometry(W * 0.95, 0.05, spec.wing > 1 ? 0.38 : 0.26), spec.wing > 1 ? darkMat : paint); ww.position.set(0, Hb + (spec.wing > 1 ? 0.34 : 0.2), -h2 + 0.2); body.add(ww);
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, spec.wing > 1 ? 0.34 : 0.2, 0.12), darkMat); p.position.set(sd * W * 0.32, Hb + (spec.wing > 1 ? 0.17 : 0.1), -h2 + 0.22); body.add(p); } }
  if (spec.cat === 'rally') { const sc = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.6), darkMat); sc.position.set(0, Hr + 0.1, ws1 - 0.5); body.add(sc);
    for (let k = -1.5; k <= 1.5; k++) { const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10).rotateX(Math.PI / 2), headMat); lp.position.set(k * 0.24, cl + nose + 0.05, h2 - 0.25); body.add(lp); } }
  if (spec.cat === 'drift' || spec.cat === 'street') { const st = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.012, Math.abs(ws1 - re1) * 0.9), stdMat({ color: color === '#f2f2f2' ? '#e8322b' : '#f2f2f2' })); st.position.set(0.25, Hr + 0.065, (ws1 + re1) / 2); if (spec.style !== 'roadster') body.add(st); }
  const a = spec.wb * (spec.drive === 'FWD' ? 0.42 : spec.style === 'mid' || spec.style === 'super' ? 0.56 : 0.5), b = spec.wb - a, off = (h2 - 0.75) - a;
  body.position.z = -off * 0; // corps centré sur le centre de gravité approximatif
  const wheels = [];
  for (const [wz, front] of [[a, 1], [-b, 0]]) for (const sd of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sd * (W / 2 - 0.12), 0.33, wz);
    const spin = new THREE.Group(); spin.add(new THREE.Mesh(wheelGeo, tireMat)); const rm = new THREE.Mesh(rimGeo, rimMat); spin.add(rm);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.36), rimMat); spoke.position.x = sd * 0.01; spin.add(spoke);
    spin.children[0].castShadow = true; piv.add(spin); root.add(piv); wheels.push({ piv, spin, front });
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, L * 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  blob.position.y = 0.03; root.add(blob);
  root.userData = { body, wheels, paint, blob };
  return root;
}

const { Car, carPair } = window.CarPhysics;
const imported = {}; // modèles .glb importés par le joueur, par id de voiture
function makeCarMesh(c) {
  if (window.Custo) try { window.Custo.pre(c); } catch (e) {} /*CUSTO*/
  const imp = imported[c.spec.id];
  const root = window.CarModels.build(c.spec, c.color, { a: c.a, b: c.b, tw: c.P.tw, R: c.P.R, lo: c.spec.cityOnly ? (GX.dens === 0 && GX.preset === 0) : (!c.isPlayer && GX.preset <= 1) || GX.preset === 0 || (c.remote && NETH.lo && GX.preset < 4), mat: GX.mat, noGlb: !!(imp && (c.isPlayer || state !== 'race')) });
  if (imp && (c.isPlayer || state !== 'race')) { root.userData.body.visible = false; for (const w of root.userData.wheels) w.piv.visible = false; const fi = window.CarModels.fitImported(imp.clone(true), c.P, c.spec); root.add(fi); if (fi.userData.hoodCam) root.userData.hoodCam = fi.userData.hoodCam; }
  if (c.remote && window.NetModels) try { window.NetModels.graft(c, root); } catch (e) { console.warn(e); } /*NETMODEL*/
  const cuOut = simplify(root); if (window.Custo) try { window.Custo.decorate(c, cuOut); } catch (e) { console.warn(e); } /*CUSTO*/
  return cuOut;
}

// ---------------- Pilote IA ----------------
function aiDrive(car, T, dt, skill) {
  const look = 4 + Math.floor((8 + car.speed * 0.55) / 2), i = T.idx(car.ti + look);
  // ---- évitement : on cherche une trajectoire libre parmi plusieurs couloirs (joueur compris) ----
  const half = T.w / 2 - 1.3, gap = 2.5, horizon = 10 + car.speed * 1.2;
  let follow = null, side = 0;
  const threats = [];
  for (const o of cars) { if (o === car || o.done && !o.isPlayer && o.speed < 1) continue;
    let ds = T.S[o.ti] - T.S[car.ti]; if (T.closed) { if (ds > T.len / 2) ds -= T.len; if (ds < -T.len / 2) ds += T.len; }
    const dl = o.lat - car.lat;
    if (Math.abs(ds) < 5.2 && Math.abs(dl) < 2.6) side += (dl > 0 ? -1 : 1) * (2.6 - Math.abs(dl)); // voiture à côté : on s'écarte
    if (ds > -1 && ds < horizon) { const close = car.lon - o.lon, tt = close > 0.3 ? ds / close : 99;
      const olat = o.lat + clamp(o.latv * Math.min(tt, 1.5) * 0.5, -2, 2) * (o.isPlayer ? 1 : 0.5); // trajectoire prévue
      threats.push({ ds, olat, close, tt, o }); } }
  let lane = car.lane || 0;
  if (threats.length) {
    let best = lane, bestC = 1e9;
    for (let c = -half; c <= half + 1e-3; c += 0.5) { let cost = Math.abs(c - car.lat) * 0.25 + Math.abs(c - (car.lane || 0)) * 0.15 + Math.abs(c) * 0.05;
      for (const t of threats) { const d = Math.abs(c - t.olat); if (d < gap && (t.close > -0.5 || t.ds < 6)) cost += (gap - d) * (40 / (1 + t.ds * 0.3)); }
      if (cost < bestC) { bestC = cost; best = c; } }
    lane = best;
    // aucun couloir libre : on suit la voiture de devant (pas de choc volontaire)
    for (const t of threats) if (Math.abs(lane - t.olat) < gap * 0.9 && t.ds > 0 && t.close > 0) { const need = t.close * t.close / Math.max(1, 2 * (t.ds - 4)); if (!follow || need > follow) follow = need; }
  } else lane *= Math.max(0, 1 - dt * 0.4); // retour progressif vers la trajectoire idéale
  lane = clamp(lane + clamp(side, -1, 1) * 1.2, -half, half);
  car.lane = (car.lane || 0) + clamp(lane - (car.lane || 0), -3 * dt, 3 * dt);
  lane = car.lane;
  if (follow) car.blocked = follow;
  const tx = T.X[i] - T.TZ[i] * lane, tz = T.Z[i] + T.TX[i] * lane;
  const dx = tx - car.x, dz = tz - car.z, c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  const fwd = dx * s + dz * c, rgt = -dx * c + dz * s;
  const ang = Math.atan2(rgt, Math.max(fwd, 0.5)), Ld = Math.max(6, Math.hypot(dx, dz));
  const dpp = Math.atan(2 * car.L * Math.sin(ang) / Ld), maxS = car.spec.lock / (1 + car.speed / (car.spec.cat === 'drift' ? 30 : 22));
  const rd = -car.speed * 2 * Math.sin(ang) / Ld; // lacet souhaité (gauche +)
  car.sI = clamp((car.sI || 0) - (rd - car.r) * 1.6 * dt, -0.8, 0.8);
  const want = clamp(dpp / maxS * 1.1 + car.sI, -1, 1);
  car.inp.steer += clamp(want - car.inp.steer, -4 * dt, 4 * dt); car.inp.steerAbs = -car.inp.steer * maxS;
  let vt = 1e9; for (let k = 2; k < 16 + car.speed * 0.6; k += 2) vt = Math.min(vt, T.vp[T.idx(car.ti + k)]);
  const sf = Math.sqrt(car.spec.grip * (SURF[T.map.surface].dirt ? car.spec.dirt * 0.9 : 1)) * skill * car.aiSkill;
  vt *= sf;
  const edgeErr = Math.abs(car.lat) - (T.w / 2 - 1.2); if (edgeErr > 0) vt *= clamp(1 - edgeErr * 0.12, 0.6, 1); // trop au bord : on lève le pied
  const v = car.lon;
  car.inp.thr = v < vt - 1 ? 1 : v < vt ? 0.4 : 0;
  car.inp.brk = v > vt + 1 ? clamp((v - vt) / 4, 0.35, 1) : 0;
  if (car.speed > 5 && Math.abs(Math.atan2(car.latv, Math.abs(car.lon) + 0.1)) > 0.22) car.inp.thr *= 0.3;
  if (car.blocked) { car.inp.thr = 0; if (car.blocked > 2) car.inp.brk = Math.max(car.inp.brk, clamp(car.blocked / 9, 0.2, 1)); car.blocked = 0; }
  car.inp.hb = 0;
  // bloqué : marche arrière puis repositionnement
  if (car.speed < 1.5 && raceT > 2) car.stuck = (car.stuck || 0) + dt; else car.stuck = 0;
  if (car.stuck > 2.5) respawn(car);
  // perdue : à contresens ou loin hors de la route depuis un moment → on la remet sur la piste
  const hd = Math.sin(car.yaw) * T.TX[car.ti] + Math.cos(car.yaw) * T.TZ[car.ti];
  if ((hd < -0.2 && car.speed > 3) || Math.abs(car.lat) > T.w / 2 + 7) car.lost = (car.lost || 0) + dt; else car.lost = 0;
  if (car.lost > 3) { car.lost = 0; respawn(car); }
}

// ---------------- Entrées ----------------
const keys = {}, touch = {};
let steerK = 0;
addEventListener('keydown', e => {
  if (e.repeat) return; keys[e.code] = true;
  if (state === 'race' || state === 'done') {
    if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
    if (e.code === 'KeyC') nextCam();
    if (e.code === 'KeyM') toggleMusic();
    if (e.code === 'PageUp' || e.code === 'NumpadAdd') { fovStep(2); e.preventDefault(); }
    if (e.code === 'PageDown' || e.code === 'NumpadSubtract') { fovStep(-2); e.preventDefault(); }
    if (e.code === 'KeyR' && state === 'race' && player) respawn(player);
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && player && !player.auto && player.gear < player.nG) { player.gear++; player.shiftT = 0.12; }
    if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && player && !player.auto && player.gear > 1) { player.gear--; player.shiftT = 0.1; }
  }
  if (e.code === 'KeyF') { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (er) {} }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && state === 'race') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space' && (state === 'race' || state === 'done')) e.preventDefault(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; }); // touches relâchées si la fenêtre perd le focus
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
let padPrev = {};
function readInput(dt) {
  const k = keys, left = k.ArrowLeft || k.KeyA || touch.left, right = k.ArrowRight || k.KeyD || touch.right;
  let thr = (k.ArrowUp || k.KeyW || touch.up) ? 1 : 0, brk = (k.ArrowDown || k.KeyS || touch.down) ? 1 : 0, hb = (k.Space || touch.hb) ? 1 : 0;
  const tgt = (right ? 1 : 0) - (left ? 1 : 0);
  // direction clavier progressive : plus on va vite, plus la touche « monte » lentement et en douceur (courbe), retour au centre/contre-braquage restent vifs
  const kv = player ? Math.max(0, player.speed || 0) : 0, slow = 1 + kv / 22;
  // DIR-DIRECTE : montée rapide (≈0,15 s à l'arrêt, ≈0,3 s à 150 km/h), retour et contre-braquage immédiats, courbe presque linéaire
  const rate = tgt === 0 ? 10 : Math.sign(tgt) !== Math.sign(steerK) ? 12 : 7 / (1 + kv / 45);
  steerK += clamp(tgt - steerK, -rate * dt, rate * dt);
  let steer = Math.sign(steerK) * Math.pow(Math.abs(steerK), 1 + Math.min(1, kv / 40) * 0.2);
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) { if (!p) continue;
    const ax = p.axes[0] || 0; if (Math.abs(ax) > 0.12) { steer = Math.sign(ax) * ((Math.abs(ax) - 0.12) / 0.88) ** 1.4; padActive = true; } else if (left || right) padActive = false;
    const bt = i => p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0;
    thr = Math.max(thr, bt(7)); brk = Math.max(brk, bt(6)); hb = Math.max(hb, bt(0) > 0.5 ? 1 : 0);
    const up = bt(1) > 0.5, dn = bt(2) > 0.5, pause = bt(9) > 0.5;
    if (player && !player.auto) { if (up && !padPrev.up && player.gear < player.nG) { player.gear++; player.shiftT = 0.12; } if (dn && !padPrev.dn && player.gear > 1) { player.gear--; player.shiftT = 0.1; } }
    if (bt(3) > 0.5 && !padPrev.cam) nextCam();
    if (pause && !padPrev.pause) togglePause();
    padPrev = { up, dn, cam: bt(3) > 0.5, pause }; break; }
  return { steer, thr, brk, hb };
}
for (const b of document.querySelectorAll('#touch button')) {
  const kk = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (kk === 'pause') togglePause(); else touch[kk] = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { touch[kk] = false; });
}

// ---------------- Son ----------------
const AU = { ctx: null };
function musicGo() { if (!window.RaceMusic) return; if (S.music) RaceMusic.start(AU.ctx || undefined); else RaceMusic.stop(); }
function toggleMusic() { S.music = S.music ? 0 : 1; store.set('opts', S); if (state === 'race' || state === 'done') musicGo(); flash(S.music ? 'Musique activée (M pour couper)' : 'Musique coupée (M pour remettre)', 1600); }
function initAudio() {
  if (AU.ctx || !S.sound) return;
  try {
    const ctx = AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = AU.master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), dd = nb.getChannelData(0); for (let i = 0; i < dd.length; i++) dd[i] = Math.random() * 2 - 1;
    AU.noise = nb; const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.4; AU.skidF = bp;
    const sg = AU.skid = ctx.createGain(); sg.gain.value = 0; ns.connect(bp); bp.connect(sg); sg.connect(master); ns.start();
    // crissement de pneus (asphalte) : boucle tonale synthétisée façon « stick-slip » (fondamentale ~800 Hz qui vibre, harmoniques, battement rapide, souffle)
    { const sr = ctx.sampleRate, n = sr * 2, sb = ctx.createBuffer(1, n, sr), d = sb.getChannelData(0); let ph = 0, ph2 = 0, b1 = 0;
      const jit = t => 0.035 * Math.sin(TAU * 3 * t) + 0.022 * Math.sin(TAU * 7 * t + 1.3) + 0.015 * Math.sin(TAU * 13 * t + 0.4) + 0.01 * Math.sin(TAU * 29 * t + 2.1);
      let tot = 0; for (let i = 0; i < n; i++) tot += 820 * (1 + jit(i / sr)) / sr; const k = Math.round(tot) / tot; // boucle sans clic : nombre entier de cycles
      for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * 820 * k * (1 + jit(t)) / sr; ph2 += TAU * 1290 * k * (1 + jit(t + 0.37) * 1.4) / sr;
        b1 += ((Math.random() * 2 - 1) - b1) * 0.35; const am = 0.7 + 0.3 * Math.sin(TAU * 34 * t) * (0.6 + 0.4 * Math.sin(TAU * 4 * t));
        d[i] = (Math.sin(ph) + 0.4 * Math.sin(2 * ph + 0.5) + 0.18 * Math.sin(3 * ph) + 0.35 * Math.sin(ph2)) * am * 0.38 + b1 * 0.18; }
      const sq = ctx.createBufferSource(); sq.buffer = sb; sq.loop = true; AU.sqSrc = sq;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350; const sqg = AU.sq = ctx.createGain(); sqg.gain.value = 0;
      const lpq = AU.sqLP = ctx.createBiquadFilter(); lpq.type = 'lowpass'; lpq.frequency.value = 9000; sq.connect(hp); hp.connect(lpq); lpq.connect(sqg); // RALLYE-SON
      const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null; AU.sqPan = pn; if (pn) { sqg.connect(pn); pn.connect(master); } else sqg.connect(master); sq.start();
      const sq2 = AU.sq2Src = ctx.createBufferSource(); sq2.buffer = sb; sq2.loop = true; const hp2 = ctx.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = 450; const g2 = AU.sq2 = ctx.createGain(); g2.gain.value = 0; sq2.connect(hp2); hp2.connect(g2); g2.connect(master); sq2.start(0, 0.7); }
    { const kb = ctx.createBufferSource(); kb.buffer = nb; kb.loop = true; const kl = ctx.createBiquadFilter(); kl.type = 'lowpass'; kl.frequency.value = 160; kl.Q.value = 3; const kg = AU.kerb = ctx.createGain(); kg.gain.value = 0; kb.connect(kl); kl.connect(kg); kg.connect(master); kb.start(0, 0.3);
      const wb = ctx.createBufferSource(); wb.buffer = nb; wb.loop = true; const wl = ctx.createBiquadFilter(); wl.type = 'bandpass'; wl.frequency.value = 900; wl.Q.value = 0.6; const wg2 = AU.wat = ctx.createGain(); wg2.gain.value = 0; wb.connect(wl); wl.connect(wg2); wg2.connect(master); wb.start(0, 0.55); }
    const ws = ctx.createBufferSource(); ws.buffer = nb; ws.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
    const wg = AU.wind = ctx.createGain(); wg.gain.value = 0; ws.connect(lp); lp.connect(wg); wg.connect(master); ws.start();
  } catch (e) { AU.ctx = null; }
}
function audioUpdate(car, surfDirt, active) {
  if (!AU.ctx) return; const t = AU.ctx.currentTime;
  const dt = Math.min(0.1, t - (AU.lastT || t)); AU.lastT = t;
  if (!active || !S.sound) { if (AU.engSnd) AU.engSnd.update(0, 0, dt, false, 1); AU.skid.gain.setTargetAtTime(0, t, 0.1); if (AU.sq) AU.sq.gain.setTargetAtTime(0, t, 0.08); for (const k of ['sq2', 'kerb', 'wat']) if (AU[k]) AU[k].gain.setTargetAtTime(0, t, 0.08); AU.wind.gain.setTargetAtTime(0, t, 0.1); return; }
  if (AU.engSnd) { const thrE = car.shiftT > 0 ? 0 : (car.gear === -1 ? car.inp.brk : car.inp.thr) * (car.tc && car.tcF != null ? car.tcF : 1); AU.engSnd.update(car.rpm, thrE, dt, true, 1); }
  // RALLYE-SON : bruit des pneus calculé roue par roue
  const tn = tyreNoise(car), view = camMode === 3 ? 0.55 : camMode === 2 ? 0.8 : camMode === 1 ? 0.75 : 1;
  const att = tn.ton > (AU.sqL || 0) ? 0.025 : 0.11; AU.sqL = tn.ton;
  if (AU.sq) { AU.sq.gain.setTargetAtTime(Math.min(0.32, Math.pow(tn.ton, 1.15) * 0.22 * view * (0.92 + Math.random() * 0.16)), t, att);
    AU.sqSrc.playbackRate.setTargetAtTime(tn.rate, t, 0.05);
    if (AU.sqLP) AU.sqLP.frequency.setTargetAtTime(camMode === 3 ? 2300 : camMode === 2 ? 4200 : 9000, t, 0.2);
    if (AU.sqPan) AU.sqPan.pan.setTargetAtTime(tn.pan * (camMode === 3 ? 0.3 : 0.6), t, 0.08); }
  // frottement / gravier : souffle filtré (terre : crépitement du gravier ; asphalte : râpe des roues bloquées)
  AU.skidF.frequency.setTargetAtTime(surfDirt ? 380 + 520 * Math.min(1, tn.grit) : 1100 + 900 * Math.min(1, tn.lock), t, 0.08);
  AU.skidF.Q.setTargetAtTime(surfDirt ? 0.8 : 1.6, t, 0.2);
  AU.skid.gain.setTargetAtTime((surfDirt ? Math.min(1.2, tn.grit) * 0.1 + clamp(car.speed / 35, 0, 1) * 0.018 : Math.min(1, tn.lock) * 0.07 + Math.min(1, tn.ton) * 0.012) * view, t, 0.05);
  // adversaire proche : son crissement atténué selon la distance
  if (AU.sq2 && !AU.cityCar) { let best = 0, br = 1; for (const c of cars) { if (c === car || c.remote || !c.wheels) continue; const d = Math.hypot(c.p.x - camera.position.x, c.p.y - camera.position.y, c.p.z - camera.position.z); if (d > 70) continue; const o = tyreNoise(c), a = o.ton / (1 + (d / 14) ** 2); if (a > best) { best = a; br = o.rate; } }
    AU.sq2.gain.setTargetAtTime(Math.min(0.3, best * 0.22), t, 0.06); AU.sq2Src.playbackRate.setTargetAtTime(br * 0.97, t, 0.08); }
  if (AU.kerb) AU.kerb.gain.setTargetAtTime(tn.kerb * clamp(car.speed / 25, 0, 1) * 0.35 * view, t, 0.03);
  if (AU.wat) AU.wat.gain.setTargetAtTime(tn.wet * clamp(car.speed / 18, 0, 1.3) * 0.35, t, 0.04);
  AU.wind.gain.setTargetAtTime(clamp(car.speed / 80, 0, 1) * 0.12 + (surfDirt ? clamp(car.speed / 30, 0, 1) * 0.06 : 0), t, 0.1);
}
function bang(v) { if (!AU.ctx || !S.sound) return; const c = AU.ctx, s = c.createBufferSource(); s.buffer = AU.noise; const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
  g.gain.value = clamp(v / 20, 0.05, 0.6); g.gain.setTargetAtTime(0, c.currentTime + 0.05, 0.08); s.connect(lp); lp.connect(g); g.connect(AU.master); s.start(); s.stop(c.currentTime + 0.5); }

// ---------------- Effets : fumée et traces ----------------
const fx = {};
function buildFx(scene, dirt) {
  const N = [80, 250, 500][GX.fx]; fx.N = N; fx.i = 0; fx.k = [0.25, 0.6, 1][GX.fx];
  const g = new THREE.BufferGeometry(); fx.pos = new Float32Array(N * 3); fx.size = new Float32Array(N); fx.alpha = new Float32Array(N);
  fx.vel = new Float32Array(N * 3); fx.life = new Float32Array(N); fx.max = new Float32Array(N);
  g.setAttribute('position', new THREE.BufferAttribute(fx.pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(fx.size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(fx.alpha, 1));
  fx.smokeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { color: { value: new THREE.Color(dirt ? '#b08a62' : '#e6e6e6') }, scale: { value: 400 } },
    vertexShader: 'attribute float size;attribute float alpha;varying float vA;uniform float scale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*scale/max(-mv.z,.5);gl_Position=projectionMatrix*mv;vA=alpha;}',
    fragmentShader: 'uniform vec3 color;varying float vA;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;if(d>1.)discard;float a=vA*(1.-d)*(1.-d);gl_FragColor=vec4(color,a);}' });
  fx.points = new THREE.Points(g, fx.smokeMat); fx.points.frustumCulled = false; scene.add(fx.points);
  // traces de pneus
  const Q = 2400; fx.Q = Q; fx.q = 0;
  const sg = new THREE.BufferGeometry(); fx.sk = new Float32Array(Q * 12); const ind = new Uint32Array(Q * 6);
  for (let i = 0; i < Q; i++) { const a = i * 4; ind.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6); }
  sg.setAttribute('position', new THREE.BufferAttribute(fx.sk, 3)); sg.setIndex(new THREE.BufferAttribute(ind, 1));
  fx.skMesh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: dirt ? '#3a2a18' : '#0b0b0b', transparent: true, opacity: dirt ? 0.4 : 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  fx.skMesh.frustumCulled = false; scene.add(fx.skMesh); fx.skDirty = false;
  resize();
}
function emitSmoke(x, y, z, vx, vz, sz, life, a) {
  const i = fx.i; fx.i = (fx.i + 1) % fx.N;
  fx.pos[i * 3] = x; fx.pos[i * 3 + 1] = y; fx.pos[i * 3 + 2] = z; fx.vel[i * 3] = vx + (Math.random() - 0.5) * 1.5; fx.vel[i * 3 + 1] = 0.6 + Math.random() * 0.8; fx.vel[i * 3 + 2] = vz + (Math.random() - 0.5) * 1.5;
  fx.size[i] = sz; fx.life[i] = life; fx.max[i] = life; fx.alpha[i] = a; fx.a0 = fx.a0 || new Float32Array(fx.N); fx.a0[i] = a;
}
function updateFx(dt) {
  for (let i = 0; i < fx.N; i++) { if (fx.life[i] <= 0) { fx.alpha[i] = 0; continue; } fx.life[i] -= dt; const k = fx.life[i] / fx.max[i];
    fx.pos[i * 3] += fx.vel[i * 3] * dt; fx.pos[i * 3 + 1] += fx.vel[i * 3 + 1] * dt; fx.pos[i * 3 + 2] += fx.vel[i * 3 + 2] * dt; fx.vel[i * 3] *= 1 - dt * 1.5; fx.vel[i * 3 + 2] *= 1 - dt * 1.5;
    fx.size[i] += dt * 3.2; fx.alpha[i] = Math.max(0, k) * fx.a0[i]; }
  const g = fx.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
  if (fx.skDirty) { fx.skMesh.geometry.attributes.position.needsUpdate = true; fx.skDirty = false; }
}
// RALLYE-PLUS : gerbes d'eau dans les gués (petit système de particules à part, couleur eau)
function splashFx(x, y, z, vx, vz, k) { const W = fx.wat; if (!W) return; for (let n = 0; n < k; n++) { const i = W.i; W.i = (W.i + 1) % W.N;
  W.pos[i * 3] = x + (Math.random() - 0.5) * 0.4; W.pos[i * 3 + 1] = y; W.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
  W.vel[i * 3] = vx * 0.5 + (Math.random() - 0.5) * 4; W.vel[i * 3 + 1] = 2 + Math.random() * 3.5; W.vel[i * 3 + 2] = vz * 0.5 + (Math.random() - 0.5) * 4; W.life[i] = W.max[i] = 0.6 + Math.random() * 0.5; W.size[i] = 0.45 + Math.random() * 0.5; } }
function updateSplash(dt) { const W = fx.wat; if (!W) return; for (let i = 0; i < W.N; i++) { if (W.life[i] <= 0) { W.alpha[i] = 0; continue; } W.life[i] -= dt;
  W.vel[i * 3 + 1] -= 9.8 * dt; W.pos[i * 3] += W.vel[i * 3] * dt; W.pos[i * 3 + 1] += W.vel[i * 3 + 1] * dt; W.pos[i * 3 + 2] += W.vel[i * 3 + 2] * dt; W.size[i] += dt * 1.2; W.alpha[i] = Math.max(0, W.life[i] / W.max[i]) * 0.7; }
  const g = W.pts.geometry; g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true; }
function buildSplash(scene) { if (!track || !track.wet) { fx.wat = null; return; } const N = [120, 300, 600][GX.fx], W = fx.wat = { N, i: 0, pos: new Float32Array(N * 3), vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), size: new Float32Array(N), alpha: new Float32Array(N) };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(W.pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(W.size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(W.alpha, 1));
  const m = fx.smokeMat.clone(); m.uniforms.color = { value: new THREE.Color('#dfe9ee') }; m.uniforms.scale = fx.smokeMat.uniforms.scale; W.pts = new THREE.Points(g, m); W.pts.frustumCulled = false; scene.add(W.pts); }
// RALLYE-SON : intensité du bruit des pneus pour une voiture. Pour chaque roue au sol : glissement normalisé (1 = pic d'adhérence),
// charge (une roue chargée crie plus fort et plus grave), vitesse de glisse (m/s), type de glisse (virage / bloquée / patinage), surface.
function tyreNoise(car) { const o = car._tn || (car._tn = { ton: 0, lock: 0, grit: 0, kerb: 0, wet: 0, pan: 0, rate: 1 });
  o.ton = o.lock = o.grit = o.kerb = o.wet = 0; o.pan = 0; o.rate = 1; if (car.air || !car.wheels) return o;
  let L = 0, Rr = 0, ldm = 0, eS = 0, lk = 0, sp = 0, nW = 0;
  for (const wh of car.wheels) { if (!wh.contact) continue; const g = wh.g || {}, sf = g.surf || {}; nW++;
    const ld = clamp(wh.Fz / (wh.Fzs || 3000), 0, 2.6), vs = wh.slipV || 0, e = clamp((wh.s - 0.68) / 0.55, 0, 1.8), vf = clamp(Math.sqrt(vs / 3.5), 0, 1.5);
    const a = e * Math.pow(ld, 0.7) * vf;
    if (g.water) { o.wet += clamp(car.speed / 10, 0, 1) * 0.25; continue; }
    if (sf === SURF_KERB) o.kerb = 1;
    if (wh.dirt) { o.grit += a * 0.5 + (e > 0 ? 0.05 : 0); continue; }
    const lock = wh.kappa < -0.35 && Math.abs(wh.omega * car.P.R) < Math.abs(wh.vlong) * 0.5, spin = wh.kappa > 0.3;
    const w = sf === SURF_KERB ? 0.4 : (sf.name === 'béton' || !AU.cityCar && map && map.surface === 'concrete') ? 0.85 : 1;
    o.ton += a * w * (lock ? 0.75 : spin ? 0.9 : 1); if (lock) lk += a; if (spin) sp += a;
    if (wh.left) L += a; else Rr += a; ldm = Math.max(ldm, ld); eS = Math.max(eS, e); }
  o.lock = lk; o.pan = (L + Rr) > 0.05 ? (Rr - L) / (L + Rr) : 0; o.ton = clamp(o.ton / 1.6, 0, 1.6);
  // hauteur : monte avec la glisse et la vitesse, descend quand la roue est bloquée ou très chargée
  o.rate = clamp(0.8 + Math.min(eS, 1.2) * 0.18 + clamp(car.speed / 60, 0, 1) * 0.08 - (lk > sp && lk > 0.1 ? 0.16 : 0) - (sp > 0.1 ? 0.05 : 0) - Math.max(0, ldm - 1) * 0.07, 0.62, 1.25);
  return o; }
function addSkid(w, x, y, z, rx, rz) {
  if (w.lx === undefined || (x - w.lx) ** 2 + (z - w.lz) ** 2 > 9) { w.lx = x; w.ly = y; w.lz = z; return; }
  if ((x - w.lx) ** 2 + (z - w.lz) ** 2 < 0.25) return;
  const o = fx.q * 12, hw = 0.13, a = fx.sk;
  a[o] = w.lx - rx * hw; a[o + 1] = w.ly; a[o + 2] = w.lz - rz * hw; a[o + 3] = w.lx + rx * hw; a[o + 4] = w.ly; a[o + 5] = w.lz + rz * hw;
  a[o + 6] = x - rx * hw; a[o + 7] = y; a[o + 8] = z - rz * hw; a[o + 9] = x + rx * hw; a[o + 10] = y; a[o + 11] = z + rz * hw;
  fx.q = (fx.q + 1) % fx.Q; fx.skDirty = true; w.lx = x; w.ly = y; w.lz = z;
}

// ---------------- Scènes ----------------
let scene = null, showroom = null, world = null, sun = null, headL = null, track = null, cars = [], player = null, mode = null, map = null, raceT = 0, cdT = 0;
let state = 'menu', camMode = 0, camShake = 0, selMode = null, selMap = null, selCar = CARS[0], selColor = CARS[0].color, curCat = 'drift';
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(); let skyMesh = null;
function skyDome(top, bot, fogC) {
  const g = new THREE.SphereGeometry(1200, 40, 32), col = [], ct = new THREE.Color(top), cb = new THREE.Color(bot), cf = new THREE.Color(fogC || bot), c = new THREE.Color();
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 1200, t = clamp(y, 0, 1) ** 0.6; c.copy(cb).lerp(ct, t); if (y < 0.08) c.lerp(cf, clamp((0.08 - y) / 0.1, 0, 1)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -1; return m;
}
let lobby = null, curView = 'sMain', hoverAccent = null;
function buildShowroom() {
  lobby = window.Lobby3D.create(renderer, { qual: lobbyQ, track: m => { try { return new Track(m); } catch (e) { return null; } },
    car: (spec, col) => { const c = new Car(spec, col, false); return window.CarModels.build(c.spec, c.color, { a: c.a, b: c.b, tw: c.P.tw, R: c.P.R }); } });
  try { lobby.decorCars([CARS.find(c => c.cat === 'rally') || CARS[1]]); /*SANS-GTR*/ } catch (e) { console.warn(e); }
  return lobby.scene;
}
function showroomCar() {
  const tmp = new Car(selCar, selColor, false); lobby.setCar(makeCarMesh(tmp)); lobbyInfo();
  /*GARAGES*/ if (window.Garages) try { Garages.sync({ list: CARS.filter(c => c.cat === curCat && c.cls === selCar.cls), sel: selCar, color: selColor, q: lobbyQ(), mk: (s, col) => makeCarMesh(new Car(s, col, false)), pick: id => { const s = CARS.find(c => c.id === id); if (s && s !== selCar) { selCar = s; selColor = s.color; renderCars(); } } }); } catch (e) { console.warn(e); }
}
addEventListener('carlook', () => { if (lobby && state === 'menu' && !window.GARAGES_ON) try { showroomCar(); } catch (e) {} }); /*CUSTO*/
const MODE_ICON = { /*LIBRE-ICON*/ libre: '<path d="M4 18c2-6 5-9 8-9s5 3 8 0" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 5l5 4-5 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6" cy="18" r="1.6" fill="currentColor"/>',
  course: '<path d="M5 3v18M5 4h13l-3 4 3 4H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  drift: '<path d="M3 17c4 0 5-10 9-10s5 10 9 10" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7" cy="20" r="1.4" fill="currentColor"/><circle cx="12" cy="20" r="1.4" fill="currentColor"/><circle cx="17" cy="20" r="1.4" fill="currentColor"/>',
  touge: '<path d="M2 20l6-10 4 5 3-4 7 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 10l1-3" stroke="currentColor" stroke-width="2"/>',
  rallye: '<path d="M3 19c3-1 4-6 8-6s5 4 10 3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="8" r="1.5" fill="currentColor"/><circle cx="11" cy="5" r="1" fill="currentColor"/><circle cx="16" cy="9" r="1.2" fill="currentColor"/>',
  chrono: '<circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 13V9M10 2h4M12 2v3" stroke="currentColor" stroke-width="2"/>',
  net: '<circle cx="8" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 20c0-3 2-5 5-5s5 2 5 5M11 20c0-3 2-5 5-5s5 2 5 5" fill="none" stroke="currentColor" stroke-width="2"/>'
};
const THEME_FR = { day: 'Jour', night: 'Nuit', overcast: 'Couvert', dusk: 'Crépuscule', forest: 'Forêt', desert: 'Désert', coast: 'Bord de mer', nordic: 'Nordique', alpine: 'Alpage' };
const SURF_FR = { asphalt: 'Asphalte', concrete: 'Béton', dirt: 'Terre', sand: 'Sable' };
const trackCache = {};
function trackOf(m) { if (!trackCache[m.id]) trackCache[m.id] = new Track(m); return trackCache[m.id]; }
function viewAccent() { if (hoverAccent) return hoverAccent; if (curView === 'sNet') return 'net'; return curView === 'sMain' ? 'none' : selMode ? selMode.id : 'none'; }
function lobbyInfo() {
  if (!lobby) return; const ac = lobby.accentOf(viewAccent());
  if (curView === 'sCar' || (curView === 'sNet' && selCar)) { const pf = carPerf(selCar);
    lobby.setInfo({ accent: ac, step: 'GARAGE', title: selCar.name, sub: (CATS.find(c => c.id === selCar.cat) || {}).name + ' · ' + clsOf(selCar).name + ' · ' + { RWD: 'Propulsion', FWD: 'Traction', AWD: '4 roues motrices' }[selCar.drive],
      lines: [selCar.hp + ' ch · ' + selCar.kg + ' kg', '0-100 : ' + pf.t100.toFixed(1) + ' s', 'V. max : ' + Math.round(pf.vmax) + ' km/h'],
      stats: [['Puissance', selCar.hp / 650], ['Légèreté', 1 - (selCar.kg - 900) / 900], ['Adhérence', (selCar.grip - 0.9) / 0.27]] }); }
  else if (curView === 'sMap' && selMode) { const m = hoverMap || selMap || MAPS.find(x => x.modes.includes(selMode.id));
    lobby.setInfo({ accent: ac, step: 'CARTE', title: m.name, sub: selMode.name + ' · ' + (m.closed ? 'Circuit' : 'Route ouverte'), lines: [THEME_FR[m.theme] + ' · ' + SURF_FR[m.surface], 'Longueur : ' + (trackOf(m).len / 1000).toFixed(2).replace('.', ',') + ' km', m.closed ? (m.laps || 3) + ' tours en course' : 'Départ → arrivée'] }); }
  else { const md = hoverMode || selMode; lobby.setInfo({ accent: ac, step: 'ACCUEIL', title: md ? md.name : 'Bienvenue', sub: md ? (md.id === 'net' ? 'Salon privé' : 'Discipline') : 'Choisis ta discipline', lines: md ? [md.desc.slice(0, 46) + (md.desc.length > 46 ? '…' : '')] : [CARS.length + ' voitures · ' + MAPS.length + ' cartes', MODES.length + ' disciplines + multijoueur'] }); }
}
let hoverMode = null, hoverMap = null;
function disposeScene(sc) { if (!sc) return; sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (m.map && !Object.values(TEX).includes(m.map)) m.map.dispose(); m.dispose(); } } }); }

function startRace() {
  if (window.RPH) try { RPH.reset(); } catch (e) {} /*REPLAY*/
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // Espace ne doit pas « cliquer » un bouton resté sélectionné
  initAudio(); if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume();
  mode = selMode; map = selMap; raceId++; paused = false;
  for (const o of document.querySelectorAll('.over')) o.classList.remove('on');
  disposeScene(scene);
  track = new Track(map);
  const th = window.Meteo ? Meteo.theme(map, THEMES[map.theme]) : THEMES[map.theme]; window.__th = th; /*DECOR-METEO*/
  matCache.clear(); raceFog = th.fogFar; const fogF = th.fogFar * GX.dist;
  scene = new THREE.Scene(); scene.fog = new THREE.Fog(th.fog, fogF * 0.3, fogF * 1.1); scene.background = new THREE.Color(th.fog);
  skyMesh = (window.Meteo && GX.dens > 0 && Meteo.sky(th)) || skyDome(th.sky[0], th.sky[1], th.fog); scene.add(skyMesh); /*DECOR-METEO*/
  scene.environment = GX.refl ? window.CarModels.makeEnv(renderer, th.sky[0], th.sky[1], th.sunColor, false) : null;
  scene.add(new THREE.HemisphereLight(th.sky[0], th.ground, th.hemi));
  sun = new THREE.DirectionalLight(th.sunColor, th.sun); sun.position.set(...(th.sunOff || [th.lowSun ? 120 : 60, th.lowSun ? 45 : 140, 80])); /*DECOR-METEO*/
  if (GX.shadow > 0) { sun.castShadow = true; const ms = [0, 1024, 1024, 2048, 4096][GX.shadow], ext = GX.shadow > 3 ? 70 : 45; sun.shadow.mapSize.set(ms, ms); const sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 400; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; }
  renderer.shadowMap.enabled = GX.shadow > 0;
  scene.add(sun); scene.add(sun.target);
  world = simplify(buildWorld(map, track)); scene.add(world);
  window.__simplifyMat = m => GX.mat >= 2 ? m : simplifyMat(m, GX.mat); /*DECOR-METEO*/
  if (window.Decor && GX.dens > 0) try { Decor.dress(world, map, track, GX); } catch (e) { console.warn('Decor', e); }
  if (window.Meteo) try { Meteo.start(scene, th, world, GX); } catch (e) { console.warn('Meteo', e); }
  camera.far = fogF + 300; camera.updateProjectionMatrix(); lagS.t = 0; lagS.low = 0;
  buildFx(scene, SURF[map.surface].dirt); buildSplash(scene);
  // voitures
  cars = []; let nAI = NETH.active ? 0 : mode.id === 'libre' ? (window.CourseLibre ? CourseLibre.nAI() : 5) /*LIBRE-NAI*/ : mode.id === 'course' ? 5 : mode.id === 'touge' ? 1 : 0;
  if (window.ECOH && !NETH.active) nAI = ECOH.nAI(mode, nAI); // course classée contre l'IA
  const pool = CARS.filter(c => c.id !== selCar.id && !c.rocket && c.cat === (selCar.cat === 'fusee' ? (MODE_CATS[mode.id] || ['street'])[0] : selCar.cat) && (selCar.cat === 'fusee' ? c.cls === (CLASSES[c.cat] || [{}])[0].id : c.cls === selCar.cls)); /*FUSEE-IA*/
  if (mode.id === 'libre' && window.CourseLibre) { const lp = CourseLibre.pool(CARS, selCar); if (lp.length) pool.splice(0, pool.length, ...lp); } /*LIBRE-POOL*/
  const R = rng(Date.now() & 0xffff);
  let list = [];
  for (let k = 0; k < nAI; k++) { const spec = pool[Math.floor(Math.random() * pool.length)] || (selCar.rocket ? CARS[0] : selCar); const col = COLORS[Math.floor(Math.random() * COLORS.length)]; const c = new Car(spec, col, false); c.aiSkill = 0.95 + R() * 0.06 + (spec.hp < selCar.hp - 80 ? 0.02 : 0); list.push(c); }
  player = new Car(window.Tuning ? Tuning.spec(selCar, mode) : selCar, selColor, true); /*TUNE-GAME*/ player.aiSkill = 1; player.auto = S.gear === 'auto'; list.push(player);
  if (NETH.active && NETH.arrange) list = NETH.arrange(list, player, Car) || list;
  if (AU.ctx && window.EngineSound) { try { if (AU.engSnd) AU.engSnd.dispose(); AU.engSnd = new window.EngineSound.EngineSound(AU.ctx, AU.master, player.spec); } catch (err) { AU.engSnd = null; } }
  list.forEach((c, k) => { c.auto = c.isPlayer ? S.gear === 'auto' : true; c.tc = !c.isPlayer || S.tc; c.abs = !c.isPlayer || S.abs; c.mesh = makeCarMesh(c); scene.add(c.mesh);
    c.amb = (AMBIENT[map.theme] ?? 20) + (th.dT || 0); /*DECOR-METEO*/ c.wheels.forEach(w => w.T = c.amb + (c.isPlayer ? 40 : 45)); c.wheelsFx = [{}, {}, {}, {}]; c.lap = 0; c.half = true; c.done = false; c.finishT = 0; c.lapStart = 0; c.lane = 0; cars.push(c); });
  // grille de départ
  const T = track;
  cars.forEach((c, k) => {
    let i, lat;
    if (T.closed) { const row = Math.floor(k / 2); i = T.idx(T.startI - 6 - row * 5); lat = (k % 2 ? 1 : -1) * T.w / 4; }
    else { i = T.startI - (Math.floor(k / 2)) * 5; lat = cars.length > 1 ? (k % 2 ? 1 : -1) * T.w / 4 : 0; }
    const x = T.X[i] - T.TZ[i] * lat, z = T.Z[i] + T.TX[i] * lat;
    c.ti = i; c.place(x, T.Y[i], z, Math.atan2(T.TX[i], T.TZ[i])); c.ti = i; T.locate(c); c.lane = c.isPlayer ? 0 : lat * 0.5;
  });
  if (window.ECOH) try { ECOH.race(cars, player, mode, map); } catch (e) { console.warn(e); } // boost de grip, auras, IA classée
  // éclairage de nuit : phares du joueur
  headL = null;
  if (th.night) { headL = new THREE.SpotLight('#fff1d6', 2.2, 90, 0.5, 0.5, 1.2); scene.add(headL); scene.add(headL.target); }
  // mini-carte
  drawMiniBase();
  musicGo();
  raceT = 0; cdT = 3.5; state = 'race'; if (window.CarLoad) CarLoad.race(cars); /*CHARGEMENT-COURSE*/ camShake = 0; if (NETH.active && NETH.started) NETH.started(); flash('Flèches ou ZQSD : conduire · Espace : frein à main · R : replacer · C : caméra', 4500);
  Object.assign(sess, { best: store.get(bestKey(), null), lapBest: Infinity, lastLap: null, drift: 0, combo: 0, mult: 1, comboT: 0, noDriftT: 0, split: [], noteShown: -1 });
  for (const s of document.querySelectorAll('.screen')) s.classList.remove('on'); document.body.dataset.view = 'race';
  $('hud').classList.add('on'); if (matchMedia('(pointer:coarse)').matches) $('touch').classList.add('on');
  $('drift').textContent = ''; $('note').style.display = 'none'; $('sub').textContent = '';
  camPos.set(player.x - Math.sin(player.yaw) * 12, player.y + 5, player.z - Math.cos(player.yaw) * 12); camLook.set(player.x, player.y, player.z);
  if (window.RPH) try { RPH.raceStart(); } catch (e) { console.warn('intro', e); } /*REPLAY*/
}
const sess = {}; let raceId = 0;
function bestKey() { return 'best_' + mode.id + '_' + map.id + (mode.id === 'libre' ? '_' + lapsTotal() + 't' : ''); } /*LIBRE-BEST*/

function respawn(c) { // RESPAWN-SUR : point de piste dégagé le plus proche (pas de chicane, d'obstacle ni d'autre voiture)
  const T = track; T.locate(c); const i0 = c.ti, P = c.P || { W: 1.8, L: 4.4 };
  const hw = P.W / 2 + 0.7, hl = P.L / 2 + 0.9; // empreinte de la voiture + marge
  const nearChic = i => (T.chicanes || []).some(ch => { const d = (i - ch + T.n) % T.n; return d < 20 || d > T.n - 12; }); // ~30 m avant → ~20 m après la 2e porte
  const free = (i, l) => {
    const tx = T.TX[i], tz = T.TZ[i], x0 = T.X[i] - tz * l, z0 = T.Z[i] + tx * l;
    for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) { // grille de points sur l'empreinte
      const px = x0 + tx * a * hl - tz * b * hw, pz = z0 + tz * a * hl + tx * b * hw;
      for (const s of T.solidAt(px, pz)) if (Math.hypot(px - s.x, pz - s.z) < s.r + 0.15) return null;
    }
    for (const o of cars) { if (o === c || !o.p) continue; if (Math.hypot(o.p.x - x0, o.p.z - z0) < 6.5) return null; }
    return [x0, z0];
  };
  const lats = [0, -0.22, 0.22, -0.34, 0.34].map(k => k * T.w);
  const order = []; for (let k = 0; k <= 160; k++) order.push(-k); for (let k = 1; k <= 40; k++) order.push(k); // en arrière d'abord (~380 m, on ne saute jamais la chicane), en avant seulement en dernier recours
  let pick = null;
  for (const dk of order) { if (!T.closed && (i0 + dk < 2 || i0 + dk > T.n - 3)) continue; const i = T.idx(i0 + dk); if (nearChic(i)) continue;
    for (const l of lats) { const q = free(i, l); if (q) { pick = [i, q[0], q[1]]; break; } } if (pick) break; }
  if (!pick) { let i = i0; while (nearChic(i)) i = T.idx(i - 1); pick = [i, T.X[i], T.Z[i]]; } // repli : au moins hors chicane
  const [i, x, z] = pick; c.ti = i; c.place(x, T.Y[i] + 0.3, z, Math.atan2(T.TX[i], T.TZ[i])); c.ti = i; c.stuck = 0; c.lost = 0; c.upsideT = 0;
  if (c.isPlayer) { sess.combo = 0; sess.mult = 1; }
}

// ---------------- Boucle de course ----------------
let padActive = false, acc = 0, lastT = performance.now(), fpsA = 60, fpsT = 0, hudT = 0, lowFpsT = 0, highFpsT = 0, frameMs = 16;
const lagS = { t: 0, low: 0, shown: 0, off: 0 };
const v1 = new THREE.Vector3();
// Sol vu par la physique : hauteur, normale, surface et distance au mur, pour un point (x, z)
const AMBIENT = { day: 24, night: 15, overcast: 13, dusk: 18, forest: 16, desert: 34, coast: 26, nordic: 2, alpine: 8 }; // température de l'air (°C) : les pneus chauffent plus ou moins vite
const SURF_RUNOFF = SURF.runoff, SURF_GRASS = SURF.grass, SURF_KERB = SURF.kerb;
const env = { solids(x, z) { return track.solidAt(x, z); }, ground(h, x, z) {
  const T = track; h.x = x; h.z = z; T.locate(h);
  const i = h.ti, g = h.g || (h.g = {}), ab = Math.abs(h.lat), gr = T.GR[i], tx = T.TX[i], tz = T.TZ[i];
  let y = h.gy;
  const nl = Math.hypot(gr, 1); g.nx = -gr * tx / nl; g.ny = 1 / nl; g.nz = -gr * tz / nl; g.lat = h.lat; g.tx = tx; g.tz = tz;
  if (ab > T.edge) {
    if (map.wall === 'none' && ab > T.edge + 0.25 && T.meshH(x, z, g)) { // hors piste : le vrai relief affiché (fossé, talus, champs)
      if (ab < T.edge + 3) { const yr = y - 0.03 - 0.23 * (ab - T.edge) / 3; if (yr > g.y) { g.y = yr; g.nx = -gr * tx / nl; g.ny = 1 / nl; g.nz = -gr * tz / nl; } }
      y = g.y;
    } else y -= 0.04;
  }
  g.y = y;
  g.wallD = T.wallD; if (!T.closed && (i === 0 || i === T.n - 1)) g.wallD = Math.min(g.wallD, Math.abs(h.lat) + 0.01); // pas de mur aux extrémités : on gère plus bas
  let sf = ab <= T.w / 2 + 0.4 ? SURF[map.surface] : ab <= T.edge ? (map.scenery === 'circuit' ? SURF_RUNOFF : SURF[map.surface]) : SURF_GRASS;
  if (map.scenery === 'circuit' && ab > T.w / 2 - 0.1 && ab < T.w / 2 + 1.3 && Math.abs(T.K[i]) > 1 / 260) { sf = SURF_KERB; g.y += 0.035; } // vibreurs : bosse et adhérence réduite
  if (T.wet && T.wet[i] && ab < T.edge + 2) sf = T.wetSurf || (T.wetSurf = Object.assign({}, SURF[map.surface], { mu: SURF[map.surface].mu * 0.8, roll: 0.15, water: 1 })); // RALLYE-PLUS : gué
  g.water = sf.water ? 1 : 0;
  g.surf = sf; g.mu = sf.mu; g.slide = sf.slide; g.vs = sf.vs; g.pa = sf.pa; g.pk = sf.pk; g.roll = sf.roll; g.dirt = sf.dirt;
  return g;
} };

// PENALITE : contact avec un mur / une barrière / un obstacle, ou les 4 roues hors de la piste (cut) => gros ralentissement
const PEN = { wall: 1, cut: 1 }; /*PENALITE*/
function penalty(c, T, dt) {
  const P = c.pen || (c.pen = { t: 0, off: 0, hitT: 0, msgT: 0 }); P.hitT = Math.max(0, P.hitT - dt); P.msgT = Math.max(0, P.msgT - dt);
  const sp = Math.hypot(c.v.x, c.v.z); let why = '';
  const SOFT = 4.5, HARD = 9; // MURS-DOUX : vitesse d'impact perpendiculaire au mur (m/s). < 4,5 = frôlement (rien), ≥ 9 = gros choc (pénalité complète)
  if (c.wallV >= SOFT && sp > 3) { // barrière : perte de vitesse immédiate au choc, puis moteur bridé, proportionnels à la violence
    const f = Math.min(1, (c.wallV - SOFT) / (HARD - SOFT));
    if (P.hitT <= 0) { const k = f >= 1 ? Math.min(0.55, 0.3 + c.wallV * 0.025) : 0.22 * f; c.v.x *= 1 - k; c.v.z *= 1 - k; }
    P.hitT = 0.35; P.t = Math.max(P.t, f >= 1 ? 1.6 : 0.3 + 0.9 * f); why = f >= 1 ? 'barrière' : 'choc'; if (f >= 1) P.hard = 1.5; }
  else if (P.hard > 0 && c.wallV > 0 && sp > 3) { // juste après un gros choc, les rebonds et le raclage restent pénalisés (comme avant)
    if (P.hitT <= 0) { const k = Math.min(0.55, 0.3 + c.wallV * 0.025); c.v.x *= 1 - k; c.v.z *= 1 - k; }
    P.hitT = 0.35; P.t = Math.max(P.t, 1.6); why = 'barrière'; }
  P.hard = Math.max(0, (P.hard || 0) - dt);
  const kerb = map.scenery === 'circuit' ? 1.3 : 0.35, lim = T.w / 2 + kerb + 0.95; // centre de la voiture assez loin pour que les 4 roues soient dehors
  if (Math.abs(c.lat) > lim && !c.air) { P.off += dt; if (P.off > 0.12) { P.t = Math.max(P.t, 1.0); why = why || 'hors piste'; } } else P.off = 0;
  if (P.t > 0) { P.t -= dt; // freinage forcé jusqu'à ~40 km/h
    if (sp > 11) { const d = Math.min(sp - 11, (why === 'hors piste' || P.off > 0 ? 11 : 8) * dt) / sp; c.v.x *= 1 - d; c.v.z *= 1 - d; } }
  if (why && c.isPlayer && P.msgT <= 0) { P.msgT = 1.2; flash('Pénalité : ' + why + ' !', 1100); if (why !== 'hors piste' && window.Robert) Robert.go(c.wallV); /*ROBERT2*/ }
}
function physicsStep(dt) {
  const T = track, going = cdT <= 0;
  for (const c of cars) {
    if (c.remote) continue;
    if (c.isPlayer && !c.done && !window.__aiPlayer) { Object.assign(c.inp, readInput(dt)); c.inp.steerAbs = null; }
    else if (going) aiDrive(c, T, dt, c.isPlayer ? 0.9 : S.diff > 0.5 ? S.diff : 0.94); /*IA-DIFF*/
    if (!going) { c.inp.brk = 1; c.inp.hb = 1; if (c.isPlayer) c.inp.thr = (keys.ArrowUp || keys.KeyW || touch.up) ? 1 : 0; else c.inp.thr = 0; }
    if (going && c.pen && c.pen.t > 0) c.inp.thr = Math.min(c.inp.thr, 0.2); // PENALITE : moteur bridé
    c.step(dt, env, { assist: c.isPlayer ? S.assist : 0.5, analog: c.isPlayer && padActive, drift: mode.id === 'drift' });
    if (!going) { c.v.x *= 0.5; c.v.z *= 0.5; }
    if (T.wet) { let nw = 0; for (const wh of c.wheels) if (wh.contact && wh.g && wh.g.water) nw++; if (nw) { const sp = Math.hypot(c.v.x, c.v.z), k = Math.min(0.5, 0.045 * sp * nw / 4 * dt); c.v.x *= 1 - k; c.v.z *= 1 - k; if (c.isPlayer && sp > 8 && !c._wetHit) { c._wetHit = 1; camShake = Math.min(0.1, sp / 250); bang(sp * 0.4); } } else c._wetHit = 0; } // RALLYE-PLUS : gué
    T.locate(c);
    if (going) penalty(c, T, dt); // PENALITE
    c.gy = c.gy || 0; c.surfDirt = c.wheels[2].dirt;
    if (c.isPlayer && c.hitV > 2.5) { bang(c.hitV); camShake = Math.min(0.12, c.hitV / 120); if (sess.combo > 0 && c.hitV > 4.5) { /*MURS-COMBO*/ sess.combo = 0; sess.mult = 1; flash('Combo perdu', 900); } }
    if (!T.closed) { if ((c.ti === 0 && c.along < 0) || (c.ti === T.n - 1 && c.along > 0)) { const sgn = c.ti === 0 ? 1 : -1; const vn = (c.v.x * T.TX[c.ti] + c.v.z * T.TZ[c.ti]) * sgn; if (vn < 0) { c.v.x -= 1.3 * vn * T.TX[c.ti] * sgn; c.v.z -= 1.3 * vn * T.TZ[c.ti] * sgn; } } }
    if (c.upsideT > 2.5) { respawn(c); if (c.isPlayer) flash('Voiture remise sur ses roues', 1500); }
  }
  if (!going) return;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    if ((cars[i].remote || cars[j].remote) && !(NETH.contact && NETH.contact(cars[i], cars[j]))) continue; // MULTI8 : chocs avec les autres joueurs (chacun ne pousse que sa voiture, l'autre est réécrite par le réseau)
    const hv = carPair(cars[i], cars[j]);
    if (hv > 2 && (cars[i].isPlayer || cars[j].isPlayer)) { bang(hv); camShake = Math.min(0.1, hv / 120); if (sess.combo > 0 && mode.id === 'drift') { sess.combo = 0; sess.mult = 1; } }
  }
}
function progress(c) { const T = track; return T.closed ? c.lap * T.len + T.S[c.ti] : T.S[c.ti]; }
function raceLogic(dt) {
  const T = track;
  for (const c of cars) {
    if (c.done || c.remote) continue;
    if (c.isPlayer && window.LBH) LBH.tick(c, T, dt); // classement : contrôle des tours
    if (T.closed) {
      const n = T.n, p = c.prevTi === undefined ? c.ti : c.prevTi;
      if (c.ti > n * 0.4 && c.ti < n * 0.6) c.half = true;
      if (p > n * 0.75 && c.ti < n * 0.25 && c.half) { c.lap++; c.half = false;
        if (c.lap > 1) { const lt = raceT - c.lapStart; if (c.isPlayer) lapDone(lt); }
        c.lapStart = raceT;
        if (lapsTotal() && c.lap > lapsTotal()) finish(c); }
      if (p < n * 0.25 && c.ti > n * 0.75 && c.lap > 0 && !c.half) { /* marche arrière sur la ligne */ c.lap--; c.half = true; }
    } else {
      if (c.ti >= T.finishI) finish(c);
      if (c.isPlayer && (mode.id === 'rallye' || mode.id === 'chrono')) { for (const f of [1 / 3, 2 / 3]) { const si = Math.floor(T.startI + (T.finishI - T.startI) * f), k = f < 0.5 ? 0 : 1; if (c.ti >= si && sess.split[k] === undefined) { sess.split[k] = raceT; flash('Intermédiaire ' + (k + 1) + ' : ' + fmt(raceT), 1800); } } }
    }
    c.prevTi = c.ti;
  }
}
function lapsTotal() { if (!track.closed) return 0; if (mode.id === 'chrono') return 0; if (mode.id === 'libre' && window.CourseLibre && !NETH.active) return CourseLibre.laps(map); /*LIBRE-LAPS*/ return map.laps || 3; }
function lapDone(lt) {
  if (window.LBH) LBH.lap(lt, mode, map, player); // classement mondial
  sess.lastLap = lt;
  if (lt < sess.lapBest) { sess.lapBest = lt; if (mode.id === 'chrono') { if (!sess.best || lt < sess.best) { sess.best = lt; store.set(bestKey(), lt); flash('Record du tour ! ' + fmt(lt), 2200); } else flash('Tour : ' + fmt(lt), 1800); } else flash('Meilleur tour : ' + fmt(lt), 1600); }
  else flash('Tour : ' + fmt(lt), 1600);
}
function finish(c) {
  c.done = true; c.finishT = raceT;
  if (c.isPlayer) { c.inp.thr = 0; const tok = raceId; setTimeout(() => { if (tok === raceId && state === 'done') showResults(); }, 1600); state = 'done';
    const order = ranking(); const pos = order.indexOf(c) + 1;
    msg(mode.id === 'drift' ? 'TERMINÉ' : (cars.length > 1 ? (pos === 1 ? 'VICTOIRE !' : pos + 'e') : 'ARRIVÉE'), 2500); }
}
function ranking() { return cars.slice().sort((a, b) => (a.done && b.done) ? a.finishT - b.finishT : a.done ? -1 : b.done ? 1 : progress(b) - progress(a)); }
function driftScore(dt) {
  if (mode.id !== 'drift' || !player || player.done) return;
  const c = player, beta = Math.abs(Math.atan2(c.latv, Math.abs(c.lon) + 0.1));
  const drifting = !c.air && c.speed > 9 && beta > 0.22 && c.lon > 0;
  if (drifting) { sess.noDriftT = 0; sess.combo += dt * c.speed * Math.min(beta, 1.1) * 12 * sess.mult; sess.comboT += dt; if (sess.comboT > 2 && sess.mult < 5) { sess.mult++; sess.comboT = 0; } }
  else if (sess.combo > 0) { sess.noDriftT += dt; if (sess.noDriftT > 1.1) { sess.drift += Math.round(sess.combo); if (mode.id === 'drift') flash('+' + Math.round(sess.combo), 900); sess.combo = 0; sess.mult = 1; sess.comboT = 0; } }
}

// ---------------- Rendu de la course ----------------
// ---------------- Vue capot (façon simu) ----------------
// Caméra fixée sur le capot, juste devant le pare-brise : elle suit le tangage et le roulis réels de la caisse
// (donc la suspension), avec un horizon en partie stabilisé, un léger support souple qui encaisse les bosses
// et des vibrations selon la vitesse et la surface.
const hoodS = { y: 0, vy: 0, py: 0, vibT: 0, init: false };
const _hq = new THREE.Quaternion(), _hf = new THREE.Vector3(), _hu = new THREE.Vector3(), _hp = new THREE.Vector3();
function hoodCamera(p, dt, eye) {
  const m = p.mesh, hc = eye || m.userData.hoodCam || { y: 1.0, z: 0.9 };
  m.updateMatrixWorld();
  _hp.set(hc.x || 0, hc.y, hc.z);
  if (eye) { // tête du pilote : bouge avec les accélérations (transfert de charge ressenti)
    const dts0 = Math.max(dt, 1e-3), s0 = Math.sin(p.yaw), c0 = Math.cos(p.yaw);
    if (hoodS.lvx == null || dt <= 0) { hoodS.lvx = p.vx; hoodS.lvz = p.vz; hoodS.hx = 0; hoodS.hz = 0; }
    const ax = (p.vx - hoodS.lvx) / dts0, az = (p.vz - hoodS.lvz) / dts0; hoodS.lvx = p.vx; hoodS.lvz = p.vz;
    const aLon = clamp(ax * s0 + az * c0, -15, 15), aLat = clamp(ax * c0 - az * s0, -15, 15), kf = 1 - Math.exp(-dt * 6);
    hoodS.hz += (-aLon * 0.0035 - hoodS.hz) * kf; hoodS.hx += (aLat * 0.003 - hoodS.hx) * kf;
    _hp.x += clamp(hoodS.hx, -0.05, 0.05); _hp.z += clamp(hoodS.hz, -0.045, 0.045);
  } else hoodS.lvx = null;
  m.localToWorld(_hp);
  _hq.set(p.q.x, p.q.y, p.q.z, p.q.w);
  _hf.set(0, 0, 1).applyQuaternion(_hq); _hu.set(0, 1, 0).applyQuaternion(_hq);
  // support souple : la caméra « encaisse » les mouvements verticaux brusques de la caisse (bosses, réceptions)
  const dts = Math.min(dt, 0.05);
  if (!hoodS.init || dt <= 0) { hoodS.py = _hp.y; hoodS.y = 0; hoodS.vy = 0; hoodS.init = true; }
  const bodyVy = dts > 0 ? (_hp.y - hoodS.py) / dts : 0; hoodS.py = _hp.y;
  const kS = 260, cS = 2 * Math.sqrt(kS) * 0.45; // ressort ~2.6 Hz, peu amorti
  hoodS.vy += (-kS * hoodS.y - cS * hoodS.vy) * dts - (bodyVy - (hoodS.lastVy || 0)) * 0.06; hoodS.lastVy = bodyVy;
  hoodS.y += hoodS.vy * dts; hoodS.y = clamp(hoodS.y, -0.035, 0.035);
  // vibrations de la route : plus fortes sur terre, nulles à l'arrêt
  let dirt = 0; for (const w of p.wheels) if (w.dirt) dirt++;
  const amp = clamp(p.speed / 50, 0, 1) * (0.0012 + dirt * 0.0011) * (p.air ? 0 : 1);
  hoodS.vibT += dt;
  const t = hoodS.vibT, vy = amp * (Math.sin(t * 61) * 0.6 + Math.sin(t * 97 + 1.3) * 0.4), vx = amp * 0.5 * Math.sin(t * 73 + 0.7);
  // horizon : 70 % du roulis/tangage de la caisse conservés (comme une caméra fixée), le reste compensé pour le confort
  const lock = 0.3;
  const upx = lerp(_hu.x, 0, lock), upy = lerp(_hu.y, 1, lock), upz = lerp(_hu.z, 0, lock);
  camera.up.set(upx, upy, upz).normalize();
  const rx = _hu.y * _hf.z - _hu.z * _hf.y, rz = _hu.x * _hf.y - _hu.y * _hf.x; // vecteur droit approximatif (x, z)
  camPos.set(_hp.x + rx * vx, _hp.y + hoodS.y + vy, _hp.z + rz * vx);
  // regard légèrement vers le bas pour bien voir le capot et la route
  const pitchDown = eye ? 0.093 : 0.01, fy = lerp(_hf.y, 0, lock * 0.5) - pitchDown;
  camLook.set(camPos.x + _hf.x * 30, camPos.y + fy * 30, camPos.z + _hf.z * 30);
  const nr = eye ? 0.04 : 0.06; if (camera.near !== nr) { camera.near = nr; camera.updateProjectionMatrix(); }
}
// vue cockpit : construit l'habitacle de la voiture du joueur à la demande, fait tourner le volant et vit les compteurs
let cockMesh = null;
function cockpitCam(p, dt) {
  const ud = p.mesh.userData;
  if (!ud.cockpit && ud.mkCockpit) { ud.cockpit = simplify(ud.mkCockpit()); p.mesh.add(ud.cockpit); }
  const ck = ud.cockpit; if (!ck) { hoodCamera(p, dt); return; }
  if (cockMesh !== p.mesh) { cockpitShow(false); cockMesh = p.mesh; }
  ck.visible = true; if (ud.lidCut && !ck.userData.lid) { ck.userData.lid = 1; ud.lidCut(true); } for (const o of ud.body.children) if (o.userData.oldWheel) o.visible = false;
  const st = p.wheels[0].steer + p.wheels[1].steer; ck.userData.wheel.rotation.z = -st * 0.5 * 13;
  const G = ck.userData.gauge; G.t -= dt;
  if (G.t <= 0) { G.t = 1 / 15; const x = G.c.getContext('2d'), W = 512, H = 192; x.fillStyle = '#07080a'; x.fillRect(0, 0, W, H);
    const stripe=p.rpm/p.red;
    for(let i=0;i<12;i++){
      x.fillStyle=stripe>.48+i*.043?(i>9?'#ff4331':i>6?'#ffc940':'#46e5c1'):'#262d37';
      x.fillRect(187+i*12,12,9,6);
    }
    const tach = (cx, cy, r, v, mx, red, lab) => {
      const dial=x.createRadialGradient(cx,cy,9,cx,cy,r);
      dial.addColorStop(0,'#1c2633');dial.addColorStop(.8,'#0b1017');dial.addColorStop(1,'#243141');
      x.fillStyle=dial;x.beginPath();x.arc(cx,cy,r,0,TAU);x.fill(); x.lineWidth = 3; x.strokeStyle = '#3a3d44'; x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25); x.stroke();
      if(red<1){x.strokeStyle = '#e03a2a'; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, r - 4, Math.PI * (0.75 + 1.5 * red), Math.PI * 2.25); x.stroke();}
      x.fillStyle = '#cfd3da'; x.font = '600 15px Barlow, sans-serif'; x.textAlign = 'center';
      for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.75 + 1.5 * i / 8); x.fillRect(cx + Math.cos(a) * (r - 12) - 1.5, cy + Math.sin(a) * (r - 12) - 1.5, 3, 3); }
      for(let i=0;i<=40;i++){
        const a=Math.PI*(.75+1.5*i/40),co=Math.cos(a),si=Math.sin(a);
        x.fillStyle=i/40>red?'#ff6251':'#c6d6df';
        x.fillRect(cx+co*74-1,cy+si*74-1,2,2);
        if(i%5===0)x.fillText(String(Math.round(mx*i/40/(mx>1000?1000:1))),cx+co*55,cy+si*55+5);
      }
      const a = Math.PI * (0.75 + 1.5 * clamp(v / mx, 0, 1.02)); x.strokeStyle = '#ff6a2a'; x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10)); x.stroke();
      x.fillStyle = '#888c94'; x.fillText(lab, cx, cy + r * 0.62); };
    const layout=G.layout,red=p.red||7000,gear=p.gear<0?'R':p.shiftT>0?'N':String(p.gear);
    const kmh=Math.round(Math.abs(p.lon)*3.6);
    if(layout==='digital'||layout==='stage'){
      const stage=layout==='stage';
      x.fillStyle=stage?'#161c17':'#081823';x.fillRect(0,0,W,H);
      x.textAlign='left';x.font='bold 17px sans-serif';x.fillStyle=G.ink;
      x.fillText(p.spec.name.toUpperCase(),18,25,286);
      x.textAlign='right';x.fillText(Math.round(p.rpm)+'  RPM',490,25);
      for(let j=0;j<36;j++){
        x.fillStyle=j/36>stripe?'#293940':j>=32?'#ff4331':j>=27?'#ffb438':G.ink;
        x.fillRect(18+j*13.3,36,11,stage?19:8+j*.42);
      }
      x.fillStyle=stage?'#d4f1de':'#f3fcff';x.textAlign='center';
      x.font='bold 85px monospace';x.fillText(kmh,187,139);
      x.font='bold 17px sans-serif';x.fillText('KM/H',186,167);
      x.fillStyle=G.ink;x.font='bold 84px monospace';x.fillText(gear,392,139);
      x.font='bold 17px sans-serif';x.fillText(stage?'STAGE':'GEAR',392,167);
    }else{
      const classic=layout==='classic';
      tach(110,100,82,p.rpm,red*1.1,1/1.1,'×1000');
      tach(402,100,82,kmh,classic?240:320,1.1,'km/h');
      x.fillStyle=p.rpm>red*.96?'#ff3b2a':G.ink;x.font='700 47px sans-serif';x.textAlign='center';
      x.fillText(gear,256,70);x.font='bold 30px monospace';x.fillText(kmh,256,112);
      x.font='600 14px sans-serif';x.fillText('KM/H',256,131);
      x.fillText(p.spec.name.toUpperCase(),256,173,140);
    }
    G.tex.needsUpdate = true; }
  const e = ck.userData.eye; hoodCamera(p, dt, e);
}
function cockpitShow(on) { if (!cockMesh) return; const ud = cockMesh.userData; if (ud.cockpit) ud.cockpit.visible = on; if (ud.lidCut) { ud.lidCut(on); if (ud.cockpit) ud.cockpit.userData.lid = on ? 1 : 0; } for (const o of ud.body.children) if (o.userData.oldWheel) o.visible = !on; }
function updateVisuals(dt) {
  const T = track;
  for (const c of cars) {
    const m = c.mesh, ud = m.userData, P = c.P;
    m.quaternion.set(c.q.x, c.q.y, c.q.z, c.q.w);
    const up = v1.set(0, 1, 0).applyQuaternion(m.quaternion);
    m.position.set(c.p.x - up.x * P.h, c.p.y - up.y * P.h, c.p.z - up.z * P.h);
    ud.body.rotation.set(0, 0, 0);
    ud.blob.position.y = Math.max(0.03, 0.03 - (m.position.y - c.gy));
    ud.wheels.forEach((w, k) => { const wh = c.wheels[k]; w.piv.position.y = wh.hp.y - wh.ext + P.h; w.piv.rotation.y = wh.steer; w.spin.rotation.x += wh.omega * dt; });
    // fumée et traces : par roue, selon le glissement réel du pneu
    if (fx.points && cdT <= 0) {
      for (let k = 0; k < 4; k++) {
        const wh = c.wheels[k]; if (!wh.contact) { c.wheelsFx[k].lx = undefined; continue; }
        const wx = wh.pc.x, wz = wh.pc.z, gy = wh.pc.y, sl = wh.s, dirt = wh.dirt;
        const s = Math.sin(c.yaw), co = Math.cos(c.yaw);
        if (sl > 1.05 && c.speed > 2) { addSkid(c.wheelsFx[k], wx, gy + 0.03, wz, -co, s);
          if (c.speed > 5 && Math.random() < fx.k * (dirt ? 0.35 : 0.5) * Math.min(1, (sl - 1.1) * 1.2) * (wh.front ? 0.4 : 1)) emitSmoke(wx, gy + 0.3, wz, c.vx * 0.3, c.vz * 0.3, dirt ? 1.3 : 1.0, dirt ? 1.5 : 1.9, dirt ? 0.42 : 0.4); }
        else c.wheelsFx[k].lx = undefined;
        if (wh.g && wh.g.water && c.speed > 3 && Math.random() < 0.5 + fx.k * 0.5) splashFx(wx, gy + 0.1, wz, c.vx, c.vz, Math.min(6, 2 + (c.speed / 6) | 0));
        if (dirt && !wh.front && c.speed > 6 && Math.random() < fx.k * 0.3 * Math.min(1, c.speed / 25)) emitSmoke(wx, gy + 0.25, wz, c.vx * 0.15, c.vz * 0.15, 1.2, 1.6, 0.32);
      }
    }
  }
  updateFx(dt); updateSplash(dt);
  // caméra
  const p = player, s = Math.sin(p.yaw), co = Math.cos(p.yaw);
  const vel = Math.hypot(p.vx, p.vz);
  let dx = s, dz = co; if (vel > 3) { const k = 0.35; dx = lerp(s, p.vx / vel, k); dz = lerp(co, p.vz / vel, k); const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
  const dist = camMode === 1 ? 10.5 : 6.3, hgt = camMode === 1 ? 3.6 : 2.2;
  let tp, tl;
  const hood = camMode >= 2;
  if (camMode !== 3 && cockMesh) { cockpitShow(false); cockMesh = null; }
  if (camMode === 3) cockpitCam(p, dt); else if (hood) hoodCamera(p, dt);
  else { tp = v1.set(p.x - dx * dist, p.y + hgt, p.z - dz * dist); camPos.lerp(tp, 1 - Math.exp(-dt * 9)); tl = new THREE.Vector3(p.x + s * 2.5, p.y + 1.0, p.z + co * 2.5); camLook.lerp(tl, 1 - Math.exp(-dt * 14)); }
  if (!hood) { hoodS.init = false; hoodS.lvx = null; if (camPos.y < p.gy + 0.8) camPos.y = p.gy + 0.8; camera.up.set(0, 1, 0); if (camera.near !== 0.3) { camera.near = 0.3; camera.updateProjectionMatrix(); } }
  camera.position.copy(camPos);
  if (camShake > 0) { const k = hood ? 0.35 : 1; camera.position.x += (Math.random() - 0.5) * camShake * k; camera.position.y += (Math.random() - 0.5) * camShake * k; camShake = Math.max(0, camShake - dt * 0.6); }
  camera.lookAt(camLook);
  if (skyMesh) { skyMesh.position.copy(camera.position); skyMesh.scale.setScalar(camera.far * 0.9 / 1200); } if (window.Meteo) Meteo.update(dt, camera); /*DECOR-METEO*/ // le ciel suit la caméra et reste dans le champ de vue
  if (window.__camFix) { const f = window.__camFix; camera.position.set(f.x, f.y, f.z); camera.lookAt(f.tx, f.ty, f.tz); }
  const fov = S.fov[camMode] + clamp(p.speed / 80, 0, 1) * (camMode === 3 ? 3 : hood ? 5 : 16); if (Math.abs(camera.fov - fov) > 0.1) { camera.fov = lerp(camera.fov, fov, dt * 3); camera.updateProjectionMatrix(); if (fx.smokeMat) fx.smokeMat.uniforms.scale.value = innerHeight * pixelRatio * 0.5 / Math.tan(camera.fov * Math.PI / 360); }
  // soleil qui suit le joueur
  if (sun) { const th = window.__th || THEMES[map.theme], so = th.sunOff || [th.lowSun ? 120 : 60, th.lowSun ? 45 : 140, 80]; sun.target.position.set(p.x, p.y, p.z); sun.position.set(p.x + so[0], p.y + so[1], p.z + so[2]); } /*DECOR-METEO*/
  if (headL) { headL.position.set(p.x + s * 1.5, p.y + 1.0, p.z + co * 1.5); headL.target.position.set(p.x + s * 25, p.y, p.z + co * 25); }
}

// ---------------- HUD ----------------
let msgTimer = 0, flashTimer = 0;
function msg(t, ms) { const e = $('msg'); e.textContent = t; e.style.opacity = 1; msgTimer = ms / 1000; }
function flash(t, ms) { $('sub').textContent = t; flashTimer = ms / 1000; }
const mini = $('mini'), mctx = mini.getContext('2d'); let miniBase = null, miniTf = null;
function drawMiniBase() {
  const T = track; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < T.n; i++) { a = Math.min(a, T.X[i]); b = Math.max(b, T.X[i]); c = Math.min(c, T.Z[i]); d = Math.max(d, T.Z[i]); }
  const sc = 250 / Math.max(b - a, d - c), cx = (a + b) / 2, cz = (c + d) / 2; miniTf = (x, z) => [170 - (x - cx) * sc, 170 - (z - cz) * sc];
  const cv = document.createElement('canvas'); cv.width = cv.height = 340; const g = cv.getContext('2d');
  g.lineJoin = g.lineCap = 'round';
  for (const [wd, col] of [[14, 'rgba(0,0,0,.6)'], [8, '#e9e9e4']]) { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); for (let i = 0; i < T.n; i += 2) { const [x, y] = miniTf(T.X[i], T.Z[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); } if (T.closed) g.closePath(); g.stroke(); }
  const [sx, sy] = miniTf(T.X[T.startI], T.Z[T.startI]); g.fillStyle = '#e8322b'; g.fillRect(sx - 6, sy - 6, 12, 12);
  if (!T.closed) { const [fx2, fy] = miniTf(T.X[T.finishI], T.Z[T.finishI]); g.fillStyle = '#111'; g.fillRect(fx2 - 7, fy - 7, 14, 14); g.fillStyle = '#fff'; g.fillRect(fx2 - 7, fy - 7, 7, 7); g.fillRect(fx2, fy, 7, 7); }
  miniBase = cv;
}
function drawMini() {
  mctx.clearRect(0, 0, 340, 340); mctx.save(); mctx.beginPath(); mctx.arc(170, 170, 168, 0, TAU); mctx.clip();
  const p = player, [px, py] = miniTf(p.x, p.z);
  mctx.translate(170, 170); mctx.rotate(p.yaw + Math.PI); mctx.translate(-px, -py); mctx.drawImage(miniBase, 0, 0);
  for (const c of cars) { const [x, y] = miniTf(c.x, c.z); mctx.fillStyle = c.isPlayer ? '#e8322b' : '#ffcc33'; mctx.beginPath(); mctx.arc(x, y, c.isPlayer ? 9 : 7, 0, TAU); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 2; mctx.stroke(); }
  mctx.restore();
}
function updateHud(dt) {
  const p = player;
  $('spd').textContent = Math.round(Math.abs(p.lon) * 3.6);
  $('gear').textContent = p.gear === -1 ? 'R' : p.shiftT > 0 ? 'N' : p.gear;
  $('rpm').firstChild.style.width = clamp(p.rpm / p.red * 100, 0, 100) + '%';
  hudT -= dt; if (hudT > 0) return; hudT = 0.1;
  { const sp = $('tyres').children; for (let k = 0; k < 4; k++) { const t = p.wheels[k].T, u = clamp((t - 40) / 45, 0, 1), o = clamp((t - 95) / 35, 0, 1); // froid → idéal → chaud
      sp[k].style.transform = 'scaleY(' + clamp(p.wheels[k].Fz / (p.wheels[k].Fzs || 1), 0.15, 2).toFixed(2) + ')'; sp[k].style.background = `rgb(${Math.round(60 + 195 * o)},${Math.round(120 + 90 * u - 150 * o)},${Math.round(230 - 170 * u)})`; }
    $('boost').textContent = p.spec.turbo ? 'turbo ' + Math.round((p.boost || 0) * 100) + '%' : ''; }
  const T = track, mid = mode.id;
  const time = cdT > 0 ? 0 : (p.done ? p.finishT : raceT);
  if (cars.length > 1 && mid !== 'drift') { $('hLabel').textContent = 'Position'; $('hPos').textContent = (ranking().indexOf(p) + 1) + '/' + cars.length; }
  else if (mid === 'drift') { $('hLabel').textContent = 'Score drift'; $('hPos').textContent = Math.round(sess.drift).toLocaleString('fr-FR'); }
  else { $('hLabel').textContent = 'Temps'; $('hPos').textContent = fmt(T.closed && mid === 'chrono' ? raceT - p.lapStart : time); }
  $('hLap').textContent = T.closed ? (lapsTotal() ? 'Tour ' + clamp(p.lap, 1, lapsTotal()) + '/' + lapsTotal() : 'Tour ' + Math.max(1, p.lap)) : Math.round(T.S[p.ti] / T.S[T.finishI] * 100) + ' % du parcours';
  $('hTime').textContent = (cars.length > 1 || mid === 'drift') ? fmt(time) : (sess.lastLap ? 'Dernier : ' + fmt(sess.lastLap) : '');
  const bst = mid === 'chrono' && T.closed ? sess.lapBest : null;
  $('hBest').textContent = mid === 'drift' ? (sess.best ? 'Record : ' + Math.round(sess.best).toLocaleString('fr-FR') : '') : (bst && isFinite(bst) ? 'Meilleur tour : ' + fmt(bst) : sess.best ? 'Record : ' + fmt(sess.best) : '');
  if (mid === 'touge' && cars.length === 2) { const o = cars[0] === p ? cars[1] : cars[0]; const gap = Math.round(progress(p) - progress(o)); $('hTime').textContent = (gap >= 0 ? 'Devant de ' : 'Derrière de ') + Math.abs(gap) + ' m'; }
  const de = $('drift');
  if (sess.combo > 1) de.innerHTML = Math.round(sess.combo).toLocaleString('fr-FR') + '<small>x' + sess.mult + ' DRIFT</small>'; else de.textContent = '';
  // notes du copilote
  const ne = $('note');
  if ((mid === 'rallye' || mid === 'touge' || map.surface !== 'asphalt' || !T.closed) && cdT <= 0) {
    let nt = null; for (const nn of T.notes) { const dS = T.closed ? ((T.S[nn.i] - T.S[p.ti]) + T.len) % T.len : T.S[nn.i] - T.S[p.ti]; if (dS > 5 && dS < 140) { nt = nn; break; } }
    if (nt) { ne.style.display = 'block'; ne.textContent = nt.text; } else ne.style.display = 'none';
  } else ne.style.display = 'none';
}

// ---------------- Résultats ----------------
const escH = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
function showResults() {
  const p = player, mid = mode.id; let html = '', title = 'Arrivée';
  if (cars.length > 1) {
    const order = ranking(); const pos = order.indexOf(p) + 1; title = pos === 1 ? 'Victoire !' : pos + 'e place';
    html = '<table>' + order.map((c, k) => `<tr class="${c.isPlayer ? 'me' : ''}"><td>${k + 1}</td><td>${c.isPlayer ? 'Toi' : c.netName ? escH(c.netName) : 'Pilote ' + (cars.indexOf(c) + 1)} · ${c.spec.name}</td><td class="r">${c.done ? fmt(c.finishT) : 'en course'}</td></tr>`).join('') + '</table>';
    if (mid === 'touge') { const o = order[0] === p ? order[1] : order[0]; html += `<p class="tag">${pos === 1 ? 'Tu as semé ton rival.' : 'Ton rival est arrivé en bas avant toi.'}</p>`; }
    if (sess.lapBest < Infinity) html += `<p class="tag">Meilleur tour : ${fmt(sess.lapBest)}</p>`;
  } else if (mid === 'drift') {
    const sc = Math.round(sess.drift + sess.combo); let rec = false; if (!sess.best || sc > sess.best) { store.set(bestKey(), sc); rec = true; }
    title = rec ? 'Nouveau record !' : 'Session terminée';
    html = `<div class="big" style="font-size:64px">${sc.toLocaleString('fr-FR')} pts</div><p class="tag">Temps : ${fmt(p.finishT)}${sess.best && !rec ? ' · Record : ' + Math.round(sess.best).toLocaleString('fr-FR') : ''}</p>`;
    if (cars.length > 1) { const rows = cars.map(c => [c, c.isPlayer ? sc : Math.round(c.netScore || 0)]).sort((a, b) => b[1] - a[1]); title = rows[0][0] === p ? 'Tu gagnes le duel !' : 'Battu au score';
      html += '<table>' + rows.map(([c, v], k) => `<tr class="${c.isPlayer ? 'me' : ''}"><td>${k + 1}</td><td>${c.isPlayer ? 'Toi' : escH(c.netName || 'Pote')} · ${c.spec.name}</td><td class="r">${v.toLocaleString('fr-FR')} pts${c.done ? '' : ' (en piste)'}</td></tr>`).join('') + '</table>'; }
  } else {
    const t = p.finishT; let rec = false; if (!sess.best || t < sess.best) { store.set(bestKey(), t); rec = true; }
    title = rec ? 'Nouveau record !' : 'Arrivée';
    html = `<div class="big" style="font-size:64px">${fmt(t)}</div>` + (sess.split.length ? `<p class="tag">Intermédiaires : ${sess.split.map(fmt).join(' · ')}</p>` : '') + (sess.best && !rec ? `<p class="tag">Record : ${fmt(sess.best)}</p>` : '');
  }
  $('eTitle').textContent = title; $('eBody').innerHTML = html; $('oEnd').classList.add('on');
  if (window.LBH) LBH.result(mode, map, p, mid === 'drift' ? Math.round(sess.drift + sess.combo) : p.finishT, cars.length); // classement mondial
  if (window.ECOH) try { ECOH.result(mode, map, p, cars.length > 1 ? ranking() : [p], mid === 'drift' ? Math.round(sess.drift + sess.combo) : p.finishT); } catch (e) { console.warn(e); } // speedcoins et rang
}

// ---------------- Boucle principale ----------------
let spin = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (GX.cap && now - lastT < 1000 / GX.cap - 2) return; // limite d'images par seconde
  let dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; const t0 = performance.now();
  fpsA = lerp(fpsA, 1 / Math.max(dt, 1e-3), 0.05); fpsT -= dt;
  if (fpsT < 0) { fpsT = 0.5; const ri = renderer.info.render;
    $('fps').textContent = !S.fps ? '' : S.fps === 1 ? Math.round(fpsA) + ' FPS' : Math.round(fpsA) + ' FPS · ' + frameMs.toFixed(1) + ' ms calcul\n' + presetName() + ' · rendu ' + Math.round(pixelRatio / Math.min(window.devicePixelRatio || 1, 1.5) * 100) + ' % (' + Math.round(innerWidth * pixelRatio) + '×' + Math.round(innerHeight * pixelRatio) + ')\n' + ri.calls + ' appels · ' + Math.round(ri.triangles / 1000) + 'k triangles'; }
  if (window.RPH && RPH.frame && (state === 'race' || state === 'done') && RPH.frame(dt)) { frameMs = lerp(frameMs, performance.now() - t0, 0.1); return; } /*REPLAY*/
  if (state === 'race' || state === 'done') {
    if (!paused) {
      if (window.RPH && RPH.hold(dt)) {} /*REPLAY*/ else if (cdT > 0) { const prev = Math.ceil(cdT - 0.5); cdT -= dt; const cur = Math.ceil(cdT - 0.5); if (cur !== prev && !(window.RPH && RPH.count(cur))) { if (cur > 0) msg(String(cur), 900); else { msg('GO !', 900); } } }
      else raceT += dt;
      acc += dt; let steps = 0; while (acc >= DT && steps < 20) { physicsStep(DT); acc -= DT; steps++; } if (steps >= 20) acc = 0;
      if (cdT <= 0) { raceLogic(dt); driftScore(dt); }
      if (state === 'done' && player.done) { aiDrive(player, track, dt, 0.7); player.inp.thr *= 0.5; }
      if (NETH.active && NETH.tick) NETH.tick(dt);
      updateVisuals(dt);
      if (window.RPH) RPH.after(dt); /*REPLAY*/
      audioUpdate(player, player.surfDirt, true);
      updateHud(dt); drawMini();
      if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) $('msg').style.opacity = 0; }
      if (flashTimer > 0) { flashTimer -= dt; if (flashTimer <= 0) $('sub').textContent = ''; }
      // résolution dynamique : baisse si ça rame, remonte quand il y a de la marge
      const tgt = GX.cap && GX.cap < 40 ? GX.cap * 0.88 : 38;
      if (GX.dyn && fpsA < tgt && pixelRatio > Math.max(0.35, basePR * 0.6)) { lowFpsT += dt; if (lowFpsT > 2.5) { pixelRatio = Math.max(0.35, basePR * 0.6, pixelRatio * 0.85); renderer.setPixelRatio(pixelRatio); resize(); lowFpsT = 0; } } else lowFpsT = 0;
      if (GX.dyn && fpsA > tgt + 16 && pixelRatio < basePR) { highFpsT += dt; if (highFpsT > 4) { pixelRatio = Math.min(basePR, pixelRatio / 0.85); renderer.setPixelRatio(pixelRatio); resize(); highFpsT = 0; } } else highFpsT = 0;
      lagCheck(dt);
    } else { audioUpdate(player, 0, false); if (NETH.active && NETH.tick) NETH.tick(0); }
    if (window.Veg) Veg.update(camera); // CARTES-VEG
    renderer.render(scene, camera);
  } else {
    audioUpdate(AU.cityCar,0,!!AU.cityCar&&AU.cityActive);
    lobby.update(dt, camera, curView, { accent: viewAccent() });
    renderer.shadowMap.enabled = lobbyQ() > 0;
    if (window.Freeroam && Freeroam.frame(dt, camera, renderer)) {} /*FREEROAM*/ else if (!window.ATELIER_ON) { let gr = false; try { gr = !!(window.Garages && Garages.frame(curView, dt, camera, renderer)); } catch (e) { console.warn(e); } if (!gr) renderer.render(showroom, camera); } /*GARAGES*/ /*ATELIER*/ camera.near = 0.3; camera.far = 1500;
  }
  frameMs = lerp(frameMs, performance.now() - t0, 0.1);
}

// ---------------- Menus ----------------
let paused = false;
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); curView = id; hoverAccent = null; hoverMode = null; hoverMap = null; document.body.dataset.view = id;
  if (id === 'sMap' && lobby) lobby.showMap(selMap && selMode && selMap.modes.includes(selMode.id) ? selMap : MAPS.find(m => selMode && m.modes.includes(selMode.id))); lobbyInfo(); }
function togglePause() { if (state !== 'race' && state !== 'done') return; paused = !paused; $('oPause').classList.toggle('on', paused); if (AU.ctx) paused ? AU.ctx.suspend() : AU.ctx.resume(); if (window.RaceMusic) RaceMusic.pause(paused); }
function quitToMenu() { if (window.RPH) try { RPH.reset(); } catch (e) {} /*REPLAY*/ if (window.RaceMusic) RaceMusic.stop(); paused = false; state = 'menu'; for (const o of document.querySelectorAll('.over')) o.classList.remove('on'); $('hud').classList.remove('on'); $('touch').classList.remove('on'); camera.fov = 62; renderModes(); show('sMain'); }
function bestLine(modeId) { let n = 0; for (const m of MAPS) if (store.get('best_' + modeId + '_' + m.id, null) != null) n++; return n ? n + (n > 1 ? ' records' : ' record') : 'Aucun record'; }
function renderModes() {
  $('modeList').innerHTML = MODES.map((m, k) => `<button class="card mode" data-m="${m.id}" style="--acc:${window.Lobby3D.ACCENT[m.id]}"><span class="n"><svg viewBox="0 0 24 24" aria-hidden="true">${MODE_ICON[m.id] || ''}</svg></span><h3>${m.name}</h3><p>${m.desc}</p><em>${MAPS.filter(x => x.modes.includes(m.id)).length} cartes · ${bestLine(m.id)}</em></button>`).join('');
  for (const b of $('modeList').children) { const md = MODES.find(m => m.id === b.dataset.m);
    b.onclick = () => { selMode = md; renderMaps(); show('sMap'); };
    b.onmouseenter = b.onfocus = () => { hoverAccent = md.id; hoverMode = md; lobbyInfo(); };
    b.onmouseleave = b.onblur = () => { if (hoverMode === md) { hoverAccent = null; hoverMode = null; lobbyInfo(); } }; }
}
function trackThumb(m, cv, col) {
  const T = trackOf(m), g = cv.getContext('2d'), w = cv.width, h = cv.height; let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (let i = 0; i < T.n; i++) { a = Math.min(a, T.X[i]); b = Math.max(b, T.X[i]); c = Math.min(c, T.Z[i]); d = Math.max(d, T.Z[i]); }
  const sc = Math.min((w - 16) / (b - a), (h - 16) / (d - c)), ox = w / 2 - (a + b) / 2 * sc, oy = h / 2 - (c + d) / 2 * sc;
  g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round';
  for (const [lw, st] of [[7, 'rgba(0,0,0,.5)'], [3.2, col]]) { g.strokeStyle = st; g.lineWidth = lw; g.beginPath(); for (let i = 0; i < T.n; i += 3) { const x = ox + T.X[i] * sc, y = oy + T.Z[i] * sc; i ? g.lineTo(x, y) : g.moveTo(x, y); } if (T.closed) g.closePath(); g.stroke(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(ox + T.X[T.startI] * sc, oy + T.Z[T.startI] * sc, 4, 0, 7); g.fill();
}
function renderMaps() { if (window.CourseLibre) CourseLibre.addMaps(); /*LIBRE-MAPS*/
  $('cMode').textContent = selMode.name;
  const list = MAPS.filter(m => m.modes.includes(selMode.id)), col = window.Lobby3D.ACCENT[selMode.id];
  $('mapList').innerHTML = list.map((m, k) => { const b = store.get('best_' + selMode.id + '_' + m.id, null); const bs = b == null ? '' : '<span class="chip rec">Record ' + (selMode.id === 'drift' ? Math.round(b).toLocaleString('fr-FR') + ' pts' : fmt(b)) + '</span>';
    return `<button class="card map" data-m="${m.id}" style="--acc:${col}"><canvas class="thumb" width="168" height="112"></canvas><h3>${m.name}</h3><p>${m.desc}</p><span class="chips"><span class="chip">${m.closed ? 'Circuit' : 'Route ouverte'}</span><span class="chip">${{ asphalt: 'Asphalte', concrete: 'Béton', dirt: 'Terre', sand: 'Sable' }[m.surface]}</span><span class="chip">${THEME_FR[m.theme] || ''}</span><span class="chip">${(trackOf(m).len / 1000).toFixed(1).replace('.', ',')} km</span>${bs}</span></button>`; }).join('');
  for (const b of $('mapList').children) { const mp = MAPS.find(m => m.id === b.dataset.m); if (!mp) continue;
    try { trackThumb(mp, b.querySelector('canvas'), col); } catch (e) {}
    b.onclick = () => { selMap = mp; openGarage(); };
    b.onmouseenter = b.onfocus = () => { hoverMap = mp; lobby.showMap(mp); lobbyInfo(); }; }
}
function openGarage() {
  { const al = allowedCats(), pref = al.includes(curCat) && (selMode.id === 'chrono' || selMode.id === 'libre') ? curCat : ((selMode.id === 'chrono' || selMode.id === 'libre') /*LIBRE-GARAGE*/ && (selMap.surface === 'dirt' || selMap.surface === 'sand') ? 'rally' : al[0]);
    { const c = autoCar(pref); if (c !== selCar) { selCar = c; selColor = c.color; } curCat = selCar.cat; } /*AUTOCAR*/
    renderCars(); show('sCar'); }
}
const perfCache = {};
function carPerf(spec) {
  if (perfCache[spec.id]) return perfCache[spec.id];
  const c = new Car(spec, '#fff', false); c.auto = true; c.tc = true; let t = 0;
  const flat = { ground(h, x, z) { const a = SURF.asphalt, g = h.g || (h.g = { nx: 0, ny: 1, nz: 0, y: 0, lat: 0, tx: 0, tz: 1, wallD: 99, surf: a, mu: a.mu, slide: a.slide, vs: a.vs, pa: a.pa, pk: a.pk, B: 10, roll: a.roll, dirt: 0 }); return g; } };
  for (let k = 0; k < 120; k++) c.step(DT, flat, { assist: 0 });
  c.inp.thr = 1; while (c.lon < 100 / 3.6 && t < 20) { c.step(DT, flat, { assist: 0 }); t += DT; }
  return perfCache[spec.id] = { t100: t, vmax: c.vmax * 3.6 };
}
// chaque mode n'accepte que sa catégorie de voitures (le contre-la-montre accepte tout)
const MODE_CATS = { course: ['street'], drift: ['drift'], touge: ['touge'], rallye: ['rally'] };
function autoCar(pref) { /*AUTOCAR-FN*/ // dernière voiture du mode si possible, sinon une voiture possédée et autorisée
  const al = allowedCats(), own = c => !window.ECO || !ECO.owns || ECO.owns('car_' + c.id), ok = c => c && al.includes(c.cat) && own(c);
  const last = CARS.find(c => c.id === store.get('lastcar_' + selMode.id, ''));
  return [last, selCar.cat === pref ? selCar : null].find(ok) || CARS.find(c => c.cat === pref && own(c)) || (ok(selCar) && selCar.cat !== 'fusee' ? selCar : null)
    || CARS.find(c => al.includes(c.cat) && c.cat !== 'fusee' && own(c)) || CARS.find(c => c.cat === pref) || selCar;
}
function allowedCats() { return [...(MODE_CATS[selMode.id] || CATS.map(c => c.id).filter(i => i !== 'fusee')), 'fusee']; } /*FUSEE*/
/*GLB-LOBBY*/ addEventListener('carmodel', e => { if (state === 'race' || !lobby) return; if (selCar && e.detail === selCar.id) { try { renderCars(); } catch (er) { try { showroomCar(); } catch (e2) { console.warn(e2); } } } const di = lobby.decorIds || []; if (di.includes(e.detail)) { try { lobby.decorCars(di.map(id => CARS.find(c => c.id === id))); } catch (er) { console.warn(er); } } }); // modèle 3D détaillé arrivé : on rafraîchit le garage
function renderCars() {
  $('cMode2').textContent = selMode.name; $('cMap').textContent = selMap.name;
  $('catTabs').innerHTML = allowedCats().flatMap(cat => (CLASSES[cat] || []).filter(k => CARS.some(c => c.cat === cat && c.cls === k.id)).map(k => ({ cat, k }))).map(({ cat, k }) => `<button data-c="${cat}" data-k="${k.id}" class="${cat === curCat && k.id === selCar.cls ? 'sel' : ''}" title="${k.d || ''}">${k.name}${window.ECO && ECO.clsLocked && ECO.clsLocked(cat, k.id) ? ' 🔒' : ''}</button>`).join('');
  for (const b of $('catTabs').children) b.onclick = () => { curCat = b.dataset.c; selCar = CARS.find(c => c.cat === curCat && c.cls === b.dataset.k && (!window.ECO || ECO.owns('car_' + c.id))) || CARS.find(c => c.cat === curCat && c.cls === b.dataset.k) || CARS.find(c => c.cat === curCat); selColor = selCar.color; renderCars(); }; /*AUTOCAR-TAB*/
  const sp = selCar, pf = carPerf(sp), list = CARS.filter(c => c.cat === curCat && c.cls === sp.cls), k = list.indexOf(sp);
  $('carName').textContent = sp.name; $('carSub').textContent = `${clsOf(sp).name} · ${k + 1} / ${list.length} · ${{ RWD: 'Propulsion', FWD: 'Traction', AWD: '4 roues motrices' }[sp.drive]}`;
  $('carDesc').textContent = sp.desc;
  if ($('carCredit')) $('carCredit').textContent = window.CarModels.credit ? window.CarModels.credit(sp.id) : '';
  const rows = [['Puissance', sp.hp / 650, sp.hp + ' ch'], ['Poids', 1 - (sp.kg - 900) / 900, sp.kg + ' kg'], ['0 à 100 km/h', 1 - (pf.t100 - 2.5) / 6, pf.t100.toFixed(1) + ' s'], ['Vitesse max', (pf.vmax - 180) / 170, Math.round(pf.vmax) + ' km/h'], ['Adhérence', (sp.grip - 0.9) / 0.27, Math.round(sp.grip * 100)], ['Sur terre', (sp.dirt - 0.65) / 0.35, Math.round(sp.dirt * 100)]];
  $('carStats').innerHTML = rows.map(([l, v, t]) => `<span>${l}</span><span class="bar"><i style="width:${clamp(v, 0.04, 1) * 100}%"></i></span><span>${t}</span>`).join('');
  $('swatches').innerHTML = COLORS.map(c => `<button style="background:${c}" data-c="${c}" class="${c === selColor ? 'sel' : ''}" aria-label="Couleur ${c}"></button>`).join('');
  for (const b of $('swatches').children) b.onclick = () => { selColor = b.dataset.c; renderCars(); };
  $('bUnimport').style.display = imported[selCar.id] ? '' : 'none';
  if ($('carChips')) $('carChips').innerHTML = [sp.hp + ' ch', sp.kg + ' kg', (sp.torque ? sp.torque + ' Nm' : ''), (sp.gears ? sp.gears.length + ' rapports' : ''), ({ i4: '4 cyl.', i4hi: '4 cyl. haut régime', i6: '6 en ligne', v6: 'V6', flat6: 'Flat 6', v8: 'V8', v10: 'V10', rotary: 'Rotatif' }[sp.engineType] || '') + (sp.turbo ? ' turbo' : '')].filter(Boolean).map(t => `<span class="chip">${t}</span>`).join('');
  document.documentElement.style.setProperty('--acc', window.Lobby3D.ACCENT[selMode ? selMode.id : 'none']);
  if (window.CourseLibre) try { CourseLibre.ui(selMode, selMap); } catch (e) { console.warn(e); } /*LIBRE-UI*/
  showroomCar();
}
function cycleCar(d) { const list = CARS.filter(c => c.cat === curCat && c.cls === selCar.cls); const k = (list.indexOf(selCar) + d + list.length) % list.length; selCar = list[k]; selColor = selCar.color; renderCars(); }
// import d'un modèle .glb pour la voiture sélectionnée
$('bImport').onclick = () => $('fImport').click();
$('fImport').onchange = e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  if (!THREE.GLTFLoader) { $('impInfo').textContent = 'Le chargeur de modèles n’a pas pu être chargé.'; return; }
  $('impInfo').textContent = 'Chargement de ' + f.name + '…';
  f.arrayBuffer().then(buf => new THREE.GLTFLoader().parse(buf, '', g => { imported[selCar.id] = g.scene; $('impInfo').textContent = 'Modèle importé pour ' + selCar.name + '. La physique reste celle de la voiture.'; dispatchEvent(new CustomEvent('carimport', { detail: { id: selCar.id, buf, scene: g.scene } })); /*NETMODEL*/ renderCars(); },
    err => { $('impInfo').textContent = 'Impossible de lire ce fichier (.glb attendu).'; }));
};
$('bUnimport').onclick = () => { delete imported[selCar.id]; $('impInfo').textContent = ''; renderCars(); dispatchEvent(new CustomEvent('carimport', { detail: { id: selCar.id, buf: null } })); /*NETMODEL*/ };
$('prevCar').onclick = () => cycleCar(-1); $('nextCar').onclick = () => cycleCar(1);
for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => show(b.dataset.back);
$('bGo').onclick = () => { try { if (selMode) store.set('lastcar_' + selMode.id, selCar.id); /*AUTOCAR-LAST*/ startRace(); } catch (e) { console.error(e); alertBox('Erreur au lancement : ' + e.message); } };
$('pResume').onclick = togglePause;
$('pRestart').onclick = () => { paused = false; $('oPause').classList.remove('on'); if (AU.ctx) AU.ctx.resume(); startRace(); };
$('pQuit').onclick = quitToMenu; $('eMenu').onclick = quitToMenu;
$('eRestart').onclick = () => { $('oEnd').classList.remove('on'); startRace(); };
// conseil « ça rame » : après quelques secondes sous 28 FPS, on propose de baisser d'un cran
function lagCheck(dt) {
  if (!GX.hint || lagS.off || lagS.shown >= 2 || raceT < 4 || paused) return; lagS.t += dt;
  if (fpsA < 28) lagS.low += dt; else lagS.low = Math.max(0, lagS.low - dt * 0.5);
  const lowest = GX.dens === 0 && GX.res <= 0.3;
  if (lagS.low > 5 && !lowest && !$('lagHint').classList.contains('on')) { lagS.shown++; lagS.low = 0;
    const p = GX.preset > 0 ? GX.preset - 1 : GX.preset < 0 ? Math.max(0, guessPreset(GPU) - 1) : 5;
    $('lagTxt').textContent = 'Ça rame (' + Math.round(fpsA) + ' FPS). Passer en « ' + PRESET_FR[p] + ' » ?'; $('lagYes').dataset.p = p; $('lagHint').classList.add('on');
    clearTimeout(lagS.to); lagS.to = setTimeout(() => $('lagHint').classList.remove('on'), 12000); }
}
function setPreset(p) { Object.assign(GX, GFX_PRESETS[p], { preset: p === 5 ? 0 : p }); }
$('lagYes').onclick = e => { const aa = GX.aa; setPreset(+e.currentTarget.dataset.p); GX.aa = aa; store.set('opts', S); applyQuality(); $('lagHint').classList.remove('on'); e.currentTarget.blur();
  flash('Graphismes : ' + presetName() + ' (complet au prochain départ)', 3500); };
$('lagNo').onclick = e => { lagS.off = 1; $('lagHint').classList.remove('on'); e.currentTarget.blur(); };
const GFX_IDS = { res: 'gRes', dyn: 'gDyn', shadow: 'gShadow', dist: 'gDist', dens: 'gDens', mat: 'gMat', refl: 'gRefl', fx: 'gFx', aa: 'gAa' };
function selVal(id, v) { const el = $(id); el.value = String(v); if (el.value !== String(v)) { let best = null, bd = 1e9; for (const o of el.options) { const d = Math.abs(+o.value - v); if (d < bd) { bd = d; best = o.value; } } el.value = best; } }
function formPreset() { for (let p = 0; p < GFX_PRESETS.length; p++) if (GFX_KEYS.every(k => +$(GFX_IDS[k]).value === GFX_PRESETS[p][k])) return p; return -1; }
function markPreset() { const p = formPreset(); for (const b of $('gPresets').children) b.classList.toggle('sel', +b.dataset.p === p); }
function fillPreset(p) { for (const k of GFX_KEYS) selVal(GFX_IDS[k], GFX_PRESETS[p][k]); markPreset(); }
for (const b of $('gPresets').children) if (+b.dataset.p >= 0) b.onclick = () => fillPreset(+b.dataset.p);
for (const k of GFX_KEYS) $(GFX_IDS[k]).onchange = markPreset;
$('gAuto').onclick = () => { const p = guessPreset(GPU); fillPreset(p); $('gGpu').textContent = 'Carte graphique : ' + gpuShort(GPU) + ' → conseillé : ' + PRESET_FR[p]; };
for (const b of $('oTabs').children) b.onclick = () => { for (const x of $('oTabs').children) x.classList.toggle('sel', x === b); $('tabG').hidden = b.dataset.t !== 'g'; $('tabC').hidden = b.dataset.t !== 'c'; $('tabV').hidden = b.dataset.t !== 'v'; };
for (let i = 0; i < 4; i++) $('fov' + i).oninput = () => { $('fovV' + i).textContent = $('fov' + i).value + '°'; };
function openOpts() { $('gGpu').textContent = 'Carte graphique : ' + gpuShort(GPU) + ' · ' + (navigator.hardwareConcurrency || '?') + ' cœurs';
  for (const k of GFX_KEYS) selVal(GFX_IDS[k], GX[k]); $('gCap').value = GX.cap; $('gHint').value = GX.hint; markPreset();
  $('gNote').textContent = (state === 'menu' ? 'Les ombres, le décor et les matériaux changent au prochain départ.' : 'Résolution, distance et limite FPS changent tout de suite ; ombres, décor et matériaux au prochain départ.') + ' L\'anticrénelage change au prochain chargement de la page.';
  $('oGear').value = S.gear; $('oAssist').value = S.assist; $('oDiff').value = S.diff >= 0.97 ? '1.0' : S.diff <= 0.9 ? '0.86' : '0.94'; /*IA-DIFF*/ $('oSound').value = S.sound; $('oMusic').value = S.music; $('oAbs').value = S.abs; $('oTc').value = S.tc; $('oFps').value = S.fps; for (let i = 0; i < 4; i++) { $('fov' + i).value = S.fov[i]; $('fovV' + i).textContent = S.fov[i] + '°'; } $('oOpts').classList.add('on'); }
$('bOpts').onclick = openOpts; $('pOpts').onclick = openOpts;
$('oClose').onclick = () => { const oldLQ = lobbyQ(), oldMat = GX.mat, oldSh = GX.shadow;
  for (const k of GFX_KEYS) GX[k] = +$(GFX_IDS[k]).value; GX.preset = formPreset(); if (GX.preset === 5) GX.preset = 0; GX.cap = +$('gCap').value; GX.hint = +$('gHint').value; GX.auto = false; S.qual = lobbyQ();
  if ((oldSh === 1) !== (GX.shadow === 1)) renderer.shadowMap.type = GX.shadow === 1 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  if (state === 'menu' && (oldLQ !== lobbyQ() || oldMat !== GX.mat || (oldSh === 1) !== (GX.shadow === 1))) { try { const old = showroom; matCache.clear(); showroom = buildShowroom(); showroomCar(); disposeScene(old); show(curView); } catch (e) { console.warn(e); } }
  S.gear = $('oGear').value; S.assist = +$('oAssist').value; S.diff = +$('oDiff').value || 0.94; /*IA-DIFF*/ S.sound = +$('oSound').value; { const om = S.music; S.music = +$('oMusic').value; if (om !== S.music && (state === 'race' || state === 'done')) musicGo(); } S.abs = +$('oAbs').value; S.tc = +$('oTc').value; S.fps = +$('oFps').value; for (let i = 0; i < 4; i++) S.fov[i] = +$('fov' + i).value;
  store.set('opts', S); applyQuality(); if (player) { player.auto = S.gear === 'auto'; player.abs = !!S.abs; player.tc = !!S.tc; } if (!S.sound && AU.ctx) audioUpdate(null, 0, false); $('oOpts').classList.remove('on'); };
$('bKeys').onclick = () => $('oKeys').classList.add('on'); $('kClose').onclick = () => $('oKeys').classList.remove('on');
function alertBox(t) { $('eTitle').textContent = 'Oups'; $('eBody').textContent = t; $('oEnd').classList.add('on'); }
{ let px = null; canvas.addEventListener('pointerdown', e => { if (state !== 'menu') return; px = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (er) {} document.body.classList.add('grab'); });
  canvas.addEventListener('pointermove', e => { if (state !== 'menu') return; if (px != null) { lobby.drag(e.clientX - px); px = e.clientX; } });
  const up = () => { if (px != null) { px = null; lobby.release(); document.body.classList.remove('grab'); } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  addEventListener('pointermove', e => { if (state === 'menu' && lobby && e.pointerType === 'mouse') lobby.pointer(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }); }
document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('#bNet'); if (b && curView === 'sMain' && hoverAccent !== 'net') { hoverAccent = 'net'; hoverMode = { id: 'net', name: 'Multijoueur', desc: 'Crée un salon et roule avec tes potes.' }; lobbyInfo(); } else if (!b && hoverAccent === 'net' && curView === 'sMain') { hoverAccent = null; hoverMode = null; lobbyInfo(); } });
addEventListener('keydown', e => { if (state === 'menu' && e.code === 'Escape') { for (const o of document.querySelectorAll('.over')) o.classList.remove('on'); } });

// démarrage
makeTextures(); applyQuality(); showroom = buildShowroom(); renderModes(); showroomCar(); show('sMain');
if (window.CarLoad) CarLoad.boot(); else $('boot').remove(); /*CHARGEMENT*/
requestAnimationFrame(frame);
window.__game = { /*REPLAY*/ render: () => renderer.render(scene, camera), get renderer() { return renderer; }, get map() { return map; }, get skyMesh() { return skyMesh; }, get sun() { return sun; }, get headL() { return headL; }, emitSmoke, updateFx(d) { updateFx(d); updateSplash(d); }, get camMode() { return camMode; }, set camMode(v) { camMode = v; }, camReset() { hoodS.init=false;hoodS.lvx=null; if (cockMesh) { cockpitShow(false); cockMesh = null; } }, camera, get cars() { return cars; }, get track() { return track; }, get player() { return player; }, startRace, setSel(m, mp, c) { selMode = MODES.find(x => x.id === m); selMap = MAPS.find(x => x.id === mp); selCar = CARS.find(x => x.id === c); selColor = selCar.color; }, carPerf, keys, Track, MAPS, scene: () => scene, autoCar: () => autoCar(selCar.cat), /*AUTOCAR-API*/
  roadTex,
  citySound(car){
    if((AU.cityCar||null)===car)return;
    if(car){initAudio();if(AU.ctx?.state==='suspended')AU.ctx.resume();}
    if(AU.engSnd){AU.engSnd.dispose();AU.engSnd=null;}
    AU.cityCar=car;AU.cityActive=false;
    if(car&&AU.ctx&&window.EngineSound){
      try{AU.engSnd=new EngineSound.EngineSound(AU.ctx,AU.master,car.spec);}catch(err){console.warn('Moteur',err);}
    }
    if(!car)audioUpdate(null,0,false);
  },
  cityCar(spec,color){
    const c=new Car(window.Tuning?Tuning.spec(spec,{id:'libre'}):spec,color,true);
    c.mesh=makeCarMesh(c);return c;
  },
  get driveOptions(){return {assist:S.assist,analog:false,drift:false,sound:S.sound};},
  get driveView(){return CAM_FR[camMode];},
  driveZoom:fovStep,
  driveFov(c){return S.fov[camMode]+clamp(c.speed/80,0,1)*(camMode===3?3:camMode===2?5:16);},
  cityCamera(c,dt){
    if(camMode===3)cockpitCam(c,dt);else hoodCamera(c,dt);
    camera.position.copy(camPos);camera.lookAt(camLook);
  },
  lagS, GX, get state() { return state; }, get raceT() { return raceT; }, get cdT() { return cdT; }, set cdT(v) { cdT = v; }, get raceId() { return raceId; }, get au() { return AU; }, get lobby() { return lobby; }, get paused() { return paused; }, get net() { return NETH; }, flash: (t, d) => flash(t, d), /*FUSEE-API*/ get sess() { return sess; }, get mode() { return mode; },
  sel: () => ({ mode: selMode, map: selMap, car: selCar, color: selColor }), setMode(m, mp) { selMode = MODES.find(x => x.id === m) || selMode; selMap = MAPS.find(x => x.id === mp) || selMap; },
  setCar(c, col) { const s = CARS.find(x => x.id === c); if (s) { selCar = s; curCat = s.cat; selColor = col || s.color; } }, openGarage, show, showResults, quitToMenu, CARS, MODES, Car, allowedCats,
  sim(sec) { cdT = 0; let t = 0; while (t < sec) { physicsStep(DT); raceT += DT; raceLogic(DT); driftScore(DT); t += DT; } return raceT; } };
})();
