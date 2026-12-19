// Asphalte & Poussière — mode FREEROAM : à pied dans le garage du lobby puis dans la ville (ville.js), en 1re ou 3e personne.
// Marcher (ZQSD/WASD/flèches), sprinter (Maj), sauter (Espace), s'accroupir (C), vue 1re/3e personne (V), perso (P).
// Branché sur la boucle de game.js par une seule ligne (/*FREEROAM*/) : Freeroam.frame(dt, camera, renderer)
// rend la scène du lobby (+ la ville accrochée dedans) avec la caméra du joueur et renvoie true quand le mode est actif.
// Personnage adulte de 1,85 m ; visage = photo du joueur (recadrée sur les yeux, MediaPipe FaceDetector si disponible),
// enregistrée dans localStorage « ap_perso ».
(function () {
'use strict';
const G = window.__game; if (!G || !window.THREE) return;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const lowQ = () => !!(G.GX && G.GX.dens === 0);

// ---------- réglages du personnage (adulte 1,85 m) ----------
const P = { r: 0.3, hS: 1.85, hC: 1.25, eyeS: 1.72, eyeC: 1.12, walk: 3.2, run: 6.2, crouch: 1.5, g: 22, jumpV: 5.6, step: 0.4, airStep: 0.25, sens: 0.0022 };
const SPAWN = { x: -2.2, z: 8.4, yaw: 0.18 };
const HIP = 0.96, HX = 0.093, HY = 0.12, HZ = 0.105; // hanches ; demi-axes de la tête
// visage : la texture couvre FW × FH mètres de la face avant de la tête, yeux au centre
const FTW = 256, FTH = 320, FW = 0.18, FH = FW * FTH / FTW;
const EYE_Y = FTH / 2, EYE_D = 0.063 / FW * FTW, EYE_L = FTW / 2 - EYE_D / 2, EYE_R = FTW / 2 + EYE_D / 2;

// ---------- état ----------
const S = { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.05, c: 0, ground: true, gId: null, coyote: 0, jumpQ: 0,
  dist: 0, stepD: 0, eyeY: P.eyeS, fov: 72, tp: false, tpK: 0, locked: false, prompt: '', bob: 0, landK: 0, lastSpin: null, moveK: 0, inside: true, camD: 2.6, onFoot: true };
const keys = {};

// ---------- apparence (sauvegardée) ----------
const DEF_LOOK = { src: null, fit: null, skin: '#c99474', hair: '#2b1d14', hat: 'cap', jacket: '#2f9e64', pants: '#2b2f3a' };
const LOOK_KEY = 'ap_perso';
function loadLook() { try { const o = JSON.parse(localStorage.getItem(LOOK_KEY) || 'null'); return Object.assign({}, DEF_LOOK, o || {}); } catch (e) { return Object.assign({}, DEF_LOOK); } }
function saveLook(l) { try { localStorage.setItem(LOOK_KEY, JSON.stringify(l)); return true; } catch (e) { return false; } }
let LOOK = loadLook();

// ---------- interface ----------
const css = document.createElement('style'); css.textContent = `
#sHome .big2{gap:9px}#sHome .big2 .hb{padding:10px 16px}#sHome .big2 .hb h3{font-size:34px}#sHome .big2 .hb svg{width:46px;height:46px}#sHome .big2 .hb p{font-size:13px}
@media (max-height:780px){#sHome .big2 .hb p{display:none}#sHome .big2 .hb{grid-template-columns:52px 1fr}#sHome .big2 .hb svg{grid-row:auto}}
#sHome .hb.free{--acc:#35d07f;background:linear-gradient(90deg,rgba(53,208,127,.14),#26282e 60%)}
#sHome .hb.free em{font-style:normal;font-size:11px;letter-spacing:.12em;background:var(--acc);color:#0b0c0f;padding:2px 6px;margin-left:8px;vertical-align:middle;border-radius:2px}
body[data-view=sFree] #scBadge,body[data-view=sFree] #lobbyTag,body[data-view=sFree] #lobbyHint{display:none!important}
#frHud{position:fixed;inset:0;pointer-events:none;z-index:40;display:none;font-family:Barlow,system-ui,sans-serif;color:#fff}
body[data-view=sFree] #frHud{display:block}
#frHud .cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 0 1.5px rgba(0,0,0,.45);transition:opacity .2s}
#frHud .tag{position:absolute;left:22px;top:18px;font:italic 800 26px/1 "Barlow Condensed",Impact,sans-serif;letter-spacing:.04em;text-shadow:0 2px 10px rgba(0,0,0,.6)}
#frHud .tag i{display:inline-block;width:10px;height:10px;background:#35d07f;margin-right:10px;transform:skewX(-12deg)}
#frHud .tag small{display:block;font:600 12px Barlow,sans-serif;letter-spacing:.14em;color:#d5d9e0;margin-top:6px;font-style:normal;text-shadow:0 1px 4px rgba(0,0,0,.8)}
#frHud .fk{display:block;position:absolute;left:22px;bottom:20px;font-size:12px;line-height:1.75;color:#d5d9e0;background:rgba(10,11,14,.55);padding:10px 14px;border-left:3px solid #35d07f;backdrop-filter:blur(4px)}
#frHud .fk b{display:inline-block;min-width:22px;padding:0 5px;margin-right:6px;text-align:center;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);border-radius:3px;font-weight:700;color:#fff}
#frHud .prompt{position:absolute;left:50%;bottom:16%;transform:translateX(-50%);padding:10px 18px;background:rgba(10,11,14,.72);border:1px solid rgba(255,255,255,.14);border-bottom:3px solid #35d07f;font-weight:600;font-size:15px;opacity:0;transition:opacity .25s;white-space:nowrap;text-align:center}
#frHud .prompt.on{opacity:1}
#frHud .prompt small{display:block;font-weight:500;color:#aeb4bf;font-size:12px;margin-top:3px}
#frHud .stance{position:absolute;right:22px;bottom:20px;display:flex;gap:6px}
#frHud .stance span{font:700 11px Barlow,sans-serif;letter-spacing:.12em;padding:5px 9px;background:rgba(10,11,14,.55);color:#7d838e;border:1px solid rgba(255,255,255,.08)}
#frHud .stance span.on{color:#0b0c0f;background:#35d07f;border-color:#35d07f}
#frPause,#frEd{position:fixed;inset:0;z-index:41;display:none;align-items:center;justify-content:center;background:rgba(6,7,10,.55);backdrop-filter:blur(3px);font-family:Barlow,system-ui,sans-serif;color:#fff}
body[data-view=sFree] #frPause.on{display:flex}
#frPause .box{width:min(440px,92vw);background:#16171b;border-left:5px solid #35d07f;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
#frPause h2,#frEd h2{margin:0 0 4px;font:italic 800 34px/1 "Barlow Condensed",Impact,sans-serif}
#frPause p{margin:0 0 14px;color:#aeb4bf;font-size:14px}
#frPause ul{list-style:none;margin:0 0 18px;padding:0;font-size:13px;line-height:2;color:#d5d9e0;columns:2}
#frPause ul b{display:inline-block;min-width:22px;padding:0 5px;margin-right:6px;text-align:center;background:rgba(255,255,255,.1);border-radius:3px}
#frPause .row,#frEd .row{display:flex;gap:10px}
#frPause button,#frEd button{flex:1;padding:12px;font:700 15px Barlow,sans-serif;letter-spacing:.06em;border:0;cursor:pointer;background:#2a2c33;color:#fff}
#frPause button.go,#frEd button.go{background:#35d07f;color:#0b0c0f}
#frPause .perso{width:100%;margin-bottom:10px;background:#20222a;border:1px solid #35d07f55}
body[data-view=sFree] #frEd.on{display:flex;background:linear-gradient(90deg,rgba(6,7,10,.86) 0,rgba(6,7,10,.86) 560px,rgba(6,7,10,0) 760px);backdrop-filter:none;justify-content:flex-start}
#frEd .ed{display:flex;gap:18px;margin-left:24px;width:min(530px,94vw);background:#16171b;border-left:5px solid #35d07f;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.5);max-height:94vh;overflow:auto}
#frEd .l{flex:0 0 200px;display:flex;flex-direction:column;gap:8px}
#frEd canvas{width:200px;height:250px;background:#0c0d10;border:1px solid #2c2f37;cursor:grab;touch-action:none;border-radius:6px}
#frEd .tip{font-size:11px;color:#8e95a1;line-height:1.35}
#frEd label{display:flex;align-items:center;gap:8px;font-size:12px;color:#c3c8d1}
#frEd label input{flex:1;accent-color:#35d07f}
#frEd .r{flex:1;display:flex;flex-direction:column;gap:9px;min-width:0}
#frEd .msg{font-size:13px;color:#aeb4bf;min-height:34px;line-height:1.35}
#frEd .msg.err{color:#ff8a7a}
#frEd .btns{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#frEd .btns button{padding:9px 6px;font-size:13px}
#frEd .btns button.imp{grid-column:1/3;background:#35d07f;color:#0b0c0f}
#frEd .btns button:disabled{opacity:.35;cursor:default}
#frEd .sw{display:flex;align-items:center;gap:5px;flex-wrap:wrap;font-size:12px;color:#c3c8d1}
#frEd .sw span{width:62px}
#frEd .sw i{width:20px;height:20px;border-radius:50%;cursor:pointer;border:2px solid transparent;box-shadow:0 0 0 1px #0006 inset}
#frEd .sw i.on{border-color:#fff}
#frEd .sw input[type=color]{width:24px;height:22px;padding:0;border:0;background:none;cursor:pointer}
#frEd .seg{display:flex;gap:4px}#frEd .seg button{padding:6px 10px;font-size:12px;flex:0 0 auto}#frEd .seg button.on{background:#35d07f;color:#0b0c0f}
#frEd .priv{font-size:11px;color:#7d838e;line-height:1.35}
@media (max-width:640px){#frEd .ed{flex-direction:column;margin:0 auto}#frEd .l{flex:none;align-items:center}body[data-view=sFree] #frEd.on{background:rgba(6,7,10,.6);justify-content:center}}
#frLoad{position:fixed;inset:0;z-index:42;display:none;align-items:center;justify-content:center;background:#0b0c0f;font:italic 800 30px "Barlow Condensed",Impact,sans-serif;color:#fff;letter-spacing:.04em;flex-direction:column;gap:12px}
#frLoad.on{display:flex}#frLoad small{font:500 13px Barlow,sans-serif;color:#8e95a1;letter-spacing:.06em;font-style:normal}
#frLoad i{width:180px;height:3px;background:#22252c;position:relative;overflow:hidden}#frLoad i:after{content:"";position:absolute;left:-40%;top:0;bottom:0;width:40%;background:#35d07f;animation:frl 1s linear infinite}
@keyframes frl{to{left:100%}}
`; document.head.appendChild(css);

const hud = document.createElement('div'); hud.id = 'frHud';
hud.innerHTML = `<div class="tag"><i></i>FREEROAM<small id="frWhere">GARAGE · À PIED</small></div><div class="cross"></div>
<div class="prompt" id="frPrompt"></div>
<div class="fk"><b>Z</b><b>Q</b><b>S</b><b>D</b>marcher &nbsp; <b>Maj</b>sprint<br><b>Espace</b>sauter &nbsp; <b>C</b>s'accroupir &nbsp; <b>V</b>vue<br><b>P</b>mon perso &nbsp; <b>Échap</b>pause</div>
<div class="stance"><span id="frSt0">DEBOUT</span><span id="frSt1">SPRINT</span><span id="frSt2">ACCROUPI</span></div>`;
document.body.appendChild(hud);
const pause = document.createElement('div'); pause.id = 'frPause';
pause.innerHTML = `<div class="box"><h2>FREEROAM</h2><p>Clique sur « Jouer » pour reprendre le contrôle à la souris.</p>
<ul><li><b>E</b>borne / monter / descendre</li><li><b>R</b>retour en voiture</li><li><b>Z Q S D</b>se déplacer</li><li><b>Souris</b>regarder</li><li><b>Maj</b>sprinter</li><li><b>Espace</b>sauter</li><li><b>C</b>s'accroupir</li><li><b>V</b>vue à pied</li><li><b>C</b>caméra en voiture</li><li><b>P</b>mon perso</li></ul>
<button class="perso" id="frPerso">Mon perso : photo du visage, couleurs</button>
<div class="row"><button id="frQuit">Quitter</button><button class="go" id="frGo">Jouer</button></div></div>`;
document.body.appendChild(pause);
const loadEl = document.createElement('div'); loadEl.id = 'frLoad';
loadEl.innerHTML = 'CONSTRUCTION DE LA VILLE<i></i><small>Immeubles, rues, feux, trafic… quelques secondes</small>';
document.body.appendChild(loadEl);
const promptEl = $('frPrompt');

// bouton sur l'écran d'accueil
function addHomeButton() {
  const big = document.querySelector('#sHome .big2'); if (!big || $('hFree')) return !!big;
  const b = document.createElement('button'); b.className = 'hb free'; b.id = 'hFree';
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="4" r="2"/><path d="M10 21l2.2-5.2L15 18v3M8 12.5l2-4.3 3.6-.6 2.4 3.4 2.5.9M12.2 15.8l1.4-4.6-3.6-3"/></svg><h3>FREEROAM<em>NOUVEAU</em></h3><p>Sors du garage à pied et balade-toi dans la ville, avec ton visage.</p>`;
  b.onclick = () => enter();
  const shop = $('hShop'); big.insertBefore(b, shop || null); return true;
}
if (!addHomeButton()) addEventListener('load', addHomeButton);

// ---------- visage : texture 256 × 320 (peau autour, photo dans un ovale fondu) ----------
const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
function drawDefaultFace(g, look) {
  const W = FTW, H = FTH, hair = look.hair;
  // sourcils, yeux, nez, bouche (simples, lisibles de loin)
  g.lineCap = 'round';
  for (const ex of [EYE_L, EYE_R]) {
    g.fillStyle = '#f3efe9'; g.beginPath(); g.ellipse(ex, EYE_Y, 15, 7.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4a3322'; g.beginPath(); g.arc(ex, EYE_Y, 6.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0d0b0a'; g.beginPath(); g.arc(ex, EYE_Y, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(ex - 2, EYE_Y - 2.5, 1.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = shade(look.skin, 0.62); g.lineWidth = 2.5; g.beginPath(); g.ellipse(ex, EYE_Y + 1, 16, 9, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.strokeStyle = hair; g.lineWidth = 6; g.beginPath(); g.moveTo(ex - 17, EYE_Y - 20 + (ex < W / 2 ? 2 : 0)); g.quadraticCurveTo(ex, EYE_Y - 28, ex + 17, EYE_Y - 20 + (ex > W / 2 ? 2 : 0)); g.stroke();
  }
  g.strokeStyle = shade(look.skin, 0.72); g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 + 3, EYE_Y + 14); g.quadraticCurveTo(W / 2 + 9, EYE_Y + 48, W / 2 + 1, EYE_Y + 58); g.stroke();
  g.beginPath(); g.moveTo(W / 2 - 12, EYE_Y + 60); g.quadraticCurveTo(W / 2, EYE_Y + 66, W / 2 + 12, EYE_Y + 60); g.stroke();
  g.strokeStyle = '#8a4a40'; g.lineWidth = 5; g.beginPath(); g.moveTo(W / 2 - 22, EYE_Y + 96); g.quadraticCurveTo(W / 2, EYE_Y + 104, W / 2 + 22, EYE_Y + 96); g.stroke();
}
// dessine la photo transformée : fit = { s, rot, ox, oy } (centre de l'image placé en ox, oy, échelle s, rotation rot)
function drawPhoto(g, img, fit) { g.save(); g.translate(fit.ox, fit.oy); g.rotate(fit.rot); g.scale(fit.s, fit.s); g.drawImage(img, -img.width / 2, -img.height / 2); g.restore(); }
const OV = { cx: FTW / 2, cy: EYE_Y + 22, rx: 94, ry: 138 };
function ovalPath(g, k) { g.beginPath(); g.ellipse(OV.cx, OV.cy, OV.rx * k, OV.ry * k, 0, 0, Math.PI * 2); }
let tmpC = null;
function composeFace(cv, look, img) {
  const g = cv.getContext('2d'), W = FTW, H = FTH;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = look.skin; g.fillRect(0, 0, W, H);
  if (!img || !look.fit) { drawDefaultFace(g, look); return cv; }
  tmpC = tmpC || document.createElement('canvas'); tmpC.width = W; tmpC.height = H; const t = tmpC.getContext('2d');
  t.clearRect(0, 0, W, H); drawPhoto(t, img, look.fit);
  // ovale fondu : la photo se mêle à la peau sur les bords (pas de cassure nette sur la tête)
  t.globalCompositeOperation = 'destination-in';
  t.save(); t.translate(OV.cx, OV.cy); t.scale(1, OV.ry / OV.rx);
  const gr = t.createRadialGradient(0, 0, OV.rx * 0.72, 0, 0, OV.rx); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  t.fillStyle = gr; t.fillRect(-OV.rx, -OV.rx, OV.rx * 2, OV.rx * 2); t.restore(); t.globalCompositeOperation = 'source-over';
  g.drawImage(tmpC, 0, 0); return cv;
}
// teinte moyenne des joues (pour accorder la peau de la tête et du cou à la photo)
function sampleSkin(img, fit) {
  const c = document.createElement('canvas'); c.width = FTW; c.height = FTH; const g = c.getContext('2d'); drawPhoto(g, img, fit);
  let r = 0, gg = 0, b = 0, n = 0;
  for (const [x0, y0] of [[EYE_L - 14, EYE_Y + 34], [EYE_R - 14, EYE_Y + 34], [FTW / 2 - 14, EYE_Y - 52]]) {
    const d = g.getImageData(x0, y0, 28, 22).data;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const l = d[i] + d[i + 1] + d[i + 2]; if (l < 120 || l > 720) continue; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } }
  if (n < 40) return null; const h = v => Math.round(v / n).toString(16).padStart(2, '0'); return '#' + h(r) + h(gg) + h(b);
}

// ---------- personnage (aussi réutilisé plus tard pour les autres joueurs : makeChar(look)) ----------
function faceGeometry() {
  const geo = new THREE.SphereGeometry(1, 32, 26, Math.PI * 1.04, Math.PI * 0.92, Math.PI * 0.1, Math.PI * 0.84);
  const p = geo.attributes.position, uv = geo.attributes.uv, k = 1.012;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * HX * k, y = p.getY(i) * HY * k, z = p.getZ(i) * HZ * k;
    uv.setXY(i, 0.5 - x / FW, 0.5 + y / FH); // projection plane de face : pas de déformation vue de face
    // nez et arcade (déplacement vers l'avant seulement, la projection ne bouge pas)
    const nose = 0.017 * Math.exp(-Math.pow(x / 0.011, 2) - Math.pow((y + 0.024) / 0.022, 2)) * (y < 0.0 ? 1 : 0.7);
    const brow = 0.004 * Math.exp(-Math.pow((y - 0.024) / 0.01, 2)) * Math.exp(-Math.pow(x / 0.05, 2));
    const front = clamp(-z / (HZ * 0.6), 0, 1);
    z -= (nose + brow) * front; p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals(); return geo;
}
let FACE_GEO = null;
function makeChar(look) {
  look = Object.assign({}, DEF_LOOK, look || {});
  const low = lowQ();
  const M = o => low ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.78, metalness: 0 }, o));
  const skin = M({}), jacket = M({}), pants = M({ roughness: 0.9 }), shoe = M({ color: lin('#17181b'), roughness: 0.5 }), sole = M({ color: lin('#e8e8e6') }),
    hairM = M({ roughness: 0.95 }), capM = M({ roughness: 0.7 }), white = M({ color: lin('#ececec') }), zipM = M({ color: lin('#3a3d44'), roughness: 0.4 });
  const fcv = document.createElement('canvas'); fcv.width = FTW; fcv.height = FTH;
  const ftex = new THREE.CanvasTexture(fcv); ftex.encoding = THREE.sRGBEncoding; ftex.anisotropy = 4;
  const faceM = M({ map: ftex, roughness: 0.68 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const meshes = [];
  const add = (geo, m, x, y, z, p) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; (p || body).add(o); meshes.push(o); return o; };
  const cyl = (rt, rb, len, m, p, y, sz) => { const o = add(new THREE.CylinderGeometry(rt, rb, len, low ? 8 : 12), m, 0, y, 0, p); if (sz) o.scale.z = sz; return o; };
  const grp = (x, y, z, p) => { const g = new THREE.Group(); g.position.set(x, y, z); (p || body).add(g); return g; };
  // jambes : hanche 0,96 m, genou 0,52 m, cheville 0,09 m
  const legL = grp(-0.098, HIP, 0), legR = grp(0.098, HIP, 0);
  for (const L of [legL, legR]) {
    cyl(0.082, 0.062, 0.46, pants, L, -0.22);
    const knee = grp(0, -0.44, 0, L); L.userData.knee = knee;
    add(new THREE.SphereGeometry(.064,12,8),pants,0,0,0,knee);
    cyl(.06,.046,.45,pants,knee,-.215);
    add(new THREE.SphereGeometry(.062,12,8),pants,0,-.139,.012,knee).scale.y=1.96;
    add(new THREE.BoxGeometry(0.105, 0.085, 0.275), shoe, 0, -0.4, -0.045, knee);
    add(new THREE.BoxGeometry(0.11, 0.022, 0.282), sole, 0, -0.437, -0.045, knee);
  }
  // tronc
  const torso = grp(0, HIP, 0);
  cyl(0.165, 0.158, 0.2, pants, torso, 0.03, 0.64);
  const contour=[[.164,.075],[.174,.102],[.168,.19],[.179,.285],[.198,.39],[.212,.475],[.21,.535],[.193,.59],[.12,.624]];
  add(new THREE.LatheGeometry(contour.map(([r,y])=>new THREE.Vector2(r,y)),low?12:24),jacket,0,0,0,torso).scale.z=.61;
  cyl(.17,.17,.029,zipM,torso,.103,.65);
  for(const s of [-1,1]){
    add(new THREE.BoxGeometry(.012,.126,.014),zipM,s*.111,.23,-.085,torso).rotation.z=s*.38;
    add(new THREE.SphereGeometry(.027,10,8),skin,s*.09,.76,.006,torso).scale.set(.54,1.35,.8);
  }
  add(new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), jacket, 0, 0.58, 0, torso).scale.set(1, 0.35, 0.6);
  for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.068, 10, 8), jacket, sx * 0.205, 0.52, 0, torso);
  add(new THREE.BoxGeometry(0.012, 0.44, 0.012), zipM, 0, 0.35, -0.123, torso); // fermeture éclair
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.5, 0.012), white, sx * 0.2, 0.33, -0.005, torso).rotation.z = sx * 0.07; // bandes sur les côtés
  add(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 14, 1, true), jacket, 0, 0.6, 0, torso).scale.z = 0.85; // col
  cyl(0.052, 0.058, 0.12, skin, torso, 0.65);
  // bras : épaule 1,48 m
  const arm = sx => { const g = grp(sx * 0.222, 0.52, 0, torso);
    cyl(0.056, 0.047, 0.31, jacket, g, -0.15);
    const el = grp(0, -0.3, 0, g); g.userData.el = el;
    add(new THREE.SphereGeometry(.049,12,8),jacket,0,0,0,el);
    cyl(0.047, 0.037, 0.26, jacket, el, -0.13); cyl(0.04, 0.04, 0.03, white, el, -0.255);
    add(new THREE.SphereGeometry(1, 10, 8), skin, 0, -0.33, 0, el).scale.set(0.034, 0.085, 0.045);
    return g; };
  const armL = arm(-1), armR = arm(1);
  // tête : centre à 1,73 m
  const head = grp(0, 0.77, 0, torso);
  add(new THREE.SphereGeometry(1, low ? 16 : 24, low ? 12 : 18), skin, 0, 0, 0, head).scale.set(HX, HY, HZ);
  FACE_GEO = FACE_GEO || faceGeometry();
  const face = add(FACE_GEO, faceM, 0, 0, 0, head); face.castShadow = false;
  for (const sx of [-1, 1]) add(new THREE.SphereGeometry(1, 8, 6), skin, sx * HX * 0.98, -0.005, 0.008, head).scale.set(0.014, 0.03, 0.02);
  // cheveux
  const hairG = grp(0, 0, 0, head);
  add(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.33), hairM, 0, 0.004, 0.004, hairG).scale.set(HX * 1.085, HY * 1.07, HZ * 1.07);
  add(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI, Math.PI * 0.25, Math.PI * 0.5), hairM, 0, 0, 0, hairG).scale.set(HX * 1.07, HY * 1.04, HZ * 1.07);
  // casquette
  const capG = grp(0, 0, 0, head);
  add(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), capM, 0, 0.012, 0.004, capG).scale.set(HX * 1.13, HY * 1.02, HZ * 1.11);
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 18, 1, false, Math.PI / 2, Math.PI), capM, 0, 0.052, -HZ * 0.98, capG).scale.set(1.05, 1, 0.95);
  let photo = null, photoSrc = null;
  function apply(l) {
    look = Object.assign({}, DEF_LOOK, l || {});
    skin.color.copy(lin(look.skin)); jacket.color.copy(lin(look.jacket)); pants.color.copy(lin(look.pants)); hairM.color.copy(lin(look.hair)); capM.color.copy(lin(shade(look.jacket, 0.45)));
    hairG.visible = look.hat !== 'cap'; capG.visible = look.hat === 'cap';
    if (look.src && look.src !== photoSrc) { photoSrc = look.src; const im = new Image(); im.onload = () => { if (photoSrc === look.src) { photo = im; redraw(); } }; im.src = look.src; }
    if (!look.src) { photo = null; photoSrc = null; }
    redraw();
  }
  function redraw() { composeFace(fcv, look, photo && look.src ? photo : null); ftex.needsUpdate = true; }
  apply(look);
  let ph = 0;
  // pose : sp = vitesse horizontale (m/s), c = accroupi 0..1, air = en l'air, dt
  function pose(sp, c, air, dt, sprint) {
    ph += dt * (sp > 0.2 ? (1.9 + sp * 1.05) : 0); const a = Math.min(1, sp / 3) * (air ? 0.25 : 1), s = Math.sin(ph);
    const sw = (sprint ? 0.9 : 0.55) * a;
    legL.rotation.x = s * sw + c * 1.25 + (air ? 0.45 : 0); legR.rotation.x = -s * sw + c * 1.25 + (air ? -0.15 : 0);
    legL.userData.knee.rotation.x = -Math.max(0, -Math.cos(ph) * sw * 1.15) - c * 2.15 - (air ? 0.8 : 0); legR.userData.knee.rotation.x = -Math.max(0, Math.cos(ph) * sw * 1.15) - c * 2.15 - (air ? 0.35 : 0);
    armL.rotation.x = -s * sw * 0.85 + c * 0.3 + (air ? 0.5 : 0); armR.rotation.x = s * sw * 0.85 + c * 0.3 + (air ? 0.5 : 0);
    armL.rotation.z = -0.09 - (air ? 0.3 : 0); armR.rotation.z = 0.09 + (air ? 0.3 : 0);
    armL.userData.el.rotation.x = 0.18 + a * (sprint ? 1.2 : 0.35) + c * 0.55; armR.userData.el.rotation.x = 0.18 + a * (sprint ? 1.2 : 0.35) + c * 0.55;
    const hip = HIP - c * 0.47 + Math.abs(Math.cos(ph)) * 0.035 * a - (1 - Math.abs(Math.cos(ph))) * 0.012 * a;
    torso.rotation.x = -(sprint ? 0.2 : 0.04) * a - c * 0.5; torso.position.y = hip; torso.position.z = c * 0.1;
    legL.position.y = legR.position.y = hip; legL.position.z = legR.position.z = c * 0.1;
  }
  // Les bras en vue subjective restent dans le repère de la caméra.
  const sleeves=new THREE.Group();
  for(const s of [-1,1]){
    const fore=grp(.205*s,-.282,-.365,sleeves);
    fore.rotation.x=-1.05;fore.rotation.z=s*.16;
    cyl(.041,.062,.285,jacket,fore,-.115);
    cyl(.044,.045,.033,zipM,fore,.019);
    cyl(.043,.043,.007,white,fore,.002);
    const palm=add(new THREE.SphereGeometry(1,12,8),skin,0,.088,0,fore);
    palm.scale.set(.04,.066,.029);
    add(new THREE.SphereGeometry(1,10,7),skin,-s*.032,.094,.009,fore).scale.set(.017,.041,.018);
    for(let i=0;i<4;i++){
      const finger=add(new THREE.SphereGeometry(1,8,6),skin,(i-1.5)*.017,.13,-.014,fore);
      finger.scale.set(.009,.031-.003*Math.abs(i-1),.012);finger.rotation.x=-.57;
    }
  }
  sleeves.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=false;}});
  function arms(camera,phase,motion){
    sleeves.position.copy(camera.position);sleeves.quaternion.copy(camera.quaternion);
    sleeves.children.forEach((arm,i)=>{
      const s=i?1:-1, wave=Math.sin(phase)*s*motion;
      arm.position.y=-.265+.04*wave+.02*motion;
      arm.position.z=-.404-.052*wave;arm.rotation.x=-1.12+.18*wave;
    });
  }
  return { root, sleeves, arms, pose, head, face, apply, get look() { return look; }, setHeadPitch(p) { head.rotation.x = clamp(p, -0.6, 0.5); },
    dispose() { for (const m of meshes) if (m.geometry !== FACE_GEO) m.geometry.dispose(); for (const m of [skin, jacket, pants, shoe, sole, hairM, capM, white, zipM, faceM]) m.dispose(); ftex.dispose(); } };
}

// ---------- obstacles du garage (repris de la disposition de lobby.js) ----------
// boîte orientée : {x,z,hx,hz,rot,y0,y1} ; cylindre : {x,z,r,y0,y1,cyl:1}
const cols = [];
const B = (x0, x1, z0, z1, y0, y1, tag) => cols.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, rot: 0, y0, y1, tag });
const C = (x, z, r, y0, y1, tag) => cols.push({ x, z, r, y0, y1, cyl: 1, tag });
(function build() {
  const X0 = -13, X1 = 13, Z0 = -11, Z1 = 12, DZ0 = -4.6, DZ1 = 1.4, H = 7;
  B(-14, 14, Z0 - 1, Z0, 0, H); B(-14, 14, Z1, Z1 + 1, 0, H); B(X0 - 1, X0, Z0, Z1, 0, H);
  B(X1, X1 + 1, Z0, DZ0, 0, H); B(X1, X1 + 1, DZ1, Z1, 0, H); B(X1 - 0.1, X1 + 0.3, DZ0, DZ1, 2.8, H); // linteau + rideau métallique
  for (const [x, z] of [[-8.6, Z0 + 0.35], [-3, Z0 + 0.35], [6, Z0 + 0.35], [X1 - 0.35, -7.8], [X1 - 0.35, 4.6], [X0 + 0.35, -4], [X0 + 0.35, 4]]) B(x - 0.35, x + 0.35, z - 0.35, z + 0.35, 0, H);
  for (const x of [0.75, 2.1, 3.45, 4.8]) B(x - 0.625, x + 0.625, Z0 + 0.1, Z0 + 0.7, 0, 1.085); // servantes
  B(-8.75, -3.25, Z0 + 0.06, Z0 + 0.66, 0, 3.35); // étagère à pneus
  for (const [x, z, n] of [[-1.3, Z0 + 0.6, 5], [-1.95, Z0 + 0.9, 3], [11.6, -9.6, 4], [11.9, 3, 6], [-11.8, 7.6, 5], [6.9, Z0 + 0.6, 4]]) C(x, z, 0.36, 0, 0.24 + (n - 1) * 0.245);
  C(0, 0, 4.45, 0, 0.2, 'plinth'); C(0, 0, 4.08, 0, 0.22, 'turn'); // plateau tournant (on monte dessus)
  C(7.4, 2.4, 0.6, 0, 0.92); C(7.4, 2.4, 1.55, 0.92, 1.01, 'table'); // table holographique
  // pont élévateur (repère local tourné de -0.12)
  const lx = 8.9, lz = -7.8, lr = -0.12, cs = Math.cos(lr), sn = Math.sin(lr);
  for (const sd of [-1, 1]) cols.push({ x: lx + sd * 1.62 * cs, z: lz - sd * 1.62 * sn, hx: 0.21, hz: 0.21, rot: lr, y0: 0, y1: 4.1 });
  cols.push({ x: lx, z: lz, hx: 1.35, hz: 0.25, rot: lr, y0: 3.94, y1: 4.16 });
})();
// obstacles qui dépendent des voitures du lobby (taille réelle, calculée sur les maillages)
const dyn = { lobby: null, turn: null, holder: null, lift: null, liftCar: null, covered: null, mirror: null, cTurn: null, cLift: null, cCov: null, key: '', t: 0, outside: [], floor: null };
const near = (p, x, y, z) => Math.abs(p.x - x) < 1e-3 && Math.abs(p.y - y) < 1e-3 && Math.abs(p.z - z) < 1e-3;
function localBox(content, frame) {
  frame.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), b = new THREE.Box3();
  content.traverse(o => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; if (!isFinite(bb.min.x)) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m); b.expandByPoint(v); } });
  return b.isEmpty() ? null : b;
}
function boxCol(b, shrink) { return { lx: (b.min.x + b.max.x) / 2, lz: (b.min.z + b.max.z) / 2, hx: (b.max.x - b.min.x) / 2 * shrink, hz: (b.max.z - b.min.z) / 2 * shrink, y0b: b.min.y, y1b: b.max.y, x: 0, z: 0, rot: 0, y0: 0, y1: 0 }; }
function place(c, frame, yOff) { const r = frame.rotation.y, cs = Math.cos(r), sn = Math.sin(r); c.rot = r; c.x = frame.position.x + c.lx * cs + c.lz * sn; c.z = frame.position.z - c.lx * sn + c.lz * cs; c.y0 = yOff + c.y0b; c.y1 = yOff + c.y1b; }
function findLobbyParts() {
  const lb = G.lobby; if (!lb || !lb.scene) return; dyn.lobby = lb; const room = lb.scene.children[0];
  dyn.turn = dyn.holder = dyn.lift = dyn.liftCar = dyn.covered = dyn.floor = null; dyn.key = ''; dyn.outside = [];
  dyn.mirror = lb.scene.children.find(o => o.scale && o.scale.y === -1) || null;
  if (!room) return;
  room.traverse(o => {
    if (o.isMesh && o.parent === room) { // décor peint derrière la porte + sol brillant (remplacés par la vraie ville)
      if (near(o.position, 16, 0, -1.6) || near(o.position, 17, 3.2, -1.6)) dyn.outside.push(o);
      const pr = o.geometry && o.geometry.parameters; if (pr && pr.width === 44 && pr.height === 44) dyn.floor = o; }
    if (!o.isGroup) return;
    if (near(o.position, -8.4, 0, -5.4)) dyn.covered = o;
    else if (near(o.position, 8.9, 0, -7.8)) { dyn.lift = o; dyn.liftCar = o.children.find(c => c.isGroup) || null; }
    else if (near(o.position, 0, 0.22, 0) && o.parent && o.parent.parent === room) { dyn.turn = o; dyn.holder = o.children.find(c => c.isGroup) || null; } });
}
function refreshDyn(dt) {
  if (G.lobby !== dyn.lobby) { roomHidden = null; if (CITY.att) detachCity(); findLobbyParts(); }
  dyn.t -= dt;
  const key = [dyn.holder, dyn.liftCar, dyn.covered].map(g => g && g.children[0] ? g.children[0].uuid : '-').join('|');
  if (key !== dyn.key || dyn.t < 0) { dyn.t = 2; if (key !== dyn.key) { dyn.key = key;
      for (const k of ['cTurn', 'cLift', 'cCov']) { const i = cols.indexOf(dyn[k]); if (i >= 0) cols.splice(i, 1); dyn[k] = null; }
      if (dyn.holder && dyn.holder.children.length) { const b = localBox(dyn.holder, dyn.turn); if (b) { dyn.cTurn = boxCol(b, 0.94); dyn.cTurn.tag = 'car'; cols.push(dyn.cTurn); } }
      if (dyn.liftCar && dyn.liftCar.children.length) { const b = localBox(dyn.liftCar, dyn.lift); if (b) { dyn.cLift = boxCol(b, 0.95); dyn.cLift.y0b = Math.max(1.3, b.min.y); cols.push(dyn.cLift); } }
      if (dyn.covered && dyn.covered.children.length) { const b = localBox(dyn.covered, dyn.covered); if (b) { dyn.cCov = boxCol(b, 0.95); cols.push(dyn.cCov); } } } }
  if (dyn.cTurn && dyn.turn) place(dyn.cTurn, dyn.turn, 0);
  if (dyn.cLift && dyn.lift) place(dyn.cLift, dyn.lift, 0);
  if (dyn.cCov && dyn.covered) place(dyn.cCov, dyn.covered, 0);
}

// ---------- la ville (ville.js), accrochée dans la scène du lobby ----------
const CITY = { V: null, key: '', att: false, saved: null, compile: false, building: false };
function cityQ() { const gx = G.GX || {}; const low = gx.dens === 0; const q = low ? 0 : gx.shadow >= 4 ? 3 : gx.shadow >= 3 ? 2 : gx.shadow >= 1 ? 1 : 0; const minimal=low&&gx.preset===0; return { q, low, minimal, key: q + (minimal ? 'M' : low ? 'L' : 'N') }; }
function disposeCity(V) { V.group.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { for (const k in x) if (x[k] && x[k].isTexture) x[k].dispose(); x.dispose(); }); }); }
function ensureCity() {
  if (!window.Ville || CITY.building) return;
  const { q, low, minimal, key } = cityQ(); if (CITY.V && CITY.key === key) return;
  CITY.building = true; loadEl.classList.add('on');
  setTimeout(() => { // laisse l'écran de chargement s'afficher
    if (CITY.V) { detachCity(); disposeCity(CITY.V); CITY.V = null; }
    let V = null;
    try { const env = window.CarModels && CarModels.makeEnv ? CarModels.makeEnv(G.renderer, '#4f7fc0', '#b9b2a6', '#fff0da') : null; V = Ville.build({ q, low, minimal, env }); }
    catch (e) { console.error('ville', e); }
    CITY.V = V; CITY.key = key; CITY.building = false; CITY.compile = !!V; if (!V) loadEl.classList.remove('on');
    window.Freeroam.city = V;
  }, 40);
}
function attachCity() {
  const V = CITY.V, sc = G.lobby && G.lobby.scene; if (!V || !sc) return;
  if (CITY.att && V.group.parent === sc) return;
  if (CITY.att) detachCity();
  const low = lowQ(), q = cityQ().q;
  CITY.saved = { sc, fog: sc.fog, bg: sc.background, out: dyn.outside.map(o => [o, o.visible]), floor: dyn.floor ? [dyn.floor, dyn.floor.scale.clone(), dyn.floor.position.clone()] : null };
  sc.add(V.group);
  sc.fog = new THREE.Fog(V.fog, low ? 60 : 130, low ? 240 : [330,480,620,810][q]); sc.background = new THREE.Color(V.fog);
  for (const o of dyn.outside) o.visible = false;
  if (dyn.floor) { dyn.floor.scale.set(26 / 44, 1, 23 / 44); dyn.floor.position.set(0, dyn.floor.position.y, 0.5); } // le sol brillant ne déborde plus dehors
  CITY.att = true;
}
function detachCity() {
  const sv = CITY.saved; CITY.att = false; if (!sv) return; CITY.saved = null;
  if (CITY.V && CITY.V.group.parent) CITY.V.group.parent.remove(CITY.V.group);
  sv.sc.fog = sv.fog; sv.sc.background = sv.bg;
  for (const [o, v] of sv.out) o.visible = v;
  if (sv.floor) { sv.floor[0].scale.copy(sv.floor[1]); sv.floor[0].position.copy(sv.floor[2]); }
}

// loin du garage, on ne dessine plus l'intérieur du lobby (ni son reflet) ; les lumières restent (pas de recompilation des shaders)
let roomHidden = null;
function roomVisible(v) {
  if (v && !roomHidden) return; if (!v && roomHidden) return;
  if (!v) { roomHidden = []; const sc = G.lobby && G.lobby.scene; if (!sc) return; for (const top of [sc.children[0], dyn.mirror]) if (top) top.traverse(o => { if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible && !(me && isIn(o, me.root)) && !(meM && isIn(o, meM.root))) { o.visible = false; roomHidden.push(o); } }); }
  else { for (const o of roomHidden) o.visible = true; roomHidden = null; }
}
function isIn(o, root) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }

// ---------- collisions ----------
function toLocal(c, x, z) { const cs = Math.cos(c.rot), sn = Math.sin(c.rot), dx = x - c.x, dz = z - c.z; return [dx * cs - dz * sn, dx * sn + dz * cs]; }
function toWorldV(c, lx, lz) { const cs = Math.cos(c.rot), sn = Math.sin(c.rot); return [lx * cs + lz * sn, -lx * sn + lz * cs]; }
// distance horizontale (négative = dedans) et normale sortante
function sep(c, x, z) {
  if (c.cyl) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1e-6; return [d - c.r, dx / d, dz / d]; }
  const [lx, lz] = toLocal(c, x, z), qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
  if (d > 1e-6) { const [nx, nz] = toWorldV(c, ex / d, ez / d); return [d, nx, nz]; }
  const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
  if (px < pz) { const [nx, nz] = toWorldV(c, Math.sign(lx) || 1, 0); return [-px, nx, nz]; }
  const [nx, nz] = toWorldV(c, 0, Math.sign(lz) || 1); return [-pz, nx, nz];
}
// obstacles autour d'un point : garage (si on est près) + ville
const nearGarage = (x, z) => x > -15 && x < 15.5 && z > -13 && z < 14;
function colsNear(x, z, r, out) {
  out.length = 0; if(S.parkedCar)out.push(S.parkedCar); if (nearGarage(x, z)) for (const c of cols) out.push(c);
  if (CITY.att && CITY.V) { const l = CITY.V.near(x, z, r); for (const c of l) out.push(c); }
  return out;
}
let CUR = [];
const bufSim = [], bufCam = [];
function height() { return P.hS + (P.hC - P.hS) * S.c; }
function pushOut(stepA) {
  const h = height();
  for (let it = 0; it < 3; it++) { let hit = false;
    for (const c of CUR) { if (c.y1 <= S.y + stepA || c.y0 >= S.y + h) continue;
      const [d, nx, nz] = sep(c, S.x, S.z); if (d >= P.r) continue;
      const k = P.r - d + 1e-4; S.x += nx * k; S.z += nz * k; const vn = S.vx * nx + S.vz * nz; if (vn < 0) { S.vx -= vn * nx; S.vz -= vn * nz; } hit = true; }
    if (!hit) break; }
}
function groundAt(limit) { let g = CITY.att && CITY.V ? CITY.V.altitude(S.x,S.z) : 0, id = null; for (const c of CUR) { if (c.y1 > limit || c.y1 <= g) continue; const [d] = sep(c, S.x, S.z); if (d < P.r * 0.55) { g = c.y1; id = c; } } return [g, id]; }
function ceilingAt(from) { let g = 1e9; for (const c of CUR) { if (c.y0 < from || c.y0 >= g) continue; const [d] = sep(c, S.x, S.z); if (d < P.r * 0.9) g = c.y0; } return g; }

// ---------- sons (Web Audio, synthétisés) ----------
let AC = null, noiseB = null, master = null, amb = null;
function audio() {
  if (AC) return AC; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  noiseB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseB.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; d[i] = i < AC.sampleRate * 0.25 ? w : (b = b * 0.985 + w * 0.12); }
  master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
  // rumeur de la ville (bruit grave filtré, plus fort dehors)
  const n = AC.createBufferSource(); n.buffer = noiseB; n.loop = true; n.loopStart = 0.3; n.loopEnd = 1.95;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; amb = AC.createGain(); amb.gain.value = 0;
  n.connect(f); f.connect(amb); amb.connect(master); n.start();
  return AC;
}
function stepSound(vol, metal, land) {
  if (!AC || AC.state !== 'running') return; const t = AC.currentTime;
  const n = AC.createBufferSource(); n.buffer = noiseB; n.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = (metal ? 2100 : land ? 420 : 760) * (0.88 + Math.random() * 0.24); f.Q.value = metal ? 3 : 1.1;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (land ? 1.6 : 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + (land ? 0.16 : metal ? 0.12 : 0.08));
  n.connect(f); f.connect(g); g.connect(master); n.start(t, 0, 0.2);
  const o = AC.createOscillator(), og = AC.createGain(); o.frequency.setValueAtTime(land ? 95 : 120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.08);
  og.gain.setValueAtTime(vol * (land ? 0.9 : 0.45), t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.12);
}

// ---------- entrée / sortie ----------
let me = null, meM = null, camSaved = null;
// Une seule voiture personnelle sortie. Le garage et la course partagent Car et son maillage.
const ride={car:null, driving:false, anim:null, acc:0, steer:0, menu:false};
const kiosk=document.createElement('dialog');
kiosk.style.cssText='margin:auto;padding:24px;width:min(460px,90vw);border:1px solid #48505c;border-radius:14px;background:#111720;color:white;font:16px system-ui;box-shadow:0 12px 70px #000b';
kiosk.innerHTML='<small style="color:#67e7ae">GARAGE / SORTIE</small><h2>Mes voitures</h2><select aria-label="Voiture à sortir" size="7" style="width:100%;background:#202a38;color:white;padding:8px;font:inherit"></select><p></p><button>Sortir la voiture</button> <button>Annuler</button>';
document.body.appendChild(kiosk);
const selection=kiosk.querySelector('select'),[take,cancel]=kiosk.querySelectorAll('button');
for(const b of [take,cancel]) b.style.cssText='padding:12px;border:0;border-radius:6px;background:#50d79e;color:#101619;font-weight:bold;cursor:pointer';
cancel.style.background='#bbc4cd';
const owned=c=>!window.ECO||!ECO.owns||ECO.owns('car_'+c.id);
const byTerminal=()=>Math.hypot(S.x-13.5,S.z-2.55)<4.5 || (S.inside&&Math.hypot(S.x,S.z)<5.5);
const byCar=()=>ride.car&&Math.hypot(S.x-ride.car.x,S.z-ride.car.z)<3.4;
const cityStock=window.GAME_DATA.CITY_CARS;
const garageStock=()=>G.CARS.concat(cityStock);
const nearestDealer=()=>CITY.att&&CITY.V?.dealers?.find(d=>Math.hypot(d.x-S.x,d.z-S.z)<5.4);
const shop=document.createElement('dialog');
shop.style.cssText=kiosk.style.cssText+';width:min(540px,92vw);max-height:88vh;overflow:auto';
shop.innerHTML='<small style="letter-spacing:2px">CONCESSION · MODE LIBRE</small><h2></h2><select aria-label="Modèle exposé" style="width:100%;font:inherit;background:#18232e;color:white;padding:10px;border-radius:6px"></select><p></p><p role="status"></p><button>Acheter</button> <button>Fermer</button>';
document.body.appendChild(shop);
const models=shop.querySelector('select'),[info,status]=shop.querySelectorAll('p'),[purchase,closeShop]=shop.querySelectorAll('button');
let confirmed='',busy=false;
function refreshModel(){
  const car=cityStock.find(c=>c.id===models.value);
  const mine=owned(car),price=ECO.carPrice(car),short=price>ECO.W.c;
  info.textContent=car.hp+' ch · '+car.kg+' kg · '+car.drive+' · '+price.toLocaleString('fr-FR')+' speedcoins';
  status.textContent=mine?'Dans ton garage. Utilise la borne pour la sortir.':'Solde de '+ECO.W.c.toLocaleString('fr-FR')+' speedcoins.'+(short?' Il manque '+(price-ECO.W.c)+' speedcoins.':'');
  purchase.disabled=mine||short||busy;purchase.textContent=mine?'Déjà achetée':'Acheter';
  confirmed='';
}
function openDealer(d){
  if(!d||ride.menu||!window.ECO||ride.driving)return;
  ride.menu=true;
  shop.querySelector('h2').textContent=d.name+' · '+d.brand;
  shop.querySelector('small').style.color=d.accent;
  models.replaceChildren();
  for(const id of d.ids){const car=cityStock.find(c=>c.id===id);models.add(new Option(car.name,id))}
  models.selectedIndex=0;refreshModel();
  for(const k in keys)keys[k]=false;
  unlock();shop.showModal();models.focus();
}
models.onchange=refreshModel;
purchase.onclick=async()=>{
  if(busy||purchase.disabled)return;
  const id=models.value,item='car_'+id;
  if(confirmed!==id){confirmed=id;purchase.textContent='Confirmer cet achat';return;}
  busy=true;purchase.disabled=models.disabled=true;
  let ok=false;
  try{ok=await ECO.buy(item)}finally{
    busy=false;models.disabled=false;
    if(shop.open){refreshModel();if(!ok)status.textContent='Achat refusé. Vérifie la connexion et ton solde.'}
  }
};
closeShop.onclick=()=>{if(!busy)dismissKiosk()};
shop.oncancel=e=>{e.preventDefault();closeShop.click()};
const guide=document.createElement('div');
guide.style.cssText='display:grid;gap:6px;margin-top:20px';
kiosk.appendChild(guide);
let destination=null;
// Graphe indépendant de la circulation. Les raccords des cols sont aux deux extrémités.
function roadGraph(V){
  const pts=[],edges=[],junctions=new Map();
  function add(p){pts.push({x:p.x,z:p.z,adj:[]});return pts.length-1}
  function link(a,b){
    const u=pts[a],v=pts[b],len=Math.hypot(u.x-v.x,u.z-v.z);
    u.adj.push([b,len]);v.adj.push([a,len]);edges.push([u,v]);
  }
  for(const n of V.nodes)junctions.set(n,add(n));
  const seen=new Set();
  for(const {from,to} of V.lanes){
    const a=junctions.get(from),b=junctions.get(to),key=Math.min(a,b)+'/'+Math.max(a,b);
    if(seen.has(key))continue;seen.add(key);
    const count=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/6);
    let prev=a;
    for(let i=1;i<count;i++){
      const t=i/count,next=add({x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t});
      link(prev,next);prev=next;
    }
    link(prev,b);
  }
  function nearest(p,max=pts.length){
    let best=Infinity,idx=0;
    for(let i=0;i<max;i++){
      const d=(pts[i].x-p.x)**2+(pts[i].z-p.z)**2;
      if(d<best){best=d;idx=i}
    }
    return idx;
  }
  const route=V.alpineRoad;
  let prev=nearest(route[0],V.nodes.length);
  for(let i=0;i<route.length;i+=2){const next=add(route[i]);link(prev,next);prev=next}
  link(prev,nearest(route[route.length-1],V.nodes.length));
  let last=-1,dist,parent;
  function path(start,goal){
    const a=nearest(start),b=nearest(goal);
    if(last!==b){
      last=b;dist=new Float64Array(pts.length).fill(Infinity);parent=new Int32Array(pts.length).fill(-1);
      const queue=[b];dist[b]=0;
      for(let i=0;i<queue.length;i++){
        const j=queue[i];
        for(const [k,len] of pts[j].adj)if(dist[j]+len<dist[k]){
          dist[k]=dist[j]+len;parent[k]=j;queue.push(k);
        }
      }
    }
    const line=[];for(let i=a;i!==-1;i=parent[i])line.push(pts[i]);
    return {line,meters:dist[a]+Math.hypot(pts[b].x-goal.x,pts[b].z-goal.z)};
  }
  return {edges,path};
}
const mini=document.createElement('canvas');
mini.width=440;mini.height=366;
mini.style.cssText='position:absolute;right:20px;bottom:72px;width:clamp(148px,18vw,220px);border:1px solid #ffffff4a;border-radius:16px;box-shadow:0 6px 24px #0006';
hud.appendChild(mini);
const atlas=document.createElement('dialog');
atlas.style.cssText='margin:auto;background:#111b26;color:white;border:1px solid #455264;border-radius:16px;width:min(94vw,1100px);padding:16px;font:15px system-ui';
atlas.innerHTML='<header style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><strong>CARTE · Ville et cols</strong><button>Fermer (M)</button></header><canvas width="1600" height="760" style="width:100%;display:block;cursor:crosshair;touch-action:none"></canvas><p>Clique sur la carte pour tracer un trajet. Le trait pointillé indique la fin du trajet hors route.</p><div style="display:flex;gap:6px;flex-wrap:wrap"></div>';
document.body.appendChild(atlas);
const full=atlas.querySelector('canvas'),home={x:14,z:1,name:'Garage'};
let gps=null,gpsCity=null,nextPaint=0;
function mapPlayer(){return ride.driving?ride.car:S}
function drawMap(big){
  const V=CITY.V,p=mapPlayer();if(!V||!p)return;
  if(gpsCity!==V){gps=roadGraph(V);gpsCity=V}
  const canvas=big?full:mini,ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const scale=big ? .92 : ride.driving ? 1.52 : 2.5;
  const cx=big?345:p.x,cz=big?0:p.z;
  const X=u=>w/2+(u.x-cx)*scale,Y=u=>h/2-(big?24:0)+(u.z-cz)*scale;
  const stops=[home,...V.dealers];
  ctx.fillStyle='#192d30';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#202935';ctx.fillRect(X({x:-462}),Y({z:-361}),696*scale,730*scale);
  if(big){
    ctx.fillStyle='#2c4744';ctx.font='bold 42px system-ui';ctx.fillText('LES COLS',860,345);
    ctx.fillStyle='#334155';ctx.fillText('VILLE',115,351);
  }
  ctx.lineCap=ctx.lineJoin='round';
  ctx.beginPath();
  for(const [a,b] of gps.edges){
    if(!big&&(Math.abs(a.x-cx)>170||Math.abs(a.z-cz)>150))continue;
    ctx.moveTo(X(a),Y(a));ctx.lineTo(X(b),Y(b));
  }
  ctx.strokeStyle='#435565';ctx.lineWidth=scale*10;ctx.stroke();
  ctx.strokeStyle='#748795';ctx.lineWidth=scale*6;ctx.stroke();
  function dot(u,col,r){ctx.beginPath();ctx.arc(X(u),Y(u),r,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();ctx.strokeStyle='#101924';ctx.lineWidth=3;ctx.stroke()}
  let label='M   CARTE';
  if(!big&&destination&&Math.hypot(p.x-destination.x,p.z-destination.z)<5)destination=null;
  if(destination){
    const {line,meters}=gps.path(p,destination);
    ctx.strokeStyle='#d68bff';ctx.lineWidth=big?6:9;ctx.beginPath();
    for(const v of line)ctx.lineTo(X(v),Y(v));ctx.stroke();
    ctx.beginPath();const end=line[line.length-1];ctx.moveTo(X(end),Y(end));ctx.lineTo(X(destination),Y(destination));
    ctx.setLineDash([5,9]);ctx.stroke();ctx.setLineDash([]);
    label=destination.name+'  ·  '+(meters>=1000?(meters/1000).toFixed(1)+' km':Math.round(meters)+' m');
  }
  for(const d of stops){
    dot(d,d.accent||'#70edb0',big?9:10);
    if(big){ctx.fillStyle='#fff';ctx.font='bold 17px system-ui';ctx.textAlign=d.x<0?'right':'left';ctx.fillText(d.name,X(d)+(d.x<0?-13:13),Y(d)-10);ctx.textAlign='left'}
  }
  if(destination)dot(destination,'#e397ff',12);
  ctx.save();ctx.translate(X(p),Y(p));ctx.rotate(ride.driving?Math.PI-p.yaw:-S.yaw);
  ctx.beginPath();ctx.moveTo(0,-19);ctx.lineTo(-13,14);ctx.lineTo(0,8);ctx.lineTo(13,14);ctx.closePath();
  ctx.fillStyle='white';ctx.fill();ctx.strokeStyle='#111827';ctx.lineWidth=3;ctx.stroke();ctx.restore();
  ctx.fillStyle='#101824ed';ctx.fillRect(0,h-50,w,50);ctx.fillStyle='white';ctx.font='bold 23px system-ui';ctx.fillText(label,16,h-17);
  ctx.fillText('N',w-38,34);if(!big&&destination)ctx.fillText('M',w-40,h-17);
  if(big)full.onclick=e=>{
    const r=full.getBoundingClientRect();
    if((e.clientY-r.top)/r.height>(h-50)/h)return;
    const point={x:cx+((e.clientX-r.left)/r.width-.5)*w/scale,z:cz+(((e.clientY-r.top)/r.height-.5)*h+24)/scale,name:'Repère'};
    destination=stops.find(d=>Math.hypot(d.x-point.x,d.z-point.z)<17)||point;drawMap(true);
  };
}
function openMap(){
  if(!CITY.att||ride.anim)return;
  ride.menu=true;for(const k in keys)keys[k]=false;
  const list=atlas.querySelector('div');list.replaceChildren();
  for(const d of [home,...CITY.V.dealers,null]){
    const b=document.createElement('button');b.textContent=d?d.name:'Effacer le trajet';
    b.onclick=()=>{destination=d;drawMap(true)};list.appendChild(b);
  }
  unlock();atlas.showModal();drawMap(true);
}
atlas.querySelector('button').onclick=()=>dismissKiosk();
atlas.oncancel=e=>{e.preventDefault();dismissKiosk()};
function routes(){
  guide.innerHTML='<small>CONCESSIONS · Choisir une destination</small>';
  for(const d of CITY.V.dealers){
    const btn=document.createElement('button');
    btn.textContent=d.brand+' · '+Math.round(Math.hypot(d.x-S.x,d.z-S.z))+' m';
    btn.onclick=()=>{destination=d;dismissKiosk()};guide.appendChild(btn);
  }
}

function openKiosk(){
  if(!CITY.att||ride.anim||ride.menu)return;
  ride.menu=true;routes();selection.replaceChildren();
  for(const s of garageStock().filter(owned))selection.add(new Option(s.name+'  ·  '+s.hp+' ch',s.id,false,s.id===G.sel().car.id));
  if(selection.selectedIndex<0 && selection.length)selection.selectedIndex=0;
  take.disabled=!selection.length;
  kiosk.querySelector('p').textContent=!selection.length?'Aucune voiture disponible.':ride.car?ride.car.spec.name+' rentrera au garage.':'Sortie sur l’avenue.';
  for(const k in keys)keys[k]=false;
  unlock();kiosk.showModal();selection.focus();
}
function dismissKiosk(){
  if(!ride.menu)return;
  ride.menu=false;if(atlas.open)atlas.close();if(shop.open)shop.close();if(kiosk.open)kiosk.close();pause.classList.remove('on');if(S.on)lock();
}
cancel.onclick=dismissKiosk;
kiosk.oncancel=e=>{e.preventDefault();dismissKiosk();};
function removeVehicle(c){
  if(!c)return;
  const mesh=c.mesh;
  mesh.parent?.remove(mesh);
  // Les matériaux et géométries importés restent partagés avec le garage.
  const cockpit=mesh.userData.cockpit;
  if(cockpit){
    cockpit.userData.gauge.tex.dispose();
    cockpit.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  }
  mesh.userData.body.traverse(o=>{if(o.isMesh&&!o.userData.oldWheel)o.geometry.dispose();});
}
function clearRide(){
  G.camReset();
  removeVehicle(ride.car);
  G.citySound(null);
  ride.car=null;ride.anim=null;ride.driving=false;ride.acc=ride.steer=0;
  S.onFoot=true;S.parkedCar=null;$('frPerso').hidden=false;S.prompt='';promptEl.classList.remove('on');
  if(me)me.root.visible=meM.root.visible=true;
  hud.querySelectorAll('.fk,.stance,.cross').forEach(el=>el.style.removeProperty('display'));
  G.camera.up.set(0,1,0);
}
function board(){
  G.citySound(ride.car);
  ride.driving=true;ride.acc=ride.steer=0;S.onFoot=false;S.parkedCar=null;$('frPerso').hidden=true;
  me.sleeves.visible=me.root.visible=meM.root.visible=false;
  hud.querySelectorAll('.fk,.stance,.cross').forEach(el=>el.style.display='none');
  for(const k in keys)keys[k]=false;
}
function dispatchCar(spec){
  if(!spec||!owned(spec)||!CITY.att)return;
  const previous=ride.car, sel=G.sel();
  const next=G.cityCar(spec,spec.id===sel.car.id?sel.color:spec.color);
  next.auto=true;next.place(19,.14,-1.6,Math.PI/2);
  G.lobby.scene.add(next.mesh);next.mesh.visible=!previous;
  ride.anim={previous,time:0};ride.car=next;
  board();dismissKiosk();
}
take.onclick=()=>dispatchCar(garageStock().find(s=>s.id===selection.value));
selection.ondblclick=take.onclick;
function dismount(){
  const c=ride.car;if(!c||ride.anim||c.speed>1)return;
  for(const off of [1.65,-1.65,2.4,-2.4]){
    const x=c.x+Math.cos(c.yaw)*off,z=c.z-Math.sin(c.yaw)*off,y=CITY.V.altitude(x,z);
    if(CITY.V.near(x,z,2).some(o=>o.y1>y+.3&&o.y0<y+1.85&&sep(o,x,z)[0]<.4))continue;
    c.v.x=c.v.y=c.v.z=c.w.x=c.w.y=c.w.z=0;c.updateAliases();
    ride.car=null;clearRide();ride.car=c;
    S.parkedCar={x:c.x,z:c.z,hx:.94,hz:2.22,rot:c.yaw,y0:y,y1:y+1.4};
    Object.assign(S,{x,y,z,yaw:Math.atan2(x-c.x,z-c.z),pitch:-.1,vx:0,vy:0,vz:0,ground:true,eyeY:y+P.eyeS,jumpQ:0});
    return;
  }
}
function cityGround(hint,x,z){
  const A=CITY.V.altitude,g=hint.surface||(hint.surface={...GAME_DATA.SURF.asphalt,wallD:1e6,lat:0,tx:0,tz:1,B:10});
  const dx=A(x-.5,z)-A(x+.5,z),dz=A(x,z-.5)-A(x,z+.5),n=Math.hypot(1,dx,dz);
  // Bord du parvis à la sortie du garage, raccord progressif à la chaussée.
  const ramp=Math.min(clamp((21.1-x)/1.35,0,1),clamp((x-13.5)/1.2,0,1),clamp((6-Math.abs(z+1.6))/2,0,1));
  g.y=A(x,z)+.145*ramp;g.nx=dx/n;g.ny=1/n;g.nz=dz/n;return g;
}
const cityEnv={ground:cityGround};
function driveStep(c,h,near){
  const turn=Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft));
  const rate=turn?7/(1+c.speed/45):10;
  ride.steer+=clamp(turn-ride.steer,-rate*h,rate*h);
  Object.assign(c.inp,{thr:+!!(keys.KeyW||keys.ArrowUp),brk:+!!(keys.KeyS||keys.ArrowDown),hb:+!!keys.Space,steer:ride.steer});
  c.step(h,cityEnv,G.driveOptions);
  const L=CITY.V.limits;
  for(const offset of [-1.23,0,1.23]){
    for(const o of near){
      if(o.y1<c.p.y-c.P.h+.28||o.y0>c.p.y+1)continue;
      const [d,nx,nz]=sep(o,c.p.x+Math.sin(c.yaw)*offset,c.p.z+Math.cos(c.yaw)*offset);
      if(d>=.91)continue;
      c.p.x+=nx*(.91-d);c.p.z+=nz*(.91-d);
      const vn=Math.min(0,c.v.x*nx+c.v.z*nz);c.v.x-=vn*nx;c.v.z-=vn*nz;
    }
  }
  if(c.p.x<15.2&&c.p.x>9&&Math.abs(c.p.z+1.6)<3.9){
    c.p.x=15.2;c.v.x=Math.max(0,c.v.x);
  }
  for(const axis of ['x','z']){
    const v=clamp(c.p[axis],L[axis+'0']+2,L[axis+'1']-2);
    if(v!==c.p[axis]){c.p[axis]=v;c.v[axis]=0;}
  }
  c.updateAliases();
}
function driveFrame(dt,camera,renderer,sc){
  const c=ride.car, a=ride.anim, V=CITY.V;
  if(ride.menu||pause.classList.contains('on')||loadEl.classList.contains('on'))dt=0;
  let label='';
  camera.up.set(0,1,0);camera.near=.06;camera.far=2600;camera.fov=65;
  if(a){
    a.time+=dt;
    const back=!!a.previous, t=clamp(a.time/(back?1.45:2),0,1);
    const u=t*t*(3-2*t), model=back?a.previous:c;
    label=back?'Retour au garage':'Sortie du garage';
    model.mesh.visible=true;model.mesh.rotation.set(0,Math.PI/2,0);
    model.mesh.position.set(8.5+10.5*(back?1-u:u),.15,-1.6);
    for(const w of model.mesh.userData.wheels)w.spin.rotation.x+=(back?-1:1)*dt*6*t*(1-t)*10.5/(model.P.R*(back?1.45:2));
    // Plan de trois quarts côté cour, hors de la bande de stationnement.
    const progress=back?1-u:u;
    camera.position.set(20.3+.38*progress,2.85-.66*progress,-5.7-1.08*progress);
    camera.lookAt(Math.max(12.1,model.mesh.position.x),.94,-1.6);
    if(t>=1){
      if(back){removeVehicle(model);a.previous=null;a.time=0;}
      else {ride.anim=null;ride.acc=0;}
    }
  }else{
    ride.acc+=dt;
    const near=V.near(c.x,c.z,6+c.speed*dt);
    while(ride.acc>=1/240){driveStep(c,1/240,near);ride.acc-=1/240;}
    if(c.p.y<V.altitude(c.x,c.z)-1||!Number.isFinite(c.p.y))c.place(19,.14,-1.6,Math.PI/2);
    const mesh=c.mesh;
    mesh.quaternion.copy(c.q);
    tmpV.set(0,c.P.h,0).applyQuaternion(mesh.quaternion);
    mesh.position.copy(c.p).sub(tmpV);
    mesh.userData.wheels.forEach((w,i)=>{
      const wh=c.wheels[i];w.piv.position.y=wh.hp.y-wh.ext+c.P.h;w.piv.rotation.y=wh.steer;w.spin.rotation.x+=wh.omega*dt;
    });
    camera.fov=G.driveFov(c);
    if(G.camMode>=2)G.cityCamera(c,dt);
    else{
      const far=G.camMode===1,dist=far?10.5:6.3;
      const dx=Math.sin(c.yaw),dz=Math.cos(c.yaw);
      const tx=c.x-dx*dist,tz=c.z-dz*dist,ty=Math.max(c.y+(far?3.6:2.2),V.altitude(tx,tz)+1.2);
      const k=camClear(c.x,c.y+.9,c.z,tx,ty,tz);
      camera.position.set(c.x+(tx-c.x)*k,c.y+.9+(ty-c.y-.9)*k,c.z+(tz-c.z)*k);
      camera.lookAt(c.x+dx*2.5,c.y+1,c.z+dz*2.5);
    }
    label=Math.round(c.speed*3.6)+' km/h · '+(c.gear<0?'R':c.gear)+' · '+(c.x>250?'Route des cols':'Ville');
  }
  G.au.cityActive=dt>0&&!a?.previous;
  S.x=c.x;S.z=c.z;S.y=c.p.y;S.inside=false;
  roomVisible(!!a||Math.hypot(c.x-13,c.z+1.6)<17);
  camera.updateProjectionMatrix();camera.userData.fogFar=sc.fog?.far||360;
  V.update(dt,camera,S,false);
  $('frWhere').textContent=c.spec.name+' · '+label;
  const text=a?label:'C · '+G.driveView+'   /   R · Garage'+(c.speed<1?'   /   E · Descendre':'');

  if(S.prompt!==text){S.prompt=text;promptEl.textContent=text;promptEl.classList.add('on');}
  renderer.render(sc,camera);return true;
}

function enter() {
  if (S.on) return; S.on = true;
  Object.assign(S, { x: SPAWN.x, y: 0, z: SPAWN.z, vx: 0, vy: 0, vz: 0, yaw: SPAWN.yaw, pitch: -0.06, c: 0, ground: true, tp: false, tpK: 0, eyeY: P.eyeS, fov: 72, lastSpin: null, landK: 0, inside: true });
  for (const k in keys) keys[k] = false;
  if (G.show) G.show('sFree'); document.body.classList.add('frOn');
  findLobbyParts(); dyn.key = '';
  const lq = lowQ(); if (me && me.low !== lq) { me.dispose(); meM.dispose(); me = meM = null; }
  if (!me) { me = makeChar(LOOK); meM = makeChar(LOOK); me.low = meM.low = lq; } else { me.apply(LOOK); meM.apply(LOOK); }
  attachChar();
  ensureCity();
  const a = audio(); if (a && a.state !== 'running') a.resume().catch(() => {});
  lock();
}
function attachChar() { const sc = G.lobby && G.lobby.scene; if (!sc || !me) return; if(me.sleeves.parent!==sc)sc.add(me.sleeves); if (me.root.parent !== sc) sc.add(me.root); if (dyn.mirror && meM.root.parent !== dyn.mirror) dyn.mirror.add(meM.root); }
function exit() {
  if (!S.on) return; S.on = false; if(ride.menu)dismissKiosk(); if(ride.anim?.previous)removeVehicle(ride.anim.previous);clearRide(); unlock(); edClose(false); pause.classList.remove('on'); document.body.classList.remove('frOn'); loadEl.classList.remove('on');
  if(me?.sleeves.parent)me.sleeves.parent.remove(me.sleeves);
  if (me && me.root.parent) me.root.parent.remove(me.root); if (meM && meM.root.parent) meM.root.parent.remove(meM.root);
  roomVisible(true); detachCity(); if (amb) amb.gain.value = 0;
  if (camSaved) { const [cam, n, f] = camSaved; cam.near = n; cam.far = f; cam.updateProjectionMatrix(); camSaved = null; }
  if (G.show) G.show('sHome');
}
const cv = () => (G.renderer && G.renderer.domElement) || $('c');
function lock() { if (ED.open) return; const c = cv(); try { const p = c.requestPointerLock && c.requestPointerLock(); if (p && p.catch) p.catch(() => pause.classList.add('on')); } catch (e) { pause.classList.add('on'); } }
function unlock() { if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {} }
document.addEventListener('pointerlockchange', () => { S.locked = document.pointerLockElement === cv(); if (!S.on) return; pause.classList.toggle('on', !S.locked && !ED.open && !ride.menu); if (!S.locked) for (const k in keys) keys[k] = false; });
$('frGo').onclick = () => { const a = audio(); if (a && a.state !== 'running') a.resume().catch(() => {}); lock(); };
$('frQuit').onclick = () => exit();
$('frPerso').onclick = () => {if(!ride.driving)edOpen();};
pause.addEventListener('click', e => { if (e.target === pause) $('frGo').click(); });
// sans verrouillage de la souris (refusé, tactile) : regarder en glissant
let dragX = null, dragY = null;
addEventListener('pointerdown', e => { if (!S.on || ED.open) return; if (!S.locked && e.target === cv()) { dragX = e.clientX; dragY = e.clientY; } });
addEventListener('pointerup', () => { dragX = null; });
addEventListener('mousemove', e => { if (!S.on || ED.open) return;
  if (S.locked) { S.yaw -= e.movementX * P.sens; S.pitch = clamp(S.pitch - e.movementY * P.sens, -1.45, 1.45); }
  else if (dragX != null) { S.yaw -= (e.clientX - dragX) * 0.005; S.pitch = clamp(S.pitch - (e.clientY - dragY) * 0.005, -1.45, 1.45); dragX = e.clientX; dragY = e.clientY; } });
addEventListener('keydown', e => { if (!S.on) return;
  if(e.code==='KeyM'&&!ED.open&&!e.repeat&&(atlas.open||(!ride.menu&&!pause.classList.contains('on')))){
    e.preventDefault();e.stopImmediatePropagation();if(atlas.open)dismissKiosk();else openMap();return;
  }
  if(ride.menu){e.stopImmediatePropagation();return;}
  if(!ED.open&&!e.repeat&&!pause.classList.contains('on')&&!loadEl.classList.contains('on')){
    if(e.code==='KeyE'){
      e.preventDefault();e.stopImmediatePropagation();
      if(ride.driving)dismount();else if(nearestDealer())openDealer(nearestDealer());else if(byTerminal())openKiosk();else if(byCar())board();
      return;
    }
    if(ride.driving){
      if(!ride.anim){
        if(e.code==='KeyC'){G.camReset();G.camMode=(G.camMode+1)%4;}
        if(e.code==='PageUp'||e.code==='NumpadAdd')G.driveZoom(2);
        if(e.code==='PageDown'||e.code==='NumpadSubtract')G.driveZoom(-2);
      }
      if(e.code==='KeyR'&&!ride.anim){ride.car.place(19,.14,-1.6,Math.PI/2);G.camReset();}
      if(e.code!=='Escape')e.preventDefault();
      e.stopImmediatePropagation();keys[e.code]=true;return;
    }
  }
  if (ED.open) { if (e.code === 'Escape') { e.preventDefault(); edClose(false); } e.stopImmediatePropagation(); return; }
  if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
  if(ride.driving){e.stopImmediatePropagation();return;}
  if (e.code === 'KeyF') return; // plein écran : géré par le jeu
  e.stopImmediatePropagation(); if (e.code !== 'Escape') e.preventDefault();
  if (!e.repeat) { keys[e.code] = true; if (e.code === 'Space') S.jumpQ = 0.15; if (e.code === 'KeyV') S.tp = !S.tp; if (e.code === 'KeyP') edOpen(); } }, true);
addEventListener('keyup', e => { if (!S.on) return; keys[e.code] = false; e.stopImmediatePropagation(); }, true);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------- éditeur « Mon perso » ----------
const ed = document.createElement('div'); ed.id = 'frEd';
const SW = { skin: ['#f1c7a8', '#e0ac88', '#c99474', '#a8714f', '#7d4f33', '#4f3021'], hair: ['#0f0d0c', '#2b1d14', '#5a3a22', '#9a6a3a', '#d7b878', '#8e8e8e'],
  jacket: ['#2f9e64', '#1f5fbf', '#c0392b', '#e8b31c', '#1b1c20', '#ececec', '#7b3fbf', '#ff6a2a'], pants: ['#2b2f3a', '#1b1c20', '#3d5a80', '#6b5a43', '#8d8f93'] };
ed.innerHTML = `<div class="ed"><div class="l"><canvas id="frCrop" width="${FTW}" height="${FTH}"></canvas>
<div class="tip">Glisse la photo pour mettre tes yeux sur les deux repères verts. Molette ou pincement = zoom.</div>
<label>Zoom<input type="range" id="frZ" min="-1.2" max="1.2" step="0.01" value="0"></label>
<label>Rotation<input type="range" id="frR" min="-30" max="30" step="0.5" value="0"></label></div>
<div class="r"><h2>MON PERSO</h2><div class="msg" id="frMsg"></div>
<div class="btns"><button class="imp" id="frImp">Importer une photo de face</button><button id="frSelf">Selfie (téléphone)</button><button id="frAuto">Recadrer auto</button><button id="frDel">Supprimer la photo</button><button id="frTint">Peau d'après la photo</button></div>
<div class="sw" data-k="skin"><span>Peau</span></div><div class="sw" data-k="hair"><span>Cheveux</span></div><div class="sw" data-k="jacket"><span>Veste</span></div><div class="sw" data-k="pants"><span>Pantalon</span></div>
<div class="sw"><span>Tête</span><div class="seg"><button data-h="cap">Casquette</button><button data-h="hair">Cheveux</button></div></div>
<div class="priv">La photo reste sur cet appareil (sauvegarde du jeu). Elle n'est envoyée nulle part.</div>
<div class="row"><button id="frCancel">Annuler</button><button class="go" id="frSave">Enregistrer</button></div></div></div>
<input type="file" id="frFile" accept="image/*" hidden><input type="file" id="frFileCam" accept="image/*" capture="user" hidden>`;
document.body.appendChild(ed);
const ED = { open: false, look: null, img: null, drag: null, pinch: null, baseS: 1 };
const crop = $('frCrop'), cropG = crop.getContext('2d'), msg = (t, err) => { const m = $('frMsg'); m.textContent = t; m.classList.toggle('err', !!err); };
for (const el of ed.querySelectorAll('.sw[data-k]')) { const k = el.dataset.k;
  for (const c of SW[k]) { const i = document.createElement('i'); i.style.background = c; i.dataset.c = c; i.onclick = () => { ED.look[k] = c; edUpdate(); }; el.appendChild(i); }
  const inp = document.createElement('input'); inp.type = 'color'; inp.oninput = () => { ED.look[k] = inp.value; edUpdate(); }; el.appendChild(inp); }
for (const b of ed.querySelectorAll('.seg button')) b.onclick = () => { ED.look.hat = b.dataset.h; edUpdate(); };
function edOpen() {
  if (!S.on || ED.open) return; ED.open = true; unlock(); pause.classList.remove('on'); for (const k in keys) keys[k] = false;
  ED.look = JSON.parse(JSON.stringify(Object.assign({}, DEF_LOOK, me ? me.look : LOOK)));
  ED.img = null; ED.baseS = null; if (ED.look.src) { const im = new Image(); im.onload = () => { ED.img = im; edUpdate(); }; im.src = ED.look.src; }
  msg(ED.look.src ? 'Ta photo est en place. Tu peux la recadrer, la changer ou la supprimer.' : 'Importe une photo de ton visage, de face, bien éclairée. Le jeu la cale sur la tête de ton perso.');
  ed.classList.add('on'); edUpdate();
}
function edClose(save) {
  if (!ED.open) return; ED.open = false; ed.classList.remove('on');
  if (save) { LOOK = ED.look; if (!saveLook(LOOK)) { const l2 = Object.assign({}, LOOK, { src: null, fit: null }); saveLook(l2); } }
  if (me) { me.apply(LOOK); meM.apply(LOOK); }
  if (S.on) pause.classList.add('on');
}
$('frCancel').onclick = () => edClose(false);
$('frSave').onclick = () => { const big = ED.look.src && ED.look.src.length > 2.5e6; edClose(true); if (big) console.warn('photo volumineuse'); };
$('frImp').onclick = () => $('frFile').click();
$('frSelf').onclick = () => $('frFileCam').click();
$('frDel').onclick = () => { ED.look.src = null; ED.look.fit = null; ED.img = null; msg('Photo supprimée. Clique sur « Enregistrer » pour garder ce choix.'); edUpdate(); };
$('frAuto').onclick = () => { if (ED.img) autoFit(ED.img, true); };
$('frTint').onclick = () => { if (ED.img && ED.look.fit) { const s = sampleSkin(ED.img, ED.look.fit); if (s) { ED.look.skin = s; edUpdate(); } } };
for (const id of ['frFile', 'frFileCam']) $(id).onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) loadPhoto(f); };
function loadPhoto(file) {
  if (!/^image\//.test(file.type || 'image/')) { msg('Ce fichier n\'est pas une image.', true); return; }
  msg('Chargement de la photo…');
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => { URL.revokeObjectURL(url);
    // réduite à 720 px max (sauvegarde légère), JPEG
    const k = Math.min(1, 720 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const src = c.toDataURL('image/jpeg', 0.86);
    const im2 = new Image(); im2.onload = () => { ED.img = im2; ED.look.src = src; autoFit(im2, true, true); }; im2.src = src; };
  im.onerror = () => { URL.revokeObjectURL(url); msg('Impossible de lire cette image (formats : JPG, PNG, WebP).', true); };
  im.src = url;
}
// cadrage : les yeux de la photo sur les repères (EYE_L, EYE_R)
function fitFromEyes(img, a, b) {
  if (a.x > b.x) { const t = a; a = b; b = t; }
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, s = (EYE_R - EYE_L) / d, rot = -Math.atan2(b.y - a.y, b.x - a.x);
  const mx = (a.x + b.x) / 2 - img.width / 2, my = (a.y + b.y) / 2 - img.height / 2, cs = Math.cos(rot), sn = Math.sin(rot);
  return { s, rot, ox: FTW / 2 - s * (mx * cs - my * sn), oy: EYE_Y - s * (mx * sn + my * cs) };
}
function guessFit(img) { const w = img.width, h = img.height, d = Math.min(w, h) * 0.19; return fitFromEyes(img, { x: w / 2 - d / 2, y: h * 0.42 }, { x: w / 2 + d / 2, y: h * 0.42 }); }
function autoFit(img, announce, tint) {
  ED.look.fit = guessFit(img); ED.baseS = null; edUpdate();
  if (announce) msg('Recherche de ton visage…');
  detectEyes(img).then(r => {
    if (ED.img !== img) return;
    if (r) { ED.look.fit = fitFromEyes(img, r[0], r[1]); ED.baseS = null; msg('Visage trouvé et calé sur la tête. Ajuste si besoin, puis « Enregistrer ».'); }
    else msg('Visage non détecté automatiquement : place tes yeux sur les repères verts à la main.', false);
    if (tint) { const s = sampleSkin(img, ED.look.fit); if (s) ED.look.skin = s; }
    edUpdate(); });
}
// détection du visage (MediaPipe Tasks Vision, chargé seulement quand on importe une photo)
const MP_BASE = window.MP_VISION_BASE || 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MP_MODEL = window.MP_FACE_MODEL || 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
let detP = null;
function detector() {
  if (!detP) detP = (async () => {
    const mp = await import(MP_BASE + '/vision_bundle.mjs');
    const files = await mp.FilesetResolver.forVisionTasks(MP_BASE + '/wasm');
    return mp.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MP_MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', minDetectionConfidence: 0.4 });
  })().catch(e => { console.warn('freeroam : détection du visage indisponible', e); detP = null; return null; });
  return detP;
}
async function detectEyes(img) {
  try { const det = await Promise.race([detector(), new Promise(r => setTimeout(() => r(null), 20000))]); if (!det) return null;
    const res = det.detect(img); const ds = (res && res.detections) || []; if (!ds.length) return null;
    const best = ds.reduce((a, b) => (b.boundingBox.width * b.boundingBox.height > a.boundingBox.width * a.boundingBox.height ? b : a));
    const k = best.keypoints; if (!k || k.length < 2) return null;
    return [{ x: k[0].x * img.width, y: k[0].y * img.height }, { x: k[1].x * img.width, y: k[1].y * img.height }];
  } catch (e) { console.warn('freeroam : détection', e); return null; }
}
function edUpdate() {
  const L = ED.look, f = L.fit;
  // aperçu de recadrage
  cropG.setTransform(1, 0, 0, 1, 0, 0); cropG.fillStyle = '#0c0d10'; cropG.fillRect(0, 0, FTW, FTH);
  if (ED.img && f) {
    drawPhoto(cropG, ED.img, f);
    cropG.save(); cropG.fillStyle = 'rgba(8,9,12,.62)'; cropG.beginPath(); cropG.rect(0, 0, FTW, FTH); cropG.ellipse(OV.cx, OV.cy, OV.rx, OV.ry, 0, 0, Math.PI * 2, true); cropG.fill('evenodd'); cropG.restore();
    cropG.strokeStyle = 'rgba(53,208,127,.85)'; cropG.lineWidth = 2; ovalPath(cropG, 1); cropG.stroke();
    for (const x of [EYE_L, EYE_R]) { cropG.beginPath(); cropG.arc(x, EYE_Y, 9, 0, Math.PI * 2); cropG.stroke(); cropG.beginPath(); cropG.moveTo(x - 14, EYE_Y); cropG.lineTo(x + 14, EYE_Y); cropG.stroke(); }
    cropG.setLineDash([4, 5]); cropG.beginPath(); cropG.moveTo(FTW / 2, EYE_Y + 20); cropG.lineTo(FTW / 2, EYE_Y + 112); cropG.stroke(); cropG.setLineDash([]);
  } else { composeFace(crop, L, null); cropG.fillStyle = 'rgba(12,13,16,.55)'; cropG.fillRect(0, FTH - 44, FTW, 44); cropG.fillStyle = '#c3c8d1'; cropG.font = '600 15px Barlow, sans-serif'; cropG.textAlign = 'center'; cropG.fillText('Pas de photo : visage dessiné', FTW / 2, FTH - 17); }
  $('frZ').value = f ? Math.log(f.s / (ED.baseS = ED.baseS || f.s)) : 0;
  $('frR').value = f ? (-f.rot * 180 / Math.PI).toFixed(1) : 0;
  for (const b of ['frAuto', 'frDel', 'frTint']) $(b).disabled = !ED.img; $('frZ').disabled = $('frR').disabled = !f;
  for (const el of ed.querySelectorAll('.sw[data-k]')) for (const i of el.querySelectorAll('i')) i.classList.toggle('on', i.dataset.c === L[el.dataset.k]);
  for (const b of ed.querySelectorAll('.seg button')) b.classList.toggle('on', b.dataset.h === L.hat);
  if (me) { me.apply(L); meM.apply(L); }
}
// glisser / zoom / rotation autour du point entre les yeux
const cropPt = e => { const r = crop.getBoundingClientRect(); return [(e.clientX - r.left) * FTW / r.width, (e.clientY - r.top) * FTH / r.height]; };
function zoomBy(k) { const f = ED.look.fit; if (!f) return; const ns = clamp(f.s * k, 0.02, 40); k = ns / f.s; f.ox = FTW / 2 + (f.ox - FTW / 2) * k; f.oy = EYE_Y + (f.oy - EYE_Y) * k; f.s = ns; }
function rotTo(a) { const f = ED.look.fit; if (!f) return; const d = a - f.rot, cs = Math.cos(d), sn = Math.sin(d), x = f.ox - FTW / 2, y = f.oy - EYE_Y; f.ox = FTW / 2 + x * cs - y * sn; f.oy = EYE_Y + x * sn + y * cs; f.rot = a; }
const ptrs = new Map();
crop.addEventListener('pointerdown', e => { if (!ED.look.fit) return; crop.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, cropPt(e)); });
crop.addEventListener('pointermove', e => { if (!ptrs.has(e.pointerId) || !ED.look.fit) return; const p = cropPt(e), o = ptrs.get(e.pointerId);
  if (ptrs.size === 1) { ED.look.fit.ox += p[0] - o[0]; ED.look.fit.oy += p[1] - o[1]; }
  else { const [a, b] = [...ptrs.values()], other = a === o ? b : a, d0 = Math.hypot(o[0] - other[0], o[1] - other[1]), d1 = Math.hypot(p[0] - other[0], p[1] - other[1]); if (d0 > 4) zoomBy(d1 / d0); }
  ptrs.set(e.pointerId, p); edUpdate(); });
const endPtr = e => ptrs.delete(e.pointerId); crop.addEventListener('pointerup', endPtr); crop.addEventListener('pointercancel', endPtr);
crop.addEventListener('wheel', e => { if (!ED.look.fit) return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0012)); edUpdate(); }, { passive: false });
$('frZ').oninput = e => { const f = ED.look.fit; if (!f) return; zoomBy(ED.baseS * Math.exp(+e.target.value) / f.s); edUpdate(); };
$('frR').oninput = e => { rotTo(-(+e.target.value) * Math.PI / 180); edUpdate(); };

// ---------- simulation ----------
function sim(h) {
  const k = keys;
  CUR = colsNear(S.x, S.z, 3, bufSim);
  let fx = ((k.KeyD || k.ArrowRight) ? 1 : 0) - ((k.KeyA || k.ArrowLeft) ? 1 : 0), fz = ((k.KeyW || k.ArrowUp) ? 1 : 0) - ((k.KeyS || k.ArrowDown) ? 1 : 0);
  const l = Math.hypot(fx, fz); if (l > 1) { fx /= l; fz /= l; }
  // s'accroupir (on ne se relève que s'il y a la place)
  const wantC = !!k.KeyC, ceil = ceilingAt(S.y + P.hC - 0.02), roomS = ceil - S.y >= P.hS;
  S.c = clamp(S.c + ((wantC || !roomS) ? 1 : -1) * h * 6, 0, 1);
  const sprint = !!(k.ShiftLeft || k.ShiftRight) && fz > 0 && S.c < 0.3; S.sprint = sprint && l > 0;
  const sp = S.c > 0.5 ? P.crouch : sprint ? P.run : P.walk;
  const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw), wx = (cy * fx - sy * fz) * sp, wz = (-sy * fx - cy * fz) * sp;
  const acc = S.ground ? (l ? 10 : 14) : 2.2; S.vx = damp(S.vx, wx, acc, h); S.vz = damp(S.vz, wz, acc, h);
  // saut (avec un petit délai de grâce au bord)
  S.coyote = S.ground ? 0.1 : S.coyote - h; S.jumpQ -= h;
  if (S.jumpQ > 0 && S.coyote > 0 && S.c < 0.6) { S.vy = P.jumpV * (sprint ? 1.04 : 1); S.ground = false; S.coyote = 0; S.jumpQ = 0; }
  // déplacement horizontal + collisions
  const ox = S.x, oz = S.z; S.x += S.vx * h; S.z += S.vz * h; pushOut(S.ground ? P.step : P.airStep);
  if (CITY.att && CITY.V) { const L = CITY.V.limits; S.x = clamp(S.x, L.x0, L.x1); S.z = clamp(S.z, L.z0, L.z1); }
  else { S.x = Math.min(S.x, 13.4); } // ville pas encore prête : on reste au garage
  // le plateau tournant emmène le joueur
  if (S.ground && S.gId && (S.gId.tag === 'turn') && dyn.lobby) { const sp2 = dyn.lobby.spin; if (S.lastSpin != null) { const da = sp2 - S.lastSpin; if (Math.abs(da) < 0.2) { const cs = Math.cos(da), sn = Math.sin(da), x = S.x, z = S.z; S.x = x * cs + z * sn; S.z = -x * sn + z * cs; S.yaw += da; pushOut(P.step); } } S.lastSpin = sp2; } else S.lastSpin = dyn.lobby ? dyn.lobby.spin : null;
  // vertical
  const oy = S.y, hgt = height(); S.vy -= P.g * h; let ny = S.y + S.vy * h;
  if (S.vy > 0) { const cl = ceilingAt(oy + hgt - 0.02); if (ny + hgt > cl) { ny = cl - hgt; S.vy = 0; } }
  const [gr, gid] = groundAt(oy + (S.ground ? P.step : P.airStep) + 1e-3);
  if (ny <= gr) { if (!S.ground && S.vy < -4) { S.landK = Math.min(1, -S.vy / 14); stepSound(clamp(-S.vy / 18, 0.15, 0.7), gid && gid.tag === 'turn', true); } ny = gr; S.vy = 0; S.ground = true; S.gId = gid; }
  else if (S.ground && S.vy <= 0 && ny - gr < P.step) { ny = gr; S.vy = 0; S.gId = gid; }
  else { S.ground = false; S.gId = null; }
  S.y = ny;
  // pas
  const moved = Math.hypot(S.x - ox, S.z - oz); if (S.ground) { S.dist += moved; S.stepD += moved; const stride = S.c > 0.5 ? 0.7 : sprint ? 1.6 : 1.3;
    if (S.stepD > stride) { S.stepD = 0; stepSound(S.c > 0.5 ? 0.1 : sprint ? 0.42 : 0.26, S.gId && (S.gId.tag === 'turn' || S.gId.tag === 'plinth'), false); } }
}

// ---------- invites ----------
function prompts() {
  let t = '';
  const V = CITY.att && CITY.V;
  const dealer=nearestDealer();
  if(dealer)t='E · '+dealer.name+'<small>'+dealer.brand+' · Concession ville</small>';
  else if(V && byTerminal())t='E · Mes voitures<small>Choisir une voiture et sortir du garage</small>';
  else if(byCar())t='E · Reprendre le volant';
  else if (S.inside && S.x > 11.2 && S.z > -4.8 && S.z < 1.6) t = V ? 'Dehors : la ville<small>Avance pour sortir du garage</small>' : 'La ville se construit…<small>Encore un instant</small>';
  else if (!S.inside && S.x > 13 && S.x < 19 && S.z > -5 && S.z < 2) t = 'Ton garage<small>Entre par le rideau ouvert</small>';
  else if (S.inside && Math.hypot(S.x - 7.4, S.z - 2.4) < 2.6) t = 'Table des cartes<small>Monte dessus en sautant !</small>';
  else if (V && S.x > 183 && S.x < 260 && Math.min(Math.abs(S.z+40),Math.abs(S.z-140)) < 12) t = 'Route des deux cols<small>Suivre la route vers les montagnes</small>';

  if (t !== S.prompt) { S.prompt = t; if (t) promptEl.innerHTML = t; promptEl.classList.toggle('on', !!t); }
  $('frSt0').classList.toggle('on', S.c < 0.5 && !S.sprint); $('frSt1').classList.toggle('on', !!S.sprint && S.c < 0.5); $('frSt2').classList.toggle('on', S.c >= 0.5);
  const w = S.inside ? 'GARAGE · À PIED' : S.x > 250
    ? (S.z < 0 ? 'COL DES PINS' : 'COL DU LACET') + ' · ' + Math.round(V ? V.altitude(S.x,S.z) : S.y) + ' m'
    : 'EN VILLE · À PIED';
  const we = $('frWhere'); if (we.textContent !== w) we.textContent = w;
}

// ---------- caméra 3e personne : ne traverse pas les murs ----------
function camClear(hx, hy, hz, tx, ty, tz) {
  const l = colsNear((hx + tx) / 2, (hz + tz) / 2, 3.5, bufCam), n = 12;
  for (let i = 1; i <= n; i++) { const f = i / n, x = hx + (tx - hx) * f, y = hy + (ty - hy) * f, z = hz + (tz - hz) * f;
    for (const c of l) { if (y < c.y0 - 0.15 || y > c.y1 + 0.15) continue; if (sep(c, x, z)[0] < 0.22) return Math.max(0.12, (i - 1) / n); } }
  return 1;
}

// ---------- image ----------
const eul = new THREE.Euler(0, 0, 0, 'YXZ'), tmpV = new THREE.Vector3(), headW = new THREE.Vector3();
let simAcc = 0, hudT = 0;
function frame(dt, camera, renderer) {
  if (!S.on) return false;
  dt = Math.min(dt, 0.1);
  if (!camSaved) camSaved = [camera, camera.near, camera.far];
  refreshDyn(dt); attachChar();
  if (CITY.V && !CITY.building) attachCity();
  else if (!CITY.V && !CITY.building) ensureCity();
  const sc = G.lobby && G.lobby.scene;
  if (CITY.compile && sc) { // shaders de la ville compilés une fois, derrière l'écran de chargement
    CITY.compile = false; try { camera.far = 2600; camera.updateProjectionMatrix(); renderer.compile(sc, camera); } catch (e) {} loadEl.classList.remove('on'); simAcc = 0; dt = 0; }
  if(CITY.att&&!ride.menu&&performance.now()>=nextPaint){drawMap(false);nextPaint=performance.now()+100}
  if(ride.driving&&CITY.att)return driveFrame(dt,camera,renderer,sc);
  if (!ride.menu && !ED.open && !pause.classList.contains('on') && !loadEl.classList.contains('on')) { simAcc += dt; let n = 0; while (simAcc >= 1 / 120 && n < 14) { sim(1 / 120); simAcc -= 1 / 120; n++; } if (n >= 14) simAcc = 0; }
  S.inside = S.x < 13.2 && S.x > -13.2 && S.z > -11.2 && S.z < 12.2;
  // personnage
  const sp = Math.hypot(S.vx, S.vz);
  for (const ch of [me, meM]) { ch.root.position.set(S.x, S.y, S.z); ch.root.rotation.y = S.yaw; ch.pose(ED.open ? 0 : sp, S.c, !S.ground, dt, S.sprint); ch.setHeadPitch(ED.open ? 0.05 : -S.pitch * 0.5); }
  S.tpK = damp(S.tpK, S.tp ? 1 : 0, 8, dt);
  const showHead = S.tpK > 0.35 || ED.open;
  me.head.visible=true;me.root.visible=showHead;meM.root.visible=S.inside;
  me.sleeves.visible=!showHead;
  // caméra 1re personne : hauteur des yeux lissée (marches), balancement de la tête, réception
  const eye = P.eyeS + (P.eyeC - P.eyeS) * S.c; S.eyeY = damp(S.eyeY, S.y + eye, S.ground ? 16 : 40, dt);
  S.landK = damp(S.landK, 0, 7, dt);
  const bobA = S.ground ? Math.min(1, sp / 4) : 0, ph = S.dist / (S.sprint ? 1.6 : 1.3) * Math.PI;
  const by = Math.abs(Math.sin(ph)) * 0.045 * bobA - S.landK * 0.12, bx = Math.cos(ph) * 0.028 * bobA;
  S.fov = damp(S.fov, S.sprint && sp > 4 ? 80 : 72, 6, dt);
  const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw);
  if (ED.open) { // éditeur : caméra face au personnage, cadrée sur le buste
    me.head.updateWorldMatrix(true, false); headW.setFromMatrixPosition(me.head.matrixWorld);
    camera.position.set(headW.x - sy * 1.7, headW.y - 0.08, headW.z - cy * 1.7);
    camera.lookAt(headW.x + cy * 0.36, headW.y - 0.2, headW.z - sy * 0.36); S.fov = 30; // perso à droite de l'écran (panneau à gauche)
  } else {
    eul.set(S.pitch + by * 0.15, S.yaw, Math.cos(ph) * 0.006 * bobA);
    camera.quaternion.setFromEuler(eul);
    let cx = S.x + cy * bx - sy * 0.09 * (1 - S.tpK), cz = S.z - sy * bx - cy * 0.09 * (1 - S.tpK), cyy = S.eyeY + by;
    if (S.tpK > 0.001) { // 3e personne : derrière l'épaule
      tmpV.set(0.42, 0.18, S.camD).applyEuler(eul); const k = S.tpK;
      const hx = S.x, hy = S.y + height() - 0.2, hz = S.z;
      let tx = hx + tmpV.x, ty = Math.max(S.y + 0.35, hy + tmpV.y), tz = hz + tmpV.z;
      const f = camClear(hx, hy, hz, tx, ty, tz); S.camK = damp(S.camK == null ? 1 : S.camK, f, f < (S.camK || 1) ? 30 : 4, dt);
      tx = hx + (tx - hx) * S.camK; ty = hy + (ty - hy) * S.camK; tz = hz + (tz - hz) * S.camK;
      cx += (tx - cx) * k; cz += (tz - cz) * k; cyy += (ty - cyy) * k; }
    camera.position.set(cx, cyy, cz);
  }
  if(me.sleeves.visible)me.arms(camera,ph,bobA);
  const city = CITY.att && CITY.V;
  roomVisible(!city || S.inside || Math.hypot(S.x - 13, S.z + 1.6) < 16);
  camera.fov = S.fov; camera.near = ED.open ? 0.05 : 0.07; camera.far = city ? 2600 : 90; camera.updateProjectionMatrix();
  camera.userData.fogFar = sc && sc.fog ? sc.fog.far : 300;
  if (city) CITY.V.update(dt, camera, S, S.inside);
  if (amb && AC) amb.gain.value = damp(amb.gain.value, city ? (S.inside ? 0.05 : 0.22) : 0, 2, dt);
  hudT -= dt; if (hudT < 0) { hudT = 0.1; prompts(); }
  if (sc) renderer.render(sc, camera);
  return true;
}

window.Freeroam = { frame, enter, exit, get active() { return S.on; }, state: S, makeChar, cols, get look() { return LOOK; }, get me() { return me; }, city: null, editor: { open: edOpen, close: edClose, loadPhoto, get state() { return ED; } }, composeFace, P };
})();
