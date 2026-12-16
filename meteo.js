// meteo.js : ciel réaliste (dégradé atmosphérique, soleil, nuages animés, étoiles, lune), heure de la course et météo
// (dégagé, nuageux, couvert, pluie, orage, brouillard). La pluie mouille la route : moins d'adhérence (window.__wetMu, lu par physics.js).
// En multijoueur, l'hôte choisit et le choix part avec le départ (net.js : g.wx).
(function () {
  'use strict';
  const M = window.Meteo = {};
  const HOURS = [['auto', 'Selon la carte'], ['7.1', 'Aube (7 h)'], ['9.5', 'Matin (9 h 30)'], ['13', 'Midi (13 h)'], ['16.5', 'Après-midi (16 h 30)'], ['19.2', 'Coucher du soleil (19 h 15)'], ['23', 'Nuit (23 h)'], ['rand', 'Aléatoire']];
  const WX = { clair: 'Dégagé', nuageux: 'Nuageux', couvert: 'Couvert', pluie: 'Pluie', orage: 'Orage', brouillard: 'Brouillard' };
  const WEATHERS = [['auto', 'Selon la carte']].concat(Object.entries(WX)).concat([['rand', 'Aléatoire']]);
  const AUTO = { day: [13.5, 'nuageux'], night: [23, 'clair'], overcast: [13, 'couvert'], dusk: [19.2, 'clair'], forest: [11, 'nuageux'], desert: [14, 'clair'], coast: [15.5, 'clair'], nordic: [12, 'nuageux'], alpine: [12, 'clair'] };
  const MAXEL = { nordic: 38, alpine: 55, desert: 66, coast: 60 };
  let pref = { h: 'auto', w: 'auto' }; try { pref = Object.assign(pref, JSON.parse(localStorage.getItem('ap_meteo') || '{}')); } catch (e) {}
  let override = null;
  const save = () => { try { localStorage.setItem('ap_meteo', JSON.stringify(pref)); } catch (e) {} };
  M.pref = () => Object.assign({}, pref);
  M.set = (h, w) => { if (h) pref.h = h; if (w) pref.w = w; save(); syncUI(); };
  // valeurs tirées pour la prochaine course (multijoueur : l'hôte les envoie, tout le monde les applique)
  function resolve(o) {
    let h = o.h, w = o.w;
    if (h === 'rand') h = HOURS[1 + Math.floor(Math.random() * 6)][0];
    if (w === 'rand') { const r = Math.random(); w = r < 0.32 ? 'clair' : r < 0.55 ? 'nuageux' : r < 0.7 ? 'couvert' : r < 0.85 ? 'pluie' : r < 0.93 ? 'orage' : 'brouillard'; }
    return { h, w };
  }
  M.pick = () => { override = resolve(pref); return Object.assign({}, override); };
  M.setNet = o => { if (o && typeof o === 'object' && typeof o.h === 'string' && typeof o.w === 'string' && (o.h === 'auto' || isFinite(+o.h)) && (o.w === 'auto' || WX[o.w])) override = { h: o.h, w: o.w }; };

  // ---------- couleurs ----------
  const lin = h => new THREE.Color(h); // même convention que le reste du jeu (brouillard, lumières) : valeurs hex brutes
  const KEYS = [ // élévation du soleil (°) : zénith, horizon, soleil, intensité, ambiance
    [-12, '#04060d', '#1a1f3a', '#8fa2ff', 0.18, 0.42],
    [-3, '#1a1f45', '#4a3d5c', '#ff7a50', 0.3, 0.42],
    [2, '#2b3370', '#f39a5b', '#ff9a5a', 0.8, 0.45],
    [8, '#4a72b8', '#f2c79a', '#ffc27c', 0.98, 0.5],
    [20, '#5596dc', '#d3e4f0', '#fff2dc', 1.12, 0.55],
    [60, '#4a8fdc', '#cfe3f2', '#fff8ec', 1.18, 0.56]];
  function atEl(el) {
    let a = KEYS[0], b = KEYS[KEYS.length - 1];
    if (el <= a[0]) b = a; else if (el >= b[0]) a = b; else for (let i = 0; i < KEYS.length - 1; i++) if (el >= KEYS[i][0] && el <= KEYS[i + 1][0]) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    const t = a === b ? 0 : (el - a[0]) / (b[0] - a[0]);
    return { Z: lin(a[1]).lerp(lin(b[1]), t), H: lin(a[2]).lerp(lin(b[2]), t), S: lin(a[3]).lerp(lin(b[3]), t), sun: a[4] + (b[4] - a[4]) * t, hemi: a[5] + (b[5] - a[5]) * t };
  }
  const W = {
    clair: { cov: 0.14, sunK: 1, hemiK: 1, desat: 0, dark: 1, fogK: 1, rain: 0, dT: 2 },
    nuageux: { cov: 0.45, sunK: 0.9, hemiK: 1.05, desat: 0.12, dark: 0.97, fogK: 0.95, rain: 0, dT: 0 },
    couvert: { cov: 0.9, sunK: 0.38, hemiK: 1.35, desat: 0.72, dark: 0.8, fogK: 0.75, rain: 0, dT: -3 },
    pluie: { cov: 1, sunK: 0.25, hemiK: 1.3, desat: 0.85, dark: 0.58, fogK: 0.5, rain: 1, dT: -6 },
    orage: { cov: 1, sunK: 0.18, hemiK: 1.2, desat: 0.85, dark: 0.42, fogK: 0.42, rain: 1.7, storm: 1, dT: -7 },
    brouillard: { cov: 0.65, sunK: 0.45, hemiK: 1.4, desat: 0.8, dark: 0.92, fogK: 0.2, rain: 0, fog: 1, dT: -4 }
  };
  const grey = c => { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; return new THREE.Color(l, l, l); };
  const hex = c => '#' + c.getHexString();

  M.cur = null;
  M.theme = function (map, base) {
    const o = override || resolve(pref); override = null;
    const au = AUTO[map.theme] || AUTO.day;
    const h = o.h === 'auto' ? au[0] : +o.h, wk = o.w === 'auto' ? au[1] : o.w, w = W[wk] || W.clair;
    const day = h >= 6.5 && h <= 19.5, azp = (h - 6.5) / 13 * Math.PI, maxEl = MAXEL[map.theme] || 58;
    const el = day ? maxEl * Math.sin(azp) : -12;
    const er = el * Math.PI / 180, ce = Math.cos(er);
    let dir = day ? new THREE.Vector3(Math.cos(azp) * ce, Math.sin(er), 0.55 * ce).normalize() : new THREE.Vector3(-0.5, 0.62, 0.45).normalize(); // la nuit : la lune éclaire
    const k = atEl(el);
    // météo : désaturation et assombrissement du ciel
    const Z = k.Z.clone().lerp(grey(k.Z).multiplyScalar(day ? 1.6 : 1), w.desat).multiplyScalar(w.dark), H = k.H.clone().lerp(grey(k.H), w.desat).multiplyScalar(w.dark);
    const away = el < 12 && day ? H.clone().lerp(Z, 0.45).lerp(grey(H), 0.25) : H.clone(); // horizon dos au soleil (plus froid au coucher)
    let fogC = away.clone(); if (w.fog) fogC.lerp(new THREE.Color(0.55, 0.57, 0.6).multiplyScalar(day ? 1 : 0.08), 0.7);
    const S = k.S.clone(), sunI = k.sun * w.sunK, hemiI = k.hemi * w.hemiK * (day ? 1 : 1);
    const cloudLit = new THREE.Color(1, 1, 1).lerp(S, el < 12 ? 0.55 : 0.2).multiplyScalar(Math.max(0.05, Math.min(1, k.sun / 1.05)) * (day ? 0.95 : 0.18) * (0.6 + 0.4 * w.dark));
    const cloudSh = grey(H).lerp(Z, 0.3).multiplyScalar(day ? 0.62 : 0.5).multiplyScalar(w.dark * (w.rain ? 0.7 : 1));
    const cur = M.cur = { h, wk, w, day, el, dir, Z, H, away, fogC, S, sunI, cloudLit, cloudSh, stars: day ? 0 : 1 - w.cov * 0.9, label: (day ? '' : 'Nuit · ') + WX[wk] };
    const th = Object.assign({}, base);
    th.sky = [hex(Z), hex(H)]; th.fog = hex(fogC); th.fogFar = Math.round(base.fogFar * w.fogK * (day ? 1 : 0.85) * (base.night && day ? 1.5 : 1));
    th.sun = sunI; th.hemi = hemiI; th.sunColor = hex(S); th.lowSun = el < 15 ? 1 : 0; th.night = day ? 0 : 1; th.sunOff = [dir.x * 170, Math.max(dir.y * 170, 18), dir.z * 170];
    th.dT = w.dT + (day ? (h < 8 ? -5 : h > 18.5 ? -3 : 1) : -7);
    th.meteo = wk;
    return th;
  };

  // ---------- ciel ----------
  const SKY_VS = `varying vec3 vD; void main(){ vD = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }`;
  const SKY_FS = `uniform vec3 sunDir, uZ, uH, uAway, uFog, uS, cLit, cSh; uniform float cov, t, stars, flash, fogAmt, sunVis, day;
  varying vec3 vD;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; mat2 r = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < OCT; i++) { s += a * vn(p); p = r * p; a *= 0.5; } return s; }
  void main(){
    vec3 d = normalize(vD); float y = d.y, mu = dot(d, sunDir);
    vec2 hz = normalize(d.xz + 1e-5), hs = normalize(sunDir.xz + 1e-5); float toSun = max(dot(hz, hs), 0.0);
    vec3 hor = mix(uAway, uH, toSun * toSun);
    vec3 col = mix(hor, uZ, pow(clamp(y, 0.0, 1.0), 0.5));
    // halo du soleil (diffusion de Mie) et disque
    float m = max(mu, 0.0);
    col += uS * (pow(m, 6.0) * 0.18 + pow(m, 48.0) * 0.45 + pow(m, 600.0) * 1.2) * sunVis * day;
    col += uS * smoothstep(0.99955, 0.9998, mu) * 14.0 * sunVis;
    // étoiles et lune
    if (stars > 0.0 && y > 0.0) { vec3 q = floor(d * 380.0); float h = hash3(q); float st = step(0.9982, h) * (0.5 + 0.5 * sin(t * 2.0 + h * 600.0)); col += vec3(0.9, 0.92, 1.0) * st * stars * smoothstep(0.0, 0.25, y) * 1.4;
      col += vec3(0.75, 0.78, 0.85) * smoothstep(0.9993, 0.9996, mu) * (1.0 - day) * 2.5 + vec3(0.12, 0.14, 0.2) * pow(m, 90.0) * (1.0 - day); }
    // nuages : couche à plafond fixe, projetée sur la direction de vue
    if (y > -0.02) {
      vec2 uv = d.xz / (max(y, 0.0) + 0.09) * 0.75 + vec2(t * 0.006, t * 0.0025);
      float n = fbm(uv * 1.3), dens = smoothstep(1.0 - cov - 0.08, 1.0 - cov + 0.32, n + cov * 0.18);
      float n2 = fbm(uv * 1.3 + sunDir.xz * 0.12), lit = clamp(0.55 + (n - n2) * 3.5 * (1.0 - cov * 0.6), 0.0, 1.0);
      vec3 cc = mix(cSh, cLit, lit * (1.0 - cov * 0.45));
      cc += uS * pow(m, 5.0) * (1.0 - dens) * 0.6 * sunVis * day; // liseré lumineux côté soleil
      cc += vec3(0.8, 0.85, 1.0) * flash * (0.5 + n);
      float fade = smoothstep(-0.01, 0.16, y);
      col = mix(col, cc, dens * fade * 0.97);
      col += vec3(0.6, 0.65, 0.8) * flash * 0.25 * fade;
    }
    // brume à l'horizon et sous l'horizon
    col = mix(col, uFog, 1.0 - smoothstep(-0.03, 0.06 + fogAmt * 0.5, y));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }`;
  let sky = null; const L = c => c.clone().convertSRGBToLinear();
  M.sky = function (th) {
    const c = M.cur; if (!c || !window.THREE) return null;
    const lowq = window.__game && window.__game.GX && window.__game.GX.dens < 0.3;
    const mat = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS.replace('i < OCT', 'i < ' + (lowq ? 4 : 6)), side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: c.dir.clone() }, uZ: { value: L(c.Z) }, uH: { value: L(c.H) }, uAway: { value: L(c.away) }, uFog: { value: L(c.fogC) }, uS: { value: L(c.S) }, cLit: { value: L(c.cloudLit) }, cSh: { value: L(c.cloudSh) },
        cov: { value: c.w.cov }, t: { value: Math.random() * 500 }, stars: { value: c.stars }, flash: { value: 0 }, fogAmt: { value: c.w.fog ? 1 : c.w.rain ? 0.35 : 0 }, sunVis: { value: Math.max(0, 1 - c.w.cov * 1.05) }, day: { value: c.day ? 1 : 0 } } });
    const g = new THREE.SphereGeometry(1200, 48, 32);
    sky = new THREE.Mesh(g, mat); sky.renderOrder = -1; sky.frustumCulled = false; return sky;
  };

  // ---------- pluie, route mouillée, éclairs ----------
  let rain = null, hemiL = null, flashT = 0, nextBolt = 0, thunder = [], snd = null, lastUpd = 0;
  const RAIN_VS = `attribute vec4 a; uniform vec3 cam; uniform float t, spd; uniform vec2 wind; varying float vA;
    void main(){ vec3 box = vec3(46.0, 26.0, 46.0); vec3 b = a.xyz * box + vec3(wind.x * t, -t * spd, wind.y * t);
      vec3 rel = mod(b - cam, box) - box * 0.5; vec3 w = cam + rel + vec3(wind.x, -spd, wind.y) * 0.03 * a.w;
      vA = (1.0 - smoothstep(6.0, 23.0, length(rel.xz))) * (0.55 + 0.45 * a.w);
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
  const RAIN_FS = `uniform vec3 col; varying float vA; void main(){ gl_FragColor = vec4(col, vA * 0.55); }`;
  M.start = function (scene, th, world, gx) {
    M.stop();
    const c = M.cur; if (!c || !scene) return;
    // brouillard et fond dans la même convention que le ciel (linéaire) : l'horizon et le lointain se fondent
    if (scene.fog) scene.fog.color.convertSRGBToLinear(); if (scene.background && scene.background.isColor) scene.background.convertSRGBToLinear();
    const w = c.w; window.__wetMu = w.rain ? (w.storm ? [0.72, 0.86] : [0.78, 0.9]) : null;
    scene.traverse(o => { if (o.isHemisphereLight) hemiL = o; });
    if (world && w.rain) world.traverse(o => { if (o.userData && o.userData.dk === 'road' && o.material) { const m = o.material; m.color.multiplyScalar(0.7); if ('roughness' in m) { m.roughness = 0.28; m.metalness = 0.05; m.envMapIntensity = 1.1; } m.needsUpdate = true; } });
    if (w.rain) {
      const dens = gx ? gx.dens : 1, N = Math.round(Math.max(dens > 0 ? 1500 : 400 /*GFX-MINI*/, 6500 * Math.min(1.2, dens)) * Math.min(1.4, w.rain));
      const a = new Float32Array(N * 8), p = new Float32Array(N * 6);
      for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); a.set([x, y, z, 0, x, y, z, 1], i * 8); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4));
      const mat = new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, transparent: true, depthWrite: false,
        uniforms: { cam: { value: new THREE.Vector3() }, t: { value: 0 }, spd: { value: 17 }, wind: { value: new THREE.Vector2(1.5 * w.rain, 0.6) }, col: { value: c.day ? new THREE.Color(0.72, 0.76, 0.82) : new THREE.Color(0.25, 0.28, 0.34) } } });
      rain = new THREE.LineSegments(g, mat); rain.frustumCulled = false; rain.renderOrder = 5; scene.add(rain);
      rainSound(w.rain);
    }
    nextBolt = w.storm ? 4 + Math.random() * 6 : 0;
  };
  M.stop = function () { rain = null; hemiL = null; flashT = 0; nextBolt = 0; thunder = []; if (snd) { try { snd.g.gain.setTargetAtTime(0, snd.ctx.currentTime, 0.3); const s = snd; setTimeout(() => { try { s.src.stop(); } catch (e) {} }, 1500); } catch (e) {} snd = null; } };
  function actx() { const G = window.__game, au = G && G.au; return au && au.ctx && au.master ? au : null; }
  function noiseBuf(ctx, sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = l; } return b; }
  function rainSound(k) {
    const au = actx(); if (!au) return; const ctx = au.ctx;
    try { const src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx, 3); src.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.5;
      const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.06 * Math.min(1.5, k), ctx.currentTime, 1); src.connect(f); f.connect(g); g.connect(au.master); src.start(); snd = { src, g, ctx }; } catch (e) {}
  }
  function thunderSound(dist) {
    const au = actx(); if (!au) return; const ctx = au.ctx;
    try { const src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx, 4); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160 + 400 * (1 - dist);
      const g = ctx.createGain(), t0 = ctx.currentTime; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.5 * (1.2 - dist), t0 + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t0 + 3.8);
      src.connect(f); f.connect(g); g.connect(au.master); src.start(); src.stop(t0 + 4); } catch (e) {}
  }
  M.update = function (dt, camera) {
    lastUpd = performance.now();
    if (snd && snd.g.gain.value < 0.001 && M.cur && M.cur.w.rain) snd.g.gain.setTargetAtTime(0.06 * Math.min(1.5, M.cur.w.rain), snd.ctx.currentTime, 0.5);
    if (sky) { const u = sky.material.uniforms; u.t.value += dt; u.flash.value = flashT > 0 ? Math.max(0, flashT) * (0.6 + 0.4 * Math.sin(flashT * 60)) : 0; }
    if (rain && camera) { const u = rain.material.uniforms; u.t.value += dt; u.cam.value.copy(camera.position); }
    if (nextBolt > 0) { nextBolt -= dt; if (nextBolt <= 0) { flashT = 0.45; nextBolt = 6 + Math.random() * 12; const dist = Math.random(); thunder.push([0.4 + dist * 2.6, dist]); } }
    for (let i = thunder.length - 1; i >= 0; i--) { thunder[i][0] -= dt; if (thunder[i][0] <= 0) { thunderSound(thunder[i][1]); thunder.splice(i, 1); } }
    if (flashT > 0) flashT -= dt;
    if (hemiL) { if (!hemiL.userData.i0) hemiL.userData.i0 = hemiL.intensity; hemiL.intensity = hemiL.userData.i0 * (1 + Math.max(0, flashT) * 5); }
  };
  setInterval(() => { if (snd && performance.now() - lastUpd > 400) { try { snd.g.gain.setTargetAtTime(0, snd.ctx.currentTime, 0.2); } catch (e) {} } }, 300); // pause / retour au menu : la pluie se tait

  // ---------- interface ----------
  const SEL = 'font:16px Barlow;background:#26282e;color:var(--ink);border:1px solid var(--line);border-radius:6px;min-height:40px;padding:0 8px;max-width:210px';
  const uis = [];
  function mkSel(opts, v, on) { const s = document.createElement('select'); s.style.cssText = SEL; for (const [k, l] of opts) { const o = document.createElement('option'); o.value = k; o.textContent = l; s.appendChild(o); } s.value = v; s.onchange = () => on(s.value); return s; }
  function mount(host, compact) {
    if (!host) return; const box = document.createElement('div'); box.className = 'meteoUI';
    box.style.cssText = 'display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;margin:8px 0 2px' + (compact ? '' : ';padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.03)');
    const lab = t => { const l = document.createElement('span'); l.textContent = t; l.style.cssText = 'font-size:14px;color:var(--mute)'; return l; };
    const sh = mkSel(HOURS, pref.h, v => M.set(v, null)), sw = mkSel(WEATHERS, pref.w, v => M.set(null, v));
    box.append(lab('Heure de la course'), sh, lab('Météo'), sw); host.appendChild(box); uis.push([sh, sw]);
  }
  function syncUI() { for (const [a, b] of uis) { a.value = pref.h; b.value = pref.w; } }
  function boot() {
    const ml = document.getElementById('mapList'); if (ml && !document.getElementById('meteoBox')) { const d = document.createElement('div'); d.id = 'meteoBox'; ml.parentNode.insertBefore(d, ml.nextSibling); mount(d); }
    const nm = document.getElementById('nMap'); if (nm) { const lb = nm.closest('label') || nm.parentNode; const d = document.createElement('div'); d.id = 'meteoNet'; lb.parentNode.insertBefore(d, lb.nextSibling); mount(d, true); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0)); else setTimeout(boot, 0);
  addEventListener('load', () => { if (!document.getElementById('meteoNet') && document.getElementById('nMap')) { const nm = document.getElementById('nMap'), lb = nm.closest('label') || nm.parentNode, d = document.createElement('div'); d.id = 'meteoNet'; lb.parentNode.insertBefore(d, lb.nextSibling); mount(d, true); } });
  M.label = () => M.cur ? M.cur.label : '';
})();
