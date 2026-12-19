// Asphalte & Poussière — son moteur procédural par architecture de moteur.
// Principe (comme les échantillons multi-régimes des simulations) : pour chaque moteur on fabrique
// plusieurs boucles à des régimes fixes, à partir de l'ordre d'allumage réel (impulsions d'échappement
// de chaque cylindre, décalage entre bancs, résonance de ligne d'échappement), en version « en charge »
// et « au lever de pied ». En jeu, on fond les couches selon le régime et la charge.
// TUNE-SON : le son suit les pièces montées (tuning.js) : ligne d'échappement plus ouverte et plus rauque,
// admission qui aspire, arbres à cames qui font « galoper » le ralenti, sifflement et soupape selon le turbo,
// pétarades / anti-lag selon le calculateur, pignons droits de la boîte séquentielle, moteur swappé.
// Les pétarades sont décidées par Backfire (aussi utilisé par flammes.js pour faire sortir les flammes au même moment).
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
  v12: { fire:Array.from({length:12},(_,i)=>[i*60,i%2]),res:[160,490],decay:.0048,bankDelay:[0,.0007],bankGain:[1,.92],rough:.06,bright:.5,vol:.84 },
  v10:    { fire: [[0, 0], [72, 1], [144, 0], [216, 1], [288, 0], [360, 1], [432, 0], [504, 1], [576, 0], [648, 1]], res: [380, 1150], decay: 0.0026, bankDelay: [0, 0.0003], bankGain: [1, 0.92], rough: 0.04, bright: 0.85, vol: 0.85 },
  // birotor : une explosion par rotor et par tour d'arbre excentrique, très courte et sèche
  rotary: { fire: [[0, 0], [180, 1], [360, 0], [540, 1]], res: [420, 1400], decay: 0.0018, bankDelay: [0, 0.00015], bankGain: [1, 0.95], rough: 0.08, bright: 1.0, vol: 0.8, sharp: 1 }
};

// ---------------- Pièces montées → caractère sonore ----------------
const RALLY_AL = { granit: 1, boreal: 1, sable: 1, taiga: 1, celica: 1, impreza: 1, quattro: 1 }; // anti-lag d'origine (rallye turbo)
function equippedOf(spec) {
  if (!spec) return {};
  if (spec.tuneEq) return spec.tuneEq;
  const T = window.Tuning; if (!spec.tuned || !T || !T.equipped || !T.SLOTS) return {};
  const r = {}; for (const S of T.SLOTS) { const l = T.equipped(spec.id, S.id); if (l) r[S.id] = l; } return r;
}
// tn : tout ce qui change le son et les flammes (0 = origine)
function tuneProfile(spec) {
  const e = equippedOf(spec), L = k => e[k] | 0;
  const t = { exh: L('echappement'), adm: L('admission'), cam: L('culasse'), ecu: L('ecu'), turbo: L('turbo'), ic: L('intercooler'), box: L('boite'), light: L('allegement'), swap: L('swap'), fly: L('volant_moteur') };
  const cat = spec && spec.cat;
  t.isTurbo = !!(spec && spec.turbo);
  t.al = (spec && RALLY_AL[spec.id] && t.isTurbo) || (t.ecu >= 2 && t.isTurbo) ? 1 : 0; // anti-lag : rallye turbo, ou calculateur programmable sur un turbo
  t.pops = (cat === 'rally' ? 1.5 : cat === 'drift' ? 1.3 : cat === 'touge' ? 0.9 : 0.8) * (1 + 0.55 * t.exh + 0.4 * t.ecu + (t.isTurbo ? 0.15 : 0)) * (spec && spec.engineType === 'rotary' ? 1.4 : 1);
  t.loud = 1 + 0.15 * t.exh + 0.05 * t.adm + (t.light >= 3 ? 0.08 : 0);
  t.open = t.exh + (t.light >= 2 ? 0.3 : 0); // silencieux ouvert / insonorisant retiré
  t.any = Object.keys(e).length > 0;
  return t;
}

// ---------------- Pétarades (partagé avec flammes.js) ----------------
// update(rpm, red, thr, gear, dt) → liste d'évènements { k: force 0..1.3, kind }
class Backfire {
  constructor(tn) { this.tn = tn || { pops: 1, al: 0 }; this.pThr = 0; this.pGear = 0; this.pRpm = 0; this.seqN = 0; this.seqT = 0; this.cool = 0; }
  update(rpm, red, thr, gear, dt) {
    const tn = this.tn, out = [], hi = rpm / Math.max(1000, red), R = Math.random;
    this.cool -= dt;
    // changement de rapport en charge, haut dans les tours : « pan ! »
    if (gear > this.pGear && this.pGear > 0 && this.pRpm > red * 0.68 && this.pThr > 0.5) {
      if (R() < Math.min(0.9, 0.3 * tn.pops + (tn.al ? 0.3 : 0))) out.push({ k: 0.75 + R() * 0.35, kind: 'shift' }); if (tn.al || tn.ecu >= 2) { this.seqN = 1 + (R() < 0.5 ? 1 : 0); this.seqT = 0.05; } }
    // lever de pied franc à haut régime : rafale de 2 à 6 détonations
    else if (this.pThr > 0.55 && thr < 0.15 && hi > 0.55 && gear === this.pGear) { this.seqN = Math.min(7, Math.round(1 + R() * 2.5 * tn.pops)); this.seqT = 0.02 + R() * 0.04; }
    if (this.seqN > 0) { this.seqT -= dt; if (this.seqT <= 0) { out.push({ k: 0.45 + R() * 0.6, kind: 'lift' }); this.seqN--; this.seqT = 0.04 + R() * 0.1; } }
    if (thr >= 0.25) this.seqN = Math.min(this.seqN, 0);
    // crépitement en décélération moteur
    if (thr < 0.1 && hi > 0.5 && this.cool <= 0 && R() < dt * 0.8 * tn.pops * (hi - 0.4)) { out.push({ k: 0.25 + R() * 0.35, kind: 'crackle' }); this.cool = 0.05; }
    // anti-lag : grosses détonations dès qu'on lâche (rallye)
    if (tn.al && thr < 0.15 && hi > 0.38 && this.cool <= 0 && R() < dt * 2.2) { out.push({ k: 0.7 + R() * 0.5, kind: 'al' }); this.cool = 0.07; }
    // rupteur
    if (thr > 0.8 && hi > 0.985 && this.cool <= 0 && R() < dt * 5 * Math.min(2, tn.pops)) { out.push({ k: 0.35 + R() * 0.3, kind: 'limiter' }); this.cool = 0.08; }
    this.pThr = thr; this.pGear = gear; this.pRpm = rpm;
    return this.gate(out, dt);
  }
  // tri : une pétarade entendue = une flamme vue, donc on garde peu de détonations (Lucas : flammes plus rares mais à chaque pop).
  // Rafale courte autorisée juste après la première (pan-pan-pan), puis temps de repos.
  gate(evs, dt) {
    this.gc = (this.gc || 0) - dt; this.gb = (this.gb || 0) - dt; const out = [];
    for (const e of evs) {
      if (this.gb > 0 && this.gn < 3) { out.push(e); this.gn++; continue; }
      if (this.gc > 0) continue;
      const big = e.k >= 0.6 && e.kind !== 'limiter';
      if (big || Math.random() < (e.kind === 'crackle' ? 0.12 : 0.3)) { out.push(e); this.gc = (big ? 1.1 : 0.7) + Math.random() * 1.0; this.gb = big ? 0.35 : 0; this.gn = 1; }
    }
    return out;
  }
}

function makeLayer(ctx, prof, rpm, onLoad, seed, open) {
  const sr = ctx.sampleRate, cyc = 120 / rpm, nC = Math.max(4, Math.ceil(0.7 / cyc)), len = Math.round(nC * cyc * sr);
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const [f1, f2] = prof.res, dec = prof.decay * (onLoad ? 1 : 0.8), amp = onLoad ? 1 : 0.32;
  const thump = Math.round(dec * 0.6 * sr * 8);
  // arbres à cames pointus : combustion irrégulière au ralenti (le « galop »), qui disparaît en montant dans les tours
  const lope = (prof.lope || 0) * clamp(1 - (rpm - 900) / 2600, 0, 1);
  for (let c = 0; c < nC; c++) {
    const cycAmp = 1 + (lope ? (rnd() - 0.5) * lope * 1.6 + Math.sin(c * 2.1) * lope * 0.5 : 0);
    for (const [ang, bank] of prof.fire) {
      const t0 = (c * 720 + ang) / 720 * cyc + (prof.bankDelay[bank] || 0) + (rnd() - 0.5) * (prof.rough + lope * 0.5) * 0.002;
      const A = amp * cycAmp * (prof.bankGain[bank] || 1) * (1 + (rnd() - 0.5) * (prof.rough + lope) * 2), i0 = Math.round(t0 * sr), ph = rnd() * TAU;
      const nLen = Math.round(dec * 9 * sr);
      for (let n = 0; n < nLen; n++) {
        const t = n / sr, e = Math.exp(-t / dec), k = (i0 + n) % len;
        let v = Math.sin(TAU * f1 * t) * e + prof.bright * 0.5 * Math.sin(TAU * f2 * t + ph) * Math.exp(-t / (dec * 0.6));
        if (prof.sharp) v += (n < 6 ? 1.2 : 0) * (1 - n / 6);
        v += (rnd() - 0.5) * (onLoad ? 0.5 : 0.25) * (1 + open * 0.35) * e; // bruit de combustion (plus présent sans silencieux)
        d[k] += A * v;
      }
      for (let n = 0; n < thump; n++) { const k = (i0 + n) % len; d[k] += A * 0.55 * Math.exp(-n / (thump / 4)) * (n < 20 ? n / 20 : 1); } // poussée basse fréquence
    }
  }
  // silencieux : passe-bas à un pôle (plus étouffé au lever de pied, plus ouvert avec une ligne sport)
  const a = Math.exp(-TAU * (onLoad ? 2600 + prof.bright * 2400 + open * 1500 : 1200 + open * 700) / sr); let y = 0, mx = 1e-6;
  for (let pass = 0; pass < 2; pass++) { y = 0; for (let i = 0; i < len; i++) { y = (1 - a) * d[i] + a * y; d[i] = y; if (pass) mx = Math.max(mx, Math.abs(y)); } }
  for (let i = 0; i < len; i++) d[i] /= mx;
  return buf;
}
function shaper(ctx, amt) { // saturation douce : une ligne libre « râpe » davantage
  const ws = ctx.createWaveShaper(), n = 1024, c = new Float32Array(n), k = amt * 6;
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
  ws.curve = c; ws.oversample = '2x'; return ws;
}

class EngineSound {
  constructor(ctx, dest, spec) {
    this.ctx = ctx; this.spec = spec;
    const tn = this.tn = tuneProfile(spec);
    const type = spec.engineType || (spec.redline > 8600 ? 'i4hi' : 'i4');
    const base = PROFILES[type] || PROFILES.i4;
    // profil modifié par les pièces : ligne plus libre = résonance plus grave et plus longue, plus de mordant
    const prof = this.prof = Object.assign({}, base, {
      res: [base.res[0] * (1 - 0.06 * tn.exh), base.res[1] * (1 + 0.1 * tn.exh)],
      decay: base.decay * (1 + 0.12 * tn.exh), bright: base.bright * (1 + 0.22 * tn.exh + 0.08 * tn.adm),
      rough: base.rough + 0.015 * tn.cam, lope: tn.cam * (type === 'v8' ? 0.32 : 0.22) });
    const idle = spec.idle || 900, red = spec.redline;
    this.red = red;
    this.rpms = [idle, idle + (red - idle) * 0.3, idle + (red - idle) * 0.62, red * 0.98];
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    // ligne d'échappement : léger filtre résonant qui s'ouvre avec la charge
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.Q.value = 0.9 + 0.5 * tn.exh; this.tone.frequency.value = 3000;
    let node = this.tone;
    if (tn.open > 0) { const ws = shaper(ctx, 0.45), hp = ctx.createBiquadFilter(), wg = ctx.createGain(); hp.type = 'highpass'; hp.frequency.value = 900; wg.gain.value = 0.16 * tn.open; this.tone.connect(ws); ws.connect(hp); hp.connect(wg); wg.connect(this.out); } // râpe : distorsion en parallèle, seulement dans les aigus
    if (tn.exh) { const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = type === 'v8' ? 180 : 260; pk.Q.value = 1.1; pk.gain.value = 1.8 * tn.exh; node.connect(pk); node = pk; } // grondement de ligne
    node.connect(this.out);
    this.layers = [];
    // VRAI-SON : enregistrement réel du moteur (sons.js) ; sinon couches procédurales
    const RS = window.RealSounds, setName = RS && RS.setFor(spec); this.real = !!setName; this.dead = false;
    if (setName) RS.loadSet(ctx, setName).then(r => { if (this.dead) return; if (r) this.ge = new RS.GrainEngine(ctx, this.tone, r.set, r.buf); else { this.real = false; this.buildLayers(); } });
    else this.buildLayers();
    if (RS) { const F = RS.FX; this.fx = {};
      for (const k of ['pops', 'bov', 'turbo', 'shift', 'antilag']) if (F[k]) RS.buffer(ctx, F[k].file).then(b => { if (b) this.fx[k] = b; }); }
    const nb = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noise = nb;
    // admission : souffle d'aspiration (filtre conique / cornets), monte avec la charge et le régime
    if (!this.real && (tn.adm || tn.turbo || tn.ic)) {
      const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; const f = this.admF = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.6 + tn.adm; f.frequency.value = 400;
      const g = this.admG = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(); this.admS = s;
      this.admK = 0.05 * tn.adm + 0.02 * tn.ic + 0.015 * tn.turbo;
    }
    // turbo : sifflement + soupape de décharge (plus gros turbo = sifflement plus grave et plus fort)
    this.turbo = !!spec.turbo;
    if (this.turbo && !this.real) {
      this.wh = ctx.createOscillator(); this.wh.type = 'sine'; this.wh.frequency.value = 3000;
      this.whG = ctx.createGain(); this.whG.gain.value = 0; this.wh.connect(this.whG); this.whG.connect(this.out); this.wh.start();
      this.whK = 0.035 * (1 + 0.55 * tn.turbo + 0.2 * tn.ic); this.whF = 1800 - 280 * tn.turbo; this.whS = 4200 - 500 * tn.turbo;
    }
    // boîte à crabots (pignons droits) : sifflement mécanique proportionnel au régime
    if (tn.box >= 2 && !this.real) { this.gw = ctx.createOscillator(); this.gw.type = 'triangle'; this.gwG = ctx.createGain(); this.gwG.gain.value = 0; this.gw.connect(this.gwG); this.gwG.connect(this.out); this.gw.start(); }
    this.boost = 0; this.prevThr = 0; this.popT = 0; this.pRpm = 0;
    this.vol = prof.vol * tn.loud;
    this.bf = new Backfire(tn); this.popQ = []; // pétarades à afficher (flammes.js les consomme)
  }
  buildLayers() {
    const ctx = this.ctx, prof = this.prof, tn = this.tn;
    let seed = 1;
    for (const r of this.rpms) for (const on of [true, false]) {
      const src = ctx.createBufferSource(); src.buffer = makeLayer(ctx, prof, r, on, 1234 + seed++ * 77, tn.open); src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(this.tone); src.start(ctx.currentTime + Math.random() * 0.05);
      this.layers.push({ src, g, rpm: r, on });
    }
  }
  burst(freq, q, dur, gain, type, when) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(), t = when || c.currentTime; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.05);
  }
  backfire(k) { // détonation dans la ligne : coup sourd + claquement sec (plus fort avec une ligne libre)
    const o = 1 + 0.35 * this.tn.exh, RS = window.RealSounds;
    if (this.fx && this.fx.pops) { const P = RS.FX.pops; RS.oneShot(this.ctx, this.out, this.fx.pops, k > 0.55 ? P.big : P.small, (k > 0.55 ? 0.9 : 0.6) * Math.min(1.2, k + 0.3) * o); return; }
    if (this.real) return;
    this.burst(140 + Math.random() * 160, 1.1, 0.07 + 0.06 * k, 0.75 * k * o, 'lowpass');
    this.burst(1800 + Math.random() * 1500, 0.7, 0.025 + 0.02 * k, 0.35 * k * o, 'highpass');
  }
  update(rpm, thr, dt, active, master) {
    const t = this.ctx.currentTime;
    if (!active) { this.lastRpm=null; if(this.ge)this.ge.update(0,0,false); this.out.gain.setTargetAtTime(0, t, 0.08); this.popQ.length = 0; return; }
    // Lisser la consigne sonore uniquement. Les tours moteur physiques restent inchangés.
    const target=clamp(Number.isFinite(rpm)?rpm:this.spec.idle||900,450,this.red*1.08);
    const tau=target < (this.lastRpm || 0) ? .042 : .027;
    rpm=this.lastRpm=this.lastRpm==null?target:this.lastRpm+(target-this.lastRpm)*(1-Math.exp(-clamp(dt,.001,.12)/tau));
    this.out.gain.setTargetAtTime(0.32 * this.vol * master, t, 0.05);
    const load = clamp(thr, 0, 1), tn = this.tn, red = this.spec.redline;
    // poids des couches : interpolation entre les deux régimes encadrants, et entre charge / lever de pied
    const R = this.rpms; let i = 0; while (i < R.length - 2 && rpm > R[i + 1]) i++;
    const x = clamp((rpm - R[i]) / (R[i + 1] - R[i]), 0, 1);
    if (this.ge) this.ge.update(rpm, load, true);
    for (const L of this.layers) {
      const k = this.rpms.indexOf(L.rpm); let w = k === i ? Math.cos(x * Math.PI / 2) : k === i + 1 ? Math.sin(x * Math.PI / 2) : 0;
      w *= L.on ? 0.35 + 0.65 * load : 1 - load * 0.9;
      L.g.gain.setTargetAtTime(w * (L.on ? 1 : 0.7 + 0.15 * tn.exh), t, 0.03);
      L.src.playbackRate.setTargetAtTime(clamp(rpm / L.rpm, 0.3, 3), t, 0.015);
    }
    this.tone.frequency.setTargetAtTime(this.real ? 4500 + load * 9000 + tn.open * 3000 : 1400 + load * 5000 + rpm * 0.3 + tn.open * 900, t, 0.05);
    if (this.admG) { this.admF.frequency.setTargetAtTime(260 + rpm * 0.09 + this.boost * 400, t, 0.05);
      this.admG.gain.setTargetAtTime(this.admK * load * (0.3 + 0.7 * clamp(rpm / red, 0, 1)), t, 0.04); }
    if (this.gw) { this.gw.frequency.setTargetAtTime(rpm / 60 * 19, t, 0.03); this.gwG.gain.setTargetAtTime(0.004 + 0.012 * clamp(rpm / red, 0, 1) * (0.4 + 0.6 * load), t, 0.05); }
    if (this.turbo) {
      const target = load * clamp((rpm - red * (0.3 + 0.06 * tn.turbo)) / (red * 0.35), 0, 1);
      this.boost += (target - this.boost) * Math.min(1, dt * (target > this.boost ? 2.2 / (1 + 0.25 * tn.turbo) : 6));
      if (this.wh) { this.wh.frequency.setTargetAtTime(this.whF + this.boost * this.whS + rpm * 0.25, t, 0.05); this.whG.gain.setTargetAtTime(this.boost * this.whK, t, 0.05); }
      else if (this.fx && this.fx.turbo) { // sifflement réel : boucle prise dans un enregistrement de turbo
        if (!this.tl) { const F = window.RealSounds.FX.turbo; this.tl = window.RealSounds.loopNode(this.ctx, this.out, this.fx.turbo, F.loop[0], F.loop[1]); }
        this.tl.g.gain.setTargetAtTime(this.boost * 0.35 * (1 + 0.45 * tn.turbo + 0.15 * tn.ic), t, 0.06); this.tl.s.playbackRate.setTargetAtTime(0.7 + this.boost * 0.5 + rpm / red * 0.25 - 0.05 * tn.turbo, t, 0.06); }
      if (this.prevThr > 0.6 && thr < 0.2 && this.boost > 0.45 && this.fx && this.fx.bov) window.RealSounds.oneShot(this.ctx, this.out, this.fx.bov, window.RealSounds.FX.bov.s, (0.5 + 0.15 * tn.turbo + 0.1 * tn.ic) * this.boost, 1.08 - 0.06 * tn.turbo);
      else if (this.prevThr > 0.6 && thr < 0.2 && this.boost > 0.45 && !this.real) {
        if (tn.turbo >= 2 && !tn.al) { for (let n = 0; n < 5; n++) this.burst(900 + n * 60, 2, 0.05, 0.16 * this.boost * (1 - n * 0.15), 'bandpass', t + n * 0.065); } // flutter du compresseur (« stututu »)
        else this.burst(2600 - 250 * tn.turbo, 0.8, 0.35 + 0.08 * tn.turbo, (0.18 + 0.06 * tn.turbo + 0.04 * tn.ic) * this.boost); // pschiit
      }
    }
    if (tn.al && this.fx && this.fx.antilag) { const F = window.RealSounds.FX.antilag;
      if (!this.alN) this.alN = window.RealSounds.loopNode(this.ctx, this.out, this.fx.antilag, F.loop[0], F.loop[1]);
      this.alN.g.gain.setTargetAtTime(thr < 0.25 && rpm > red * 0.4 ? 0.35 : 0, t, thr < 0.25 ? 0.04 : 0.08); }
    // pas de passage : petit claquement mécanique de la boîte (crabots = sec)
    const G = window.__game, pl = G && (G.au?.cityCar || G.player), own = pl && pl.spec === this.spec;
    const gear = own ? pl.gear : 0, thrRaw = own && pl.inp ? (pl.gear === -1 ? pl.inp.brk : pl.inp.thr) : thr;
    if (own && this.pGear && gear !== this.pGear && gear > 0 && this.fx && this.fx.shift) window.RealSounds.oneShot(this.ctx, this.out, this.fx.shift, window.RealSounds.FX.shift.s, tn.box >= 2 ? 0.6 : 0.3);
    else if (own && this.pGear && gear !== this.pGear && gear > 0 && !this.real) this.burst(tn.box >= 2 ? 3200 : 1500, 1.5, tn.box >= 2 ? 0.03 : 0.05, tn.box >= 2 ? 0.12 : 0.05, 'bandpass');
    this.pGear = gear;
    // pétarades (lever de pied, passages, anti-lag, rupteur) : le son, et la file pour les flammes
    const FLc = window.Flammes && window.Flammes.cfg, popsOK = !FLc || !!FLc(this.spec);
    for (const ev of this.bf.update(rpm, red, thrRaw, own ? gear : 1, dt)) { if (!popsOK) continue; this.backfire(ev.k); this.popQ.push(ev); if (this.popQ.length > 12) this.popQ.shift(); }
    // petits crépitements de fond au lever de pied à haut régime
    this.popT -= dt;
    const FLm = window.Flammes && window.Flammes.FL, crack = !this.real || tn.exh >= 1 || tn.al || !FLm || FLm[this.spec.id];
    if (crack && thr < 0.1 && rpm > red * 0.55 && this.popT <= 0 && Math.random() < dt * (this.spec.cat === 'rally' || this.spec.cat === 'drift' ? 9 : 4) * (this.real ? 0.25 : 1) * (1 + 0.5 * tn.exh)) {
      if (!popsOK) { this.popT = 0.5; } else if (this.fx && this.fx.pops) { window.RealSounds.oneShot(this.ctx, this.out, this.fx.pops, window.RealSounds.FX.pops.small, 0.3 * (1 + 0.3 * tn.exh)); this.popQ.push({ k: 0.35, kind: 'crackle' }); }
      else if (!this.real) this.burst(180 + Math.random() * 220, 1.2, 0.06 + Math.random() * 0.06, 0.5 * (1 + 0.2 * tn.exh), 'lowpass');
      this.popT = this.real ? 0.25 : 0.05; }
    this.prevThr = thr;
  }
  dispose() { this.dead = true; if (this.ge) this.ge.dispose(); if (this.tl) try { this.tl.s.stop(); } catch (e) {} if (this.alN) try { this.alN.s.stop(); } catch (e) {} for (const L of this.layers) { try { L.src.stop(); } catch (e) {} } for (const o of [this.wh, this.gw, this.admS]) if (o) try { o.stop(); } catch (e) {} this.out.disconnect(); this.popQ.length = 0; }
}

// pétarade d'une autre voiture (IA, adversaire en ligne) : atténuée par la distance
function popAt(ctx, dest, noise, k, dist) {
  if (!ctx || !noise || dist > 90) return; const a = k / (1 + (dist / 12) ** 2); if (a < 0.02) return;
  const t = ctx.currentTime, mk = (fr, q, dur, gain, type) => { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = fr; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05); };
  mk(160 + Math.random() * 140, 1.1, 0.09, 0.5 * a, 'lowpass'); mk(2200, 0.7, 0.03, 0.2 * a, 'highpass');
}

// écoute au garage : démarrage, montées en régime, lever de pied (pour entendre les pièces montées)
let prev = null;
function preview(spec) {
  if (!spec) return null;
  const G = window.__game, AU = G && G.au;
  let ctx = AU && AU.ctx, dest = AU && AU.master;
  if (!ctx) { ctx = prev && prev.ctx || new (window.AudioContext || window.webkitAudioContext)(); dest = ctx.destination; }
  if (ctx.state === 'suspended') ctx.resume();
  if (prev && prev.snd) { clearInterval(prev.iv); prev.snd.dispose(); }
  const snd = new EngineSound(ctx, dest, spec), idle = spec.idle || 900, red = spec.redline;
  snd.bf.tn = Object.assign({}, snd.tn); // pas de lecture du joueur en course
  // scénario : ralenti 1,2 s → coup de gaz → ralenti → montée au rupteur → lever de pied (pétarades)
  const plan = [[0, idle, 0], [1.2, idle, 0], [1.35, red * 0.75, 1], [1.7, idle * 1.3, 0], [2.6, idle, 0], [4.4, red * 0.99, 1], [4.9, red * 0.99, 1], [5.0, red * 0.7, 0], [6.4, idle, 0], [7.4, idle, 0]];
  const t0 = performance.now(); let last = t0, rpm = idle;
  const st = prev = { ctx, snd, iv: 0 };
  st.iv = setInterval(() => {
    const now = performance.now(), T = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
    let j = 0; while (j < plan.length - 2 && T > plan[j + 1][0]) j++;
    const [ta, ra, th] = plan[j], [tb, rb] = plan[j + 1], f = clamp((T - ta) / Math.max(0.01, tb - ta), 0, 1);
    const target = ra + (rb - ra) * (th ? Math.pow(f, 0.8) : 1 - Math.pow(1 - f, 2)); rpm += (target - rpm) * Math.min(1, dt * 14);
    snd.update(rpm, th, dt, T < plan[plan.length - 1][0], 1);
    if (T > plan[plan.length - 1][0] + 0.5) { clearInterval(st.iv); snd.dispose(); if (prev === st) prev.snd = null; }
  }, 16);
  return snd;
}


// bouton « Écouter le moteur » : dans le garage (à côté de « Préparer la voiture ») et dans l'atelier capot ouvert
function curSpec() { const G = window.__game; let c = null; try { const s = G && G.sel && G.sel(); c = s && s.car; } catch (e) {} if (!c) return null;
  return window.Tuning && Tuning.spec ? Tuning.spec(c) : c; }
function listenBtn(cls) { const b = document.createElement('button'); b.className = cls || ''; b.textContent = '🔊 Écouter le moteur'; b.title = 'Ralenti, coups de gaz et lever de pied avec les pièces montées';
  b.onclick = e => { e.stopPropagation(); const sp = curSpec(); if (sp) preview(sp); }; return b; }
function hook() {
  const box = document.getElementById('tuneBox'); if (box && !box.querySelector('.snd-listen')) { const b = listenBtn('snd-listen'); const o = document.getElementById('tuOpen'); if (o) o.after(b); else box.appendChild(b); }
  const at = document.querySelector('#atl .a-top'); if (at && !at.querySelector('.snd-listen')) { const b = listenBtn('a-back snd-listen'); b.style.marginLeft = '10px'; at.appendChild(b); }
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => { hook(); new MutationObserver(hook).observe(document.body, { childList: true }); });
else { hook(); new MutationObserver(hook).observe(document.body, { childList: true }); }

window.EngineSound = { EngineSound, PROFILES, Backfire, tuneProfile, popAt, preview };
})();
