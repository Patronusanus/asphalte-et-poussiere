// Asphalte & Poussière — son moteur procédural par architecture de moteur.
// Principe (comme les échantillons multi-régimes des simulations) : pour chaque moteur on fabrique
// plusieurs boucles à des régimes fixes, à partir de l'ordre d'allumage réel (impulsions d'échappement
// de chaque cylindre, décalage entre bancs, résonance de ligne d'échappement), en version « en charge »
// et « au lever de pied ». En jeu, on fond les couches selon le régime et la charge.
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// angle d'allumage (sur 720°) et banc d'échappement de chaque cylindre, dans l'ordre d'allumage
const PROFILES = {
  i4:     { fire: [[0, 0], [180, 0], [360, 0], [540, 0]], res: [210, 520], decay: 0.0042, bankDelay: [0], bankGain: [1], rough: 0.06, bright: 0.55, vol: 0.9 },
  i4hi:   { fire: [[0, 0], [180, 0], [360, 0], [540, 0]], res: [260, 780], decay: 0.0032, bankDelay: [0], bankGain: [1], rough: 0.05, bright: 0.75, vol: 0.85 },
  i6:     { fire: [[0, 0], [120, 0], [240, 0], [360, 0], [480, 0], [600, 0]], res: [300, 900], decay: 0.003, bankDelay: [0], bankGain: [1], rough: 0.03, bright: 0.6, vol: 0.85 },
  v6:     { fire: [[0, 0], [120, 1], [240, 0], [360, 1], [480, 0], [600, 1]], res: [240, 700], decay: 0.0035, bankDelay: [0, 0.0004], bankGain: [1, 0.9], rough: 0.05, bright: 0.5, vol: 0.85 },
  flat6:  { fire: [[0, 0], [120, 1], [240, 0], [360, 1], [480, 0], [600, 1]], res: [230, 640], decay: 0.0038, bankDelay: [0, 0.0007], bankGain: [1, 0.82], rough: 0.06, bright: 0.55, vol: 0.9 },
  // V8 vilebrequin croisé : ordre 1-5-4-8-6-3-7-2, bancs D G D G G D G D -> le « glouglou » typique
  v8:     { fire: [[0, 0], [90, 1], [180, 0], [270, 1], [360, 1], [450, 0], [540, 1], [630, 0]], res: [120, 380], decay: 0.0062, bankDelay: [0, 0.0011], bankGain: [1, 0.78], rough: 0.1, bright: 0.35, vol: 1.0 },
  v10:    { fire: [[0, 0], [72, 1], [144, 0], [216, 1], [288, 0], [360, 1], [432, 0], [504, 1], [576, 0], [648, 1]], res: [380, 1150], decay: 0.0026, bankDelay: [0, 0.0003], bankGain: [1, 0.92], rough: 0.04, bright: 0.85, vol: 0.85 },
  // birotor : une explosion par rotor et par tour d'arbre excentrique, très courte et sèche
  rotary: { fire: [[0, 0], [180, 1], [360, 0], [540, 1]], res: [420, 1400], decay: 0.0018, bankDelay: [0, 0.00015], bankGain: [1, 0.95], rough: 0.08, bright: 1.0, vol: 0.8, sharp: 1 }
};

function makeLayer(ctx, prof, rpm, onLoad, seed) {
  const sr = ctx.sampleRate, cyc = 120 / rpm, nC = Math.max(4, Math.ceil(0.7 / cyc)), len = Math.round(nC * cyc * sr);
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const [f1, f2] = prof.res, dec = prof.decay * (onLoad ? 1 : 0.8), amp = onLoad ? 1 : 0.32;
  const thump = Math.round(dec * 0.6 * sr * 8);
  for (let c = 0; c < nC; c++) for (const [ang, bank] of prof.fire) {
    const t0 = (c * 720 + ang) / 720 * cyc + (prof.bankDelay[bank] || 0) + (rnd() - 0.5) * prof.rough * 0.002;
    const A = amp * (prof.bankGain[bank] || 1) * (1 + (rnd() - 0.5) * prof.rough * 2), i0 = Math.round(t0 * sr), ph = rnd() * TAU;
    const nLen = Math.round(dec * 9 * sr);
    for (let n = 0; n < nLen; n++) {
      const t = n / sr, e = Math.exp(-t / dec), k = (i0 + n) % len;
      let v = Math.sin(TAU * f1 * t) * e + prof.bright * 0.5 * Math.sin(TAU * f2 * t + ph) * Math.exp(-t / (dec * 0.6));
      if (prof.sharp) v += (n < 6 ? 1.2 : 0) * (1 - n / 6);
      v += (rnd() - 0.5) * (onLoad ? 0.5 : 0.25) * e; // bruit de combustion
      d[k] += A * v;
    }
    for (let n = 0; n < thump; n++) { const k = (i0 + n) % len; d[k] += A * 0.55 * Math.exp(-n / (thump / 4)) * (n < 20 ? n / 20 : 1); } // poussée basse fréquence
  }
  // silencieux : passe-bas à un pôle (plus étouffé au lever de pied)
  const a = Math.exp(-TAU * (onLoad ? 2600 + prof.bright * 2400 : 1200) / sr); let y = 0, mx = 1e-6;
  for (let pass = 0; pass < 2; pass++) { y = 0; for (let i = 0; i < len; i++) { y = (1 - a) * d[i] + a * y; d[i] = y; if (pass) mx = Math.max(mx, Math.abs(y)); } }
  for (let i = 0; i < len; i++) d[i] /= mx;
  return buf;
}

class EngineSound {
  constructor(ctx, dest, spec) {
    this.ctx = ctx; this.spec = spec;
    const type = spec.engineType || (spec.redline > 8600 ? 'i4hi' : 'i4');
    const prof = this.prof = PROFILES[type] || PROFILES.i4;
    const idle = spec.idle || 900, red = spec.redline;
    this.rpms = [idle, idle + (red - idle) * 0.3, idle + (red - idle) * 0.62, red * 0.98];
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    // ligne d'échappement : léger filtre résonant qui s'ouvre avec la charge
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.Q.value = 0.9; this.tone.frequency.value = 3000; this.tone.connect(this.out);
    this.layers = [];
    let seed = 1;
    for (const r of this.rpms) for (const on of [true, false]) {
      const src = ctx.createBufferSource(); src.buffer = makeLayer(ctx, prof, r, on, 1234 + seed++ * 77); src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(this.tone); src.start(ctx.currentTime + Math.random() * 0.05);
      this.layers.push({ src, g, rpm: r, on });
    }
    // turbo : sifflement + soupape de décharge
    this.turbo = !!spec.turbo;
    if (this.turbo) {
      this.wh = ctx.createOscillator(); this.wh.type = 'sine'; this.wh.frequency.value = 3000;
      this.whG = ctx.createGain(); this.whG.gain.value = 0; this.wh.connect(this.whG); this.whG.connect(this.out); this.wh.start();
    }
    this.boost = 0; this.prevThr = 0; this.popT = 0;
    const nb = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noise = nb;
    this.vol = prof.vol;
  }
  burst(freq, q, dur, gain, type) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(), t = c.currentTime; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t); s.stop(t + dur + 0.05);
  }
  update(rpm, thr, dt, active, master) {
    const t = this.ctx.currentTime;
    if (!active) { this.out.gain.setTargetAtTime(0, t, 0.08); return; }
    this.out.gain.setTargetAtTime(0.32 * this.vol * master, t, 0.05);
    const load = clamp(thr, 0, 1);
    // poids des couches : interpolation entre les deux régimes encadrants, et entre charge / lever de pied
    const R = this.rpms; let i = 0; while (i < R.length - 2 && rpm > R[i + 1]) i++;
    const x = clamp((rpm - R[i]) / (R[i + 1] - R[i]), 0, 1);
    for (const L of this.layers) {
      const k = this.rpms.indexOf(L.rpm); let w = k === i ? Math.cos(x * Math.PI / 2) : k === i + 1 ? Math.sin(x * Math.PI / 2) : 0;
      w *= L.on ? 0.35 + 0.65 * load : 1 - load * 0.9;
      L.g.gain.setTargetAtTime(w * (L.on ? 1 : 0.7), t, 0.03);
      L.src.playbackRate.setTargetAtTime(clamp(rpm / L.rpm, 0.3, 3), t, 0.015);
    }
    this.tone.frequency.setTargetAtTime(1400 + load * 5000 + rpm * 0.3, t, 0.05);
    if (this.turbo) {
      const target = load * clamp((rpm - this.spec.redline * 0.3) / (this.spec.redline * 0.35), 0, 1);
      this.boost += (target - this.boost) * Math.min(1, dt * (target > this.boost ? 2.2 : 6));
      this.wh.frequency.setTargetAtTime(1800 + this.boost * 4200 + rpm * 0.25, t, 0.05);
      this.whG.gain.setTargetAtTime(this.boost * 0.035, t, 0.05);
      if (this.prevThr > 0.6 && thr < 0.2 && this.boost > 0.45) this.burst(2600, 0.8, 0.35, 0.18 * this.boost); // pschiit
    }
    // pétarades au lever de pied à haut régime
    this.popT -= dt;
    if (thr < 0.1 && rpm > this.spec.redline * 0.55 && this.popT <= 0 && Math.random() < dt * (this.spec.cat === 'rally' || this.spec.cat === 'drift' ? 9 : 4)) {
      this.burst(180 + Math.random() * 220, 1.2, 0.06 + Math.random() * 0.06, 0.5, 'lowpass'); this.popT = 0.05; }
    this.prevThr = thr;
  }
  dispose() { for (const L of this.layers) { try { L.src.stop(); } catch (e) {} } if (this.wh) try { this.wh.stop(); } catch (e) {} this.out.disconnect(); }
}

window.EngineSound = { EngineSound, PROFILES };
})();
