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
.sitem.car:hover .cprev{box-shadow:inset 0 0 0 1px rgba(255,204,51,.45)}`;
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
async function model(id, hi) {
  const k = id + (hi ? '' : '_lo'); if (models[k]) return models[k];
  const spec = D.CARS.find(c => c.id === id); if (!spec) return null;
  await CM.loadGLB(id, !hi).catch(() => null);
  const car = new G.Car(spec, spec.color, false);
  const root = CM.build(spec, spec.color, { a: car.a, b: car.b, tw: car.P.tw, R: car.P.R, lo: !hi });
  const box = new THREE.Box3().setFromObject(root), y0 = box.min.y;
  const holder = new THREE.Group(); root.position.y = -y0; holder.add(root);
  const b2 = new THREE.Box3().setFromObject(holder), size = b2.getSize(new THREE.Vector3());
  return models[k] = { holder, L: Math.max(size.z, size.x), Hh: size.y };
}
function frame(m, yaw) {
  for (const o of [...scene.children]) if (o.userData.car) scene.remove(o);
  m.holder.userData.car = 1; m.holder.rotation.y = yaw; scene.add(m.holder);
  shadow.scale.set(m.L * 0.62, m.L * 1.12, 1); shadow.rotation.z = yaw; shadow.position.y = 0.005;
  const d = m.L * 1.3; cam.position.set(Math.sin(0.62) * d, m.Hh * 0.9 + d * 0.2, Math.cos(0.62) * d); cam.lookAt(0, m.Hh * 0.38, 0);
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
// une seule rotation à la fois (survol)
let spin = null;
function startSpin(el, id) {
  stopSpin(); if (!init()) return;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; el.appendChild(cv);
  const ctx = cv.getContext('2d'); const s = spin = { el, cv, yaw: 0.35, alive: true, t0: performance.now() };
  (async () => {
    let m = await model(id, false); if (!s.alive) return;
    model(id, true).then(mh => { if (mh) m = mh; });
    const loop = now => { if (!s.alive) return; s.yaw = 0.35 + (now - s.t0) / 1000 * 0.9; frame(m, s.yaw); ctx.clearRect(0, 0, W, H); ctx.drawImage(R.domElement, 0, 0); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  })();
}
function stopSpin() { if (!spin) return; spin.alive = false; spin.cv.remove(); spin = null; }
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
}
window.CarPreview = { fill, thumb };
})();
