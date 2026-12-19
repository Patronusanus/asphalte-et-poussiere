// Asphalte & Poussière — carrosseries procédurales détaillées (aucun modèle de marque réelle)
// Repère : x = gauche, y = haut, z = avant. Sol à y = 0.
(function () {
'use strict';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Silhouettes : longueur, largeur, capot (nez), ceinture de caisse, toit, base pare-brise, haut pare-brise, fin du toit, base lunette, arrière (hauteur), garde au sol
const STYLES = {
  coupe:      { L: 4.35, W: 1.78, nose: 0.64, belt: 0.9, roof: 1.3, ws0: 0.62, ws1: 0.02, r1: -0.85, rb: -1.5, tail: 0.86, cl: 0.13, fastback: 0.4 },
  muscle:     { L: 4.75, W: 1.92, nose: 0.74, belt: 0.95, roof: 1.34, ws0: 0.5, ws1: -0.12, r1: -0.85, rb: -1.55, tail: 0.92, cl: 0.14, fastback: 0.3 },
  gt:         { L: 4.6, W: 1.95, nose: 0.62, belt: 0.88, roof: 1.27, ws0: 0.48, ws1: -0.22, r1: -1.0, rb: -1.85, tail: 0.88, cl: 0.12, fastback: 0.8 },
  super:      { L: 4.55, W: 2.0, nose: 0.5, belt: 0.82, roof: 1.14, ws0: 0.85, ws1: 0.05, r1: -0.65, rb: -1.75, tail: 0.88, cl: 0.1, fastback: 1 },
  sedan:      { L: 4.75, W: 1.85, nose: 0.72, belt: 0.95, roof: 1.42, ws0: 0.72, ws1: 0.22, r1: -0.8, rb: -1.35, tail: 0.96, cl: 0.13, fastback: 0 },
  hatch:      { L: 4.0, W: 1.78, nose: 0.7, belt: 0.95, roof: 1.45, ws0: 0.78, ws1: 0.25, r1: -1.55, rb: -1.85, tail: 0.95, cl: 0.13, fastback: 0 },
  mid:        { L: 4.1, W: 1.8, nose: 0.56, belt: 0.86, roof: 1.2, ws0: 0.5, ws1: -0.2, r1: -0.85, rb: -1.6, tail: 0.9, cl: 0.12, fastback: 0.6 },
  roadster:   { L: 3.95, W: 1.74, nose: 0.62, belt: 0.88, roof: 1.1, ws0: 0.28, ws1: -0.02, r1: -0.2, rb: -0.5, tail: 0.88, cl: 0.12, fastback: 0, open: 1 },
  rally:      { L: 4.05, W: 1.86, nose: 0.74, belt: 1.0, roof: 1.48, ws0: 0.78, ws1: 0.25, r1: -1.55, rb: -1.85, tail: 1.0, cl: 0.22, fastback: 0 },
  rallysedan: { L: 4.55, W: 1.86, nose: 0.76, belt: 1.0, roof: 1.46, ws0: 0.66, ws1: 0.18, r1: -0.85, rb: -1.4, tail: 1.0, cl: 0.22, fastback: 0 }
};
const R = 0.33;

// --------- environnement réfléchissant (PMREM) ---------
function makeEnv(renderer, top, bottom, sunCol, studio) {
  const sc = new THREE.Scene();
  const g = new THREE.SphereGeometry(50, 32, 16), col = [], ct = new THREE.Color(top), cb = new THREE.Color(bottom), c = new THREE.Color();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50; if (y > 0) c.copy(cb).lerp(ct, Math.pow(y, 0.5)); else c.copy(cb).multiplyScalar(studio ? 0.15 : 0.45 + 0.2 * (1 + y)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const add = (w, h, x, y, z, color, inten) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(inten), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
  if (studio) { add(30, 6, 0, 30, 0, '#ffffff', 3); add(20, 8, 35, 12, 10, '#ffffff', 2); add(20, 8, -35, 10, -10, '#ffe2d0', 1.6); add(40, 2, 0, 6, -40, '#ffffff', 1.5); }
  else { add(8, 8, 30, 25, 20, sunCol || '#fff3d6', 6); add(60, 4, 0, 3, -45, top, 1.2); }
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(sc, 0.02); pm.dispose();
  g.dispose(); return rt.texture;
}

// --------- textures ---------
function liveryTex(spec, color) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 512, 256);
  const base = new THREE.Color(color), lum = base.r * 0.3 + base.g * 0.59 + base.b * 0.11;
  const accent = lum > 0.6 ? '#e8322b' : '#f4f4f4', dark = '#141416';
  // v = 0 bas de caisse, v = 1 milieu du toit/capot ; u = 0 arrière, u = 1 avant
  const V = v => 256 - v * 256;
  if (spec.livery === 'panda') { g.fillStyle = dark; g.fillRect(0, V(0.62), 512, 256); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, V(0.62) - 2, 512, 2); } // robe panda : bas noir, haut couleur
  else if (spec.cat === 'drift') { g.fillStyle = accent; g.fillRect(0, V(1), 512, 26); g.fillStyle = dark; g.fillRect(0, V(0.36), 512, 10); g.fillStyle = accent; g.fillRect(0, V(0.32), 512, 4); }
  else if (spec.cat === 'street') { g.fillStyle = accent; g.fillRect(0, V(1), 512, 14); g.fillRect(0, V(1) + 20, 512, 6); }
  else if (spec.cat === 'touge') { g.fillStyle = dark; g.fillRect(380, V(1), 132, 70); g.fillStyle = accent; g.fillRect(0, V(0.3), 512, 6); }
  else if (spec.cat === 'rally') {
    g.fillStyle = accent === '#f4f4f4' ? '#1d4fb8' : '#e8322b';
    g.beginPath(); g.moveTo(140, 256); g.lineTo(250, 256); g.lineTo(360, V(0.75)); g.lineTo(250, V(0.75)); g.fill();
    g.fillStyle = '#ffcc33'; g.beginPath(); g.moveTo(260, 256); g.lineTo(300, 256); g.lineTo(410, V(0.75)); g.lineTo(370, V(0.75)); g.fill();
    g.fillStyle = '#f4f4f4'; g.beginPath(); g.arc(205, V(0.5), 34, 0, 7); g.fill(); g.fillStyle = dark; g.beginPath(); g.arc(205, V(0.5), 26, 0, 7); g.fill();
    g.fillStyle = dark; g.fillRect(0, 0, 512, 22);
  }
  // bas de caisse sombre
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, V(0.07), 512, 256);
  const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
}
let gridTex = null;
function grilleTex() {
  if (gridTex) return gridTex;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const g = cv.getContext('2d');
  g.fillStyle = '#060607'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#2a2b30'; g.lineWidth = 2;
  for (let y = 0; y < 72; y += 10) for (let x = 0; x < 72; x += 12) { g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.lineTo(x + (y / 10 % 2) * 6 + Math.cos(a) * 5, y + Math.sin(a) * 5); } g.closePath(); g.stroke(); }
  gridTex = new THREE.CanvasTexture(cv); gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.repeat.set(6, 1.2); return gridTex;
}

// --------- loft : surface lisse à partir de sections ---------
function loft(sections, closedTop) { // sections: [{z, pts:[[x,y],...] du bas-centre au haut-centre, côté gauche}]
  const n = sections[0].pts.length, pos = [], uv = [], ind = [];
  const zs = sections.map(s => s.z), z0 = Math.min(...zs), z1 = Math.max(...zs);
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (const s of sections) for (let k = 0; k < n; k++) { const [x, y] = s.pts[k]; pos.push(side * x, y, s.z); uv.push((s.z - z0) / (z1 - z0), k / (n - 1)); }
    for (let i = 0; i < sections.length - 1; i++) for (let k = 0; k < n - 1; k++) {
      const a = base + i * n + k, b = a + n, c = a + 1, d = b + 1;
      if (side > 0) ind.push(a, c, b, c, d, b); else ind.push(a, b, c, c, b, d);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
  return g;
}
// bouchon plat à une extrémité (pour fermer le nez/l'arrière proprement)
function capAt(sec, front) {
  const pos = [], ind = [], n = sec.pts.length;
  for (const side of [1, -1]) for (const [x, y] of sec.pts) pos.push(side * x, y, sec.z);
  for (let k = 0; k < n - 1; k++) { const a = k, b = k + 1, c = n + k, d = n + k + 1; if (front) ind.push(a, c, b, b, c, d); else ind.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); return g;
}

function smoothPts(pts, iters) { // Chaikin, extrémités fixes
  let p = pts;
  for (let it = 0; it < iters; it++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(p[p.length - 1]); p = o; }
  return p;
}

function build(spec, color, P) {
  const st = Object.assign({}, STYLES[spec.style], spec.shape || {}), L = st.L, W = st.W, hL = L / 2, hw0 = W / 2;
  const a = P.a, b = P.b, tw = P.tw; // essieux par rapport au centre de gravité (z), voie
  const zF = a, zR = -b; // position des roues
  const off = zF - (hL - 0.85); // décalage : le nez se trouve ~0.85 m devant l'essieu avant
  const zc = z => z + off; // conversion position carrosserie -> repère voiture
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const env = null;
  const paintMap = liveryTex(spec, color);
  const paint = new THREE.MeshPhysicalMaterial({ map: paintMap, metalness: 0.34, roughness: 0.265, clearcoat: 1, clearcoatRoughness: 0.105, envMapIntensity: 1.18 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0b1016', metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.72, envMapIntensity: 1.6, clearcoat: 1 });
  const black = new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.55, metalness: 0.2 });
  const satin = new THREE.MeshStandardMaterial({ color: '#1c1d21', roughness: 0.4, metalness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d9dce0', roughness: 0.12, metalness: 1 });
  const lensW = new THREE.MeshPhysicalMaterial({ color: '#e8eef5', emissive: '#fff6e0', emissiveIntensity: 0.9, roughness: 0.05, metalness: 0.3, clearcoat: 1 });
  const lensR = new THREE.MeshPhysicalMaterial({ color: '#5a0505', emissive: '#ff1a10', emissiveIntensity: 1.2, roughness: 0.1, clearcoat: 1 });
  const bx = st.box || 0, flare = spec.flare || 0;
  const add = (geo, mat, x, y, z, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = shadow; body.add(m); return m; };

  // ---- profils (en coordonnées carrosserie : z de -hL à +hL) ----
  const wsZ0 = st.ws0 + off * 0, belt = st.belt, nose = st.nose;
  const arch = (z) => { // hauteur du bas de caisse au-dessus des roues (passages de roue)
    let y = st.cl + 0.06;
    for (const zw of [zF - off, zR - off]) { const d = Math.abs(z - zw), Ra = R + 0.07; if (d < Ra + 0.02) y = Math.max(y, R + Math.sqrt(Math.max(0, Ra * Ra - d * d)) * (d < Ra ? 1 : 0)); }
    return y;
  };
  const topY = (z) => { // ligne haute (capot, ceinture, coffre)
    if (z > st.ws0) { const t = (z - st.ws0) / (hL - st.ws0); return lerp(belt - 0.03, nose, Math.pow(t, 1.6)) + 0.04 * Math.sin(t * Math.PI) * 0.5; }
    if (z > st.rb) return belt + (st.ws0 - z) / (st.ws0 - st.rb) * 0.03;
    const t = (st.rb - z) / (st.rb + hL); return lerp(belt + 0.03, st.tail, ss(0, 1, t)) - Math.pow(t, 6) * 0.08;
  };
  const halfW = (z) => {
    const u = z / hL; let w = hw0;
    if (u > 0.72) w *= 1 - 0.16 * (1 - 0.55 * bx) * Math.pow((u - 0.72) / 0.28, 2.2);
    if (u < -0.75) w *= 1 - 0.1 * Math.pow((-u - 0.75) / 0.25, 2.2);
    for (const zw of [zF - off, zR - off]) w += (0.025 + flare) * Math.exp(-Math.pow((z - zw) / (0.45 + flare * 2), 2)); // ailes galbées / élargisseurs
    return w;
  };
  const botY = (z) => { const u = Math.abs(z) / hL; return Math.max(arch(z), st.cl + 0.03 + 0.16 * ss(0.82, 1, u)); };
  // sections de caisse
  const secs = [], NZ = 90;
  for (let i = 0; i <= NZ; i++) {
    const t = i / NZ, z = -hL + L * t;
    const yt = topY(z), hw = halfW(z); let yb = Math.min(botY(z), yt - 0.12);
    const h = yt - yb, ys = Math.max(yb, Math.min(yt - 0.18, st.cl + 0.03 + 0.5 * (yt - st.cl)));
    let pts = [[0, yb], [hw * 0.86, yb], [hw * 0.98, yb + Math.min(0.07, h * 0.2)], [hw, lerp(yb, yt, 0.45)], [hw * lerp(0.985, 0.998, bx), yt - lerp(Math.min(0.09, h * 0.25), 0.035, bx)], [hw * lerp(0.9, 0.975, bx), yt - 0.01 * (1 - bx)], [hw * 0.45, yt + 0.015 * (1 - bx * 0.7)], [0, yt + 0.02 * (1 - bx * 0.7)]];
    // bout arrondi : on resserre les extrémités
    const e = Math.min(t, 1 - t); if (e < 0.02) { const k = 0.82 + 0.18 * (e / 0.02); pts = pts.map(([x, y]) => [x * k, lerp((yb + yt) / 2, y, 0.9 + 0.1 * e / 0.02)]); }
    secs.push({ z: zc(z), pts: smoothPts(pts, 2) });
  }
  const bodyGeo = loft(secs);
  const bm = add(bodyGeo, paint); bm.receiveShadow = true;
  // vue cockpit : index de la caisse sans le « couvercle » plat posé sur l'habitacle (sinon on voit la peinture à hauteur de ceinture et le bas du volant est caché)
  const lidCut = (() => { if (st.open) return null; const ix = bodyGeo.index, pa = bodyGeo.attributes.position, full = ix.array, keep = [];
    for (let q = 0; q < full.length; q += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = full[q + j]; x += pa.getX(v) / 3; y += pa.getY(v) / 3; z += pa.getZ(v) / 3; }
      const zb = z - off; if (!(zb > st.rb + 0.04 && zb < st.ws0 - 0.02 && y > belt - 0.06 && Math.abs(x) < halfW(zb) * 0.86)) keep.push(full[q], full[q + 1], full[q + 2]); }
    const cut = new THREE.BufferAttribute(full.length > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1);
    return on => bodyGeo.setIndex(on ? cut : ix); })();
  const capMat = paint.clone(); capMat.side = THREE.DoubleSide; add(capAt(secs[0], false), capMat); add(capAt(secs[secs.length - 1], true), capMat);

  // ---- habitacle (vitrage + toit peint + montants) ----
  if (!st.open) {
    const cs = [], NC = 40, zA = st.ws0, zB = st.rb;
    const roofY = z => { if (z > st.ws1) return lerp(st.roof, belt, ss(st.ws1, zA, z)); if (z > st.r1) return st.roof + 0.02 * Math.sin((z - st.r1) / (st.ws1 - st.r1) * Math.PI); return lerp(st.roof, belt, Math.pow(ss(st.r1, zB, z), st.fastback ? 0.8 : 1.4)); };
    for (let i = 0; i <= NC; i++) {
      const z = lerp(zB, zA, i / NC), yr = roofY(z) - 0.005, hw = halfW(z) * 0.93, ht = Math.max(0.02, yr - belt);
      const pts = smoothPts([[hw, belt - 0.02], [hw * lerp(0.93, 0.965, bx), belt + ht * 0.5], [hw * lerp(0.8, 0.9, bx), yr - Math.min(0.05, ht * 0.3) * (1 - bx * 0.5)], [hw * lerp(0.55, 0.72, bx), yr], [0, yr + 0.01]], 2);
      cs.push({ z: zc(z), pts: [[0, belt - 0.02], ...pts] });
    }
    const cg = loft(cs);
    // matériaux par face : vitre / toit peint / montants
    const np = cs[0].pts.length, quads = (cs.length - 1) * (np - 1);
    cg.clearGroups();
    // reconstruire l'index en séparant vitres et carrosserie
    const idx = cg.index.array, glassI = [], paintI = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < cs.length - 1; i++) for (let k = 0; k < np - 1; k++) {
      const q = (s * quads + i * (np - 1) + k) * 6, z = cs[i].z - off, vk = k / (np - 1);
      const roofZ = z < st.ws1 - 0.03 && z > st.r1 + 0.03;
      const isPaint = (roofZ && vk > 0.68) || (!roofZ && vk > 0.6 && vk < 0.7) || vk < 0.1 || z > st.ws0 - 0.05 || z < st.rb + 0.05 ||
        (roofZ && Math.abs(z - (st.ws1 * 0.45 + st.r1 * 0.55)) < 0.06);
      (isPaint ? paintI : glassI).push(...Array.from(idx.slice(q, q + 6)));
    }
    cg.setIndex([...paintI, ...glassI]); cg.addGroup(0, paintI.length, 0); cg.addGroup(paintI.length, glassI.length, 1);
    const paintPlain = new THREE.MeshPhysicalMaterial({ color, metalness: 0.34, roughness: 0.265, clearcoat: 1, clearcoatRoughness: 0.105 });
    const cm = new THREE.Mesh(cg, [spec.cat === 'touge' && spec.id === 'kitsune' ? satin : paintPlain, glass]); cm.castShadow = true; body.add(cm);
    // intérieur sombre visible à travers les vitres
    add(new THREE.BoxGeometry(W * 0.8, 0.25, (st.ws0 - st.rb) * 0.85), black, 0, belt - 0.05, zc((st.ws0 + st.rb) / 2), false).userData.oldWheel = 1; // caché en vue cockpit (c'était le « gros cube »)
    for (const sd of [1, -1]) { const seat = add(new THREE.BoxGeometry(0.5, 0.55, 0.12), satin, sd * 0.4, belt + 0.12, zc((st.ws1 + st.r1) / 2 - 0.35), false); seat.rotation.x = -0.25; seat.userData.oldWheel = 1; }
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 20), satin); sw.userData.oldWheel = 1; sw.position.set(0.4, belt + 0.12, zc(st.ws1 - 0.05)); sw.rotation.x = -0.4; body.add(sw);
    // rétroviseurs
    for (const sd of [1, -1]) { const zm = zc(st.ws0 - 0.15); add(new THREE.BoxGeometry(0.2, 0.12, 0.1), paint, sd * (halfW(st.ws0) + 0.1), belt + 0.08, zm); add(new THREE.BoxGeometry(0.16, 0.09, 0.012), chrome, sd * (halfW(st.ws0) + 0.1), belt + 0.08, zm - 0.052, false); }
  } else {
    const scr = add(new THREE.BoxGeometry(W * 0.82, 0.34, 0.03), glass, 0, belt + 0.15, zc(st.ws0 - 0.06)); scr.rotation.x = -0.55;
    add(new THREE.BoxGeometry(W * 0.84, 0.2, (st.ws0 - st.rb) * 1.9), black, 0, belt - 0.12, zc(st.ws0 - (st.ws0 - st.rb)), false).userData.oldWheel = 1;
    for (const sd of [1, -1]) add(new THREE.BoxGeometry(0.5, 0.55, 0.12), satin, sd * 0.38, belt + 0.05, zc(st.rb + 0.2), false);
    for (const sd of [1, -1]) { const rb = add(new THREE.TorusGeometry(0.22, 0.03, 6, 12, Math.PI), satin, sd * 0.38, belt + 0.12, zc(st.rb + 0.05)); rb.rotation.y = Math.PI / 2; }
  }
  // ---- face avant ----
  const zN = zc(hL), yN = topY(hL - 0.05);
  const grill = new THREE.MeshStandardMaterial({ map: grilleTex(), roughness: 0.6, metalness: 0.3 });
  const fsec = secs[secs.length - 1].pts, fyb = fsec[0][1], fyt = fsec[fsec.length - 1][1];
  const faceY = t => fyb + (fyt - fyb) * t, faceW = fsec.reduce((m, p) => Math.max(m, p[0]), 0);
  add(new THREE.PlaneGeometry(W * 0.56, Math.max(0.08, (fyt - fyb) * 0.42)), grill, 0, fyb + (fyt - fyb) * 0.3, zN + 0.004, false);
  if (spec.style !== 'super' && spec.style !== 'mid') add(new THREE.PlaneGeometry(W * 0.36, (fyt - fyb) * 0.16), grill, 0, fyb + (fyt - fyb) * 0.72, zN + 0.004, false);
  add(new THREE.BoxGeometry(faceW * 1.7, 0.025, 0.12), black, 0, fyb + 0.005, zN - 0.04, false); // lame
  const lights = spec.lights || 'slim', tails = spec.tails || 'box';
  const lensA = new THREE.MeshPhysicalMaterial({ color: '#8a4a00', emissive: '#ff8a00', emissiveIntensity: 0.6, roughness: 0.1, clearcoat: 1 });
  for (const sd of [1, -1]) {
    const hz = hL - 0.1, hwz = halfW(hz);
    if (lights === 'popup') { // phares escamotables fermés : simple trait sur le capot + clignotant dans le bouclier
      const hzp = hL - 0.32, lid = add(new THREE.BoxGeometry(0.4, 0.012, 0.3), satin, sd * halfW(hzp) * 0.6, topY(hzp) + 0.012, zc(hzp), false); lid.rotation.x = -0.12;
      add(new THREE.BoxGeometry(0.28, 0.05, 0.02), lensW, sd * faceW * 0.62, faceY(0.62), zN + 0.006, false);
      add(new THREE.BoxGeometry(0.1, 0.05, 0.02), lensA, sd * faceW * 0.9, faceY(0.62), zN - 0.01, false);
    } else if (lights === 'round') { // gros phares ronds sur les ailes
      const hzr = hL - 0.22, hous = add(new THREE.SphereGeometry(1, 20, 12), paint, sd * halfW(hzr) * 0.64, topY(hzr) - 0.01, zc(hzr), false); hous.scale.set(0.13, 0.11, 0.16);
      const hl = add(new THREE.CircleGeometry(0.1, 24), lensW, sd * halfW(hzr) * 0.64, topY(hzr) - 0.01, zc(hzr) + 0.155, false); hl.rotation.x = -0.35;
    } else if (lights === 'quad' || lights === 'square') { // phares dans la face avant (ronds doubles ou rectangulaires)
      add(new THREE.BoxGeometry(faceW * 0.48, (fyt - fyb) * 0.34, 0.02), black, sd * faceW * 0.58, faceY(0.66), zN + 0.003, false);
      if (lights === 'quad') for (const k of [0.42, 0.72]) add(new THREE.CircleGeometry(0.075, 20), lensW, sd * faceW * k, faceY(0.66), zN + 0.016, false);
      else add(new THREE.PlaneGeometry(faceW * 0.4, (fyt - fyb) * 0.26), lensW, sd * faceW * 0.58, faceY(0.66), zN + 0.016, false);
      add(new THREE.BoxGeometry(0.12, 0.04, 0.02), lensA, sd * faceW * 0.62, faceY(0.18), zN + 0.004, false);
    } else { // fins (moderne) ou anguleux
      const thin = lights === 'hex' ? 0.035 : 0.06;
      const hous = add(new THREE.SphereGeometry(1, 16, 8), black, sd * hwz * 0.66, topY(hz) - 0.05, zc(hz) + 0.01, false); hous.scale.set(0.27, thin + 0.015, 0.15);
      const hl = add(new THREE.SphereGeometry(1, 16, 8), lensW, sd * hwz * 0.66, topY(hz) - 0.045, zc(hz) + 0.03, false); hl.scale.set(0.22, thin, 0.13);
      if (lights === 'hex') hl.rotation.z = sd * 0.12;
      add(new THREE.BoxGeometry(0.3, 0.012, 0.02), lensW, sd * hwz * 0.66, topY(hz) - 0.12, zc(hz) + 0.04, false);
    }
    // feux arrière
    const tz = -hL + 0.04, twz = halfW(tz), ty = topY(tz) - 0.11, zt = zc(-hL) - 0.006;
    if (tails === 'round4' || tails === 'round2') {
      for (const k of tails === 'round4' ? [0.38, 0.66] : [0.6]) { const cl = add(new THREE.CircleGeometry(0.075, 20), lensR, sd * twz * k, ty, zt, false); cl.rotation.y = Math.PI;
        const rg = add(new THREE.TorusGeometry(0.078, 0.012, 6, 20), chrome, sd * twz * k, ty, zt - 0.002, false); }
    } else if (tails === 'bar') add(new THREE.BoxGeometry(twz * 0.9, 0.05, 0.03), lensR, sd * twz * 0.48, ty + 0.02, zc(tz) - 0.03, false);
    else add(new THREE.BoxGeometry(0.42, tails === 'tall' ? 0.13 : 0.075, 0.05), lensR, sd * twz * 0.62, ty + 0.01, zc(tz) - 0.03, false);
  }
  if (spec.scoop) { const sz = (st.ws0 + hL) * 0.45; add(new THREE.BoxGeometry(0.46, 0.07, 0.42), paint, 0, topY(sz) + 0.03, zc(sz)); add(new THREE.PlaneGeometry(0.4, 0.05), grill, 0, topY(sz) + 0.035, zc(sz) + 0.215, false); }
  if (spec.vents) for (const sd of [1, -1]) { const vz = (st.ws0 + hL) * 0.5; const v = add(new THREE.PlaneGeometry(0.3, 0.25).rotateX(-Math.PI / 2), grill, sd * 0.32, topY(vz) + 0.012, zc(vz), false); }
  if (spec.tails === 'bar' || (!spec.tails && spec.style === 'gt')) add(new THREE.BoxGeometry(W * 0.55, 0.02, 0.04), lensR, 0, topY(-hL + 0.04) - 0.1, zc(-hL + 0.04) - 0.04, false);
  // diffuseur / échappements
  add(new THREE.BoxGeometry(W * 0.7, 0.06, 0.4), black, 0, st.cl + 0.1, zc(-hL + 0.3), false);
  const exN = spec.style === 'super' || spec.style === 'muscle' ? [-0.12, 0.12, -0.55, 0.55] : spec.drive === 'FWD' ? [0.55] : [0.5, 0.36];
  for (const ex of exN) add(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 12).rotateX(Math.PI / 2), chrome, ex * W * 0.5, st.cl + 0.16, zc(-hL + 0.08), false);
  // bas de caisse
  for (const sd of [1, -1]) add(new THREE.BoxGeometry(0.05, 0.08, (zF - zR) - 0.9), black, sd * (hw0 + 0.005), st.cl + 0.1, (zF + zR) / 2, false);
  // ---- aileron ----
  const wing = spec.wing || 0;
  if (wing) {
    const big = wing > 1, wz = zc(-hL + (big ? 0.28 : 0.2)), wy = topY(-hL + 0.3) + (big ? 0.32 : 0.16);
    const wg = new THREE.Shape(); wg.moveTo(-0.16, 0); wg.quadraticCurveTo(0, 0.05, 0.16, 0.01); wg.lineTo(0.16, -0.01); wg.quadraticCurveTo(0, 0.02, -0.16, -0.015);
    const blade = new THREE.ExtrudeGeometry(wg, { depth: W * (big ? 0.98 : 0.9), bevelEnabled: false }); blade.translate(0, 0, -W * (big ? 0.49 : 0.45)); blade.rotateY(Math.PI / 2);
    const hoop = wing === 3; add(blade, big && !hoop ? satin : paint, 0, wy, wz);
    for (const sd of [1, -1]) { add(new THREE.BoxGeometry(0.03, big ? 0.32 : 0.16, 0.14), hoop ? paint : satin, sd * W * (hoop ? 0.43 : 0.3), wy - (big ? 0.16 : 0.08), wz, false); if (big && !hoop) add(new THREE.BoxGeometry(0.02, 0.16, 0.36), satin, sd * W * 0.49, wy + 0.02, wz); }
  } else if (spec.style === 'coupe' || spec.style === 'mid') add(new THREE.BoxGeometry(W * 0.8, 0.03, 0.12), satin, 0, topY(-hL + 0.15) + 0.03, zc(-hL + 0.12), false);
  // ---- rallye : écope de toit, rampe de phares, bavettes ----
  if (spec.cat === 'rally') {
    add(new THREE.BoxGeometry(0.42, 0.08, 0.5), satin, 0, st.roof + 0.05, zc(st.ws1 - 0.4));
    for (let k = -1.5; k <= 1.5; k++) { const lp = add(new THREE.CylinderGeometry(0.085, 0.09, 0.08, 14).rotateX(Math.PI / 2), black, k * 0.25, yN + 0.04, zN - 0.12, false); const ln = add(new THREE.CircleGeometry(0.075, 14), lensW, k * 0.25, yN + 0.04, zN - 0.075, false); }
    for (const [sd, zz] of [[1, zF], [-1, zF], [1, zR], [-1, zR]]) add(new THREE.BoxGeometry(0.28, 0.26, 0.012), black, sd * (tw / 2), st.cl + 0.13, zz - R - 0.08, false);
  }
  // ---- roues détaillées ----
  const wheels = [];
  const tirePts = [];
  const tw2 = spec.cat === 'street' ? 0.135 : 0.12;
  for (let k = 0; k <= 12; k++) { const a = -Math.PI / 2 + k / 12 * Math.PI; tirePts.push(new THREE.Vector2(R - 0.03 + Math.cos(a) * 0.03 - (k === 0 || k === 12 ? 0.075 : 0), Math.sin(a) * tw2)); }
  const tireGeo = new THREE.LatheGeometry([new THREE.Vector2(0.235, -tw2 + 0.005), ...tirePts, new THREE.Vector2(0.235, tw2 - 0.005)], 28).rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: spec.cat === 'rally' ? (color === '#ffffff' ? '#d9b44a' : '#f2f2f2') : spec.cat === 'drift' ? '#2a2c31' : '#c9ccd1', metalness: 0.85, roughness: 0.28 });
  const discMat = new THREE.MeshStandardMaterial({ color: '#7d7f85', metalness: 0.9, roughness: 0.45 });
  const calMat = new THREE.MeshStandardMaterial({ color: spec.cat === 'street' ? '#e8322b' : spec.cat === 'touge' ? '#ffcc33' : '#e8322b', roughness: 0.4, metalness: 0.2 });
  const spokes = spec.cat === 'rally' ? 6 : spec.cat === 'drift' ? 10 : spec.cat === 'touge' ? 6 : 5;
  const rimParts = [];
  const barrel = new THREE.CylinderGeometry(0.235, 0.235, tw2 * 1.6, 28, 1, true).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.06, 0.07, 0.06, 12).rotateZ(Math.PI / 2);
  const spokeG = new THREE.BoxGeometry(0.035, 0.2, spec.cat === 'drift' ? 0.03 : 0.055);
  for (let i = 0; i < 4; i++) {
    const front = i < 2, left = i % 2 === 0, sd = left ? 1 : -1;
    const piv = new THREE.Group(); piv.position.set(sd * tw / 2, R, front ? zF : zR);
    const spin = new THREE.Group(); piv.add(spin);
    const tm = new THREE.Mesh(tireGeo, tireMat); tm.castShadow = true; spin.add(tm);
    const br = new THREE.Mesh(barrel, rimMat); spin.add(br);
    const face = new THREE.Group(); face.position.x = sd * (tw2 * 0.55); spin.add(face);
    face.add(new THREE.Mesh(hub, rimMat));
    for (let s = 0; s < spokes; s++) { const sp = new THREE.Mesh(spokeG, rimMat); sp.rotation.x = s / spokes * Math.PI * 2; sp.position.set(0, Math.cos(s / spokes * Math.PI * 2) * 0.12, Math.sin(s / spokes * Math.PI * 2) * 0.12); face.add(sp); }
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.012, 6, 28).rotateY(Math.PI / 2), rimMat); lip.position.x = sd * tw2 * 0.6; spin.add(lip);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.025, 24).rotateZ(Math.PI / 2), discMat); disc.position.x = -sd * 0.02; spin.add(disc);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.1), calMat); cal.position.set(sd * 0.0, 0.1, front ? -0.1 : 0.1); piv.add(cal);
    if (P.R) spin.scale.setScalar(P.R / R);
    root.add(piv); wheels.push({ piv, spin, front });
  }
  // ombre de contact
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.45, L * 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  blob.position.set(0, 0.03, off * 0); root.add(blob);

  // ---- cockpit (vue intérieure), construit seulement à la demande pour la voiture du joueur ----
  const mkCockpit = () => {
    const g = new THREE.Group();
    const dashM = new THREE.MeshStandardMaterial({ color: new THREE.Color('#22242a').convertSRGBToLinear(), roughness: 0.85, metalness: 0.05 });
    const trimM = new THREE.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.6, metalness: 0.2 });
    const lineM = new THREE.MeshStandardMaterial({ color: '#46474d', roughness: 0.95 });
    const leath = new THREE.MeshStandardMaterial({ color: new THREE.Color('#202027').convertSRGBToLinear(), roughness: 0.55 });
    const alu = new THREE.MeshStandardMaterial({ color: '#8a8d93', roughness: 0.3, metalness: 0.9 });
    const cageM = new THREE.MeshStandardMaterial({ color: spec.cat === 'rally' ? '#d6d8dc' : '#202226', roughness: 0.35, metalness: 0.6 });
    const ad = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m; };
    const beam = (x1, y1, z1, x2, y2, z2, t, mat, round) => { const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
      const m = ad(round ? new THREE.CylinderGeometry(t, t, len, 8).rotateX(Math.PI / 2) : new THREE.BoxGeometry(t, t * 1.3, len), mat, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
      m.lookAt(x2, y2, z2); return m; };
    const open = !!st.open, roofT = open ? belt + 0.42 : st.roof;
    const ez = Math.max(st.ws1 - 0.3, st.r1 + 0.1), ex = clamp(0.36 * W / 1.8, 0.32, 0.42);
    const ey = belt + (open ? 0.24 : Math.min(0.19, (roofT - belt) * 0.49));
    const zD = Math.min(ez + 0.5, st.ws0 - 0.2), zW = st.ws0 - 0.02, dw = halfW(zD) * 1.84;
    // planche de bord : dessus légèrement incliné vers le pare-brise + face verticale
    const dd = zW - zD, top = ad(new THREE.BoxGeometry(dw, 0.05, dd), dashM, 0, belt - 0.015, zc(zD + dd / 2)); top.rotation.x = Math.atan2(0.05, dd);
    const flY = belt - 0.5; // bas de planche + plancher sombre (remplace le bloc « intérieur » de la carrosserie, caché en vue cockpit)
    ad(new THREE.BoxGeometry(dw, belt - 0.03 - flY, zW - zD), dashM, 0, (belt - 0.03 + flY) / 2, zc(zD + (zW - zD) / 2));
    ad(new THREE.BoxGeometry(halfW(zD) * 1.9, 0.04, zD - st.rb), lineM, 0, flY, zc((zD + st.rb) / 2));
    ad(new THREE.BoxGeometry(dw * 0.98, 0.02, 0.02), alu, 0, belt - 0.06, zc(zD - 0.005)); // jonc décoratif
    // bloc compteurs devant le pilote
    const layout=spec.cat==='rally'?'stage':['super','mid','gt'].includes(spec.style)||spec.cat==='fusee'?'digital':
      ['muscle','roadster','hatch'].includes(spec.style)?'classic':'sport';
    const ink={stage:'#b4f667',digital:'#62d9f9',classic:'#ffce93',sport:'#f5e4d7'}[layout];
    const compact=layout==='stage', wide=layout==='digital';
    const panelWidth=compact?.305:wide?.435:.36;
    const gc = document.createElement('canvas'); gc.width = 512; gc.height = 192; const gtex = new THREE.CanvasTexture(gc);
    const gm = new THREE.MeshBasicMaterial({ map: gtex, toneMapped: false });
    const gp = ad(new THREE.PlaneGeometry(panelWidth,compact?.122:.135).rotateY(Math.PI), gm, ex, belt + 0.024, zc(zD - 0.024)); gp.rotation.x = 0.19; gp.scale.setScalar(1.02);
    // console centrale
    ad(new THREE.BoxGeometry(0.24, 0.3, 0.55), dashM, 0, belt - 0.22, zc(zD - 0.2));
    const lever = ad(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), alu, 0, belt - 0.02, zc(zD - 0.36)); lever.rotation.x = -0.25;
    ad(new THREE.SphereGeometry(0.03, 10, 8), leath, 0, belt + 0.06, zc(zD - 0.38));
    // volant
    const col = new THREE.Group(); col.position.set(ex, belt - 0.17, zc(ez + 0.346)); col.rotation.x = 0.33; g.add(col);
    const spin = new THREE.Group(); col.add(spin);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 8, 36), leath); spin.add(rim);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.045), new THREE.MeshStandardMaterial({ color: spec.cat === 'rally' || spec.cat === 'drift' ? '#e8c21a' : '#c9ccd2', roughness: 0.5 })); mark.position.y = 0.165; spin.add(mark);
    for (const a of [0, Math.PI, -Math.PI / 2]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.014), alu); sp.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.005); sp.rotation.z = a; spin.add(sp); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 16).rotateX(Math.PI / 2), leath); hub.position.z = 0.02; spin.add(hub);
    // Garnitures et instruments adaptés à la largeur du tableau de bord.
    const sport=['drift','rally','race'].includes(spec.cat), luxury=spec.style==='super';
    const accent=new THREE.MeshStandardMaterial({color:sport?0xd84725:luxury?0x4193ad:0x858b96,metalness:.54,roughness:.36});
    const trimColor=sport?0x181a1d:luxury?0x292f39:0x333139;
    trimM.color.setHex(trimColor).convertSRGBToLinear();
    const panelZ=zc(zD-.022);
    const surround=ad(new THREE.BoxGeometry(panelWidth+.029,.15,.014),leath,ex,belt+.024,zc(zD-.015));
    surround.rotation.x=.19;
    ad(new THREE.BoxGeometry(dw*.94,.013,.012),accent,0,belt-.085,panelZ);
    for(const x of [-dw*.38,0,dw*.38]){
      const w=x===0?.178:.112;
      ad(new THREE.BoxGeometry(w+.021,.081,.037),trimM,x,belt-.137,panelZ);
      ad(new THREE.BoxGeometry(w,.061,.041),lineM,x,belt-.137,panelZ-.005);
      if(P.mat!==0)for(let k=-2;k<=2;k++)
        ad(new THREE.BoxGeometry(w,.004,.014),alu,x,belt-.137+k*.011,panelZ-.028);
    }
    for(const s of [-1,1]){
      const grip=new THREE.Mesh(new THREE.SphereGeometry(.027,10,8),leath);
      grip.scale.set(1,1.79,.95);grip.position.set(s*.159,.034,-.003);spin.add(grip);
      const thumb=new THREE.Mesh(new THREE.BoxGeometry(.061,.039,.018),trimM);
      thumb.position.set(s*.092,0,-.009);spin.add(thumb);
      for(let j=0;j<3;j++){
        const key=new THREE.Mesh(new THREE.BoxGeometry(.011,.013,.005),j===1?accent:alu);
        key.position.set(s*(.074+j*.018),0,-.02);spin.add(key);
      }
      if(P.mat!==0){
        const paddle=new THREE.Mesh(new THREE.BoxGeometry(.032,.132,.013),alu);
        paddle.position.set(s*.123,.014,.038);col.add(paddle);
        const ring=ad(new THREE.TorusGeometry(.026,.004,6,24),alu,s*.07,belt-.168,zc(zD-.484));
        ring.rotation.x=.15;
      }
    }
    if(P.mat!==0){
      const inlay=ad(new THREE.BoxGeometry(.33,.046,.026),trimM,-ex,belt-.129,panelZ);
      ad(new THREE.BoxGeometry(.23,.006,.014),accent,-ex,inlay.position.y,panelZ-.017);
      const stitches=new THREE.Mesh(new THREE.TorusGeometry(.155,.002,5,60),accent);
      stitches.position.z=-.015;spin.add(stitches);
    }
    if(layout==='classic'){
      for(const side of [-1,1]){
        const bezel=ad(new THREE.TorusGeometry(.062,.0036,6,40),alu,ex+side*.105,belt+.022,panelZ-.007);
        bezel.rotation.x=.19;
      }
      const band=ad(new THREE.BoxGeometry(dw*.94,.034,.022),new THREE.MeshStandardMaterial({color:0x492d1d,roughness:.43}),0,belt-.094,panelZ);
      spin.scale.setScalar(1.055);
    }
    if(compact){
      spin.scale.setScalar(.925);
      for(let j=0;j<4;j++)ad(new THREE.CylinderGeometry(.008,.008,.02,8).rotateX(Math.PI/2),j===0?accent:alu,ex-.206,belt+.052-j*.033,panelZ);
    }
    if(wide){
      spin.scale.y=.87;
      ad(new THREE.BoxGeometry(dw*.92,.005,.012),new THREE.MeshBasicMaterial({color:0x288899}),0,belt-.044,panelZ-.002);
    }
    const colT = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 10).rotateX(Math.PI / 2), dashM); colT.position.z = 0.17; col.add(colT);
    // panneaux de portes et rebords de vitres
    for (const sd of [1, -1]) { const zm = (st.ws0 + st.r1) / 2, len = st.ws0 - st.r1 + 0.2, x = sd * halfW(zm) * 0.9;
      ad(new THREE.BoxGeometry(0.06, 0.42, len), dashM, x, belt - 0.21, zc(zm));
      ad(new THREE.BoxGeometry(0.09, 0.025, len), trimM, x - sd * 0.015, belt + 0.005, zc(zm)); }
    if (!open) {
      const hA = halfW(st.ws0) * 0.9, hB = halfW(st.ws1) * 0.74, hC = halfW(st.r1) * 0.88, yR = roofT - 0.035;
      for (const sd of [1, -1]) { beam(sd * hA, belt, zc(st.ws0 - 0.02), sd * hB, yR, zc(st.ws1), 0.075, trimM); // montants A
        beam(sd * hC, belt, zc(st.r1), sd * hB, yR, zc(st.r1 + 0.02), 0.09, trimM); } // montants B
      ad(new THREE.BoxGeometry(hB * 2 + 0.06, 0.036, 0.098), trimM, 0, yR - 0.01, zc(st.ws1 - 0.04)); // traverse haute du pare-brise
      ad(new THREE.BoxGeometry(hB * 2.05, 0.02, st.ws1 - st.r1 + 0.1), lineM, 0, yR, zc((st.ws1 + st.r1) / 2)); // ciel de toit
      const mir = ad(new THREE.BoxGeometry(0.22, 0.06, 0.025), trimM, 0, yR - 0.06, zc(st.ws1 - 0.09)); mir.rotation.y = -0.12;
      ad(new THREE.BoxGeometry(0.205, 0.048, 0.004), new THREE.MeshStandardMaterial({ color: '#9fb4c8', roughness: 0.05, metalness: 1 }), 0.002, yR - 0.06, zc(st.ws1 - 0.103)).rotation.y = -0.12;
      ad(new THREE.BoxGeometry(0.02, 0.08, 0.02), trimM, 0, yR - 0.02, zc(st.ws1 - 0.08));
      if (spec.cat === 'rally' || spec.cat === 'drift') { // arceau
        const i = 0.08;
        for (const sd of [1, -1]) { beam(sd * (hA - i), belt - 0.1, zc(st.ws0 - 0.1), sd * (hB - i * 0.6), yR - 0.05, zc(st.ws1 - 0.05), 0.022, cageM, 1);
          beam(sd * (hB - i * 0.6), yR - 0.05, zc(st.ws1 - 0.05), sd * (hB - i * 0.6), yR - 0.05, zc(st.r1), 0.022, cageM, 1);
          beam(sd * (hC - i), belt - 0.3, zc(st.r1), sd * (hB - i * 0.6), yR - 0.05, zc(st.r1), 0.022, cageM, 1); }
        beam(-(hB - i * 0.6), yR - 0.05, zc(st.ws1 - 0.05), hB - i * 0.6, yR - 0.05, zc(st.ws1 - 0.05), 0.022, cageM, 1);
        beam(-(hB - i * 0.6), yR - 0.05, zc(st.r1), hB - i * 0.6, yR - 0.05, zc(st.r1), 0.022, cageM, 1); }
    } else { // cabriolet : cadre de pare-brise
      const zt = st.ws0 - 0.15; for (const sd of [1, -1]) beam(sd * halfW(st.ws0) * 0.86, belt, zc(st.ws0 - 0.02), sd * halfW(zt) * 0.8, belt + 0.29, zc(zt), 0.045, trimM);
      ad(new THREE.BoxGeometry(halfW(zt) * 1.6, 0.03, 0.04), trimM, 0, belt + 0.29, zc(zt)); }
    for (const o of g.children) o.castShadow = false;
    g.userData = { wheel: spin, eye: { x: ex, y: ey, z: zc(ez) }, gauge: { c: gc, tex: gtex, t: 0,layout,ink } };
    return g;
  };
  const hcZ = st.ws0 + (hL - st.ws0) * 0.38, hcN = topY(hL - 0.05); // vue capot : posée sur le capot, hauteur réglée pour que le bord avant reste ~16° sous l'horizon (capot dans le bas de l'écran)
  root.userData = { body, wheels, paint, blob, R, hoodCam: { y: Math.max(topY(hcZ) + 0.13, hcN + Math.tan(0.28) * (hL - hcZ)), z: zc(hcZ), nose: zc(hL) }, mkCockpit, lidCut };
  withGLB(root, spec, color, P || {});
  return root;
}
let _blob = null;
function blobTex() {
  if (_blob) return _blob;
  // Ombre de contact commune : plancher arrondi et appuis sous les pneus.
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), pixels = g.createImageData(128,128);
  for (let j=0;j<128;j++) for (let i=0;i<128;i++) {
    const x=Math.abs((i-63.5)/64), z=Math.abs((j-63.5)/64);
    const d=Math.pow((x/.96)**4+(z/.99)**4,.25);
    const fade=Math.max(0,Math.min(1,(1-d)/.47));
    const tire=Math.exp(-(((x-.61)/.14)**2+((z-.53)/.10)**2));
    pixels.data[(j*128+i)*4+3]=Math.min(220,154*fade*fade*(3-2*fade)+83*tire);
  }
  g.putImageData(pixels,0,0);
  _blob = new THREE.CanvasTexture(c); return _blob;
}

// --------- import d'un modèle .glb fourni par le joueur ---------
function fitImported(gltfScene, P, spec) {
  const g = new THREE.Group(); const box = new THREE.Box3().setFromObject(gltfScene); const size = new THREE.Vector3(); box.getSize(size);
  // on suppose que la plus grande dimension horizontale est la longueur
  const inner = new THREE.Group(); inner.add(gltfScene);
  if (size.x > size.z) inner.rotation.y = Math.PI / 2;
  const b2 = new THREE.Box3().setFromObject(inner), s2 = new THREE.Vector3(); b2.getSize(s2);
  const st = STYLES[spec.style], k = st.L / Math.max(s2.z, 0.01);
  inner.scale.setScalar(k);
  const b3 = new THREE.Box3().setFromObject(inner), c3 = new THREE.Vector3(); b3.getCenter(c3);
  inner.position.set(-c3.x, -b3.min.y, -c3.z);
  inner.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  g.add(inner);
  const b4 = new THREE.Box3().setFromObject(inner); const hz = b4.max.z - (b4.max.z - b4.min.z) * 0.24; g.userData.hoodCam = { y: b4.min.y + (b4.max.y - b4.min.y) * 0.62 + Math.tan(0.28) * (b4.max.z - hz) * 0.5, z: hz, nose: b4.max.z };
  return g;
}

// --------- modèles 3D détaillés (Sketchfab via Objaverse, licences CC BY 4.0) ---------
// Fichiers cars/<id>.glb (≈40k triangles) et cars/<id>_lo.glb (≈7k) préparés hors ligne : axe Z = avant, roues découpées
// en nœuds WFL/WFR/WRL/WRR (pivot au centre de roue), matériau de carrosserie nommé PAINT, logos et plaques retirés.
// La voiture procédurale reste construite (repli si le fichier manque, vue cockpit, collisions inchangées).
const GLB = {
  kaze: { t: "Nissan Silvia S13", a: "Lexyc16", u: 'e398ad20e83d42e581ab43438d5b6e49', l: 'CC BY 4.0', p: 1 },
  vortex: { t: "1965 Ford Mustang", a: "David_Holiday", u: '7e93cc22b96a4788897a513374ef4486', l: 'CC BY 4.0', p: 1 },
  hayate: { t: "Toyota Supra 1997", a: "David_Holiday", u: '9d5567162cc44e70a3b6cb7279e09d1e', l: 'CC BY 4.0', p: 1 },
  brisa: { t: "Toyota AE86 Trueno - Initial D spec", a: "Daniel Zhabotinsky", u: '59a0eaaa2af144b2956957e7032d0221', l: 'CC BY 4.0', p: 0 },
  hachi: { t: "Toyota Corolla AE86 Trueno", a: "Lexyc16", u: 'fe02fba6302e450ea8424591493341ea', l: 'CC BY 4.0', p: 1 },
  strada: { t: "Nissan Skyline R34 GT-R", a: "Lexyc16", u: 'ff8fb2251dfa4bb9979e7022c5a6666c', l: 'CC BY 4.0', p: 1 },
  furia: { t: "Lamborghini Gallardo 2010", a: "Artem P", u: 'ff0eb2242d0e42eb8b7034b4db639e56', l: 'CC BY 4.0', p: 1 },
  lynx: { t: "Porsche 911 (930) Turbo 1975", a: "Lexyc16", u: 'de1ffd344c41481892511f7fd332c136', l: 'CC BY 4.0', p: 0 },
  mirage: { t: "BMW M3 E30", a: "Lexyc16", u: '81e322dbf656444d861e53e8b402c1db', l: 'CC BY 4.0', p: 1 },
  kitsune: { t: "Mazda RX-7 FD", a: "Lexyc16", u: 'd35ff630df614771b82e7b2f59035b1e', l: 'CC BY 4.0', p: 1 },
  tengu: { t: "Honda Civic Type R (EK9)", a: "LePoint_BAT", u: '9c16754471f64040af8661765549357f', l: 'CC BY 4.0', p: 1 },
  akuma: { t: "1996 Toyota MR2 W20", a: "_Sheep19", u: 'f66020ee62d741ebb0adc1ba351300db', l: 'CC BY 4.0', p: 0 },
  sora: { t: "Mazda Miata MX-5 NA", a: "Lexyc16", u: 'd51fcd44b74f4daf8012c41e0400c041', l: 'CC BY 4.0', p: 1 },
  lionne: { t: "Peugeot 406SX", a: "ANDREO12", u: '1e129b5cdb154ab987850d6154aaa9ea', l: 'CC BY 4.0', p: 0 },
  nova: { t: "Green Bug Stylized Scifi Car Free", a: "ferofluid", u: '34f1a7734d474b34a8291f613a581ccb', l: 'CC BY 4.0', p: 0 },
  granit: { t: "Generic Group B Hatchback", a: "Daniel Zhabotinsky", u: 'd78bdfc34e024ac7926853f9ae863190', l: 'CC BY 4.0', p: 1 },
  boreal: { t: "Mitsubishi Lancer Evolution IX", a: "Benit Kibabu", u: 'ee88ad9414884bdabaf0658943ac339b', l: 'CC BY 4.0', p: 1 },
  sable: { t: "Peugeot 205 Turbo 16 Rally Raid", a: "Dani Satellite", u: '615aa16e2f1946f48bc3aca64e97b618', l: 'CC BY 4.0', p: 0 },
  taiga: { t: "Lancia Delta HF Integrale evo 2", a: "TARANTULA", u: '85614131e0dc4613a948472aaa935fc7', l: 'CC BY 4.0', p: 1 },
  /*CLS-GLB*/
  r106: { t: "Peugeot 106 Rallye", a: "Ricy", u: '30aac6cc818745878a5b5a0054264c5b', l: 'CC BY 4.0', p: 1 },
  celica: { t: "Toyota Celica ST205 GT4", a: "Daewoo123", u: 'af4fec1626f047339857d98b4f0f7273', l: 'CC BY 4.0', p: 1 },
  impreza: { t: "98' Subaru Impreza 22B STi (Subaru Rally Livery)", a: "ashminggu", u: '5a134fe54c3140b093c0660e63f0880e', l: 'CC BY 4.0', p: 0 },
  quattro: { t: "Audi Quattro S1", a: "TonyWony", u: '402697365eaa41a68a543b71d0e0bfa8', l: 'CC BY 4.0', p: 0 },
  stratos: { t: "Lancia Stratos HF - Rally - Alitalia Livery", a: "James Slater", u: '76dfbe905346419d817fa03d1e46e547', l: 'CC BY 4.0', p: 0 },
  e36: { t: "BMW E36 M3", a: "Martin Trafas", u: '762b90efd3dc413cb61c3e3c8097b8ac', l: 'CC BY 4.0', p: 1 },
  cayman: { t: "Porche 718 Cayman GT4 (Unrigged)", a: "TorresVisuals", u: '7fed4bf5dedb4cc9bdef5f487a455abe', l: 'CC BY 4.0', p: 1 },
  nsx: { t: "Honda NSX 1990", a: "Lexyc16", u: '1cc15628a00a4739a6b6c01128927c8d', l: 'CC BY 4.0', p: 1 },
  corvette: { t: "Chevrolet Corvette (C7)", a: "Martin Trafas", u: '2b509d1bce104224b147c81757f6f43a', l: 'CC BY 4.0', p: 1 },
  r8lms: { t: "Audi R8 Lms 2016", a: "MR.RIP", u: '68e525eb6e3c4476b09da2c498afb81b', l: 'CC BY 4.0', p: 1 },
  hgt3: { t: "Lamborghini Huracan GT3 - Squadra Corse SDC", a: "SDC PERFORMANCE™️", u: '648132e9899844c69b89afb1f1585353', l: 'CC BY 4.0', p: 0 },
  s14: { t: "Nissan 200SX Silvia S14", a: "Lexyc16", u: 'f2a917a924734a89a020e7f970e55e7c', l: 'CC BY 4.0', p: 1 },
  rx8: { t: "Mazda RX8", a: "yoshipicture", u: '6c4dec575a814b1a87f484527b0ec1f1', l: 'CC BY 4.0', p: 1 },
  onesixty: { t: "Nissan 180sx v1", a: "autoNgraphic", u: 'b37cea6e8a864a2aa602934ddb0e6ff0', l: 'CC BY 4.0', p: 0 },
  chaser: { t: "Toyota Chaser TourerV", a: "Swiss_Fox", u: 'ecc85a571cb64a2f94b77fae1d975b64', l: 'CC BY 4.0', p: 0 },
  s15: { t: "Nissan Silvia S15 Custom", a: "Socksthecat", u: '2c3481e502c24d818d23a5eb2be8dac9', l: 'CC BY 4.0', p: 0 },
  eg6: { t: "1991 Honda Civic EG6", a: "rifdanzz", u: 'f81da34570b145deb463fa091604d251', l: 'CC BY 4.0', p: 1 },
  db8: { t: "Honda Integra Type-R DB8", a: "Lexyc16", u: 'c592bf582a1b430daaef753418fab22f', l: 'CC BY 4.0', p: 1 },
  s2000: { t: "Honda S2000", a: "LePoint_BAT", u: 'd9c29f53d41c42548673fd54650d22ca', l: 'CC BY 4.0', p: 1 },
  fc: { t: "Mazda RX-7 FC", a: "Lexyc16", u: '8ac0df459f514950ab83ac37109a06ab', l: 'CC BY 4.0', p: 1 },
  r32: { t: "Nissan Skyline R32 GT-R", a: "Lexyc16", u: '8810e677eca543a6b840cf67dd064aa4', l: 'CC BY 4.0', p: 1 },
};
Object.assign(GLB,{
  "m4": {
    "t": "BMW M4 Competition M Package",
    "a": "𝙎𝙍𝙏 𝙋𝙚𝙧𝙛𝙤𝙢𝙖𝙣𝙘𝙚™",
    "l": "CC BY 4.0",
    "p": 0,
    "u": "5c0a2dafb1ad408d9fc9eeef9aee531b"
  },
  "laf": {
    "t": "Ferrari laferrari",
    "a": "SC",
    "l": "CC BY 4.0",
    "p": 0,
    "u": "f75b682bb0de4a14b3b6c1f52862ca48"
  },
  "cgt": {
    "t": "2005 Porsche Carrera GT",
    "a": "koyd",
    "l": "CC BY 4.0",
    "p": 0,
    "u": "0920bd50e34041269a6c5144eb1016e6"
  },
  "p918": {
    "t": "Porsche 918 Spyder",
    "a": "srush651",
    "l": "CC BY 4.0",
    "p": 0,
    "u": "a052ffe9832c4197b861c1a947618e46"
  },
  "lp": {
    "t": "Lamborghini Aventador LP700",
    "a": "David_Holiday",
    "l": "CC BY 4.0",
    "p": 0,
    "u": "67796ac0bfa54c5cbe34dffc9847264d"
  },
  "count": {
    "t": "Lamborghini Countach lp500s - Special 500k views",
    "a": "SDC PERFORMANCE™️",
    "l": "CC BY 4.0",
    "p": 0,
    "u": "32e9ee8d129e4c2992e1753b4fc3094c"
  }
});
GLB.italia={t:'Ferrari 458 Italia',a:'vicent091036',l:'CC BY 4.0',u:'57bf6cc56931426e87494f554df1dab6',p:0};
GLB.m3g80={...GLB.m4,t:'Berline adaptée de BMW M4 Competition M Package',p:1};
const GLB_BASE = window.CAR_GLB_BASE || 'cars/';
const glbCache = {};
function dequant(geo) { // r128 : les attributs quantifiés (KHR_mesh_quantization) sont convertis en flottants pour fusion/ombres/auras
  for (const k in geo.attributes) { const a = geo.attributes[k]; if (!a.normalized || a.array instanceof Float32Array) continue;
    const arr = a.array, max = arr instanceof Int8Array ? 127 : arr instanceof Uint8Array ? 255 : arr instanceof Int16Array ? 32767 : arr instanceof Uint16Array ? 65535 : 1;
    const n = a.count, sz = a.itemSize, f = new Float32Array(n * sz), get = [a.getX, a.getY, a.getZ, a.getW];
    for (let i = 0; i < n; i++) for (let j = 0; j < sz; j++) f[i * sz + j] = Math.max(get[j].call(a, i) / max, -1);
    geo.setAttribute(k, new THREE.BufferAttribute(f, sz)); }
  if (!geo.attributes.normal) geo.computeVertexNormals();
}
// Centres mesurés sur les pneus entiers, avant séparation carrosserie / roues.
// Les deux niveaux de détail utilisent les mêmes axes.
function repairAxles(id,body,ws){
  const axes={
    tengu:[[1.243,.287,.742],[-1.4,.312,.742]],
    chaser:[[1.365,.312,.689],[-1.056,.312,.672]],
    s2000:[[1.285,.333,.77],[-1.176,.333,.776]],
    sable:[[1.375,.33],[-1.361,.33]],
    vortex:[[1.316,.305,.653],[-1.175,.292,.648]]
  }[id];
  if(!axes)return body;
  const fixed=new THREE.Group(), moving=ws.map(w=>{
    const [z,y,x]=axes[w.front?0:1];
    w.z=z; w.y=y;if(x)w.x=Math.sign(w.x)*x;
    return new THREE.Group();
  });
  const point=new THREE.Vector3(),center=new THREE.Vector3();
  // Répartir chaque triangle une seule fois, en conservant UV et normales.
  for(const root of [body,...ws.map(w=>w.n)])root.traverse(o=>{
    if(!o.isMesh)return;
    const geo=o.geometry,p=geo.attributes.position,ix=geo.index;
    const parts=[[],[],[],[],[]], at=i=>ix?ix.getX(i):i;
    for(let i=0;i<(ix?ix.count:p.count);i+=3){
      center.set(0,0,0);
      for(let j=0;j<3;j++)center.add(point.fromBufferAttribute(p,at(i+j)));
      center.multiplyScalar(1/3).applyMatrix4(o.matrixWorld);
      const k=ws.findIndex(w=>{
        const radius=id==='tengu' ? .291 : id==='vortex' ? (w.front ? .285 : .296) : w.y+.005;
        return Math.abs(center.x-w.x)<.16 && Math.hypot(center.y-w.y,center.z-w.z)<radius;
      });
      parts[k+1].push(at(i),at(i+1),at(i+2));
    }
    parts.forEach((indices,k)=>{
      if(!indices.length)return;
      const mesh=o.clone(false),g=new THREE.BufferGeometry();
      for(const name in geo.attributes)g.setAttribute(name,geo.attributes[name]);
      g.setIndex(indices);mesh.geometry=g;
      o.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);
      (k?moving[k-1]:fixed).add(mesh);
    });
  });
  ws.forEach((w,i)=>w.n=moving[i]);
  return fixed;
}
function loadGLB(id, lo) {
  const key = id + (lo ? '_lo' : ''); const c = glbCache[key]; if (c) return c.p;
  const e = glbCache[key] = {};
  e.p = new Promise(res => {
    if (!THREE.GLTFLoader || !GLB[id]) return res(null);
    new THREE.GLTFLoader().load(GLB_BASE + key + (window.CAR_GLB_EXT || '.glb'), g => { // .glb (site public) ou glTF JSON (.json, artifact claude.ai)
      const sc = g.scene; sc.updateMatrixWorld(true);
      const W = {}; let body = null, info = null;
      sc.traverse(n => { if (/^W[FR][LR]$/.test(n.name) && !W[n.name]) W[n.name] = n; else if (n.name === 'BODY' && !body) body = n; if (!info && n.userData && n.userData.car) info = n.userData.car; });
      if (!info || !info.wheels) { console.warn('modèle sans données de roues', key); return res(null); }
      if (!body || Object.keys(W).length < 4) { console.warn('modèle incomplet', key); return res(null); }
      sc.traverse(o => { if (o.isMesh) { dequant(o.geometry); o.castShadow = true; o.receiveShadow = false;
        const m = o.material; if (m && m.map) m.map.anisotropy = 4; if (m && m.transparent) { m.depthWrite = false; o.castShadow = false; o.renderOrder = 2; } } });
      // capot : point de vue « capot » calculé sur la vraie carrosserie
      const bb = new THREE.Box3().setFromObject(body), nose = bb.max.z, Lm = bb.max.z - bb.min.z, hz = nose - 0.25 * Lm, v = new THREE.Vector3();
      let top = 0, topN = 0;
      body.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; o.updateMatrixWorld(true);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (Math.abs(v.x) > 0.3) continue;
          if (Math.abs(v.z - hz) < 0.08) top = Math.max(top, v.y); if (v.z > nose - 0.12) topN = Math.max(topN, v.y); } });
      // centres de roue : données écrites à la préparation (la quantification déplace l'origine des nœuds)
      const ws = info.wheels.filter(w => W[w.n]).map(w => ({ n: W[w.n], x: w.x, y: w.y, z: w.z, front: w.n[1] === 'F' }));
      body=repairAxles(id,body,ws);
      const zF = ws.filter(w => w.front).reduce((s, w) => s + w.z, 0) / 2, zR = ws.filter(w => !w.front).reduce((s, w) => s + w.z, 0) / 2;
      const rF = ws.filter(w => w.front).reduce((s, w) => s + w.y, 0) / 2, rR = ws.filter(w => !w.front).reduce((s, w) => s + w.y, 0) / 2;
      e.d = { body, ws, zF, zR, rF, rR, nose, hood: { y: Math.max(top + 0.12, topN + Math.tan(0.28) * (nose - hz)), z: hz } };
      res(e.d);
      try { dispatchEvent(new CustomEvent('carmodel', { detail: id })); } catch (er) {}
    }, undefined, err => { console.warn('modèle 3D indisponible', key, err && err.message || err); res(null); });
  });
  return e.p;
}
const lamb = new Map();
function lambert(m) { if (!m || !m.isMeshStandardMaterial) return m; let r = lamb.get(m); if (r) return r;
  r = new THREE.MeshLambertMaterial({ color: m.color.clone(), map: m.map, emissive: m.emissive.clone(), emissiveMap: m.emissiveMap, transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, depthWrite: m.depthWrite });
  if (m.metalness > 0.5) r.color.multiplyScalar(0.75); r.name = m.name; /*CUSTO*/ lamb.set(m, r); return r; }
function attachGLB(root, spec, color, P, d) {
  const ud = root.userData; if (!ud || ud.glb || !ud.body) return;
  const Rp = P.R || R, s = (P.a + P.b) / Math.max(0.5, d.zF - d.zR);
  const g = new THREE.Group(); g.name = 'glb';
  const body = d.body.clone(true);
  const holder = new THREE.Group(); holder.add(body); holder.scale.setScalar(s);
  holder.position.set(0, Rp - (d.rF + d.rR) / 2 * s, P.a - d.zF * s); g.add(holder);
  // peinture : couleur choisie (sauf textures sombres/livrées)
  const paintCol = new THREE.Color(color || spec.color || '#ffffff').convertSRGBToLinear(); // glTF = couleurs linéaires
  let paintM = null;
  const fix = o => { if (!o.isMesh) return; const one = m => {
      if (m && m.name === 'PAINT' && GLB[spec.id].p) { // vernis façon peinture auto (comme les carrosseries procédurales)
        if (!paintM) { const o2 = { color: paintCol, map: m.map, metalness: 0.34, roughness: 0.265, envMapIntensity: 1.1 };
          paintM = P.mat <= 1 || !THREE.MeshPhysicalMaterial ? new THREE.MeshStandardMaterial(o2) : new THREE.MeshPhysicalMaterial(Object.assign(o2, { clearcoat: 1, clearcoatRoughness: 0.105 }));
          paintM.name = 'PAINT'; }
        m = paintM; }
      return P.mat === 0 ? lambert(m) : m; };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); };
  body.traverse(fix);
  if(spec.id==='m3g80'){
    const trim=new THREE.MeshStandardMaterial({color:0x15191c,roughness:.36,metalness:.5});
    const line=(a,b,r)=>{
      const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),dir=end.clone().sub(start);
      const bar=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),6),trim);
      bar.position.lerpVectors(start,end,.5);bar.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());holder.add(bar);
    };
    for(const side of [-1,1]){
      const points=[[.904,.29,-.16],[.925,.66,-.16],[.914,.91,-.16],[.846,1,-.16],[.67,1.35,-.24]];
      points.forEach(p=>p[0]*=side);
      for(let i=1;i<points.length;i++)line(points[i-1],points[i],i>=4?.039:.008);
      for(const z of [-.88,.04])line([side*.915,.867,z-.066],[side*.915,.867,z+.066],.021);
      line([side*.94,.52,-.96],[side*.913,.91,-1.13],.009);
      line([side*.913,.91,-1.13],[side*.69,1.29,-1.01],.028);
    }
  }
  // roues : on remplace le contenu des pivots procéduraux (même ordre : gauche = x > 0)
  for (const w of ud.wheels) {
    const front = w.front, left = w.piv.position.x > 0;
    const src = d.ws.find(q => q.front === front && (q.x > 0) === left) || d.ws.find(q => q.front === front);
    if (!src) continue;
    w.piv.traverse(o => { if (o.isMesh) o.visible = false; });
    const wn = src.n.clone(true); wn.traverse(fix);
    const k = Rp / Math.max(0.05, src.y * s), sg = new THREE.Group(), wg = new THREE.Group();
    wg.position.set(-src.x, -src.y, -src.z); wg.add(wn); sg.add(wg); sg.scale.setScalar(s * k);
    w.spin.add(sg); w.piv.position.x = src.x * s; w.glbWheel = sg;
  }
  root.add(g); ud.glb = g; ud.body.visible = false;
  const hc = d.hood; ud.hoodCam = { y: hc.y * s + holder.position.y, z: hc.z * s + holder.position.z, nose: d.nose * s + holder.position.z };
  // vue cockpit : on repasse sur l'habitacle procédural (planche, compteurs, volant) et on cache la carrosserie détaillée
  const cut = ud.lidCut;
  ud.lidCut = on => { if (cut) cut(on); g.visible = !on; ud.body.visible = !!on; };
  if (ud.cockpit && ud.cockpit.visible) ud.lidCut(true);
  if (window.Custo) window.Custo.glb(root); /*CUSTO*/
}
function withGLB(root, spec, color, P) {
  if (!GLB[spec.id] || P.noGlb || !window.THREE.GLTFLoader) return;
  const lo = !!P.lo, c = glbCache[spec.id + (lo ? '_lo' : '')];
  if (c && c.d) { attachGLB(root, spec, color, P, c.d); return; }
  loadGLB(spec.id, lo).then(d => { if (d) attachGLB(root, spec, color, P, d); });
}
function credit(id) { const m = GLB[id]; return m ? 'Modèle 3D : « ' + m.t + ' » par ' + m.a + ' (' + m.l + ', Sketchfab), adapté pour le jeu' : ''; }
function preload(ids, lo) { return Promise.all(ids.map(id => loadGLB(id, lo))); }

window.CarModels = { build, makeEnv, STYLES, fitImported, R, GLB, credit, preload, loadGLB };
})();
