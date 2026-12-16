// Asphalte & Poussière : aperçu 3D des voitures dans la boutique.
// Une seule scène WebGL hors écran rend une vignette (vrai modèle 3D allégé) pour chaque voiture, à la demande (quand la carte
// devient visible), puis la garde en mémoire. Au survol d'une carte, la voiture tourne sur elle-même avec le modèle détaillé.
// API : CarPreview.fill(conteneur) remplit tous les éléments [data-prev="<id voiture>"].
(() => {
'use strict';
const G = window.__game, CM = window.CarModels, D = window.GAME_DATA;
if (!G || !CM || !D || !window.THREE) return;
const W = 480, H = 270;
let R = null, scene = null, cam = null, shadow = null;
const thumbs = {}, pending = {};
const css = document.createElement('style');
css.textContent = `.cprev{position:relative;aspect-ratio:16/9;border-radius:6px;overflow:hidden;background:radial-gradient(ellipse at 50% 70%,#3a3f4a 0%,#191b20 62%,#0e0f12 100%);margin:-2px -2px 2px}
.cprev img,.cprev canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.cprev:not(.ok)::after{content:'';position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border-radius:50%;border:3px solid rgba(255,255,255,.15);border-top-color:#ffcc33;animation:scSpin .8s linear infinite}
.sitem.car:hover .cprev{box-shadow:inset 0 0 0 1px rgba(255,204,51,.45)}
.cprev.spin img{opacity:0}
.aprev.aart{height:auto;aspect-ratio:16/9;background:#07080b;margin:-2px -2px 2px;transition:box-shadow .2s}
.aprev.aart>*{display:none}.aprev.aart>img,.aprev.aart>canvas{display:block;position:absolute;inset:0;width:100%;height:100%}
.aprev.aart:not(.ok)::after{content:'';position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border-radius:50%;border:3px solid rgba(255,255,255,.15);border-top-color:var(--ac);animation:scSpin .8s linear infinite}
.sitem:hover .aprev.aart{box-shadow:0 0 0 1px var(--ac),0 0 18px -4px var(--ac)}
.aprev.aart.spin>img{opacity:0}`;
document.head.appendChild(css);

function init() {
  if (R) return true;
  try { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return false; }
  R.setPixelRatio(1); R.setSize(W, H); R.outputEncoding = THREE.sRGBEncoding;
  if (THREE.ACESFilmicToneMapping) { R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; }
  R.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  try { scene.environment = CM.makeEnv(R, '#cfd8e6', '#2a2d33', '#ffffff', true); } catch (e) {}
  scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 7, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd4ff, 0.7); rim.position.set(-5, 3, -6); scene.add(rim);
  // ombre de contact douce sous la voiture
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  cam = new THREE.PerspectiveCamera(28, W / H, 0.1, 100);
  return true;
}
const models = {};
async function model(id, hi, paint) {
  const k = id + (hi ? '' : '_lo') + (paint || ''); if (models[k]) return models[k];
  const spec = D.CARS.find(c => c.id === id); if (!spec) return null;
  await CM.loadGLB(id, !hi).catch(() => null);
  const car = new G.Car(spec, spec.color, false);
  const root = CM.build(spec, paint || spec.color, { a: car.a, b: car.b, tw: car.P.tw, R: car.P.R, lo: !hi });
  const box = new THREE.Box3().setFromObject(root), y0 = box.min.y;
  const holder = new THREE.Group(); root.position.y = -y0; holder.add(root);
  const b2 = new THREE.Box3().setFromObject(holder), size = b2.getSize(new THREE.Vector3());
  return models[k] = { holder, L: Math.max(size.z, size.x), Hh: size.y };
}
function frame(m, yaw, zoom = 1) {
  for (const o of [...scene.children]) if (o.userData.car) scene.remove(o);
  m.holder.userData.car = 1; m.holder.rotation.y = yaw; scene.add(m.holder);
  shadow.scale.set(m.L * 0.62, m.L * 1.12, 1); shadow.rotation.z = yaw; shadow.position.y = 0.005;
  const d = m.L * 1.3 * zoom; cam.position.set(Math.sin(0.62) * d, m.Hh * 0.9 + d * 0.2, Math.cos(0.62) * d); cam.lookAt(0, m.Hh * 0.38, 0);
  R.render(scene, cam);
}
function thumb(id) {
  if (thumbs[id]) return Promise.resolve(thumbs[id]);
  if (pending[id]) return pending[id];
  return pending[id] = (async () => {
    if (!init()) return null;
    const m = await model(id, false); if (!m) return null;
    frame(m, 0.35);
    const url = R.domElement.toDataURL('image/png');
    return thumbs[id] = url;
  })().catch(e => { console.warn('[aperçu]', id, e); return null; });
}
// une seule rotation à la fois (survol). La vignette fixe est masquée dès la 1re image de la rotation.
let spin = null;
function startSpin(el, id) {
  stopSpin(); if (!init()) return;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; el.appendChild(cv);
  const ctx = cv.getContext('2d'); const s = spin = { el, cv, yaw: 0.35, alive: true, t0: performance.now() };
  (async () => {
    let m = await model(id, false); if (!s.alive) return;
    model(id, true).then(mh => { if (mh && s.alive) m = mh; });
    const loop = now => { if (!s.alive) return; s.yaw = 0.35 + (now - s.t0) / 1000 * 0.9; frame(m, s.yaw); ctx.clearRect(0, 0, W, H); ctx.drawImage(R.domElement, 0, 0); el.classList.add('spin'); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  })();
}
function stopSpin() { if (!spin) return; spin.alive = false; spin.cv.remove(); spin.el.classList.remove('spin'); if (spin.stop) spin.stop(); spin = null; }
// file : une vignette à la fois pour ne pas bloquer l'interface
const queue = []; let busy = false;
async function pump() { if (busy) return; busy = true; while (queue.length) { const [el, id] = queue.shift(); if (!el.isConnected) continue; const u = await thumb(id); if (u && el.isConnected) show(el, u); await new Promise(r => setTimeout(r, 16)); } busy = false; }
function show(el, u) { if (el.querySelector('img')) return; const im = new Image(); im.alt = ''; im.src = u; el.prepend(im); el.classList.add('ok'); }
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); queue.push([e.target, e.target.dataset.prev]); pump(); } }, { rootMargin: '200px' }) : null;
function fill(root) {
  for (const el of root.querySelectorAll('[data-prev]')) {
    const id = el.dataset.prev;
    if (thumbs[id]) show(el, thumbs[id]); else if (io) io.observe(el); else { queue.push([el, id]); pump(); }
    const card = el.closest('.sitem') || el;
    card.addEventListener('mouseenter', () => startSpin(el, id));
    card.addEventListener('mouseleave', () => { if (spin && spin.el === el) stopSpin(); });
  }
  try { fillAuras(root); } catch (e) { console.warn('[aperçu aura]', e); }
}
// ======================= Illustrations des auras (boutique) =======================
// Chaque aura a son affiche : ta voiture (celle du garage) entourée de la vraie aura (coque lumineuse, néon au sol),
// sur un décor propre à l'aura (éclairs, braises, brume, grille néon, écailles de jade, rayons d'or, prisme).
// Au survol, l'affiche s'anime et la voiture tourne. Remplace l'ancien dessin CSS (.aprev) sans toucher à eco.js.
const AVS = `uniform float th; varying float vF; varying vec3 vW; void main(){ vec3 p = position + normal * th; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
  vec4 mv = viewMatrix * w; vec3 n = normalize(normalMatrix * normal); vec3 v = normalize(-mv.xyz); vF = 1.0 - abs(dot(n, v)); gl_Position = projectionMatrix * mv; }`;
const AFS = `uniform vec3 col; uniform float k; uniform float rb; uniform float t; varying float vF; varying vec3 vW;
  void main(){ vec3 c = col; if (rb > 0.5) { float h = fract(vW.x * 0.16 + vW.y * 0.3 + vW.z * 0.11 + t); c = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
  float a = clamp(pow(vF, 2.5) * k + 0.06, 0.0, 1.0); gl_FragColor = vec4(c * a, a); }`;
const AU = { col: { value: new THREE.Color() }, k1: { value: 1 }, k2: { value: 0.5 }, rb: { value: 0 }, t: { value: 0 } };
let padTex = null;
function auraRig(m) {
  if (m.rig) return m.rig;
  const shells = [], meshes = [], ws = new THREE.Vector3();
  m.holder.updateMatrixWorld(true);
  m.holder.traverse(o => { if (o.isMesh && o.visible && o.geometry && o.geometry.attributes.normal && o.geometry.attributes.position.count > 20) meshes.push(o); });
  for (const o of meshes) {
    o.getWorldScale(ws); const sc = Math.max(1e-4, (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3);
    for (const [th, kk] of [[0.006, AU.k1]]) { // pellicule fine, comme en course
      const mat = new THREE.ShaderMaterial({ uniforms: { th: { value: th / sc }, col: AU.col, k: kk, rb: AU.rb, t: AU.t }, vertexShader: AVS, fragmentShader: AFS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const s = new THREE.Mesh(o.geometry, mat); s.renderOrder = 5; s.frustumCulled = false; s.visible = false; o.add(s); shells.push(s);
    }
  }
  if (!padTex) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); padTex = new THREE.CanvasTexture(c); }
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: padTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pad.scale.set(m.L * 0.95, 1, m.L * 1.4); pad.position.y = 0.02; pad.visible = false; pad.renderOrder = 4; m.holder.add(pad);
  return m.rig = { shells, pad };
}
function auraOn(m, A, t, on) {
  const r = auraRig(m); for (const s of r.shells) s.visible = on; r.pad.visible = on; shadow.visible = !on;
  if (!on) return;
  const pulse = 0.9 + 0.1 * Math.sin(t * 5);
  AU.col.value.set(A.col); AU.rb.value = A.rainbow ? 1 : 0; AU.t.value = t * 0.25; AU.k1.value = 0.9 * pulse;
  r.pad.material.color.set(A.rainbow ? hsl(t * 90) : A.col); r.pad.material.opacity = 0.35;
}
const hsl = (h, l = 60) => `hsl(${((h % 360) + 360) % 360},100%,${l}%)`;
const rgba = (hex, a) => { const c = new THREE.Color(hex); return `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${a})`; };
// pseudo-hasard stable : l'affiche fixe est toujours la même
const hr = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function bolt(g, x, y, len, ang, seed, w) {
  g.beginPath(); g.moveTo(x, y); let px = x, py = y; const n = 9;
  for (let i = 1; i <= n; i++) { const d = len * i / n, j = (hr(seed + i) - 0.5) * len * 0.22; px = x + Math.cos(ang) * d - Math.sin(ang) * j; py = y + Math.sin(ang) * d + Math.cos(ang) * j; g.lineTo(px, py);
    if (i === 4 && w > 1.5) { const a2 = ang + (hr(seed + 40) - 0.5) * 1.4; g.moveTo(px, py); g.lineTo(px + Math.cos(a2) * len * 0.3, py + Math.sin(a2) * len * 0.3); g.moveTo(px, py); } }
  g.lineWidth = w; g.stroke();
}
function bg(g, A, t) {
  const c = A.rainbow ? hsl(t * 60) : A.col;
  g.globalCompositeOperation = 'source-over';
  let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#05060a'); gr.addColorStop(1, '#0d0f14'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  gr = g.createRadialGradient(W / 2, H * 0.62, 10, W / 2, H * 0.62, W * 0.62); gr.addColorStop(0, rgba(c, 0.42)); gr.addColorStop(0.45, rgba(c, 0.12)); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  const id = A.id;
  if (id === 'eclair') { // éclairs qui zèbrent le ciel
    g.strokeStyle = rgba(c, 0.85); g.shadowColor = c; g.shadowBlur = 14; g.lineJoin = 'miter';
    const fl = Math.floor(t * 7);
    for (let i = 0; i < 4; i++) { const s = i * 13 + (t ? fl % 5 : 0) * 101; if (t && hr(s) < 0.35) continue; bolt(g, 40 + i * 130 + hr(s + 3) * 40, -10, 150 + hr(s + 5) * 60, 1.2 + (hr(s + 7) - 0.5) * 0.6, s, i % 2 ? 2.2 : 1.4); }
    g.shadowBlur = 0;
  } else if (id === 'braise') { // fournaise et braises qui montent
    gr = g.createLinearGradient(0, H, 0, H * 0.35); gr.addColorStop(0, 'rgba(255,90,20,.55)'); gr.addColorStop(0.5, 'rgba(255,40,10,.15)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { const x = (hr(i) * W + Math.sin(t * 1.5 + i) * 10) % W, y = H - ((hr(i + 99) * H * 1.2 + t * (25 + hr(i + 7) * 50)) % (H * 1.1)), r = 0.8 + hr(i + 3) * 2.2;
      g.fillStyle = `rgba(255,${120 + hr(i + 5) * 120 | 0},40,${0.35 + 0.6 * hr(i + 11)})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  } else if (id === 'spectre') { // brume fantôme
    for (let i = 0; i < 7; i++) { const y = H * (0.25 + i * 0.1), ph = t * 0.6 + i * 1.3; g.strokeStyle = `rgba(220,235,255,${0.07 + 0.05 * hr(i)})`; g.lineWidth = 10 + hr(i + 4) * 18;
      g.beginPath(); for (let x = -20; x <= W + 20; x += 20) { const yy = y + Math.sin(x * 0.012 + ph) * 16 + Math.sin(x * 0.031 - ph * 1.4) * 7; x < 0 ? g.moveTo(x, yy) : g.lineTo(x, yy); } g.stroke(); }
    for (let i = 0; i < 26; i++) { const x = hr(i + 50) * W, y = hr(i + 80) * H * 0.7, a = 0.2 + 0.5 * Math.abs(Math.sin(t * 2 + i)); g.fillStyle = `rgba(235,245,255,${a})`; g.fillRect(x, y, 1.4, 1.4); }
  } else if (id === 'neon') { // grille néon façon synthwave
    const hz = H * 0.58; g.strokeStyle = rgba(c, 0.55); g.lineWidth = 1.2; g.shadowColor = c; g.shadowBlur = 8;
    for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(W / 2 + i * 14, hz); g.lineTo(W / 2 + i * 120, H + 4); g.stroke(); }
    for (let i = 0; i < 9; i++) { const f = ((i + (t * 0.8) % 1) / 9), y = hz + (H - hz) * f * f; g.globalAlpha = Math.min(1, f * 2.2); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.globalAlpha = 1; g.shadowBlur = 0;
    gr = g.createLinearGradient(0, hz - 50, 0, hz); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, rgba(c, 0.35)); g.fillStyle = gr; g.fillRect(0, hz - 50, W, 50);
    g.fillStyle = rgba('#ff5cc8', 0.22); g.beginPath(); g.arc(W / 2, hz, 62, Math.PI, 0); g.fill();
  } else if (id === 'jade') { // écailles de dragon
    g.strokeStyle = rgba(c, 0.22); g.lineWidth = 1.2; const r = 18;
    for (let y = 0, row = 0; y < H + r; y += r * 0.75, row++) for (let x = (row % 2) * r; x < W + r; x += r * 2) {
      const d = Math.hypot(x - W / 2, y - H * 0.6) / W, a = Math.max(0, 0.9 - d * 1.6) * (0.6 + 0.4 * Math.sin(t * 3 - d * 14)); g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0.15, Math.PI - 0.15); g.stroke(); }
    g.globalAlpha = 1;
    g.strokeStyle = rgba(c, 0.5); g.lineWidth = 3; g.shadowColor = c; g.shadowBlur = 12; g.beginPath(); // silhouette de dragon qui serpente
    for (let x = -10; x <= W + 10; x += 8) { const y = H * 0.3 + Math.sin(x * 0.02 + t * 1.2) * 28 + Math.sin(x * 0.007) * 20; x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.shadowBlur = 0;
  } else if (id === 'or') { // rayons de gloire + paillettes
    g.save(); g.translate(W / 2, H * 0.6); g.rotate(t * 0.15);
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; g.fillStyle = i % 2 ? 'rgba(255,204,51,.10)' : 'rgba(255,230,140,.06)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, W, a, a + Math.PI / 18); g.fill(); }
    g.restore();
    for (let i = 0; i < 30; i++) { const x = hr(i + 200) * W, y = hr(i + 300) * H, s = (1.5 + hr(i + 400) * 3.5) * (0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i * 1.7))); star(g, x, y, s, 'rgba(255,228,120,.9)'); }
  } else if (id === 'prisme') { // faisceaux arc-en-ciel réfractés
    for (let i = 0; i < 7; i++) { const y0 = H * 0.15 + i * 8, h0 = 360 / 7 * i + t * 60; g.fillStyle = `hsla(${h0 % 360},100%,60%,.16)`; g.beginPath(); g.moveTo(-10, H * 0.3); g.lineTo(W + 10, y0 - 40 + i * 26); g.lineTo(W + 10, y0 - 22 + i * 26); g.closePath(); g.fill(); }
    for (let i = 0; i < 24; i++) star(g, hr(i + 500) * W, hr(i + 600) * H, 1.5 + 2.5 * Math.abs(Math.sin(t * 2.5 + i)), `hsla(${(i * 40 + t * 80) % 360},100%,75%,.9)`);
  }
  // lignes de vitesse
  for (let i = 0; i < 14; i++) { const y = H * (0.3 + hr(i + 700) * 0.55), L = 40 + hr(i + 800) * 110, x = ((hr(i + 900) * (W + L) - t * (220 + hr(i) * 200)) % (W + L) + W + L) % (W + L) - L;
    gr = g.createLinearGradient(x, 0, x + L, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, rgba(A.rainbow ? hsl(i * 50 + t * 80) : c, 0.35)); g.fillStyle = gr; g.fillRect(x, y, L, 1.3); }
  g.globalCompositeOperation = 'source-over';
}
function star(g, x, y, s, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - s * 2.2); g.quadraticCurveTo(x, y, x + s * 2.2, y); g.quadraticCurveTo(x, y, x, y + s * 2.2); g.quadraticCurveTo(x, y, x - s * 2.2, y); g.quadraticCurveTo(x, y, x, y - s * 2.2); g.fill(); }
function fg(g, A, t) {
  const c = A.rainbow ? hsl(t * 60) : A.col;
  g.globalCompositeOperation = 'lighter';
  if (A.spark) for (let i = 0; i < 26; i++) { const life = ((hr(i + 1000) + t * 0.9) % 1), x = W * 0.3 + hr(i + 1100) * W * 0.4 + (hr(i + 1200) - 0.5) * 160 * life, y = H * 0.78 - life * (60 + hr(i + 1300) * 90) + life * life * 70;
    g.fillStyle = A.rainbow ? hsl(i * 37 + t * 90, 70) : 'rgba(255,236,170,1)'; g.globalAlpha = (1 - life) * 0.9; g.beginPath(); g.arc(x, y, 1.2 + (1 - life) * 1.4, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  // vignette + liseré bas couleur de l'aura
  let gr = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, rgba(c, 0.9)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, H - 3, W, 3);
}
const posters = {}, ppend = {}, PAINT = '#1a1c22', YAW = -0.2; // carrosserie sombre : l'aura ressort mieux
let art = null;
function artCanvas() { if (!art) { art = document.createElement('canvas'); art.width = W; art.height = H; } return art; }
function auraFrame(g, m, A, t, yaw) {
  bg(g, A, t); auraOn(m, A, t, true); frame(m, yaw, 0.96); auraOn(m, A, t, false);
  // halo autour de la silhouette (ombre portée colorée du rendu), puis la voiture nette par-dessus
  g.save(); g.shadowColor = A.rainbow ? hsl(t * 60 + 200) : A.col; g.shadowBlur = 9; g.globalAlpha = 0.55; g.drawImage(R.domElement, 0, 0); g.restore();
  g.drawImage(R.domElement, 0, 0); fg(g, A, t);
}
function showCar() { const s = G.sel && G.sel(); return (s && s.car && s.car.id) || 'kaze'; }
function poster(A, carId) {
  const k = A.id + '|' + carId; if (posters[k]) return Promise.resolve(posters[k]); if (ppend[k]) return ppend[k];
  return ppend[k] = (async () => {
    if (!init()) return null; const m = await model(carId, false, PAINT); if (!m) return null;
    const c = artCanvas(), g = c.getContext('2d'); auraFrame(g, m, A, 0, YAW);
    return posters[k] = c.toDataURL('image/jpeg', 0.9);
  })().catch(e => { console.warn('[aperçu aura]', A.id, e); return null; });
}
function auraSpin(el, A, carId) {
  stopSpin(); if (!init()) return;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; el.appendChild(cv);
  const g = cv.getContext('2d'), s = spin = { el, cv, alive: true, t0: performance.now() };
  (async () => {
    const m = await model(carId, false, PAINT); if (!s.alive || !m) return;
    const loop = now => { if (!s.alive) return; const t = (now - s.t0) / 1000; auraFrame(g, m, A, t, YAW + t * 0.7); el.classList.add('spin'); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  })();
}
function auraOf(el) {
  const AUR = window.ECO && ECO.AURAS; if (!AUR) return null; const card = el.closest('.sitem'); if (!card) return null;
  const b = card.querySelector('[data-eq],[data-buy^="aura_"]'), id = b && (b.dataset.eq || (b.dataset.buy || '').slice(5));
  const h = card.querySelector('h3'), nm = h && h.textContent.trim();
  return AUR.find(a => a.id === id) || AUR.find(a => a.name === nm) || null;
}
const aq = []; let abusy = false;
async function apump() { if (abusy) return; abusy = true; while (aq.length) { const [el, A, carId] = aq.shift(); if (!el.isConnected) continue; const u = await poster(A, carId); if (u && el.isConnected) show(el, u); await new Promise(r => setTimeout(r, 16)); } abusy = false; }
function fillAuras(root) {
  const carId = showCar();
  for (const el of root.querySelectorAll('.aprev')) {
    const A = auraOf(el); if (!A) continue;
    el.classList.add('aart'); const k = A.id + '|' + carId;
    if (posters[k]) show(el, posters[k]); else { aq.push([el, A, carId]); apump(); }
    const card = el.closest('.sitem');
    card.addEventListener('mouseenter', () => auraSpin(el, A, carId));
    card.addEventListener('mouseleave', () => { if (spin && spin.el === el) stopSpin(); });
  }
}
window.CarPreview = { fill, thumb, poster };
})();
