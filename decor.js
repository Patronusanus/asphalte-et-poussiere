// decor.js : habillage des cartes
// 1) plus aucun élément sans texture : chaque matériau de décor sans image reçoit une texture photo (decor-tex.js)
//    projetée en « triplanaire » (pas besoin d'UV, marche aussi sur les instances et les géométries fusionnées) ;
// 2) vrais modèles 3D pour les barrières (glissière en W, séparateurs en béton, piles de pneus) et les rochers ;
// 3) vibreurs en relief sur circuit, bordures de trottoir en ville.
// Modèles : Sketchfab via Objaverse, CC BY 4.0 (voir cars/CREDITS.md). Préparation : patches/decor-meteo/prop.mjs
(function () {
  'use strict';
  const D = window.Decor = {};
  const TXD = window.DECOR_TEX || {};
  const texC = {}, avgC = {};
  D.CREDITS = {
    rail: ['SM Guardrail 01T', 'gansaibow'], jersey: ['Concrete Barrier HQ', 'sabriayes'], rock: ['Rock', 'siesta'], rockred: ['Red Rock Photo-scan Gameready', 'klessgyzen'],
    tex: ['Seamless PBR Texture (Concrete, Ground, Wood, Metal)', 'Arthur.Zim'], tex2: ['Canyonlands Stone, Martian Rock, Gravel, Coarse Dirt', 'chrisg4919'],
    tex3: ['Bark Material 002', 'ZpaintSlash'], tex4: ['PBR Stone Wall Material', 'gallion311'], tex5: ['Sidewalks', 'caboose3d'], tex6: ['Concrete material', 'd08370628']
  };
  D.creditsText = () => 'Décor : ' + Object.values(D.CREDITS).map(c => '« ' + c[0] + ' » par ' + c[1]).join(' · ') + ' — Sketchfab, CC BY 4.0';

  function tex(k) {
    if (texC[k]) return texC[k];
    const e = TXD[k]; if (!e) return null;
    const t = new THREE.TextureLoader().load(e[0]);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.encoding = THREE.LinearEncoding; // décodé à la main dans le shader
    avgC[k] = new THREE.Vector3(e[1][0], e[1][1], e[1][2]);
    return (texC[k] = t);
  }
  D.tex = tex;

  const meas = new WeakMap();
  function measure(t, v) { // moyenne de c² (comme dans le shader) mesurée sur l'image, une fois chargée
    const got = meas.get(t); if (got) { v.copy(got); return; }
    const go = (n) => { const im = t.image; if (!im || !(im.width > 0) || (im.complete === false)) { if (n < 80) setTimeout(() => go(n + 1), 100); return; }
      try { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; let r = 0, gg = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += (d[i] / 255) ** 2; gg += (d[i + 1] / 255) ** 2; b += (d[i + 2] / 255) ** 2; } const N = d.length / 4, m = new THREE.Vector3(r / N, gg / N, b / N); meas.set(t, m); v.copy(m); } catch (e) {} };
    go(0); }
  // ---------- texture triplanaire ----------
  // own = 0 : la texture module la couleur du matériau (grain, relief) ; own = 1 : la couleur vient de la photo (à la luminosité du matériau)
  const VS = `#include <fog_vertex>
  { vec4 tw = vec4(transformed, 1.0); vec3 tn = objectNormal;
  #ifdef USE_INSTANCING
    tw = instanceMatrix * tw; tn = mat3(instanceMatrix) * tn;
  #endif
    vTpW = (modelMatrix * tw).xyz; vTpN = normalize(mat3(modelMatrix) * tn); }`;
  const FS = `#include <map_fragment>
  { vec3 bw = pow(abs(normalize(vTpN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-5); vec3 p = vTpW * tpS;
  #ifdef TPC
    vec2 q = bw.y > max(bw.x, bw.z) ? p.xz : (bw.x > bw.z ? p.zy : p.xy); vec3 c = texture2D(tpMap, q).rgb;
  #else
    vec3 c = texture2D(tpMap, p.zy).rgb * bw.x + texture2D(tpMap, p.xz).rgb * bw.y + texture2D(tpMap, p.xy).rgb * bw.z;
  #endif
    c = c * c;
  #ifdef TP2
    vec3 p2 = vTpW * tpS * 0.173 + 0.37; vec3 c2 = texture2D(tpMap, p2.zy).rgb * bw.x + texture2D(tpMap, p2.xz).rgb * bw.y + texture2D(tpMap, p2.xy).rgb * bw.z; c2 = c2 * c2;
    c *= mix(vec3(1.0), c2 / tpAvg, 0.45);
  #endif
    float la = dot(tpAvg, vec3(0.3333));
    vec3 det = mix(vec3(1.0), c / tpAvg, tpAmt);
    diffuseColor.rgb = mix(diffuseColor.rgb * det, c * (dot(diffuseColor.rgb, vec3(0.3333)) / la), tpOwn); }`;
  function triplanar(mat, k, scale, own, opt) {
    opt = opt || {}; const t = opt.map || tex(k); if (!t || !mat || mat.userData.tp) return mat;
    const avg = opt.avg || avgC[k] || new THREE.Vector3(0.25, 0.25, 0.25);
    // la moyenne stockée est (sRVB)^2.2 ; le shader approxime par c² : on aligne la référence, puis on la mesure sur l'image
    const a2 = new THREE.Vector3(Math.pow(avg.x, 2 / 2.2), Math.pow(avg.y, 2 / 2.2), Math.pow(avg.z, 2 / 2.2)); measure(t, a2);
    mat.userData.tp = k;
    const two = !!opt.two && !D.cheap, cheap = !!D.cheap;
    mat.onBeforeCompile = sh => {
      sh.uniforms.tpMap = { value: t }; sh.uniforms.tpS = { value: scale }; sh.uniforms.tpAvg = { value: a2 }; sh.uniforms.tpOwn = { value: own }; sh.uniforms.tpAmt = { value: opt.amt == null ? 1 : opt.amt };
      sh.vertexShader = 'varying vec3 vTpW; varying vec3 vTpN;\n' + sh.vertexShader.replace('#include <fog_vertex>', VS);
      sh.fragmentShader = (two ? '#define TP2\n' : '') + (cheap ? '#define TPC\n' : '') + 'uniform sampler2D tpMap; uniform float tpS; uniform vec3 tpAvg; uniform float tpOwn; uniform float tpAmt; varying vec3 vTpW; varying vec3 vTpN;\n' + sh.fragmentShader.replace('#include <map_fragment>', FS);
    };
    mat.customProgramCacheKey = () => 'tp' + (two ? 2 : 1) + (cheap ? 'c' : '');
    mat.needsUpdate = true; return mat;
  }
  D.triplanar = triplanar;

  // choix de la texture d'après la couleur du matériau, sa forme et le type de carte
  const BY_COL = {
    '#8c8473': ['stonewall', 0.45, 0.75], '#7d7a72': ['rock', 0.35, 0.8], '#7a776e': ['rock', 0.35, 0.8], '#6d6a62': ['rock', 0.5, 0.8], '#8b877d': ['stonewall', 0.5, 0.6],
    '#a6582f': ['sandstone', 0.3, 0.7], '#b5633a': ['sandstone', 0.04, 0.6], '#6d7f99': ['rock', 0.012, 0.25], '#6c8aa8': ['rock', 0.012, 0.2], '#f4f6fa': ['plaster', 0.05, 0],
    '#6b4a2e': ['bark', 0.6, 0.5], '#7a5a3a': ['wood', 0.7, 0.4], '#5a4330': ['bark', 0.7, 0.4], '#4a3220': ['bark', 0.7, 0.4], '#5a3d25': ['bark', 0.7, 0.4],
    '#d9b75c': ['wood', 0.8, 0], '#d8b45a': ['wood', 0.8, 0], '#8d9198': ['corrugated', 0.12, 0], '#b9b8b2': ['concrete', 0.5, 0], '#a9a8a3': ['concrete', 0.4, 0],
    '#cfd2d8': ['plaster', 0.2, 0], '#8e939b': ['concrete', 0.25, 0], '#2a2d33': ['concrete', 0.3, 0], '#1b1c20': ['galva', 0.5, 0], '#e3a12f': ['galva', 0.25, 0],
    '#d9d9d9': ['plaster', 0.3, 0], '#55585e': ['galva', 0.8, 0], '#6d7177': ['galva', 0.8, 0], '#9aa0a8': ['galva', 0.6, 0], '#b9bec4': ['galva', 0.5, 0], '#666': ['galva', 0.8, 0],
    '#555': ['galva', 0.8, 0], '#444': ['galva', 0.8, 0], '#888': ['galva', 0.8, 0], '#1a1b1e': ['concrete', 1.2, 0], '#111': ['concrete', 1.2, 0]
  };
  const hexOf = c => '#' + c.getHexString();
  function pick(o, m, sc, big) {
    const col = m.color ? hexOf(m.color) : '#ffffff', hsl = m.color ? m.color.getHSL({}) : { h: 0, s: 0, l: 1 };
    const short = col.replace(/^#(.)\1(.)\2(.)\3$/, '#$1$2$3');
    if (BY_COL[col]) return BY_COL[col]; if (BY_COL[short]) return BY_COL[short];
    if (big) { // sol, dégagements, accotements, dalles
      if (sc === 'desert') return ['sand', 0.06, 0, 1];
      if (sc === 'city') return ['sidewalk', 0.3, 0, 1];
      if (sc === 'industrial') return ['concrete', 0.12, 0, 1];
      if (hsl.h > 0.18 && hsl.h < 0.45 && hsl.s > 0.15) return ['grass', 0.16, 0, 1];
      return ['gravel', 0.18, 0.25, 1];
    }
    const geo = o.geometry && o.geometry.type || '';
    if (/Dodecahedron/.test(geo)) return [sc === 'desert' ? 'sandstone' : 'rock', 0.35, 0.8];
    if (m.metalness > 0.35) return ['galva', 0.6, 0];
    if (hsl.h > 0.18 && hsl.h < 0.45 && hsl.s > 0.12) return ['grass', 0.5, 0]; // touffes, buissons de repli
    if (hsl.h < 0.12 && hsl.s > 0.2 && hsl.l < 0.45) return ['wood', 0.6, 0];
    return ['plaster', 0.5, 0];
  }

  let grassT = null;
  function grassTex() { if (grassT) return grassT; if (window.Veg && Veg.groundTex) { grassT = Veg.groundTex(1, 1); } return grassT; }

  D.dress = function (world, map, T, gx) {
    if (!world || !window.THREE) return;
    D.cheap = gx && gx.mat === 0;
    const sc = map.scenery, done = new Set();
    world.updateMatrixWorld(true);
    world.traverse(o => {
      if (!o.isMesh || !o.material || o.userData.dk === 'road') return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      let big = false; if (o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 0; big = r > 150 && !o.isInstancedMesh; }
      for (const m of ms) {
        if (!m || done.has(m) || m.userData.tp) continue; done.add(m);
        if (m.isMeshBasicMaterial || m.isShaderMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.transparent || m.alphaTest > 0) continue;
        if (m.map && o.userData.dk !== 'kerb') continue; // déjà texturé (pubs, panneaux, pneus, modèles 3D…)
        if (m.color && hexOf(m.color) === '#2c3c48') continue; // la mer
        if (o.userData.dk === 'kerb') { triplanar(m, 'concrete', 0.9, 0, { amt: 0.55 }); continue; }
        const p = pick(o, m, sc, big || o.userData.dk === 'ground');
        if (p[0] === 'grass') { const g = grassTex(); if (g) { if (big) m.color.multiplyScalar(0.72); triplanar(m, 'grass', p[1], 0, { map: g, avg: new THREE.Vector3(0.1, 0.1, 0.035), two: p[3], amt: 0.6 }); continue; } p[0] = 'gravel'; }
        triplanar(m, p[0], p[1], p[2], { two: p[3] });
      }
    });
    try { D.borders(world, map, T, gx); } catch (e) { console.warn('bordures', e); }
    try { D.walls(world, map, T, gx); } catch (e) { console.warn('barrières', e); }
    try { D.rocks(world, map); } catch (e) { console.warn('rochers', e); }
  };

  // ---------- modèles 3D ----------
  const MODELS = { g: {}, p: null };
  D.load = function () {
    if (MODELS.p) return MODELS.p;
    const base = window.CAR_GLB_BASE || 'cars/', ext = window.CAR_GLB_EXT || '.glb';
    MODELS.p = Promise.all(['rail', 'jersey', 'rock', 'rockred', 'tyreslo'].map(k => new Promise(ok => {
      if (!THREE.GLTFLoader) return ok();
      new THREE.GLTFLoader().load(base + 'prop_' + k + ext, g => {
        const parts = []; g.scene.updateMatrixWorld(true);
        g.scene.traverse(o => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const m = o.material; if (m.map) m.map.anisotropy = 8; parts.push([geo, m]); } });
        // longueur rangée le long de Z
        const bb = new THREE.Box3(); for (const [geo] of parts) { geo.computeBoundingBox(); bb.union(geo.boundingBox); }
        if (bb.max.x - bb.min.x > bb.max.z - bb.min.z) for (const [geo] of parts) geo.rotateY(Math.PI / 2);
        const b2 = new THREE.Box3(); for (const [geo] of parts) { geo.computeBoundingBox(); b2.union(geo.boundingBox); }
        MODELS.g[k] = { parts, len: b2.max.z - b2.min.z, h: b2.max.y - b2.min.y, w: b2.max.x - b2.min.x };
        ok();
      }, undefined, () => ok());
    })));
    return MODELS.p;
  };
  try { D.load(); } catch (e) {}

  function simp(m) { const fn = window.__simplifyMat; return fn ? fn(m) : m; }
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  function instParts(grp, mdl, items, shadow, matFix) { // items : [x, y, z, yaw, pitch, sx, sy, sz]
    if (!mdl || !items.length) return [];
    const out = [];
    for (const [geo, mat0] of mdl.parts) {
      const mat = simp(mat0.clone()); if (matFix) matFix(mat);
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((t, n) => { _e.set(t[4] || 0, t[3], 0); _q.setFromEuler(_e); _m4.compose(_v.set(t[0], t[1], t[2]), _q, _s.set(t[5], t[6], t[7])); im.setMatrixAt(n, _m4); });
      im.castShadow = !!shadow; im.receiveShadow = !!shadow;
      im.frustumCulled = false; // r128 : sphère de l'objet à l'origine (voir cartes-vegetation) → pas de tri
      grp.add(im); out.push(im);
    }
    return out;
  }

  // segments le long d'un côté de la piste, tous les ~segLen mètres
  function sideSegs(T, l, segLen, zone) {
    const n = T.n, segs = T.closed ? n : n - 1, out = []; let i = 0;
    while (i < segs) {
      let j = i, d = 0; const ax = T.X[T.idx(i)] - T.TZ[T.idx(i)] * l, az = T.Z[T.idx(i)] + T.TX[T.idx(i)] * l;
      let bx = ax, bz = az;
      while (d < segLen && j < segs) { j++; const k = T.idx(j); bx = T.X[k] - T.TZ[k] * l; bz = T.Z[k] + T.TX[k] * l; d = Math.hypot(bx - ax, bz - az); }
      if (d < 0.3) break;
      const ka = T.idx(i), kb = T.idx(j), ya = T.Y[ka], yb = T.Y[kb];
      if (!zone || zone(i, j)) out.push({ x: (ax + bx) / 2, z: (az + bz) / 2, y: (ya + yb) / 2, yaw: Math.atan2(bx - ax, bz - az), pitch: -Math.atan2(yb - ya, d), len: d, i, j });
      i = j;
    }
    return out;
  }

  // points espacés de « step » mètres le long d'un côté (interpolés entre les points de la piste)
  function sideWalk(T, l, step, zone) {
    const n = T.n, segs = T.closed ? n : n - 1, out = []; let carry = 0;
    for (let i = 0; i < segs; i++) {
      const a = T.idx(i), b = T.idx(i + 1), ax = T.X[a] - T.TZ[a] * l, az = T.Z[a] + T.TX[a] * l, bx = T.X[b] - T.TZ[b] * l, bz = T.Z[b] + T.TX[b] * l, d = Math.hypot(bx - ax, bz - az);
      if (zone && !zone(i)) { carry = 0; continue; }
      for (let s = carry; s < d; s += step) { const t = s / d; out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, y: T.Y[a] + (T.Y[b] - T.Y[a]) * t, yaw: Math.atan2(bx - ax, bz - az) }); carry = s + step - d; }
    }
    return out;
  }
  D.walls = function (grp, map, T, gx) {
    const ribs = [], posts = []; grp.traverse(o => { if (o.userData.dk === 'wall') ribs.push(o); else if (o.userData.dk === 'wallpost') posts.push(o); });
    if (!ribs.length || map.wall === 'none') return;
    const q = gx ? [0, 1, 1, 2, 2][gx.shadow] : 1, WD = T.wallD;
    const build = () => {
      if (!grp.parent) return;
      const G = MODELS.g, out = [];
      const sharpZ = new Uint8Array(T.n); // extérieur des virages serrés : piles de pneus devant la glissière
      if (map.wall === 'tires') for (let i = 0; i < T.n; i++) if (Math.abs(T.K[i]) > 1 / 70) for (let k = -14; k <= 14; k++) { const j = T.idx(i + k); const so = T.K[i] > 0 ? 1 : 2; sharpZ[j] |= so; }
      const outer = (sd, i) => { const z = sharpZ[T.idx(i)]; return z && ((sd < 0 && (z & 1)) || (sd > 0 && (z & 2))); };
      if (map.wall === 'rail' || map.wall === 'tires') {
        const R = G.rail; if (!R) return;
        const items = [];
        for (const sd of [-1, 1]) {
          for (const s of sideSegs(T, sd * WD, 4)) { const tz = map.wall === 'tires' && outer(sd, s.i); const off = sd * (tz ? 1.25 : 0.12); // décalage vers l'extérieur
            const ox = (-T.TZ[T.idx(s.i)]) * off, oz = T.TX[T.idx(s.i)] * off;
            items.push([s.x + ox, s.y - (R.h - 0.82), s.z + oz, s.yaw + (sd > 0 ? Math.PI : 0), sd > 0 ? -s.pitch : s.pitch, 1, 1, (s.len + 0.06) / R.len]); }
        }
        out.push(...instParts(grp, R, items, q > 1, m => { m.color.set('#ffffff'); m.metalness = 0.65; m.roughness = 0.42; m.envMapIntensity = 0.7; triplanar(m, 'galva', 0.9, 0.85); }));
        if (map.wall === 'tires' && G.tyreslo) { const ty = [];
          for (const sd of [-1, 1]) for (const row of [0.31, 0.9]) for (const s of sideWalk(T, sd * (WD + row), 0.6, (i) => outer(sd, i))) ty.push([s.x, s.y - 0.02, s.z, s.yaw + Math.random() * 6, 0, 1, 1, 1]);
          out.push(...instParts(grp, G.tyreslo, ty, q > 1)); }
      } else if (map.wall === 'concrete') {
        const J = G.jersey; if (!J) return; const items = [];
        for (const sd of [-1, 1]) for (const s of sideSegs(T, sd * (WD + J.w / 2), 3.9)) items.push([s.x, s.y - 0.25, s.z, s.yaw, s.pitch, 1, 1.4, (s.len + 0.02) / J.len]);
        out.push(...instParts(grp, J, items, q > 1));
      }
      if (out.length) { for (const r of ribs) r.visible = false; for (const p of posts) p.visible = false; }
    };
    D.load().then(build);
  };

  D.rocks = function (grp, map) {
    const ims = []; grp.traverse(o => { if (o.isInstancedMesh && o.geometry && o.geometry.userData && o.geometry.userData.dk === 'rock') ims.push(o); });
    if (!ims.length) return;
    D.load().then(() => {
      if (!grp.parent) return; const M = MODELS.g[map.scenery === 'desert' ? 'rockred' : 'rock']; if (!M) return;
      const adj = new THREE.Matrix4().compose(new THREE.Vector3(0, -0.85, 0), new THREE.Quaternion(), new THREE.Vector3(0.95, 1.15 / M.h * 1.6, 0.95)), mm = new THREE.Matrix4();
      for (const im of ims) {
        for (const [geo, mat0] of M.parts) {
          const mat = simp(mat0.clone()); const ni = new THREE.InstancedMesh(geo, mat, im.count);
          for (let k = 0; k < im.count; k++) { im.getMatrixAt(k, mm); mm.multiply(adj); ni.setMatrixAt(k, mm); }
          ni.castShadow = im.castShadow; ni.receiveShadow = im.castShadow; ni.frustumCulled = false; grp.add(ni);
        }
        im.visible = false;
      }
    });
  };

  // ---------- vibreurs en relief (circuit) et bordures de trottoir (ville) ----------
  function profileRibbon(T, prof, mat, filter, vLen) { // prof : [[lat, h, u], ...]
    const n = T.n, segs = T.closed ? n : n - 1, P = prof.length, pos = [], uv = [], ind = [];
    for (let i = 0; i <= segs; i++) { const k = T.idx(i), rx = -T.TZ[k], rz = T.TX[k], s = i === n ? T.len : T.S[k];
      for (const [l, h, u] of prof) { pos.push(T.X[k] + rx * l, T.Y[k] + h, T.Z[k] + rz * l); uv.push(u, s / vLen); } }
    for (let i = 0; i < segs; i++) { if (filter && !filter(i)) continue; for (let c = 0; c < P - 1; c++) { const a = i * P + c, b = a + P; ind.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
  let kerbT = null;
  function kerbTex() {
    if (kerbT) return kerbT;
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    for (let b = 0; b < 2; b++) { g.fillStyle = b ? '#f1f1ee' : '#c8201a'; g.fillRect(0, b * 128, 64, 128); }
    for (let i = 0; i < 2600; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? 'rgba(0,0,0,' + (Math.random() * 0.18) + ')' : 'rgba(255,255,255,' + (Math.random() * 0.12) + ')'; g.fillRect(Math.random() * 64, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    g.fillStyle = 'rgba(30,30,30,.25)'; for (let y = 0; y < 256; y += 16) g.fillRect(0, y, 64, 2); // rainures
    kerbT = new THREE.CanvasTexture(c); kerbT.wrapS = kerbT.wrapT = THREE.RepeatWrapping; kerbT.anisotropy = 8; kerbT.encoding = THREE.sRGBEncoding; return kerbT;
  }
  D.borders = function (grp, map, T, gx) {
    const sc = map.scenery, w2 = T.w / 2;
    if (sc === 'circuit') {
      const ribs = []; grp.traverse(o => { if (o.userData.dk === 'kerb') ribs.push(o); });
      const f = i => Math.abs(T.K[T.idx(i)]) > 1 / 260;
      const mat = simp(new THREE.MeshStandardMaterial({ map: kerbTex(), roughness: 0.75, metalness: 0, envMapIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -5 }));
      triplanar(mat, 'concrete', 0.9, 0, { amt: 0.5 });
      for (const sd of [-1, 1]) { // profil : bord de piste au ras, bosse de 6 cm, retombée côté herbe
        const L = l => sd * l, prof = [[L(w2 - 0.12), 0.0, 0], [L(w2 + 0.05), 0.045, 0.15], [L(w2 + 0.7), 0.065, 0.6], [L(w2 + 1.18), 0.05, 0.95], [L(w2 + 1.32), 0.0, 1]];
        if (sd > 0) prof.reverse(); // sommets de droite à gauche (face vers le haut)
        grp.add(profileRibbon(T, prof, mat, f, 4)); }
      for (const r of ribs) r.visible = false;
    } else if (sc === 'city' || sc === 'industrial') { // bordure de trottoir en béton le long de la chaussée
      const mat = simp(new THREE.MeshStandardMaterial({ color: '#b8b6b0', roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }));
      triplanar(mat, 'sidewalk', 1.3, 0.6);
      const room = T.edge - w2; if (room < 0.4) return;
      for (const sd of [-1, 1]) { const L = l => sd * l, prof = [[L(w2 + 0.02), -0.02, 0], [L(w2 + 0.04), 0.1, 0.2], [L(w2 + 0.08), 0.12, 0.3], [L(w2 + 0.26), 0.12, 0.7], [L(T.edge), 0.1, 1]];
        if (sd > 0) prof.reverse(); grp.add(profileRibbon(T, prof, mat, null, 1)); }
    }
  };
})();
