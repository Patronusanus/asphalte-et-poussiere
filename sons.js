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
    for (let i = 0; i < this.n; i++) this.bins[this.bin(this.f0[i])].push(i);
    this.next = 0; this.cur = -1; this.len = 0.09; this.hop = 0.045;
  }
  bin(f) { return clamp(Math.floor(Math.log(f / 20) / Math.log(600 / 20) * 48), 0, 47); }
  pick(f, pref) {
    const b = this.bin(f); let best = -1, bs = 1e9;
    for (let d = 0; d <= 6; d++) for (const bb of d ? [b - d, b + d] : [b]) { const L = this.bins[bb]; if (!L) continue;
      for (let j = 0; j < L.length; j += L.length > 60 ? 2 : 1) { const i = L[j];
        const s = Math.abs(Math.log(this.f0[i] / f)) * 10 + (pref && this.dir[i] === -pref ? 1.2 : 0) + (pref > 0 ? Math.max(0, this.ref - this.db[i]) * 0.04 : 0) + Math.random() * 0.25;
        if (s < bs) { bs = s; best = i; } }
      if (best >= 0 && d >= 2) break; }
    return best;
  }
  update(rpm, load, active) {
    const ctx = this.ctx, now = ctx.currentTime;
    if (!active) { this.next = 0; return; }
    if (this.next < now) this.next = now + 0.02;
    const f = rpm * this.k, fe = clamp(f, this.fMin, this.fMax), pref = load > 0.55 ? 1 : load < 0.15 ? -1 : 0, W = win();
    while (this.next < now + 0.1) {
      // continuité : on continue de lire l'enregistrement tant qu'il reste au bon régime
      let i = -1;
      if (this.cur >= 0) { const p = this.curPos; let j = this.cur; while (j + 1 < this.n && this.pos[j + 1] <= p) j++;
        if (Math.abs(Math.log(this.f0[j] / fe)) < 0.06 && !(pref && this.dir[j] === -pref) && this.pos[j + 1] - this.pos[j] < 0.1) i = j; }
      if (i < 0) { i = this.pick(fe, pref); if (i < 0) break; this.curPos = this.pos[i]; }
      this.cur = i;
      const rate = clamp(f / this.f0[i], 0.5, 2.5), gn = Math.pow(10, clamp((this.ref - this.db[i]) / 20, -0.5, 0.5) * 0.7);
      const s = ctx.createBufferSource(); s.buffer = this.buf; s.playbackRate.value = rate;
      const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(this.out);
      try { g.gain.setValueCurveAtTime(W.map(v => v * gn), this.next, this.len); } catch (e) { g.gain.value = gn * 0.7; }
      s.start(this.next, Math.max(0, this.curPos), this.len * rate + 0.01); s.stop(this.next + this.len + 0.02);
      this.curPos += this.hop * rate; this.next += this.hop;
    }
  }
  dispose() { try { this.out.disconnect(); } catch (e) {} }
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

// crissements réels : on remplace les sources synthétiques de game.js (AU.sqSrc, AU.sq2Src, souffle de AU.skid) par des boucles enregistrées
let tyreDone = null;
function tyres() {
  const G = window.__game, AU = G && G.au; if (!AU || !AU.ctx || tyreDone === AU.ctx || !FX.tyre) return;
  tyreDone = AU.ctx; const ctx = AU.ctx;
  buffer(ctx, FX.tyre.file).then(b => { if (!b) return;
    const L = FX.tyre.loop, mk = (dest, off) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = L[0]; s.loopEnd = L[1]; s.connect(dest); s.start(ctx.currentTime, L[0] + off); return s; };
    try { if (AU.sqSrc && AU.sqLP) { AU.sqSrc.disconnect(); const s = mk(AU.sqLP, 0); const o = AU.sqSrc; setInterval(() => { s.playbackRate.value = clamp(o.playbackRate.value, 0.7, 1.4); }, 100); } } catch (e) {}
    try { if (AU.sq2Src && AU.sq2) { AU.sq2Src.disconnect(); mk(AU.sq2, (L[1] - L[0]) / 2); } } catch (e) {}
  });
  if (FX.gravel) buffer(ctx, FX.gravel.file).then(b => { if (!b || !AU.skidF || !AU.skid) return;
    try { AU.skidF.disconnect(); const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = FX.gravel.loop[0]; s.loopEnd = FX.gravel.loop[1]; s.connect(AU.skid); s.start(ctx.currentTime, FX.gravel.loop[0]); } catch (e) {} });
}
setInterval(tyres, 500);

window.RealSounds = { SETS, CAR_SET, FX, buffer, loadSet, GrainEngine, oneShot, loopNode,
  setFor(spec) { if (!spec) return null; const n = (spec.sndSet) || CAR_SET[spec.id]; return n && SETS[n] ? n : null; } };
})();
