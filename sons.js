// Asphalte & Poussière : vrais enregistrements (Freesound, licences CC0 / CC BY, crédits dans sons/CREDITS.md).
// Moteur : synthèse granulaire à partir d'enregistrements réels. Chaque jeu (sons/<jeu>.mp3 + table de grains dans
// ENGINE_SETS) contient des passages à régime tenu, des montées et des descentes en régime. En jeu, on joue en continu
// de petits grains (90 ms, recouvrement 50 %) pris là où le moteur enregistré tourne au régime voulu, en charge ou au
// lever de pied, et on corrige le reste par la vitesse de lecture. Pops & bangs, crissements, soupape : échantillons réels.
// Chargé avant sound.js. Si un fichier manque (ex. artifact claude.ai), sound.js garde son moteur procédural.
(function () {
'use strict';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const BASE = window.SOUND_BASE || 'sons/';
const SETS = window.ENGINE_SETS || {};      // { nom: { file, grains, idleRpm, idleF0 } } ; table de grains [[pos, f0, dir, dB], ...] dans sons/<nom>.json
const CAR_SET = window.CAR_SOUND || {};      // { idVoiture: nom du jeu }
const FX = window.SOUND_FX || {};            // { pops: [[t0, t1], ...], tyre: {...}, ... } fichiers d'effets

const cache = new Map(); // ctx -> { nom: Promise<AudioBuffer> }
function buffer(ctx, file) {
  let C = cache.get(ctx); if (!C) cache.set(ctx, C = {});
  if (!C[file]) C[file] = fetch(BASE + file).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(a => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej))).catch(e => { console.warn('son indisponible', file, e && e.message || e); return null; });
  return C[file];
}
// jeu moteur complet : enregistrement + table de grains (chargés une fois par contexte audio)
const sets = new Map();
function loadSet(ctx, name) {
  let C = sets.get(ctx); if (!C) sets.set(ctx, C = {});
  if (!C[name]) { const S = SETS[name];
    C[name] = Promise.all([buffer(ctx, S.file || name + '.mp3'), S.g ? Promise.resolve(S.g) : fetch(BASE + (S.grains || name + '.json')).then(r => r.ok ? r.json() : null).then(j => j && j.g).catch(() => null)])
      .then(([buf, g]) => buf && g && g.length ? { set: Object.assign({}, S, { g }), buf } : null); }
  return C[name];
}
let hann = null;
function win() { if (!hann) { hann = new Float32Array(64); for (let i = 0; i < 64; i++) hann[i] = Math.sin(Math.PI * i / 63) ** 2; } return hann; }

class GrainEngine {
  constructor(ctx, dest, set, buf) {
    this.ctx = ctx; this.set = set; this.buf = buf; this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(dest);
    const g = set.g; this.n = g.length;
    this.pos = new Float32Array(this.n); this.f0 = new Float32Array(this.n); this.dir = new Int8Array(this.n); this.db = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) { this.pos[i] = g[i][0]; this.f0[i] = g[i][1]; this.dir[i] = g[i][2]; this.db[i] = g[i][3]; }
    const s = Array.from(this.db).sort((a, b) => a - b); this.ref = s[Math.floor(s.length * 0.7)];
    this.k = set.idleF0 / set.idleRpm; // Hz de la fréquence d'allumage détectée par tr/min
    const sf = Array.from(this.f0).sort((a, b) => a - b); this.fMax = sf[Math.floor(sf.length * 0.995)]; this.fMin = sf[Math.floor(sf.length * 0.005)];
    // index par bandes de fréquence (log)
    this.bins = []; for (let i = 0; i < 48; i++) this.bins.push([]);
    for (let i = 0; i < this.n; i++) if(this.f0[i]>0 && this.pos[i]>=0 && this.pos[i]+.34<buf.duration)this.bins[this.bin(this.f0[i])].push(i);
    this.next = 0; this.cur = -1; this.len = 0.13; this.hop = 0.065; this.picks = 0;
  }
  bin(f) { return clamp(Math.floor(Math.log(f / 20) / Math.log(600 / 20) * 48), 0, 47); }
  pick(f, pref) {
    const b = this.bin(f); let best = -1, bs = 1e9;
    for (let d = 0; d <= 6; d++) for (const bb of d ? [b - d, b + d] : [b]) { const L = this.bins[bb]; if (!L) continue;
      for (let j = 0; j < L.length; j += L.length > 60 ? 2 : 1) { const i = L[j];
        const s = Math.abs(Math.log(this.f0[i] / f)) * 10 + (pref && this.dir[i] === -pref ? 1.2 : 0) + (pref > 0 ? Math.max(0, this.ref - this.db[i]) * 0.04 : 0) + (i===this.cur ? .18 : 0);
        if (s < bs) { bs = s; best = i; } }
      if (best >= 0 && d >= 2) break; }
    return best;
  }
  update(rpm, load, active) {
    const ctx = this.ctx, now = ctx.currentTime;
    if (!active) { this.next = 0; this.cur=-1; clearInterval(this.timer); this.timer=null; return; }
    this.rpm=rpm;this.load=load;this.until=now+.25;
    if(!this.timer)this.timer=setInterval(()=>{if(ctx.currentTime<this.until)this.schedule(this.rpm,this.load);},32);
    this.schedule(rpm,load);
  }
  schedule(rpm,load){
    const ctx=this.ctx,now=ctx.currentTime;
    if (this.next < now) this.next = now + 0.02;
    const f = rpm * this.k, fe = clamp(f, this.fMin, this.fMax), pref = load > 0.55 ? 1 : load < 0.15 ? -1 : 0, W = win();
    while (this.next < now + 0.1) {
      // continuité : on continue de lire l'enregistrement tant qu'il reste au bon régime
      let i = -1;
      if (this.cur >= 0 && this.curPos+.34<this.buf.duration) { const p = this.curPos; let j = this.cur; while (j + 1 < this.n && this.pos[j + 1] <= p) j++;
        if (Math.abs(Math.log(this.f0[j] / fe)) < 0.16 && this.pos[j + 1] - this.pos[j] < 0.3 && p - this.pos[j] < 0.3) i = j; } // on lit l'enregistrement en continu tant qu'il reste proche (la vitesse de lecture corrige)
      if (i < 0) { i = this.pick(fe, pref); if (i < 0) break; this.curPos = this.pos[i]; this.picks++; }
      this.cur = i;
      const rate = clamp(f / this.f0[i], 0.5, 2.5), gn = Math.pow(10, clamp((this.ref - this.db[i]) / 20, -0.5, 0.5) * 0.7);
      const s = ctx.createBufferSource(); s.buffer = this.buf; s.playbackRate.value = rate;
      const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(this.out);
      try { g.gain.setValueCurveAtTime(W.map(v => v * gn), this.next, this.len); } catch (e) { g.gain.value = gn * 0.7; }
      s.start(this.next, Math.max(0, this.curPos), this.len * rate + 0.01); s.stop(this.next + this.len + 0.02);
      this.curPos += this.hop * rate; this.next += this.hop;
    }
  }
  dispose() { clearInterval(this.timer); try { this.out.disconnect(); } catch (e) {} }
}

// effets ponctuels : un fichier, des tranches [t0, t1] (pops, claquements...), joués au hasard
function oneShot(ctx, dest, buf, slices, gain, rate) {
  if (!buf || !slices || !slices.length) return false;
  const [a, b] = slices[Math.floor(Math.random() * slices.length)];
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate || (0.92 + Math.random() * 0.16);
  const g = ctx.createGain(); g.gain.value = gain; s.connect(g); g.connect(dest); s.start(ctx.currentTime, a, b - a); return true;
}
// boucle prise dans un enregistrement (crissement, gravier, sifflement de turbo)
function loopNode(ctx, dest, buf, a, b) {
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = a; s.loopEnd = b;
  const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(dest); s.start(ctx.currentTime, a); return { s, g };
}

// crissements réels, en couches selon ce que fait le pneu (Lucas : « le son doit varier selon la contrainte ») :
//  glisse  = pneu à la limite en virage (chant aigu), derive = grosse dérive / frein à main (hurlement rauque),
//  patine  = roues motrices qui patinent (burn), bloque = roue bloquée au freinage (raclement).
// Les couches remplacent la source synthétique de game.js (AU.sqSrc) : elles passent par AU.sqLP → AU.sq (volume global,
// filtre selon la vue et panoramique calculés par game.js). Le souffle de AU.skid ne sert plus qu'au gravier.
let tyreDone = null;
function tyreState(car) { // mesures roue par roue (mêmes grandeurs que tyreNoise de game.js)
  const o = { e: 0, lat: 0, spin: 0, lock: 0, dirt: 0, n: 0 }; if (!car || car.air || !car.wheels) return o;
  for (const wh of car.wheels) { if (!wh.contact) continue; o.n++; if (wh.dirt) { o.dirt++; continue; }
    const ld = clamp(wh.Fz / (wh.Fzs || 3000), 0, 2.6), e = clamp((wh.s - 0.68) / 0.55, 0, 1.8), vf = clamp(Math.sqrt((wh.slipV || 0) / 3.5), 0, 1.5), a = e * Math.pow(ld, 0.7) * vf;
    const lock = wh.kappa < -0.35 && Math.abs(wh.omega * car.P.R) < Math.abs(wh.vlong) * 0.5, spin = wh.kappa > 0.3;
    if (lock) o.lock += a; else if (spin) o.spin += a; else o.lat += a; o.e = Math.max(o.e, e); }
  return o; }
function tyres() {
  const G = window.__game, AU = G && G.au; if (!AU || !AU.ctx || tyreDone === AU.ctx || !FX.tyres) return;
  tyreDone = AU.ctx; const ctx = AU.ctx, T = FX.tyres, names = Object.keys(T.layers);
  Promise.all(names.map(n => buffer(ctx, T.layers[n].file))).then(bufs => {
    if (bufs.some(b => !b) || !AU.sqSrc || !AU.sqLP) return;
    try { AU.sqSrc.disconnect(); } catch (e) {}
    const L = {};
    names.forEach((n, i) => { const b = bufs[i], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0;
      s.connect(g); g.connect(AU.sqLP); s.start(ctx.currentTime, Math.random() * b.duration); L[n] = { s, g, r: T.layers[n].rate || 1, ph: Math.random() * 6 }; });
    // adversaire proche (AU.sq2) : couche « glisse » ou « dérive » selon son état
    let opp = null; try { if (AU.sq2Src && AU.sq2) { AU.sq2Src.disconnect(); opp = {};
      for (const n of ['glisse', 'derive']) { const b = bufs[names.indexOf(n)], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(AU.sq2); s.start(ctx.currentTime, Math.random() * b.duration); opp[n] = { s, g }; } } } catch (e) {}
    let w = { glisse: 0, derive: 0, patine: 0, bloque: 0 }, t0 = ctx.currentTime; window.RealSounds.tyreW = w;
    setInterval(() => { const pl = AU.cityCar || G.player; if (!pl || ctx.state !== 'running') return; const now = ctx.currentTime, st = tyreState(pl);
      const tot = st.lat + st.spin + st.lock + 1e-6, drift = clamp((st.e - 0.55) / 0.6, 0, 1);
      const tgt = { glisse: st.lat / tot * (1 - drift), derive: st.lat / tot * drift, patine: st.spin / tot, bloque: st.lock / tot };
      let sum = 0; for (const n in tgt) sum += tgt[n] * tgt[n]; sum = Math.sqrt(sum) || 1;
      const base = AU.sqSrc ? clamp(AU.sqSrc.playbackRate.value, 0.65, 1.3) : 1; // hauteur calculée par game.js (vitesse, charge, blocage)
      for (const n in L) { const x = L[n]; w[n] += ((tgt[n] || 0) / sum - w[n]) * 0.35; x.g.gain.setTargetAtTime(w[n] * (T.layers[n].gain || 1), now, 0.05);
        // légère dérive lente de la hauteur pour que la boucle ne sonne jamais pareil
        x.s.playbackRate.setTargetAtTime(base * x.r * (1 + 0.035 * Math.sin((now - t0) * 0.37 + x.ph) + 0.02 * Math.sin((now - t0) * 1.13 + x.ph * 2)), now, 0.08); }
      if (opp && !AU.cityCar) { let best = null, bd = 1e9; const cam = G.camera; for (const c of G.cars || []) { if (c === pl || c.remote || !c.wheels || !cam) continue; const d = cam.position.distanceTo(c.mesh.position); if (d < bd) { bd = d; best = c; } }
        const os = best ? tyreState(best) : null, od = os ? clamp((os.e - 0.55) / 0.6, 0, 1) : 0;
        opp.glisse.g.gain.setTargetAtTime(1 - od, now, 0.08); opp.derive.g.gain.setTargetAtTime(od, now, 0.08); }
      }, 50);
  });
  // gravier : boucle réelle, coupée sur l'asphalte (sinon un blocage de roue sur le bitume jouait du gravier)
  if (FX.gravel) buffer(ctx, FX.gravel.file).then(b => { if (!b || !AU.skidF || !AU.skid) return;
    try { AU.skidF.disconnect(); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = FX.gravel.loop[0]; s.loopEnd = FX.gravel.loop[1]; s.connect(g); g.connect(AU.skid); s.start(ctx.currentTime, FX.gravel.loop[0]);
      setInterval(() => { const st = tyreState(AU.cityCar || G.player); g.gain.setTargetAtTime(st.dirt > 0 ? 1 : 0, ctx.currentTime, 0.06); }, 100); } catch (e) {} });
}
setInterval(tyres, 500);

window.RealSounds = { SETS, CAR_SET, FX, buffer, loadSet, GrainEngine, oneShot, loopNode,
  setFor(spec) { if (!spec) return null; const n = (spec.sndSet) || CAR_SET[spec.id]; return n && SETS[n] ? n : null; } };
})();
