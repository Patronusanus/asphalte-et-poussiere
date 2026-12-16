// Asphalte & Poussière — lobby 3D : garage-showroom (Three.js r128).
// Plateau tournant, plafond hexagonal lumineux, sol brillant avec reflets, table holographique des cartes,
// pont élévateur, voiture bâchée, porte de garage entrouverte, néon, écran d'infos. Tout est procédural.
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3);

// couleur d'ambiance de chaque mode
const ACCENT = { course: '#ff3b30', drift: '#c24dff', touge: '#ff8a1a', rallye: '#ffc21a', chrono: '#1ec8ff', net: '#3d7bff', none: '#ff3b30' };
const HOLO = new THREE.Color('#5fe3ff');

function tex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.cv = c; return t;
}
function noise(g, w, h, n, amp, r) { for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(Math.random() * w, Math.random() * h, r, r); } }
const glowTex = tex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
glowTex.encoding = THREE.LinearEncoding;
const ringTex = tex(256, 256, (g, w) => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.62, 'rgba(255,255,255,0.05)'); r.addColorStop(0.73, 'rgba(255,255,255,0.9)'); r.addColorStop(0.8, 'rgba(255,255,255,0.25)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
ringTex.encoding = THREE.LinearEncoding;
const fadeTex = tex(4, 128, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(255,255,255,1)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); });
fadeTex.encoding = THREE.LinearEncoding;

const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0 }, o));
const glow = (color, o) => new THREE.MeshBasicMaterial(Object.assign({ color, toneMapped: false }, o));
const additive = (map, color, opacity) => new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
function box(w, h, d, mat, x, y, z, parent, shadow) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (shadow) { m.castShadow = true; m.receiveShadow = true; } parent.add(m); return m; }


// fusionne les maillages d'une voiture immobile par matériau (≈100 objets → ≈15 appels de rendu)
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), out = new THREE.Group(), m4 = new THREE.Matrix4();
  const shown = o => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
  root.traverse(o => {
    if (!o.isMesh || !shown(o)) return;
    if (Array.isArray(o.material) || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.position) { const c = o.clone(); m4.multiplyMatrices(inv, o.matrixWorld); c.matrixAutoUpdate = false; c.matrix.copy(m4); out.add(c); return; }
    m4.multiplyMatrices(inv, o.matrixWorld);
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(m4);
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

function create(renderer, ctx) {
  const q = ctx.qual(); // 0 basse, 1 moyenne, 2 haute
  const s = new THREE.Scene(); s.background = new THREE.Color('#090a0e'); s.fog = new THREE.Fog('#090a0e', 20, 48);
  const room = new THREE.Group(); s.add(room);
  const mirror = new THREE.Group(); mirror.scale.y = -1; s.add(mirror); // reflets du sol (objets clonés à l'envers sous un sol semi-transparent)
  const acc = new THREE.Color(ACCENT.none), accTarget = acc.clone();
  const accMats = []; // matériaux teintés par la couleur du mode : [matériau, intensité]
  const accent = (k, o) => { const m = glow(acc.clone(), o); accMats.push([m, k]); return m; };
  const flick = []; // lumières qui s'allument au démarrage

  // ---------- sol : béton ciré, joints, marquages ----------
  const FS = 44, FR = q > 1 ? 2048 : 1024, px = FR / FS;
  const floorTex = tex(FR, FR, (g, w) => {
    g.fillStyle = '#1c1d21'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = Math.random() * w, r = 40 + Math.random() * 260, gr = g.createRadialGradient(x, y, 0, x, y, r); const d = Math.random() < 0.5; gr.addColorStop(0, d ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    noise(g, w, w, w * 30, 0.08, 1.2);
    const P = (x, z) => [(x + FS / 2) * px, (z + FS / 2) * px];
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = Math.max(1, px * 0.03);
    for (let k = -FS / 2; k <= FS / 2; k += 4) { g.beginPath(); g.moveTo(...P(k, -FS / 2)); g.lineTo(...P(k, FS / 2)); g.stroke(); g.beginPath(); g.moveTo(...P(-FS / 2, k)); g.lineTo(...P(FS / 2, k)); g.stroke(); }
    // cercle autour du plateau et graduations
    g.strokeStyle = 'rgba(235,235,235,.55)'; g.lineWidth = px * 0.06; g.beginPath(); g.arc(...P(0, 0), 5.1 * px, 0, TAU); g.stroke();
    for (let a = 0; a < 72; a++) { const t = a / 72 * TAU, r0 = 5.25, r1 = a % 6 ? 5.45 : 5.75; g.beginPath(); g.moveTo(...P(Math.cos(t) * r0, Math.sin(t) * r0)); g.lineTo(...P(Math.cos(t) * r1, Math.sin(t) * r1)); g.stroke(); }
    // zone du pont élévateur : bandes de sécurité
    const hz = (x0, z0, x1, z1) => { const [a, b] = P(x0, z0), [c, d] = P(x1, z1); g.save(); g.beginPath(); g.rect(a, b, c - a, d - b); g.clip(); g.fillStyle = '#e0b21c'; g.fillRect(a, b, c - a, d - b); g.fillStyle = '#16171a'; for (let k = -w; k < w; k += px * 0.7) { g.beginPath(); g.moveTo(a + k, b); g.lineTo(a + k + px * 0.35, b); g.lineTo(a + k + px * 0.35 + (d - b), d); g.lineTo(a + k + (d - b), d); g.fill(); } g.restore(); };
    hz(6.2, -11, 11.6, -10.6); hz(6.2, -4.9, 11.6, -4.5); hz(6.2, -11, 6.6, -4.5); hz(11.2, -11, 11.6, -4.5);
    // places de parking à gauche
    g.strokeStyle = 'rgba(240,240,240,.5)'; g.lineWidth = px * 0.1;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(...P(-12.5, -9 + k * 3.4)); g.lineTo(...P(-7.2, -9 + k * 3.4)); g.stroke(); }
    // flèche vers la porte
    g.fillStyle = 'rgba(240,240,240,.42)'; g.beginPath(); g.moveTo(...P(10.4, -2.2)); g.lineTo(...P(12.0, -1.5)); g.lineTo(...P(10.4, -0.8)); g.fill(); g.fillRect(...P(7.6, -1.8), 2.8 * px, 0.6 * px);
  });
  const floorMat = std({ map: floorTex, roughness: 0.22, metalness: 0.1, transparent: true, opacity: q > 0 ? 0.74 : 0.9, envMapIntensity: 0.7 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FS, FS).rotateX(-Math.PI / 2), floorMat); floor.receiveShadow = true; floor.renderOrder = 1; room.add(floor);

  // ---------- murs, piliers, plafond ----------
  const wallTex = tex(512, 256, (g, w, h) => { g.fillStyle = '#34363c'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { const l = g.createLinearGradient(x, 0, x + 16, 0); l.addColorStop(0, 'rgba(0,0,0,.35)'); l.addColorStop(0.5, 'rgba(255,255,255,.06)'); l.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = l; g.fillRect(x, 0, 16, h); } noise(g, w, h, 4000, 0.06, 1); }, [10, 2]);
  const wallMat = std({ map: wallTex, roughness: 0.75, metalness: 0.2 });
  const lowMat = std({ color: '#1b1c20', roughness: 0.55, metalness: 0.3 });
  const darkMetal = std({ color: '#1d1f24', roughness: 0.35, metalness: 0.7 });
  const H = 6.6, X0 = -13, X1 = 13, Z0 = -11, Z1 = 12;
  const wall = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat); m.position.set(x, H / 2, z); m.rotation.y = ry; m.receiveShadow = true; room.add(m);
    const l = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.15), lowMat); l.position.set(x, 0.575, z); l.rotation.y = ry; l.translateZ(0.02); room.add(l); return m; };
  wall(X1 - X0, 0, Z0, 0); wall(X1 - X0, 0, Z1, Math.PI); wall(Z1 - Z0, X0, (Z0 + Z1) / 2, Math.PI / 2);
  // mur de droite avec l'ouverture de la porte (z de -4.6 à 1.4, hauteur 4.4)
  const DZ0 = -4.6, DZ1 = 1.4, DH = 4.4;
  wall(DZ0 - Z0, X1, (Z0 + DZ0) / 2, -Math.PI / 2); wall(Z1 - DZ1, X1, (DZ1 + Z1) / 2, -Math.PI / 2);
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(DZ1 - DZ0, H - DH), wallMat); m.position.set(X1, DH + (H - DH) / 2, (DZ0 + DZ1) / 2); m.rotation.y = -Math.PI / 2; room.add(m); }
  // plafond et poutres
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(Math.PI / 2), std({ color: '#121317', roughness: 0.9 })); ceil.position.set(0, H, (Z0 + Z1) / 2); room.add(ceil);
  for (let z = -9; z <= 10; z += 4.75) box(X1 - X0, 0.45, 0.28, darkMetal, 0, H - 0.25, z, room);
  // piliers avec bande LED verticale
  const pillars = [[-8.6, Z0 + 0.35], [-3, Z0 + 0.35], [8.6 - 2.6, Z0 + 0.35], [X1 - 0.35, -7.8], [X1 - 0.35, 4.6], [X0 + 0.35, -4], [X0 + 0.35, 4]];
  const ledMat = accent(1);
  for (const [x, z] of pillars) { box(0.7, H, 0.7, lowMat, x, H / 2, z, room, true);
    const fx = Math.abs(x) > 12 ? -Math.sign(x) : 0, fz = fx ? 0 : 1; const st = box(fx ? 0.04 : 0.1, H - 1.6, fx ? 0.1 : 0.04, ledMat, x + fx * 0.37, (H - 1.6) / 2 + 0.8, z + fz * 0.37, room); flick.push(st); }
  // plinthes lumineuses (sol / mur)
  const base = [[X1 - X0, 0.05, 0.06, 0, 0.04, Z0 + 0.04], [0.06, 0.05, Z1 - Z0, X0 + 0.04, 0.04, (Z0 + Z1) / 2], [0.06, 0.05, DZ0 - Z0, X1 - 0.04, 0.04, (Z0 + DZ0) / 2], [0.06, 0.05, Z1 - DZ1, X1 - 0.04, 0.04, (Z1 + DZ1) / 2]];
  for (const b of base) { const m = box(b[0], b[1], b[2], ledMat, b[3], b[4], b[5], room); mirror.add(m.clone()); }

  // ---------- plafond hexagonal lumineux au-dessus du plateau ----------
  const HR = q > 0 ? 1.05 : 1.2, HY = 5.75, bars = new Map();
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    const cx = HR * 1.5 * i, cz = HR * Math.sqrt(3) * (j + (i & 1) / 2);
    if (Math.hypot(cx, cz) > 4.9) continue;
    for (let e = 0; e < 6; e++) { const a0 = e / 6 * TAU, a1 = (e + 1) / 6 * TAU; const x0 = cx + Math.cos(a0) * HR, z0 = cz + Math.sin(a0) * HR, x1 = cx + Math.cos(a1) * HR, z1 = cz + Math.sin(a1) * HR;
      const k = Math.round((x0 + x1) * 20) + ',' + Math.round((z0 + z1) * 20); if (!bars.has(k)) bars.set(k, [(x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0)]); }
  }
  const hexGeo = new THREE.BoxGeometry(HR * 0.93, 0.05, 0.09), hexMat = glow('#ffffff');
  const hex = new THREE.InstancedMesh(hexGeo, hexMat, bars.size); const dm = new THREE.Object3D(); let bi = 0;
  const hexOn = []; for (const [x, z, a] of bars.values()) { dm.position.set(x, HY, z); dm.rotation.set(0, -a, 0); dm.updateMatrix(); hex.setMatrixAt(bi, dm.matrix); hex.setColorAt(bi, new THREE.Color(0, 0, 0)); hexOn.push(0.15 + Math.random() * 1.3); bi++; }
  room.add(hex); const hexFrame = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.3, 6, 1, true), std({ color: '#15161a', side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 })); hexFrame.position.y = HY + 0.1; room.add(hexFrame);
  const hexM = new THREE.InstancedMesh(hexGeo, hexMat, bars.size); hexM.instanceMatrix = hex.instanceMatrix; hexM.instanceColor = hex.instanceColor; mirror.add(hexM);

  // ---------- plateau tournant ----------
  const stage = new THREE.Group(); room.add(stage);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.25, 4.45, 0.2, 72), darkMetal); plinth.position.y = 0.1; plinth.castShadow = plinth.receiveShadow = true; stage.add(plinth);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.035, 8, 120).rotateX(Math.PI / 2), accent(1.2)); ring.position.y = 0.2; stage.add(ring); flick.push(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.46, 0.02, 6, 120).rotateX(Math.PI / 2), accent(0.6)); ring2.position.y = 0.02; stage.add(ring2);
  const discTex = tex(1024, 1024, (g, w) => { g.fillStyle = '#26282e'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2;
    for (let r = 30; r < 512; r += 14) { g.beginPath(); g.arc(512, 512, r, 0, TAU); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.07)'; for (let a = 0; a < 48; a++) { const t = a / 48 * TAU; g.beginPath(); g.moveTo(512 + Math.cos(t) * 120, 512 + Math.sin(t) * 120); g.lineTo(512 + Math.cos(t) * 505, 512 + Math.sin(t) * 505); g.stroke(); }
    noise(g, w, w, 20000, 0.07, 1.5); });
  const turn = new THREE.Group(); turn.position.y = 0.22; stage.add(turn);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.08, 4.08, 0.05, 72), [std({ color: '#2a2c33', metalness: 0.6, roughness: 0.4 }), std({ map: discTex, metalness: 0.55, roughness: 0.32 }), darkMetal]); disc.position.y = -0.02; disc.receiveShadow = true; turn.add(disc);
  const holder = new THREE.Group(); turn.add(holder);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5).rotateX(-Math.PI / 2), additive(ringTex, acc.clone(), 0.55)); halo.position.y = 0.015; halo.renderOrder = 2; room.add(halo); accMats.push([halo.material, 1]);
  // reflets du plateau
  const mStage = new THREE.Group(); mirror.add(mStage);
  mStage.add(plinth.clone(), ring.clone(), ring2.clone()); const mTurn = new THREE.Group(); mTurn.position.y = 0.22; mStage.add(mTurn); mTurn.add(disc.clone()); const mHolder = new THREE.Group(); mTurn.add(mHolder);

  // ---------- éclairage ----------
  s.add(new THREE.HemisphereLight('#a8b4d8', '#1a1612', 0.42));
  const key = new THREE.SpotLight('#ffffff', 1.55, 32, 0.62, 0.55, 1); key.position.set(0.6, 11, 3); key.target.position.set(0, 0, 0); s.add(key, key.target);
  if (q > 0) { key.castShadow = true; key.shadow.mapSize.set(q > 1 ? 2048 : 1024, q > 1 ? 2048 : 1024); key.shadow.camera.near = 4; key.shadow.camera.far = 20; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; }
  const fill = new THREE.DirectionalLight('#cfd8ff', 0.35); fill.position.set(-6, 5, 9); s.add(fill);
  const rimA = new THREE.PointLight(acc.clone(), 1.4, 13, 2); rimA.position.set(-4.2, 1.3, -3.8); s.add(rimA);
  const rimB = new THREE.PointLight(acc.clone(), 1.0, 12, 2); rimB.position.set(4.6, 1.0, 3.4); if (q > 0) s.add(rimB);
  const doorL = new THREE.PointLight('#ffb27a', 1.2, 16, 2); doorL.position.set(11.4, 2.6, -1.6); if (q > 0) s.add(doorL);

  // faisceaux et poussière dans la lumière
  const beams = new THREE.Group(); room.add(beams);
  for (const [x, z, tx, tz] of [[-3.2, -2.6, -0.6, -0.3], [3.4, -1.8, 0.7, 0.2], [0.4, 3.6, 0.1, 0.8]]) {
    const L = Math.hypot(tx - x, HY - 0.3, tz - z), g = new THREE.CylinderGeometry(0.12, 1.35, L, 28, 1, true).translate(0, -L / 2, 0);
    const b = new THREE.Mesh(g, additive(fadeTex, new THREE.Color('#fff2dc'), q > 0 ? 0.075 : 0.05)); b.material.map = null; b.material.alphaMap = null;
    b.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { col: { value: new THREE.Color('#fff0d8') }, k: { value: q > 0 ? 0.11 : 0.07 } },
      vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 col; uniform float k; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(vN, vV)); gl_FragColor = vec4(col * k * pow(vY, 1.6) * f * f, 1.); }' });
    b.position.set(x, HY + 0.05, z); b.lookAt(tx, 0.3, tz); b.rotateX(-Math.PI / 2); beams.add(b);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 14), darkMetal); lamp.position.set(x, HY + 0.15, z); room.add(lamp);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14).rotateX(Math.PI / 2), glow('#fff4e0')); lens.position.set(x, HY - 0.02, z); room.add(lens);
  }
  let dust = null;
  if (q > 0) { const N = q > 1 ? 520 : 300, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 6; p[i * 3] = Math.cos(a) * r; p[i * 3 + 1] = 0.3 + Math.random() * 5.2; p[i * 3 + 2] = Math.sin(a) * r; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.045, map: glowTex, color: '#ffe8c8', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); room.add(dust); }

  // ---------- mur du fond : néon, écran, servantes, pneus ----------
  const neonTex = tex(2048, 420, (g, w, h) => { g.textAlign = 'center'; g.textBaseline = 'middle';
    const line = (t, y, col, size) => { g.font = `italic 800 ${size}px "Barlow Condensed", Impact, sans-serif`; g.shadowColor = col; for (const [b, a] of [[60, 0.9], [26, 1], [8, 1]]) { g.shadowBlur = b; g.strokeStyle = col; g.globalAlpha = a; g.lineWidth = 10; g.strokeText(t, w / 2, y); } g.globalAlpha = 1; g.shadowBlur = 12; g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.strokeText(t, w / 2, y); };
    line('ASPHALTE', 128, '#ffffff', 190); line('& POUSSIÈRE', 312, '#ff3b30', 150); });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.76), new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); neon.position.set(2.5, 5.0, Z0 + 0.06); room.add(neon); mirror.add(neon.clone());
  // écran d'infos (redessiné quand la sélection change)
  const scrTex = tex(1024, 576, () => {}); scrTex.anisotropy = 4;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.42), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false })); screen.position.set(2.5, 2.72, Z0 + 0.09); room.add(screen);
  box(4.5, 2.6, 0.1, darkMetal, 2.5, 2.72, Z0 + 0.03, room);
  const scrGlow = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.5), additive(glowTex, new THREE.Color('#6aa8ff'), 0.12)); scrGlow.position.set(2.5, 2.72, Z0 + 0.05); room.add(scrGlow);
  // servantes d'atelier
  const drawerTex = tex(256, 256, (g, w, h) => { g.fillStyle = '#b8231c'; g.fillRect(0, 0, w, h); for (let k = 0; k < 6; k++) { const y = 10 + k * 41; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(6, y + 36, w - 12, 3); g.fillStyle = '#d9d9d9'; g.fillRect(w / 2 - 50, y + 12, 100, 7); } noise(g, w, h, 2000, 0.07, 1); });
  const chestSide = std({ color: '#a8211b', metalness: 0.45, roughness: 0.38 }), chestFront = std({ map: drawerTex, metalness: 0.45, roughness: 0.38 }), chestTop = std({ color: '#2a2b2f', metalness: 0.5, roughness: 0.5 });
  const chestGeo = new THREE.BoxGeometry(1.25, 1.05, 0.6);
  for (const x of [0.75, 2.1, 3.45, 4.8]) { const m = new THREE.Mesh(chestGeo, [chestSide, chestSide, chestTop, chestTop, chestFront, chestSide]); m.position.set(x, 0.56, Z0 + 0.4); m.castShadow = m.receiveShadow = true; room.add(m); }
  // pneus (une seule instance pour tous)
  const tyreGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 22).rotateZ(Math.PI / 2), tyreMat = std({ color: '#151515', roughness: 0.92 }), tyres = [];
  for (let k = 0; k < 3; k++) box(5.4, 0.06, 0.55, darkMetal, -6, 0.9 + k * 1.05, Z0 + 0.35, room);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 14; i++) tyres.push([-8.5 + i * 0.37, 1.27 + k * 1.05, Z0 + 0.38, 0, 0, Math.PI / 2 + 0.08 * Math.sin(i * 7.1 + k)]);
  for (const [x, z, n] of [[-1.3, Z0 + 0.6, 5], [-1.95, Z0 + 0.9, 3], [11.6, -9.6, 4], [11.9, 3, 6], [-11.8, 7.6, 5], [6.9, Z0 + 0.6, 4]]) for (let k = 0; k < n; k++) tyres.push([x + Math.sin(k * 3.7) * 0.04, 0.12 + k * 0.245, z + Math.cos(k * 2.3) * 0.04, 0, k * 0.6, 0]);
  const tyreI = new THREE.InstancedMesh(tyreGeo, tyreMat, tyres.length); tyres.forEach((t, i) => { dm.position.set(t[0], t[1], t[2]); dm.rotation.set(t[3], t[4], t[5]); if (!t[5]) dm.rotation.set(0, t[4], Math.PI / 2); dm.updateMatrix(); tyreI.setMatrixAt(i, dm.matrix); });
  tyreI.castShadow = true; room.add(tyreI);
  // affiches (marques inventées)
  const poster = (draw, w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex(256, Math.round(256 * h / w), draw), roughness: 0.6 })); m.position.set(x, y, z); m.rotation.y = ry; room.add(m); };
  poster((g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffcc33'; g.fillRect(0, h * 0.62, w, h * 0.06); g.font = 'italic 800 58px "Barlow Condensed",Impact,sans-serif'; g.fillStyle = '#fff'; g.fillText('KAZE', 18, 70); g.font = '600 20px Barlow,sans-serif'; g.fillStyle = '#ccc'; g.fillText('PNEUS DE COMPÉTITION', 18, 100);
    g.strokeStyle = '#444'; g.lineWidth = 16; g.beginPath(); g.arc(w / 2, h * 0.42 + 40, 70, 0, TAU); g.stroke(); g.font = 'italic 800 34px "Barlow Condensed",sans-serif'; g.fillStyle = '#ffcc33'; g.fillText('GRIP · 2026', 18, h - 30); }, 1.3, 1.9, -1.6, 2.75, Z0 + 0.03, 0);
  poster((g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#1c5fa8'); l.addColorStop(1, '#0b2342'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.fillStyle = '#e8eef5'; g.beginPath(); g.moveTo(0, h * 0.72); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.66 - Math.abs(Math.sin(x * 0.03)) * 50); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.font = 'italic 800 44px "Barlow Condensed",Impact,sans-serif'; g.fillStyle = '#fff'; g.fillText('RALLYE DES', 16, 60); g.fillText('MILLE LACS', 16, 104); g.font = '600 18px Barlow,sans-serif'; g.fillText('SPÉCIALES SUR GRAVIER', 16, 134); }, 1.3, 1.9, X1 - 0.03, 2.9, 3.3, -Math.PI / 2);
  poster((g, w, h) => { g.fillStyle = '#e8322b'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = 'italic 800 64px "Barlow Condensed",Impact,sans-serif'; g.fillText('VOLTEX', 16, 80); g.font = '600 20px Barlow,sans-serif'; g.fillText('HUILE MOTEUR 10W-60', 16, 110); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(16, 130, w - 32, 6);
    g.font = 'italic 800 120px "Barlow Condensed",sans-serif'; g.fillStyle = '#fff'; g.fillText('V', w / 2 - 34, h - 50); }, 1.3, 1.9, X1 - 0.03, 2.9, -9.2, -Math.PI / 2);
  // rampes lumineuses au fond
  for (const [x, z, w] of [[-6, -9.2, 4], [8.9, -7.4, 3.6], [-8.5, 2.5, 3.6]]) { const m = box(w, 0.06, 0.24, glow('#eef3ff'), x, H - 0.55, z, room); flick.push(m); box(w + 0.1, 0.1, 0.3, darkMetal, x, H - 0.48, z, room); }

  // ---------- pont élévateur avec une voiture en l'air ----------
  const lift = new THREE.Group(); lift.position.set(8.9, 0, -7.8); lift.rotation.y = -0.12; room.add(lift);
  const liftMat = std({ color: '#d7a81c', metalness: 0.4, roughness: 0.45 });
  for (const sd of [-1, 1]) { box(0.42, 4.1, 0.42, liftMat, sd * 1.62, 2.05, 0, lift, true); box(0.7, 0.1, 0.8, darkMetal, sd * 1.62, 0.05, 0, lift);
    for (const az of [-1, 1]) { const arm = box(1.25, 0.1, 0.16, darkMetal, sd * 1.0, 1.38, az * 0.95, lift, true); arm.rotation.y = az * sd * 0.25; } }
  box(3.66, 0.22, 0.3, liftMat, 0, 4.05, 0, lift, true);
  const liftCar = new THREE.Group(); liftCar.position.y = 1.43; lift.add(liftCar);
  // voiture bâchée
  const covered = new THREE.Group(); covered.position.set(-8.4, 0, -5.4); covered.rotation.y = 0.75; room.add(covered);
  const cloth = std({ color: '#5d6068', roughness: 0.95 });
  // l'extérieur par la porte : ciel du soir, silhouettes, lumière qui entre
  const outTex = tex(512, 320, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#2c3a6e'); l.addColorStop(0.55, '#f08a54'); l.addColorStop(0.75, '#ffd3a0'); l.addColorStop(1, '#6b5a52'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = '#20202a'; for (let x = 0; x < w; x += 22 + Math.random() * 30) { const bh = 30 + Math.random() * 90; g.fillRect(x, h * 0.72 - bh, 18 + Math.random() * 30, bh); }
    g.fillStyle = '#3a3530'; g.fillRect(0, h * 0.72, w, h); g.fillStyle = 'rgba(255,220,170,.5)'; for (let k = 0; k < 40; k++) g.fillRect(Math.random() * w, h * 0.3 + Math.random() * h * 0.4, 2, 3); });
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(13, 8), new THREE.MeshBasicMaterial({ map: outTex, toneMapped: false, fog: false })); outside.position.set(X1 + 4, 3.2, (DZ0 + DZ1) / 2); outside.rotation.y = -Math.PI / 2; room.add(outside);
  { const outFloor = new THREE.Mesh(new THREE.PlaneGeometry(6, DZ1 - DZ0 + 4).rotateX(-Math.PI / 2), std({ color: '#3b3632', roughness: 0.9 })); outFloor.position.set(X1 + 3, 0.0, (DZ0 + DZ1) / 2); room.add(outFloor); }
  const rollTex = tex(64, 256, (g, w, h) => { g.fillStyle = '#9ea2a8'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 12) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, y + 4, w, 2); } }, [1, 3]);
  const roll = new THREE.Mesh(new THREE.PlaneGeometry(DZ1 - DZ0, 1.6), std({ map: rollTex, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide })); roll.position.set(X1 - 0.06, DH - 0.8, (DZ0 + DZ1) / 2); roll.rotation.y = -Math.PI / 2; roll.castShadow = true; room.add(roll);
  const spillTex = tex(256, 128, (g, w, h) => { const l = g.createLinearGradient(w, 0, 0, 0); l.addColorStop(0, 'rgba(255,255,255,.9)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.beginPath(); g.moveTo(w, h * 0.12); g.lineTo(0, 0); g.lineTo(0, h); g.lineTo(w, h * 0.88); g.fill(); });
  spillTex.encoding = THREE.LinearEncoding;
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(9, DZ1 - DZ0 + 3.5).rotateX(-Math.PI / 2), additive(spillTex, new THREE.Color('#ffb070'), 0.32)); spill.position.set(X1 - 4.5, 0.02, (DZ0 + DZ1) / 2); spill.renderOrder = 2; room.add(spill);

  // ---------- table holographique des cartes ----------
  const table = new THREE.Group(); table.position.set(7.4, 0, 2.4); room.add(table);
  { const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.6, 0.92, 28), darkMetal); ped.position.y = 0.46; ped.castShadow = true; table.add(ped);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.5, 0.09, 64), std({ color: '#121318', metalness: 0.6, roughness: 0.5, envMapIntensity: 0.3 })); top.position.y = 0.96; top.castShadow = top.receiveShadow = true; table.add(top);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.022, 6, 96).rotateX(Math.PI / 2), glow(HOLO)); edge.position.y = 1.0; table.add(edge); flick.push(edge); }
  const gridTex = tex(512, 512, (g, w) => { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; for (let k = 0; k <= w; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, w); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
    g.globalCompositeOperation = 'destination-in'; const r = g.createRadialGradient(256, 256, 0, 256, 256, 256); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.85, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  gridTex.encoding = THREE.LinearEncoding;
  const grid = new THREE.Mesh(new THREE.CircleGeometry(1.45, 64).rotateX(-Math.PI / 2), additive(gridTex, HOLO.clone(), 0.5)); grid.position.y = 1.015; table.add(grid);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.9, 48, 1, true).translate(0, 0.45, 0), additive(fadeTex, HOLO.clone(), 0.09)); cone.material.map = null; cone.material.alphaMap = fadeTex; cone.position.y = 1.0; cone.visible = false;
  cone.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = 1 - v; }); // fondu vers le haut
  const holo = new THREE.Group(); holo.position.y = 1.08; table.add(holo);
  const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffffff', blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); dot.scale.set(0.16, 0.16, 1);
  const startMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff3b30', blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); startMark.scale.set(0.22, 0.22, 1);
  const holoLight = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2), additive(glowTex, HOLO.clone(), 0.1)); holoLight.position.set(table.position.x, 0.02, table.position.z); holoLight.renderOrder = 2; room.add(holoLight);
  let holoMap = null, holoT = 0, holoCurve = null, holoClosed = true; const holoCache = {};
  function buildHolo(map) {
    if (holoCache[map.id]) return holoCache[map.id];
    const T = ctx.track(map); if (!T) return null;
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9, mny = 1e9, mxy = -1e9;
    for (let i = 0; i < T.n; i++) { mnx = Math.min(mnx, T.X[i]); mxx = Math.max(mxx, T.X[i]); mnz = Math.min(mnz, T.Z[i]); mxz = Math.max(mxz, T.Z[i]); mny = Math.min(mny, T.Y[i]); mxy = Math.max(mxy, T.Y[i]); }
    const sc = 2.65 / Math.max(mxx - mnx, mxz - mnz), cx = (mnx + mxx) / 2, cz = (mnz + mxz) / 2, ys = Math.min(sc * 2.2, 0.42 / Math.max(1, mxy - mny));
    const step = Math.max(1, Math.floor(T.n / 260)), pts = [];
    for (let i = 0; i < T.n; i += step) pts.push(new THREE.Vector3((T.X[i] - cx) * sc, (T.Y[i] - mny) * ys + 0.03, (T.Z[i] - cz) * sc));
    const curve = new THREE.CatmullRomCurve3(pts, T.closed);
    const grp = new THREE.Group();
    const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#38c8ff'), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(600, pts.length * 2), 0.016, 5, T.closed), tubeMat));
    // rideau d'élévation (dégradé vers la table) et ombre au sol
    const sp = curve.getSpacedPoints(Math.min(500, pts.length * 2)), pos = [], col = [], idx = [];
    sp.forEach((p, i) => { pos.push(p.x, p.y, p.z, p.x, 0, p.z); col.push(HOLO.r * 0.16, HOLO.g * 0.16, HOLO.b * 0.16, 0, 0, 0); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); cg.setIndex(idx);
    grp.add(new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })));
    const flat = new THREE.Line(new THREE.BufferGeometry().setFromPoints(sp.map(p => new THREE.Vector3(p.x, 0.0, p.z))), new THREE.LineBasicMaterial({ color: HOLO.clone().multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    grp.add(flat);
    return holoCache[map.id] = { grp, curve, closed: T.closed };
  }
  function showMap(map) {
    if (!map || map === holoMap) return; holoMap = map;
    const h = buildHolo(map); while (holo.children.length) holo.remove(holo.children[0]); if (!h) return;
    holo.add(h.grp, dot, startMark); holoCurve = h.curve; holoClosed = h.closed; holoT = 0; holo.scale.set(0.6, 0.01, 0.6);
    startMark.position.copy(h.curve.getPointAt(0)); startMark.position.y += 0.05;
  }

  // ---------- environnement réfléchissant : capturé depuis la pièce elle-même ----------
  for (let i = 0; i < hexOn.length; i++) hex.setColorAt(i, new THREE.Color(1, 1, 1)); hex.instanceColor.needsUpdate = true;
  for (const [m, k] of accMats) m.color.copy(acc).multiplyScalar(k);
  { // scène simplifiée pour les reflets : dégradé sombre, plafond hexagonal, bandes de lumière, porte ouverte
    const es = new THREE.Scene(), g = new THREE.SphereGeometry(40, 32, 16), col = [], c = new THREE.Color(), top = new THREE.Color('#2a2d36'), bot = new THREE.Color('#0b0c10');
    const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const y = pa.getY(i) / 40; c.copy(bot).lerp(top, clamp(y * 0.5 + 0.5, 0, 1)); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const hx = new THREE.InstancedMesh(hexGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3) }), bars.size); hx.instanceMatrix = hex.instanceMatrix; hx.position.y = -1.2; es.add(hx);
    const plane = (w, h, x, y, z, color, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
    plane(6, 4, 13, 1.5, -1.6, '#ffb070', 2.2); plane(26, 0.3, 0, 3.5, -11, '#ff3b30', 1.5); plane(0.3, 5, -13, 2, -4, '#ff3b30', 1.2); plane(0.3, 5, -13, 2, 4, '#ff3b30', 1.2);
    plane(4.3, 2.4, 2.5, 1.5, -11, '#4a6aa8', 1.2); plane(20, 6, 0, 2, 14, '#3a3e48', 0.8);
    const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(es, 0.03); pm.dispose(); s.environment = rt.texture;
    g.dispose(); hx.material.dispose();
  }
  for (let i = 0; i < hexOn.length; i++) hex.setColorAt(i, new THREE.Color(0, 0, 0)); hex.instanceColor.needsUpdate = true;

  // voitures du décor (construites une fois)
  let decorIds = [];
  function decorCars(specs) { /*GLB-LOBBY*/ while (liftCar.children.length) liftCar.remove(liftCar.children[0]); while (covered.children.length) covered.remove(covered.children[0]); decorIds = specs.map(c => c && c.id);
    if (specs[0]) { const m = ctx.car(specs[0], '#2f6fe0'); if (m.userData.blob) m.userData.blob.visible = false; liftCar.add(mergeStatic(m)); }
    if (false && specs[1]) { /*SANS-GTR*/ const m = ctx.car(specs[1], '#777'); if (m.userData.blob) m.userData.blob.visible = false;
      m.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => cloth) : cloth; }); const mm = mergeStatic(m); mm.scale.set(1.04, 1.05, 1.02); mm.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); covered.add(mm); }
  }

  // ---------- voiture présentée ----------
  let drop = 1, flash = 0;
  function setCar(mesh) {
    while (holder.children.length) holder.remove(holder.children[0]); while (mHolder.children.length) mHolder.remove(mHolder.children[0]);
    if (mesh.userData.blob) mesh.userData.blob.visible = false;
    try { mesh = mergeStatic(mesh); } catch (e) { console.warn(e); mesh.traverse(o => { if (o.isMesh) o.castShadow = true; }); }
    holder.add(mesh); const mc = mesh.clone(); mc.traverse(o => { o.castShadow = false; }); if (q > 0) mHolder.add(mc);
    drop = 0; flash = 1;
  }

  // ---------- écran d'infos ----------
  let infoKey = '';
  function setInfo(inf) {
    const k = JSON.stringify(inf); if (k === infoKey) return; infoKey = k;
    const c = scrTex.cv, g = c.getContext('2d'), w = c.width, h = c.height;
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#0c1424'); bg.addColorStop(1, '#151a2b'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = inf.accent; g.fillRect(0, 0, 18, h); g.fillRect(0, 0, w, 6);
    g.font = '600 28px Barlow, sans-serif'; g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText('PADDOCK · ' + (inf.step || 'SÉLECTION'), 56, 64);
    g.font = 'italic 800 120px "Barlow Condensed", Impact, sans-serif'; g.fillStyle = '#fff'; g.fillText((inf.title || '').toUpperCase(), 52, 190);
    g.font = '600 36px Barlow, sans-serif'; g.fillStyle = inf.accent; g.fillText(inf.sub || '', 56, 250);
    g.font = '400 30px Barlow, sans-serif'; g.fillStyle = 'rgba(255,255,255,.8)'; (inf.lines || []).forEach((l, i) => g.fillText(l, 56, 330 + i * 46));
    if (inf.stats) inf.stats.forEach(([l, v], i) => { const y = 330 + i * 46, x = 620; g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '600 24px Barlow, sans-serif'; g.fillText(l, x, y); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 150, y - 16, 220, 12); g.fillStyle = inf.accent; g.fillRect(x + 150, y - 16, 220 * clamp(v, 0.03, 1), 12); });
    g.fillStyle = 'rgba(255,255,255,.04)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
    scrTex.needsUpdate = true;
  }

  // ---------- caméra ----------
  const V = {
    sMain: { p: [-3.9, 2.25, 8.7], l: [-1.75, 1.0, -1.0], orb: 0.16 },
    sMap: { p: [2.6, 3.5, 7.6], l: [6.4, 0.85, 1.9], orb: 0.04 },
    sCar: { p: [-3.4, 1.85, 7.4], l: [-2.15, 0.6, 0], orb: 0.06 },
    sNet: { p: [-2.2, 2.7, 7.2], l: [3.2, 2.2, -6.5], orb: 0.06 },
    intro: { p: [-1, 5.3, 15.5], l: [-1, 1.2, -4] }
  };
  const VN = { // écran étroit : la voiture en haut, le panneau en bas
    sMain: { p: [0, 4.2, 13.5], l: [0, -2.4, 0], orb: 0.2 }, sMap: { p: [4.4, 5.4, 9.6], l: [7.3, -1.6, 1.4], orb: 0.05 },
    sCar: { p: [0, 3.9, 12.5], l: [0, -2.3, 0], orb: 0.15 }, sNet: { p: [0, 4, 10], l: [3, -0.8, -6], orb: 0.06 } };
  const camP = new THREE.Vector3(...V.intro.p), camL = new THREE.Vector3(...V.intro.l), tp = new THREE.Vector3(), tl = new THREE.Vector3();
  let t = 0, spin = 0.6, spinV = 0, dragging = false, mx = 0, my = 0, smx = 0, smy = 0;
  const intro = { t: 0 };
  function pointer(x, y) { mx = x; my = y; }
  function drag(dx) { spinV = dx * 0.012; spin += dx * 0.008; dragging = true; }
  function release() { dragging = false; }

  function update(dt, camera, view, sel) {
    t += dt; intro.t += dt;
    const narrow = innerWidth < 760, set = (narrow ? VN : V)[view] || (narrow ? VN : V).sMain;
    // couleur d'ambiance
    accTarget.set(ACCENT[sel.accent] || ACCENT.none); acc.lerp(accTarget, 1 - Math.exp(-4 * dt));
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.2) + flash * 1.2; flash = Math.max(0, flash - dt * 1.6);
    for (const [m, k] of accMats) m.color.copy(acc).multiplyScalar(k * (m === halo.material ? pulse * 0.9 : m === ring.material ? pulse : 1));
    rimA.color.copy(acc); rimB.color.copy(acc);
    // allumage des néons au démarrage
    if (intro.t < 2.6) {
      const c = new THREE.Color();
      for (let i = 0; i < hexOn.length; i++) { const on = intro.t - hexOn[i]; const v = on < 0 ? 0 : on < 0.35 ? (Math.sin(on * 90 + i) > 0.2 ? 1 : 0.08) : 1; hex.setColorAt(i, c.setScalar(v)); }
      hex.instanceColor.needsUpdate = true;
      const lv = ease((intro.t - 0.4) / 1.4); key.intensity = 1.55 * lv; for (const m of flick) m.visible = intro.t > 0.5 + (m.id % 7) * 0.13 || Math.random() < 0.08 * intro.t;
      for (const b of beams.children) b.visible = intro.t > 1.0;
    } else if (intro.t < 3) { for (const m of flick) m.visible = true; for (const b of beams.children) b.visible = true; key.intensity = 1.55; }
    // néon qui grésille parfois
    neon.material.opacity = (Math.sin(t * 37) > 0.97 && Math.sin(t * 0.7) > 0.6) ? 0.55 : 1; neon.material.transparent = true;
    // plateau
    if (!dragging) { spinV = damp(spinV, 0, 2.5, dt); spin += (0.3 + spinV * 30) * dt * (view === 'sCar' ? 0.8 : 1); }
    turn.rotation.y = spin; mTurn.rotation.y = spin;
    drop = Math.min(1, drop + dt * 1.8); const d = ease(drop); holder.position.y = (1 - d) * 0.9; holder.rotation.y = (1 - d) * 0.6; mHolder.position.copy(holder.position); mHolder.rotation.copy(holder.rotation);
    // poussière
    if (dust) { dust.rotation.y += dt * 0.03; dust.position.y = Math.sin(t * 0.3) * 0.15; }
    // table holo
    if (holoCurve) { holoT = (holoT + dt * 0.07) % 1; dot.position.copy(holoCurve.getPointAt(holoClosed ? holoT : holoT)); dot.position.y += 0.02;
      holo.scale.x = holo.scale.z = damp(holo.scale.x, 1, 5, dt); holo.scale.y = damp(holo.scale.y, 1, 3.5, dt); holo.rotation.y += dt * 0.18; }
    cone.material.opacity = 0.07 + 0.03 * Math.sin(t * 3);
    // caméra : transitions amorties, lente orbite, parallaxe souris
    smx = damp(smx, mx, 3, dt); smy = damp(smy, my, 3, dt);
    tl.set(...set.l); tp.set(...set.p);
    const a = Math.sin(t * 0.13) * (set.orb || 0) + smx * 0.05, dx = tp.x - tl.x, dz = tp.z - tl.z;
    tp.x = tl.x + dx * Math.cos(a) - dz * Math.sin(a); tp.z = tl.z + dx * Math.sin(a) + dz * Math.cos(a); tp.y += smy * 0.35 + Math.sin(t * 0.21) * 0.08;
    const k = intro.t < 3.2 ? 1.1 : 2.4; camP.x = damp(camP.x, tp.x, k, dt); camP.y = damp(camP.y, tp.y, k, dt); camP.z = damp(camP.z, tp.z, k, dt);
    camL.x = damp(camL.x, tl.x, k * 1.2, dt); camL.y = damp(camL.y, tl.y, k * 1.2, dt); camL.z = damp(camL.z, tl.z, k * 1.2, dt);
    camera.fov = narrow ? 46 : 40; camera.near = 0.1; camera.far = 70; camera.updateProjectionMatrix();
    camera.position.copy(camP); camera.lookAt(camL);
  }
  return { scene: s, setCar, setInfo, showMap, update, decorCars, get decorIds() { return decorIds; }, pointer, drag, release, accentOf: k => ACCENT[k] || ACCENT.none, get spin() { return spin; } };
}
window.Lobby3D = { create, ACCENT };
})();
