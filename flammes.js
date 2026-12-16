// Asphalte & Poussière : flammes d'échappement (retours de flamme), seulement sur certaines voitures.
// - Voitures d'origine : rallye turbo (anti-lag), drift, GT et supercars, rotatifs (liste FL).
// - Voitures de touge préparées : flammes dès qu'une ligne d'échappement est montée avec un calculateur, un turbo ou un swap.
// - Position, diamètre et orientation de chaque sortie relevés sur le vrai modèle 3D (EXH, unités du .glb : Z = avant, X > 0 = gauche).
//   Taille de la flamme = diamètre du pot × force de la détonation × préparation.
// - Les détonations viennent de EngineSound.Backfire : pour le joueur, ce sont exactement celles qu'on entend (file popQ de sound.js).
// Chargé après game.js et sound.js ; aucune dépendance dans game.js (lecture de window.__game).
(function () {
'use strict';
if (!window.THREE) return;
const T = THREE, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// [x, y, z, rayon, dx | 'S' (sortie latérale)]
const EXH = {
  granit: [[0.07,0.34,-2.1,0.04],[-0.06,0.34,-2.1,0.04]],
  boreal: [[-0.46,0.29,-2.08,0.048]],
  sable: [[0.37,0.36,-2.1,0.036],[-0.35,0.36,-2.1,0.036]],
  taiga: [[0.58,0.34,-2.03,0.037]],
  celica: [[-0.51,0.22,-2.06,0.04]],
  impreza: [[0.45,0.37,-2.09,0.052]],
  stratos: [[0.08,0.3,-1.6,0.05]],
  kaze: [[0.36,0.21,-1.97,0.05]],
  hayate: [[0.52,0.28,-2.05,0.042]],
  s14: [[0.39,0.32,-2.08,0.041]],
  rx8: [[0.6,0.36,-1.91,0.029,0.3],[-0.58,0.36,-1.91,0.029,-0.3]],
  onesixty: [[0.39,0.2,-2.08,0.036]],
  chaser: [[-0.47,0.33,-2.04,0.057]],
  s15: [[0,0.19,-1.95,0.051]],
  vortex: [[0.48,0.34,-2.04,0.049],[-0.45,0.34,-2.04,0.049]],
  strada: [[0.22,0.48,-2.08,0.039],[-0.21,0.48,-2.08,0.039]],
  lynx: [[0.32,0.19,-2.11,0.035]],
  furia: [[0.53,0.28,-2.03,0.035],[0.44,0.28,-2.06,0.035],[-0.44,0.28,-2.06,0.035],[-0.53,0.28,-2.03,0.035]],
  hgt3: [[0.23,0.51,-1.93,0.057],[-0.29,0.51,-1.92,0.057]],
  r8lms: [[0.27,0.44,-1.97,0.037],[-0.26,0.44,-1.97,0.037]],
  corvette: [[0.16,0.3,-2.0,0.031],[0.05,0.3,-2.0,0.031],[-0.05,0.3,-2.0,0.031],[-0.16,0.3,-2.0,0.031]],
  kitsune: [[0.4,0.25,-2.04,0.04],[0.3,0.25,-2.04,0.04]],
  tengu: [[-0.45,0.21,-2.07,0.04]],
  akuma: [[0.5,0.28,-1.95,0.039],[-0.48,0.28,-1.95,0.039]],
  sora: [[-0.43,0.19,-2.04,0.036]],
  hachi: [[0.45,0.24,-2.08,0.037]],
  eg6: [[-0.46,0.22,-2.1,0.044]],
  db8: [[-0.4,0.19,-1.89,0.035]],
  s2000: [[0.43,0.25,-2.06,0.044],[-0.45,0.25,-2.04,0.044]],
  fc: [[0.57,0.21,-1.86,0.038],[-0.57,0.21,-1.86,0.038]],
  r32: [[0.47,0.28,-2.05,0.041]],
  e36: [[-0.44,0.2,-2.06,0.035]],
  cayman: [[0,0.25,-2.06,0.043]],
  nsx: [[0.34,0.24,-2.04,0.038],[-0.34,0.24,-2.04,0.038]],
  mirage: [[0.31,0.19,-2.1,0.031]],
  brisa: [[0.21,0.23,-1.97,0.032]],
  lionne: [[-0.48,0.23,-1.87,0.04]],
  r106: [[-0.51,0.24,-2.07,0.039]],
  quattro: [[-0.8,0.2,-0.66,0.045,"S"]]
};
// voitures qui crachent des flammes d'origine (valeur = taille relative) ; teinte : r = rotatif (cœur bleu), v = V10/V8 atmo (plus jaune)
const FL = { boreal: 1.1, granit: 1, sable: 1.25, taiga: 1.05, celica: 1, impreza: 1.05, quattro: 1.3, stratos: 0.8,
  kaze: 0.9, hayate: 1, s14: 0.9, rx8: 0.85, onesixty: 1, chaser: 1, s15: 1.15, vortex: 0.8,
  strada: 1, lynx: 0.9, furia: 0.85, hgt3: 0.9, r8lms: 0.9, corvette: 0.75, kitsune: 1.1, fc: 1, r32: 1 };
const ES = () => window.EngineSound;
function flameCfg(spec, remote) {
  if (!spec || spec.rocket) return null;
  const base = FL[spec.id], tn = !remote && ES() ? ES().tuneProfile(spec) : null;
  let k = base || 0;
  if (tn && tn.any) {
    const tunedOn = tn.exh >= 1 && (tn.ecu >= 1 || tn.turbo >= 1 || tn.swap >= 1);
    if (!k && tunedOn) k = 0.7;
    if (k) k *= 1 + 0.2 * tn.exh + 0.15 * tn.ecu + 0.15 * tn.turbo;
  }
  if (!k) return null;
  const et = spec.engineType;
  return { k, tint: et === 'rotary' ? 1 : (et === 'v10' || et === 'v8') && !spec.turbo ? 2 : 0, tn: tn || (ES() ? ES().tuneProfile(Object.assign({}, spec, { tuned: false })) : { pops: 1, al: 0 }) };
}

// ---------------- Rendu ----------------
let geo = null, glowTex = null;
function lathe() { // bulle de flamme : sort du pot, gonfle puis s'effile ; pointe vers -Z, v = 0 au pot → 1 au bout
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new T.Vector2(Math.max(0.0001, (1 + 2.4 * t) * Math.pow(1 - t, 0.75)), t)); }
  const g = new T.LatheGeometry(pts, 14); g.rotateX(-Math.PI / 2); return g;
}
function glow() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.25, 'rgba(255,170,60,0.75)'); gr.addColorStop(0.6, 'rgba(255,80,10,0.22)'); gr.addColorStop(1, 'rgba(255,40,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); return t;
}
const VS = 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }';
const FS = `uniform float uI; uniform float uT; uniform float uS; uniform float uCore; uniform float uTint; varying vec2 vUv; varying float vF;
void main(){ float t = vUv.y; float a = vUv.x * 6.2832;
  float n = 0.5 + 0.5 * sin(a * 3.0 + uT * 47.0 + uS) * sin(t * 9.0 - uT * 61.0 + uS * 2.0);
  vec3 hot = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.95, 0.8), uCore);
  vec3 c = mix(hot, vec3(1.0, 0.62, 0.16), smoothstep(0.0, 0.25 + 0.2 * uCore, t));
  c = mix(c, vec3(0.95, 0.22, 0.03), smoothstep(0.3, 0.8, t));
  if (uTint > 0.5 && uTint < 1.5) c = mix(c, vec3(0.45, 0.6, 1.0), (1.0 - smoothstep(0.0, 0.45, t)) * 0.8);
  if (uTint > 1.5) c = mix(c, vec3(1.0, 0.85, 0.35), 0.35);
  float alpha = uI * pow(vF, 0.9) * (1.0 - smoothstep(0.55, 1.0, t + n * 0.25)) * (0.65 + 0.35 * n);
  gl_FragColor = vec4(c * alpha * (0.95 - uCore * 0.15), alpha); }`;
function mat(core, tint) {
  return new T.ShaderMaterial({ uniforms: { uI: { value: 0 }, uT: { value: 0 }, uS: { value: Math.random() * 10 }, uCore: { value: core }, uTint: { value: tint } }, vertexShader: VS, fragmentShader: FS,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
}
const Z = new T.Vector3(0, 0, -1);
function build(c, cfg) {
  const m = c.mesh, ud = m && m.userData; if (!ud) return null;
  if (!geo) { geo = lathe(); glowTex = glow(); }
  const tips = EXH[c.spec.id] || [[0.35, 0.25, -2.08, 0.04]];
  const holder = ud.glb && ud.glb.children[0];
  const P = c.P || {}, g = new T.Group(); g.name = 'flammes';
  let s = 1, ox = 0, oy = 0, oz = 0;
  if (holder) { s = holder.scale.x; ox = holder.position.x; oy = holder.position.y; oz = holder.position.z; }
  else { const L = P.L || 4.2; s = L / 4.2; oy = 0; oz = -((c.b || 1.3) + Math.max(0.75, (L - (P.wb || 2.5)) / 2) - 0.05) + 2.08 * s; } // modèle procédural : arrière estimé
  const out = [];
  for (const q of tips) {
    const side = q[4] === 'S', dir = side ? new T.Vector3(-1, -0.12, -0.35) : new T.Vector3(q[4] || 0, -0.07, -1); dir.normalize();
    if (side && q[0] > 0) dir.x = -dir.x;
    const r = q[3] * s, o = new T.Group(); o.position.set(ox + q[0] * s, oy + q[1] * s, oz + q[2] * s); o.quaternion.setFromUnitVectors(Z, dir);
    const mo = mat(0, cfg.tint), mi = mat(1, cfg.tint), outer = new T.Mesh(geo, mo), inner = new T.Mesh(geo, mi);
    inner.scale.set(0.55, 0.55, 0.6); outer.add(inner); outer.renderOrder = 4; inner.renderOrder = 5; outer.frustumCulled = inner.frustumCulled = false;
    const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff9a50, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0, fog: false }));
    sp.renderOrder = 6; sp.position.z = -r * 2.5;
    o.add(outer); o.add(sp); o.visible = false; g.add(o);
    out.push({ o, outer, mo, mi, sp, r, life: 0, dur: 1, len: 1 });
  }
  m.add(g);
  return { g, tips: out, holder, glbRef: ud.glb || null };
}

// ---------------- Boucle ----------------
const ST = new Map(); let lastRace = -1, tPrev = performance.now();
function stateOf(c) {
  let S = ST.get(c);
  const ud = c.mesh && c.mesh.userData;
  if (S && S.fx && ud && ud.glb && S.fx.glbRef !== ud.glb) { S.fx.g.parent && S.fx.g.parent.remove(S.fx.g); S.fx = null; } // le vrai modèle vient d'arriver : on repositionne
  if (!S) { const cfg = flameCfg(c.spec, !!c.remote); S = { cfg, bf: cfg && ES() ? new (ES().Backfire)(cfg.tn) : null, fx: null, t0: performance.now(), pThr: 0, pRpm: 0 }; ST.set(c, S); }
  if (S.cfg && !S.fx && c.mesh && (ud && ud.glb || performance.now() - S.t0 > 4000)) S.fx = build(c, S.cfg);
  return S;
}
const stats = { n: 0 };
function fire(S, k) {
  stats.n++; if (!S.fx) return;
  const n = S.fx.tips.length;
  for (let i = 0; i < n; i++) { const f = S.fx.tips[i]; if (n > 2 && Math.random() < 0.25) continue; // sorties multiples : pas toutes à chaque fois
    const kk = k * (0.8 + Math.random() * 0.4);
    f.dur = 0.05 + 0.09 * kk + Math.random() * 0.04; f.life = f.dur; f.len = (0.25 + 0.55 * kk) * S.cfg.k; f.o.visible = true; }
}
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000); tPrev = now;
  const G = window.__game; if (!G) return;
  const st = G.state, racing = st === 'race' || st === 'done', list = G.cars;
  if (G.raceId !== lastRace) { lastRace = G.raceId; for (const S of ST.values()) if (S.fx && S.fx.g.parent) S.fx.g.parent.remove(S.fx.g); ST.clear(); }
  if (!racing || !list || G.paused) return;
  const pl = G.player, AU = G.au, eng = AU && AU.engSnd, cam = G.camera;
  for (const c of list) {
    if (!c || !c.spec || c.spec.rocket) continue;
    const S = stateOf(c); if (!S.cfg) continue;
    const red = c.red || c.spec.redline || 7000;
    let evs = [];
    if (c === pl && eng && eng.spec === c.spec && eng.popQ) { evs = eng.popQ.splice(0); }
    else if (S.bf) {
      let thr;
      if (c.remote) { const d = ((c.rpm || 0) - S.pRpm) / Math.max(dt, 1e-3); thr = d > 300 ? 1 : d < -700 ? 0 : S.pThr; } // en ligne : charge déduite du régime
      else thr = c.inp ? (c.gear === -1 ? c.inp.brk : c.inp.thr) : 0;
      if (c.finished || c.done) thr = Math.min(thr, 0.05);
      S.pThr = thr; S.pRpm = c.rpm || 0;
      evs = S.bf.update(c.rpm || 0, red, thr, c.gear | 0, dt);
      if (evs.length && AU && AU.ctx && AU.master && cam && ES()) { let dist = 999; try { dist = cam.position.distanceTo(c.mesh.position); } catch (e) {}
        const snd = (function () { try { return JSON.parse(localStorage.getItem('ap_opts') || '{}').sound; } catch (e) { return 1; } })();
        if (snd !== 0) for (const e of evs) ES().popAt(AU.ctx, AU.master, AU.noise, e.k * 0.8, dist); }
    }
    // flammes rares : seulement sur les grosses détonations, avec un temps de repos entre deux (Lucas : « elles doivent être plus rares »)
    S.cd = (S.cd || 0) - dt;
    for (const e of evs) { if (S.cd > 0 || e.kind === 'crackle' || e.kind === 'limiter' || e.k < 0.7) continue;
      if (Math.random() < (e.kind === 'al' ? 0.18 : e.kind === 'shift' ? 0.3 : 0.4)) { fire(S, e.k); S.cd = 1.6 + Math.random() * 2.5; } }
    if (!S.fx) continue;
    for (const f of S.fx.tips) {
      if (f.life <= 0) { if (f.o.visible) f.o.visible = false; continue; }
      f.life -= dt; const a = clamp(f.life / f.dur, 0, 1), I = Math.pow(a, 0.6);
      const sp = Math.min(1, (c.speed || 0) / 50), grow = 1 + (1 - a) * 0.6; // à grande vitesse la flamme est soufflée vers l'arrière
      const L = (0.12 + f.r * 13) * f.len * grow * (1 + 0.35 * sp), W = f.r * (1.0 + 0.6 * f.len) * (1 - 0.2 * sp);
      f.outer.scale.set(W, W, L); f.mo.uniforms.uI.value = I; f.mi.uniforms.uI.value = I * 1.1; f.mo.uniforms.uT.value = f.mi.uniforms.uT.value = now / 1000;
      f.sp.material.opacity = I * 0.5; const gs = f.r * 11 * (0.5 + f.len); f.sp.scale.set(gs, gs, 1); f.sp.position.z = -L * 0.3;
    }
  }
}
requestAnimationFrame(loop);
window.Flammes = { EXH, FL, stats, cfg: flameCfg, fireCar(c, k) { const S = stateOf(c); if (S && S.cfg) fire(S, k == null ? 1 : k); } };
})();
