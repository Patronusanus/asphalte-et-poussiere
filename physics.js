// Asphalte & Poussière — physique de véhicule (corps rigide 6 degrés de liberté, 4 roues indépendantes)
// Repère carrosserie : x = gauche, y = haut, z = avant. Origine = centre de gravité.
(function () {
'use strict';
const G = 9.81, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const RATIOS = [3.4, 2.2, 1.62, 1.28, 1.05, 0.88];
const REV_RATIO = -3.3;
// ---- modèle de pneu (inspiré des tyres.ini d'Assetto Corsa et des ground models de BeamNG) ----
const FZ0 = 3500;    // charge de référence (N) pour un pneu de 225 mm
const LS_EXP = 0.8;  // sensibilité à la charge : mu ∝ (Fz/Fz0)^(LS-1) → une voiture lourde, ou une roue très chargée, adhère moins par kilo
const FALL_SPD = 1.1; // vitesse de chute après le pic (FALLOFF_SPEED)
const T_OPT = 85, T_AMB = 22; // température idéale de la bande de roulement (°C)
// courbe normalisée : s = 1 au pic ; avant le pic, forme de Pacejka (C = 1.4) ; après, chute vers le niveau de glisse L
function tyreCurve(s, L) { return s <= 1 ? Math.sin(1.4 * Math.atan(2.07 * s)) / 0.99996 : L + (1 - L) / (1 + FALL_SPD * (s - 1) * (s - 1)); }
const DIMS = { // longueur, largeur, hauteur caisse, hauteur toit (utilisé pour la carrosserie et les collisions)
  coupe: [4.35, 1.78, 0.62, 1.28], muscle: [4.7, 1.92, 0.68, 1.32], gt: [4.55, 1.94, 0.6, 1.24], super: [4.5, 2.0, 0.55, 1.12],
  sedan: [4.7, 1.84, 0.68, 1.42], hatch: [4.0, 1.77, 0.66, 1.45], mid: [4.05, 1.78, 0.6, 1.18], roadster: [3.95, 1.74, 0.6, 1.0],
  rally: [4.05, 1.84, 0.72, 1.48], rallysedan: [4.55, 1.84, 0.72, 1.45]
};

// Vecteurs légers (objets réutilisés, aucune allocation par pas de simulation)
function v3(x = 0, y = 0, z = 0) { return { x, y, z }; }
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function cross(a, b, o) { const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x; o.x = x; o.y = y; o.z = z; return o; }
function norm(a) { const l = Math.hypot(a.x, a.y, a.z) || 1; a.x /= l; a.y /= l; a.z /= l; return a; }
// quaternion {x,y,z,w} -> vecteur tourné
function qrot(q, x, y, z, o) {
  const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
  o.x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y; o.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z; o.z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x; return o;
}

// rayon de roue à partir d'une taille de pneu « 225/45R17 »
function tireWidth(t) { const m = /(\d+)\/(\d+)/.exec(t || ''); return m ? [+m[1], +m[2]] : [215, 50]; }
function tireRadius(t) { const m = /(\d+)\/(\d+)\s*Z?R\s*(\d+)/i.exec(t || ''); return m ? (m[3] * 25.4 / 2 + m[1] * m[2] / 100) / 1000 : 0; }
// courbe de couple pleine charge (Nm vilebrequin) : points fournis ou reconstruits depuis les valeurs constructeur
function buildCurve(spec) {
  if (spec.curve && spec.curve.length > 1) return spec.curve.slice().sort((a, b) => a[0] - b[0]);
  if (!spec.torque) return null;
  const Tp = spec.torque, rT = spec.torqueRpm || spec.powerRpm * 0.65, rP = spec.powerRpm || spec.redline * 0.88, red = spec.redline;
  const TatP = Math.min(Tp, spec.hp * 745.7 / (rP * TAU / 60)), turbo = !!spec.turbo;
  const rT2 = Math.min(rP - 200, spec.torqueRpm2 || (turbo ? rT + (rP - rT) * 0.45 : rT + 150));
  const pts = [[800, Tp * (turbo ? 0.42 : 0.62)]];
  if (turbo) pts.push([Math.max(1200, rT * 0.72), Tp * 0.72]);
  else pts.push([rT * 0.6, Tp * 0.86]);
  pts.push([rT, Tp], [rT2, Tp * (turbo ? 1 : 0.99)], [rP, TatP], [red, TatP * 0.9], [red + 600, TatP * 0.5]);
  return pts;
}
function carParams(spec) {
  const d = DIMS[spec.style], cat = spec.cat, st = spec.style;
  const mid = st === 'mid' || st === 'super';
  const fw = spec.fw ? spec.fw : spec.drive === 'FWD' ? 0.62 : mid ? 0.42 : spec.drive === 'AWD' ? 0.56 : 0.53;
  const rally = cat === 'rally';
  const P = {
    L: spec.Lm || d[0], W: spec.Wm || d[1], Hb: d[2], Hr: d[3], wb: spec.wb, fw,
    h: spec.cgH ? spec.cgH : rally ? 0.52 : st === 'super' ? 0.42 : st === 'sedan' || st === 'muscle' ? 0.5 : 0.46,
    tw: spec.track || d[1] - 0.24, R: tireRadius(spec.tire) || spec.tireR || 0.33, travel: rally ? 0.34 : 0.2,
    fHz: rally ? [1.5, 1.55] : st === 'super' ? [2.3, 2.4] : cat === 'drift' ? [2.0, 2.2] : [1.85, 1.95],
    arb: rally ? [0.9, 0.65] : cat === 'drift' ? [0.5, 0.5] : spec.drive === 'FWD' ? [0.45, 0.85] : [0.65, 0.4], // traction : barre arrière raide (l'arrière travaille, lift-off possible)
    lsd: spec.drive === 'FWD' ? 0.25 : cat === 'drift' ? 0.75 : rally ? 0.55 : cat === 'touge' ? 0.5 : 0.35,
    split: spec.drive === 'RWD' ? 0 : spec.drive === 'FWD' ? 1 : (spec.split != null ? spec.split : 0.4),
    damp: rally ? [0.62, 1.05, 0.09] : [0.3, 0.55, 0], // RALLYE-SUSP : [bosse, détente, vitesse de coude m/s] amortisseurs dégressifs en rallye
    bias: rally ? 0.6 : 0.65,
    CdA: spec.CdA ? spec.CdA : st === 'super' || st === 'gt' ? 0.66 : rally ? 0.8 : 0.72,
    ClA: st === 'super' ? 0.95 : st === 'gt' ? 0.5 : spec.wing > 1 ? 0.45 : spec.wing ? 0.25 : 0.12
  };
  if (spec.tuneP) spec.tuneP(P); /*TUNE-P*/ // pièces de tuning (tuning.js)
  return P;
}

class Car {
  constructor(spec, color, isPlayer) {
    this.spec = spec; this.color = color; this.isPlayer = isPlayer;
    const P = this.P = carParams(spec);
    const m = this.m = spec.kg + 75; this.L = P.wb;
    this.a = P.wb * (1 - P.fw); this.b = P.wb - this.a; // CG -> essieu avant / arrière
    const Lb = P.L, Wb = P.W, Hb = 1.25;
    this.I = v3(m / 12 * (Lb * Lb + Hb * Hb) * 0.85, m / 12 * (Lb * Lb + Wb * Wb) * 0.85, m / 12 * (Wb * Wb + Hb * Hb) * 0.75); // tangage, lacet, roulis
    // moteur
    this.gears = spec.gears || RATIOS; this.nG = this.gears.length;
    this.Pw = spec.hp * 745.7 * 0.9; this.red = spec.redline; this.idle = spec.idle || 900; this.Ie = spec.inertia || 0.16;
    this.curve = buildCurve(spec); this.eta = 1; // les pertes de transmission sont appliquées à la sortie de boîte
    let v = 50; for (let k = 0; k < 40; k++) v = Math.cbrt(Math.max(1, this.Pw - m * G * 0.013 * v) / (0.6 * P.CdA));
    this.vmaxAero = v;
    this.final = spec.final || (this.red * TAU / 60) * P.R / (v * 1.03 * this.gears[this.nG - 1]);
    if (this.curve) { this.Tk = Math.max(...this.curve.map(c => c[1])) * this.eta; this.vmax = Math.min(v, this.red * TAU / 60 * P.R / (this.gears[this.nG - 1] * this.final)); }
    else { this.vmax = v; const wr = this.red * TAU / 60; let mp = 0; for (let x = 0.05; x <= 1; x += 0.01) mp = Math.max(mp, this.tshape(x) * x * wr); this.Tk = this.Pw / mp; }
    this.Tbmax = 1.35 * m * G * P.R;
    this.rearStiff = spec.cat === 'drift' ? 0.74 : spec.drive === 'FWD' ? 0.8 : 0.72; this.rearGrip = spec.cat === 'drift' ? 1.04 : 1.04; // couple de freinage total
    // pneus : largeur et flanc (avant/arrière) → charge de référence et angle de pic
    this.TMU = ((typeof window !== 'undefined' && window.GAME_DATA && window.GAME_DATA.TYRE_MU) || 1.22) * 1.06; // +6 % d'adhérence (demande de Lucas, 2026-12-11)
    const tyF = tireWidth(spec.tireF || spec.tire), tyR = tireWidth(spec.tire);
    // roues : 0 AVG, 1 AVD, 2 ARG, 3 ARD
    this.wheels = [];
    for (let i = 0; i < 4; i++) {
      const front = i < 2, left = i % 2 === 0, mc = m * G * (front ? P.fw : 1 - P.fw) / 2 / G;
      const fhz = P.fHz[front ? 0 : 1], k = (TAU * fhz) ** 2 * mc, xs = mc * G / k;
      const cc = 2 * Math.sqrt(k * mc);
      this.wheels.push({ i, front, left, k, cb: cc * P.damp[0], cr: cc * P.damp[1], dk: P.damp[2], arb: k * P.arb[front ? 0 : 1], xs,
        hp: v3((left ? 1 : -1) * P.tw / 2, P.R - P.h + (P.travel - xs), front ? this.a : -this.b),
        x: xs, xPrev: xs, ext: P.travel - xs, contact: true, omega: 0, kappa: 0, ta: 0, mu: 1.2, Fz: mc * G, Fx: 0, Fy: 0, s: 0, steer: 0,
        Iw: front && P.split === 0 ? 1.0 : 1.4, drive: front ? P.split : 1 - P.split, hint: { x: 0, z: 0, ti: 0 }, dirt: 0, absT: 0, pc: v3(), vlong: 0,
        Fz0: FZ0 * (front ? tyF : tyR)[0] / 225, Fzs: mc * G, pa: Math.pow((front ? tyF : tyR)[1] / 45, 0.3), T: T_AMB + 45, tg: 1, slipV: 0 });
    }
    // points de collision de caisse
    this.corners = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [0, 1]) this.corners.push({ p: v3(sx * P.W / 2, sy ? P.Hr - P.h - 0.05 : 0.22 - P.h, sz * P.L / 2 * 0.96), hint: { x: 0, z: 0, ti: 0 } });
    const yb = 0.35 - P.h; this.solidPts = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0], [0.5, 1], [-0.5, 1]]) this.solidPts.push(v3(sx * P.W / 2, yb, sz * P.L / 2 * 0.97));
    this.tmp = { a: v3(), b: v3(), c: v3(), d: v3(), e: v3(), f: v3(), g: v3(), h: v3() };
    if (spec.tuneC) spec.tuneC(this); /*TUNE-C*/
    this.place(0, 0, 0, 0);
  }
  fullTorque(rpm) { // couple pleine charge à la roue d'entrée de boîte (Nm)
    const c = this.curve; if (!c) return this.Tk * this.tshape(clamp(rpm, 0, this.red) / this.red);
    if (rpm <= c[0][0]) return c[0][1] * this.eta;
    for (let i = 1; i < c.length; i++) if (rpm <= c[i][0]) { const t = (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return (c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (t * t * (3 - 2 * t))) * this.eta; }
    return c[c.length - 1][1] * this.eta;
  }
  tshape(x) { return 0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, x / 0.85) * 0.75 + 0.15); }
  place(x, gy, z, yaw) {
    this.p = v3(x, gy + this.P.h + 0.02, z); this.v = v3(); this.w = v3();
    this.q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    this.F = v3(); this.T = v3();
    this.boost = 0; this.boostF = 1;
    for (const w of this.wheels) { w.x = w.xPrev = w.xs; w.ext = this.P.travel - w.xs; w.omega = 0; w.kappa = 0; w.ta = 0; w.s = 0; w.hint.ti = this.ti || 0; w.lx = undefined; }
    for (const c of this.corners) c.hint.ti = this.ti || 0;
    Object.assign(this, { gear: 1, rpm: this.idle, we: this.idle * TAU / 60, shiftT: 0, clutchLocked: false, steer: 0, brakeP: 0, tcF: 1, upsideT: 0,
      inp: { steer: 0, thr: 0, brk: 0, hb: 0 }, air: false, speed: 0, lon: 0, latv: 0, slipR: 0, slipF: 0, spin: 0, delta: 0, rev: false, revT: 0, hitV: 0 });
    this.updateAliases();
  }
  engineTorque(rpm, thr) {
    if (rpm > this.red) return -this.Tk * 0.15;
    const t = this.fullTorque(rpm) * thr * this.boostF;
    const fric = this.Tk * (0.06 + 0.2 * rpm / this.red) * (1 - thr); // frein moteur (pertes de pompage) : c'est lui qui déleste l'arrière au lever de pied
    return t - fric;
  }
  // env.ground(hint, x, z) -> { y, nx, ny, nz, mu, B, dirt, roll, wallD, lat, tx, tz } (objet réutilisé)
  step(dt, env, opt) {
    const P = this.P, m = this.m, q = this.q, p = this.p, v = this.v, w = this.w, t = this.tmp, inp = this.inp;
    const ex = qrot(q, 1, 0, 0, t.a), ey = qrot(q, 0, 1, 0, t.b), ez = qrot(q, 0, 0, 1, t.c);
    const F = this.F, T = this.T; F.x = 0; F.y = -m * G; F.z = 0; T.x = T.y = T.z = 0;
    const vlon = dot(v, ez), vleft = dot(v, ex), speed = Math.hypot(v.x, v.y, v.z);
    // ---- transfert de charge : part du poids sur chaque essieu par rapport à l'arrêt (1 = statique) ----
    { const W = this.wheels, sF = W[0].Fzs + W[1].Fzs, sR = W[2].Fzs + W[3].Fzs, tot = W[0].Fz + W[1].Fz + W[2].Fz + W[3].Fz;
      if (tot > 1) { const k = Math.min(1, dt * 30); this.loadF = lerp(this.loadF ?? 1, (W[0].Fz + W[1].Fz) / sF, k); this.loadR = lerp(this.loadR ?? 1, (W[2].Fz + W[3].Fz) / sR, k);
        this.loadFr = (W[0].Fz + W[1].Fz) / tot; this.loadL = (W[0].Fz + W[2].Fz) / tot; } }
    // ---- direction (crémaillère + aides) ----
    const lock = this.spec.lock, beta0 = vlon > 3 ? Math.atan2(vleft, vlon) : 0;
    // dérive « utile » : seulement quand l'arrière sort vers l'extérieur du virage (survirage). En virage serré à basse vitesse,
    // l'angle de dérive cinématique pointe vers l'intérieur : ce n'est pas une glisse, il ne faut pas contre-braquer.
    const beta = Math.sign(beta0) !== Math.sign(w.y) || Math.abs(w.y) < 0.05 ? beta0 : 0;
    // limite de braquage selon la vitesse (comme les jeux au clavier) : à fond de touche, on demande
    // juste l'angle qui exploite le pic d'adhérence des pneus avant, pas plus (évite le sous-virage/la perte d'adhérence)
    const muE = Math.max(0.5, (this.wheels[0].mu + this.wheels[1].mu) * 0.5 * this.spec.grip), vf = Math.max(vlon, 1);
    const apF = ((this.wheels[0].apk || 0.13) + (this.wheels[1].apk || 0.13)) * 0.5; // angle de dérive de pic des pneus avant (selon la surface)
    const fLd = Math.pow(clamp(this.loadF ?? 1, 0.5, 1.6), LS_EXP); // plus de charge à l'avant (freinage) = plus de braquage utile, moins à l'accélération
    const dGrip = P.wb * muE * fLd * G / (vf * vf) + apF * 0.65 / (1 + vf / 60);
    let maxS = opt.analog ? Math.min(lock / (1 + Math.max(0, vlon) / 45), Math.max(dGrip * 1.6, 0.06)) : Math.min(lock, dGrip * 1.3); /*DIR-DIRECTE*/
    if (inp.hb) maxS = Math.max(maxS, Math.min(lock, lock * 12 / Math.max(12, vf))); // frein à main : on peut braquer franchement pour pivoter
    // contre-braquage : on autorise l'angle de dérive en plus dans le sens de la glisse
    if (Math.sign(-inp.steer) === Math.sign(beta) && Math.abs(beta) > 0.04) maxS = Math.min(lock, maxS + Math.abs(beta) * 1.1);
    let tgt = inp.steerAbs != null ? clamp(inp.steerAbs, -lock, lock) : -inp.steer * maxS; this.drvSteer = tgt; // l'IA donne directement un angle
    if (opt.assist > 0) tgt += Math.sign(beta) * Math.max(0, Math.abs(beta) - (opt.assist >= 1 ? 0.1 : 0.16)) * (opt.assist >= 1 ? 0.45 : 0.25); // petit coup de main : c'est au joueur de contre-braquer
    tgt = clamp(tgt, -lock, lock);
    const rate = (opt.analog ? 6 : (opt.assist > 0 && Math.abs(beta) > 0.12 ? 8 : this.isPlayer ? 5 + 4 / (1 + Math.max(0, vlon) / 15) : 3.2 + 2.8 / (1 + Math.max(0, vlon) / 15))) * dt; /*DIR-CREM*/ this.steer += clamp(tgt - this.steer, -rate, rate); this.delta = this.steer;
    // ---- pédales ----
    let thr = inp.thr, brk = inp.brk;
    // marche arrière : à l'arrêt, frein maintenu = marche arrière (comme la plupart des jeux)
    if (this.gear === -1) { const tt = thr; thr = brk; brk = tt; if (inp.thr > 0.1 && vlon > -0.5) this.gear = 1; }
    else if (this.auto && inp.brk > 0.1 && inp.thr < 0.05 && Math.abs(vlon) < 0.6) { this.revT += dt; if (this.revT > 0.35) { this.gear = -1; this.revT = 0; } } else this.revT = 0;
    this.rev = this.gear === -1;
    this.brakeP += clamp(brk - this.brakeP, -dt * 8, dt * (opt.analog ? 20 : 6));
    // le joueur veut-il glisser ? (il contre-braque, ou tire le frein à main) — sinon l'ESP rattrape la voiture
    this.driftT = inp.hb > 0 ? 1.3 : Math.max(0, (this.driftT || 0) - dt); // un coup de frein à main = dérive voulue pendant un moment
    const intent = opt.drift || this.driftT > 0 || (Math.sign(this.drvSteer) === Math.sign(beta) && Math.abs(this.drvSteer) > 0.015 && Math.abs(beta) > 0.05);
    // une dérive commencée exprès reste « voulue » tant qu'elle dure (on peut alors remettre les gaz et braquer dans le virage)
    if (intent) this.driftHold = 0.5; else if (this.wantDrift && Math.abs(beta) > 0.07 && !inp.brk) this.driftHold = 0.5; else this.driftHold = Math.max(0, (this.driftHold || 0) - dt);
    this.wantDrift = intent || this.driftHold > 0;
    if (opt.assist > 0 && !this.wantDrift && !this.rev && Math.abs(beta) > 0.1) thr *= clamp(1 - (Math.abs(beta) - 0.1) * (opt.assist >= 1 ? 5 : 3), 0.15, 1);
    if (opt.assist > 0 && P.split < 1 && !this.rev) { const lt = (opt.assist >= 1 ? 0.45 : 0.65) + (this.wantDrift ? 0.2 : 0); if (Math.abs(beta) > lt) thr *= clamp(1 - (Math.abs(beta) - lt) * 3, 0.35, 1); } // limiteur d'angle : on dose les gaz à la place du joueur
    this.thrPre = thr;
    if (this.tc && !this.rev) { const sl = Math.max(this.drivenSlip || 0, 0), slOk = this.wantDrift ? 0.5 : 0.13; const tk = clamp(1 - (sl - slOk) * (this.wantDrift ? 2.5 : 4), this.wantDrift ? 0.5 : 0.2, 1); this.tcF = lerp(this.tcF, tk, tk < this.tcF ? 0.3 : 0.02); thr *= this.tcF; } // en dérive voulue, l'antipatinage laisse patiner
    this.thrEff = thr;
    // ---- suspensions et pneus ----
    let contacts = 0; const tw = P.tw;
    for (const wh of this.wheels) {
      const hpw = qrot(q, wh.hp.x, wh.hp.y, wh.hp.z, t.d); hpw.x += p.x; hpw.y += p.y; hpw.z += p.z;
      const g = env.ground(wh.hint, hpw.x, hpw.z);
      const cosn = Math.max(ey.x * g.nx + ey.y * g.ny + ey.z * g.nz, 0.25);
      const dist = (hpw.y - g.y) * g.ny / cosn - P.R; // distance du point d'ancrage au sol, le long de la suspension
      wh.xPrev = wh.x;
      if (dist < P.travel) { wh.x = P.travel - Math.max(dist, -0.1); wh.contact = true; contacts++; } else { wh.x = 0; wh.contact = false; }
      wh.ext = P.travel - Math.min(wh.x, P.travel); wh.g = g; wh.dirt = g.dirt;
      wh.mu = g.mu * this.TMU; wh.roll = g.roll;
    }
    for (let ax = 0; ax < 2; ax++) { const L = this.wheels[ax * 2], R = this.wheels[ax * 2 + 1]; const d = (L.contact ? L.x : 0) - (R.contact ? R.x : 0); L.arbF = L.arb * d; R.arbF = -R.arb * d; }
    // braquage Ackermann
    const sd = this.steer;
    if (Math.abs(sd) > 1e-4) { const Rt = P.wb / Math.tan(Math.abs(sd)); const inner = Math.atan(P.wb / (Rt - tw / 2)), outer = Math.atan(P.wb / (Rt + tw / 2));
      this.wheels[0].steer = Math.sign(sd) * (sd > 0 ? inner : outer); this.wheels[1].steer = Math.sign(sd) * (sd > 0 ? outer : inner); }
    else this.wheels[0].steer = this.wheels[1].steer = 0;
    // l'arrière délesté (freinage, lever de pied) perd de sa stabilité : c'est ce qui fait pivoter la voiture en trail braking / lift-off ;
    // chargé (accélération), il devient plus stable — sauf si on dépasse son adhérence avec les gaz (power-over)
    const rr0 = clamp(this.loadR ?? 1, 0.6, 1.25); this.rLd = Math.pow(rr0, 0.35); this.rearStiffE = Math.min(1, this.rearStiff / Math.pow(rr0, 0.6));
    let slipF = 0, slipR = 0;
    const rr = t.e, fw = t.f, lt = t.g, vc = t.h;
    for (const wh of this.wheels) {
      if (!wh.contact) { wh.Fx = wh.Fy = 0; wh.Fz = 0; wh.s = 0; wh.kappa *= 0.9; wh.ta *= 0.9; continue; }
      const g = wh.g;
      const xd = (wh.x - wh.xPrev) / dt;
      const cd = xd > 0 ? wh.cb : wh.cr, axd = Math.abs(xd); // amortisseur dégressif : au-delà du coude, pente réduite à 35 %
      let Fs = wh.k * wh.x + (wh.dk && axd > wh.dk ? Math.sign(xd) * cd * (wh.dk + (axd - wh.dk) * 0.35) : cd * xd) + (wh.arbF || 0);
      const bs = P.travel - 0.025; if (wh.x > bs) Fs += wh.k * 12 * (wh.x - bs) + wh.cr * 2 * Math.max(xd, 0);
      Fs = Math.max(0, Fs); wh.Fz = Fs;
      // point de contact
      const hpw = qrot(q, wh.hp.x, wh.hp.y - wh.ext - P.R, wh.hp.z, wh.pc); hpw.x += p.x; hpw.y += p.y; hpw.z += p.z;
      rr.x = hpw.x - p.x; rr.y = hpw.y - p.y; rr.z = hpw.z - p.z;
      // directions de la roue projetées sur le sol
      const cs = Math.cos(wh.steer), sn = Math.sin(wh.steer);
      fw.x = ez.x * cs + ex.x * sn; fw.y = ez.y * cs + ex.y * sn; fw.z = ez.z * cs + ex.z * sn;
      const fn = fw.x * g.nx + fw.y * g.ny + fw.z * g.nz; fw.x -= g.nx * fn; fw.y -= g.ny * fn; fw.z -= g.nz * fn; norm(fw);
      lt.x = g.ny * fw.z - g.nz * fw.y; lt.y = g.nz * fw.x - g.nx * fw.z; lt.z = g.nx * fw.y - g.ny * fw.x; // gauche
      cross(w, rr, vc); vc.x += v.x; vc.y += v.y; vc.z += v.z;
      const vl = dot(vc, fw), vy = dot(vc, lt); wh.vlong = vl;
      // glissements avec longueur de relaxation (stable à basse vitesse)
      const av = Math.max(Math.abs(vl), 0.6), sig = 0.32;
      wh.kappa += ((wh.omega * P.R - vl) - av * wh.kappa) / sig * dt;
      wh.ta += (vy - av * wh.ta) / (sig * 1.4) * dt;
      wh.kappa = clamp(wh.kappa, -1.5, 3); wh.ta = clamp(wh.ta, -3, 3);
      // ---- pneu : adhérence selon la surface, la charge (donc le poids et les transferts), la largeur et la température ----
      const dirtCar = g.dirt ? this.spec.dirt : 1, Fzr = clamp(Fs / wh.Fz0, 0.15, 3);
      let mu = this.TMU * g.mu * this.spec.grip * dirtCar * Math.pow(Fzr, LS_EXP - 1) * wh.tg * (typeof window !== 'undefined' && window.__wetMu ? window.__wetMu[g.dirt ? 1 : 0] : 1); /*DECOR-METEO*/
      if (!wh.front) mu *= this.rearGrip * this.rLd;
      // pic : ~7,5° et ~10 % de glissement sur le dur, bien plus tard sur terre/sable (le pneu laboure) ; un flanc haut est plus progressif
      const kpk = 0.1 * g.pk, apk = 0.13 * g.pa * wh.pa * (wh.front ? 1 : this.rearStiffE) * (0.85 + 0.15 * Math.sqrt(Fzr));
      wh.apk = apk; const sx = wh.kappa / kpk, sy = wh.ta / apk, s = Math.hypot(sx * 0.85, sy); wh.s = s;
      const vsx = wh.omega * P.R - vl, vsl = Math.hypot(vsx, vy); wh.slipV = vsl;
      const Lf = g.slide * (1 - 0.15 * vsl / (vsl + g.vs)); // frottement de glisse qui baisse avec la vitesse de glissement (Stribeck)
      let Fx = 0, Fy = 0;
      if (s > 1e-5) { const Ft = mu * Fs * tyreCurve(s, Lf); Fx = Ft * sx * 0.85 / s * 1.1; Fy = -Ft * sy / s; }
      // température : la glisse chauffe la bande de roulement, la carcasse chauffe en roulant, l'air refroidit
      wh.T += ((Math.abs(Fx * vsx) + Math.abs(Fy * vy)) * 1.15e-4 + Fs * Math.abs(vl) * 3.2e-5 * (g.dirt ? 0.6 : 1) - (wh.T - (this.amb ?? T_AMB)) * (0.012 + 0.0022 * Math.abs(vl))) * dt;
      const dT = (wh.T - T_OPT) / 60; wh.tg = clamp(1 - 0.07 * dT * dT, 0.86, 1);
      const lowv = clamp(1 - speed / 2.5, 0, 1); Fy -= vy * Fs * 0.06 * lowv;
      Fx -= g.roll * Fs * clamp(vl, -1, 1);
      wh.Fx = Fx; wh.Fy = Fy;
      // force totale à la roue
      const fx = fw.x * Fx + lt.x * Fy + ey.x * Fs, fy = fw.y * Fx + lt.y * Fy + ey.y * Fs, fz = fw.z * Fx + lt.z * Fy + ey.z * Fs;
      F.x += fx; F.y += fy; F.z += fz;
      T.x += rr.y * fz - rr.z * fy; T.y += rr.z * fx - rr.x * fz; T.z += rr.x * fy - rr.y * fx;
      if (wh.front) slipF = Math.max(slipF, s); else slipR = Math.max(slipR, s);
    }
    this.air = contacts === 0;
    // ---- turbo : la pression monte avec un temps de réponse qui dépend du régime (gros retard en bas) ----
    if (this.spec.turbo) { const tau = (0.1 + 0.9 * Math.pow(1 - clamp(this.rpm / this.red, 0, 1), 2)) * (this.spec.lag || 1);
      this.boost += (thr - this.boost) * Math.min(1, dt / tau); this.boostF = thr > 0.02 ? clamp(0.58 + 0.42 * this.boost / thr, 0.58, 1) : 1; }
    // ---- transmission ----
    const drv = this._drv && this._drvW === this.wheels ? this._drv : (this._drvW = this.wheels, this._drv = this.wheels.filter(x => x.drive > 0)); /*ANTI-GC*/
    let wd = 0; for (const x of drv) wd += x.omega * x.drive / (x.front ? 2 : 2); // moyenne pondérée
    if (this.shiftT > 0) this.shiftT -= dt;
    const ratio = this.gear === -1 ? -(this.spec.revRatio || 3.3) * this.final : this.gear > 0 ? this.gears[this.gear - 1] * this.final : 0;
    const wW = wd * ratio, eff = this.spec.drive === 'AWD' ? 0.85 : 0.9;
    let Tout = 0, inertiaAdd = 0;
    const neutral = this.shiftT > 0 || ratio === 0 || inp.hb > 0; // frein à main = embrayage débrayé (technique rallye)
    const idleW = this.idle * TAU / 60;
    if (neutral) { const Te = this.engineTorque(this.we * 60 / TAU, this.shiftT > 0 && this.auto ? 0 : thr) + (this.we < idleW ? 30 : 0); this.we = Math.max(idleW * 0.9, this.we + Te / this.Ie * dt); this.clutchLocked = false; }
    else {
      const lockW = thr > 0.3 ? clamp((this.spec.torqueRpm || this.red * 0.5) * 0.85, this.red * 0.3, this.red * 0.72) * TAU / 60 * 0.9 : idleW * 1.3;
      if (wW >= Math.min(lockW, idleW * 1.3) * (this.clutchLocked ? 1 : 0) + (this.clutchLocked ? 0 : lockW) && (this.clutchLocked || Math.abs(this.we - wW) < 40)) { // embrayage collé
        this.clutchLocked = true; this.we = wW;
        const Te = this.engineTorque(this.we * 60 / TAU, thr);
        Tout = Te * ratio * eff; inertiaAdd = this.Ie * ratio * ratio; // couple vers les roues (signe porté par le rapport)
      } else { // embrayage qui patine (démarrage)
        this.clutchLocked = false;
        const Te = this.engineTorque(this.we * 60 / TAU, thr);
        const eng = clamp((this.we - idleW) / (idleW * 2.2), 0, 1) * (0.25 + 0.75 * thr);
        const cap = this.Tk * 1.4 * eng;
        const dw = this.we - wW;
        let Tc = wW >= lockW * 0.95 ? clamp(dw * this.Ie / dt * 0.35, -this.Tk * 2.5, this.Tk * 2.5) : clamp(dw * 20, -cap, cap); // en roulant (après un passage) l'embrayage recolle vite
        if (thr > 0.3 && dw > 0 && wW < lockW * 0.95) { // départ : l'embrayage patine en tenant le moteur vers son régime de couple
          const launchW = clamp((this.spec.torqueRpm || this.red * 0.5) * 0.85, this.red * 0.3, this.red * 0.72) * TAU / 60 * thr;
          Tc = clamp(Te + (this.we - launchW) * this.Ie * 30, 0, this.Tk * 1.8); }
        this.we += (Te - Tc + (this.we < idleW ? 40 * (1 - thr) : 0)) / this.Ie * dt; this.we = clamp(this.we, idleW * 0.85, this.red * 1.08 * TAU / 60);
        Tout = Tc * Math.abs(ratio) * eff * Math.sign(ratio);
        if (Math.abs(this.we - wW) < 25 && wW >= lockW) this.clutchLocked = true;
      }
    }
    this.rpm = this.we * 60 / TAU;
    // boîte automatique
    const drifting = this.wantDrift && Math.abs(beta) > 0.15; // en dérive, on garde le rapport (sauf rupteur)
    if (this.auto && this.gear > 0 && this.shiftT <= 0 && (!drifting || this.rpm > this.red * 0.99)) {
      const r1 = this.gears[this.gear - 1] * this.final, wheelRpmW = Math.abs(wd) * r1 * 60 / TAU, vRpm = Math.abs(this.lon || 0) / P.R * r1 * 60 / TAU;
      const wheelRpm = Math.min(wheelRpmW, Math.max(vRpm * 1.06, this.red * 0.5)); // on passe selon la vitesse réelle, pas selon les roues qui patinent
      this.shiftCd = (this.shiftCd || 0) - dt;
      if (this.gear < this.nG && ((wheelRpm > this.red * 0.96 && ((this.drivenSlip || 0) < 0.25 || wheelRpm > this.red * 1.0)) || (this.rpm > this.red * 0.985 && vRpm > this.red * 0.72))) { this.gear++; this.shiftT = this.spec.shiftTime || 0.2; this.shiftCd = 1.2; }
      else if (this.gear > 1 && this.shiftCd <= 0) { const rd = Math.abs(wd) * this.gears[this.gear - 2] * this.final * 60 / TAU;
        if (rd < this.red * 0.82 && wheelRpm < this.red * (thr > 0.6 ? 0.55 : brk > 0.3 ? 0.6 : 0.42)) { this.gear--; this.shiftT = 0.12; this.shiftCd = 0.4; this.we = Math.max(this.we, Math.min(rd, this.red * 0.97) * TAU / 60); } } // boîte auto : double débrayage automatique (régime calé)
    }
    // différentiels
    const axT = this._axT || (this._axT = [0, 0]); axT[0] = Tout * P.split; axT[1] = Tout * (1 - P.split); /*ANTI-GC*/
    let dSlip = 0, nD = 0;
    for (let ax = 0; ax < 2; ax++) {
      const L = this.wheels[ax * 2], R = this.wheels[ax * 2 + 1], Ta = axT[ax];
      if (Ta === 0 && L.drive === 0) { L.Td = R.Td = 0; continue; }
      const bias = clamp((L.omega - R.omega) * 60 * P.lsd, -Math.abs(Ta) * P.lsd - 80 * P.lsd, Math.abs(Ta) * P.lsd + 80 * P.lsd);
      L.Td = Ta / 2 - bias; R.Td = Ta / 2 + bias; L.Iadd = R.Iadd = inertiaAdd * (ax ? 1 - P.split : P.split) / 2;
      dSlip += L.kappa + R.kappa; nD += 2;
    }
    this.drivenSlip = nD ? dSlip / nD : 0;
    // freins (ABS optionnel) et frein à main
    const bp = this.rev ? brk : this.brakeP;
    let absOn = false;
    for (const wh of this.wheels) {
      let Tb = bp * this.Tbmax * (wh.front ? P.bias : 1 - P.bias) / 2;
      if (this.abs && Math.abs(wh.vlong) > 2) { wh.absK = clamp((wh.absK ?? 1) + (wh.kappa < -0.09 ? -dt * 14 : dt * 5), 0.15, 1); Tb *= wh.absK; if (wh.absK < 0.95) absOn = true; }
      if (!wh.front && inp.hb) Tb += this.Tbmax * 0.5;
      const I = wh.Iw + (wh.Iadd || 0);
      let om = wh.omega + ((wh.Td || 0) - wh.Fx * P.R) / I * dt;
      const db = Tb / I * dt;
      if (Math.abs(om) <= db) om = 0; else om -= Math.sign(om) * db;
      if (!wh.contact) om *= 1 - dt * 0.3;
      wh.omega = om;
    }
    this.absOn = absOn;
    // ---- aérodynamique ----
    const q2 = 0.6 * speed;
    F.x -= q2 * P.CdA * v.x; F.y -= q2 * P.CdA * v.y; F.z -= q2 * P.CdA * v.z;
    const down = 0.6 * P.ClA * vlon * Math.abs(vlon) * (vlon > 0 ? 1 : 0);
    F.x -= ey.x * down; F.y -= ey.y * down; F.z -= ey.z * down;
    // ---- intégration ----
    v.x += F.x / m * dt; v.y += F.y / m * dt; v.z += F.z / m * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    this.angular(T, dt);
    // aides : contrôle de lacet (type ESP) et limiteur d'angle de dérive
    if (opt.assist > 0 && speed > 6 && !this.air) {
      const strong = opt.assist >= 1 && !inp.hb, lim = inp.hb ? 1.0 : strong ? 0.6 : 0.8; // au frein à main, on laisse tourner la voiture
      const ex2 = Math.abs(beta) - lim; // l'arrière part trop : on freine la rotation qui l'aggrave
      if (ex2 > 0 && Math.sign(w.y) === Math.sign(-beta)) w.y -= Math.sign(w.y) * Math.min(ex2 * (strong ? 10 : 6) * dt, Math.abs(w.y));
      // ESP : glisse non voulue (on braque dans le virage sans contre-braquer) → on stoppe la rotation dès quelques degrés
      if (!this.wantDrift && Math.sign(w.y) === Math.sign(-beta)) { const e = Math.abs(beta) - (opt.assist >= 1 ? 0.07 : 0.14); if (e > 0) w.y -= Math.sign(w.y) * Math.min(e * (opt.assist >= 1 ? 14 : 7) * dt, Math.abs(w.y)); }
      if (strong) { // lacet visé selon le braquage : on retire l'excès de rotation (survirage) en douceur
        const rDes = clamp(vlon * (this.drvSteer || 0) / P.wb, -G * 1.3 / Math.max(vlon, 3), G * 1.3 / Math.max(vlon, 3)), exc = Math.abs(w.y) - Math.abs(rDes) - 0.3;
        if (exc > 0 && Math.abs(beta) > 0.12 && !this.wantDrift) w.y -= Math.sign(w.y) * Math.min(exc * 2 * dt, exc);
      }
    }
    // ---- collisions de caisse (sol, murs) ----
    this.collide(env, dt);
    this.slipF = slipF; this.slipR = slipR; this.spin = Math.max(0, this.drivenSlip - 0.15) * 4;
    // voiture sur le toit ?
    if (ey.y < 0.25 && speed < 4) this.upsideT += dt; else this.upsideT = 0;
    this.updateAliases();
  }
  angular(T, dt) {
    const q = this.q, w = this.w, I = this.I, t = this.tmp;
    // passage dans le repère carrosserie
    const qi = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
    const tb = qrot(qi, T.x, T.y, T.z, t.d), wb = qrot(qi, w.x, w.y, w.z, t.e);
    const Iw = { x: I.x * wb.x, y: I.y * wb.y, z: I.z * wb.z };
    const gx = wb.y * Iw.z - wb.z * Iw.y, gy = wb.z * Iw.x - wb.x * Iw.z, gz = wb.x * Iw.y - wb.y * Iw.x;
    wb.x += (tb.x - gx) / I.x * dt; wb.y += (tb.y - gy) / I.y * dt; wb.z += (tb.z - gz) / I.z * dt;
    qrot(q, wb.x, wb.y, wb.z, w);
    // intégration de l'orientation
    const hx = w.x * dt * 0.5, hy = w.y * dt * 0.5, hz = w.z * dt * 0.5;
    const nx = q.x + (hx * q.w + hy * q.z - hz * q.y), ny = q.y + (hy * q.w + hz * q.x - hx * q.z), nz = q.z + (hz * q.w + hx * q.y - hy * q.x), nw = q.w - (hx * q.x + hy * q.y + hz * q.z);
    const l = Math.hypot(nx, ny, nz, nw); q.x = nx / l; q.y = ny / l; q.z = nz / l; q.w = nw / l;
  }
  invI(vec, out) { // I^-1 (monde)
    const q = this.q, qi = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, b = qrot(qi, vec.x, vec.y, vec.z, out);
    b.x /= this.I.x; b.y /= this.I.y; b.z /= this.I.z; return qrot(q, b.x, b.y, b.z, out);
  }
  impulse(rx, ry, rz, nx, ny, nz, vn, e, muF, vt) { // impulsion au point r selon la normale n
    const r = { x: rx, y: ry, z: rz }, n = { x: nx, y: ny, z: nz }, rn = cross(r, n, v3()), ii = this.invI(rn, v3()), k = 1 / this.m + dot(cross(ii, r, v3()), n);
    const jn = -(1 + e) * vn / k;
    let Jx = n.x * jn, Jy = n.y * jn, Jz = n.z * jn;
    if (vt && muF > 0) { const tl = Math.hypot(vt.x, vt.y, vt.z); if (tl > 1e-3) { const tx = vt.x / tl, ty = vt.y / tl, tz = vt.z / tl; const jt = Math.min(muF * jn, tl / (1 / this.m) * 0.5); Jx -= tx * jt; Jy -= ty * jt; Jz -= tz * jt; } }
    this.applyImpulse(r, Jx, Jy, Jz); return jn;
  }
  applyImpulse(r, Jx, Jy, Jz) {
    this.v.x += Jx / this.m; this.v.y += Jy / this.m; this.v.z += Jz / this.m;
    const tq = cross(r, { x: Jx, y: Jy, z: Jz }, v3()), dw = this.invI(tq, v3()); this.w.x += dw.x; this.w.y += dw.y; this.w.z += dw.z;
  }
  pointVel(r, out) { cross(this.w, r, out); out.x += this.v.x; out.y += this.v.y; out.z += this.v.z; return out; }
  collide(env, dt) {
    const q = this.q, p = this.p, t = this.tmp; let hit = 0, hw = 0; /*PENALITE*/
    for (const c of this.corners) {
      const r = qrot(q, c.p.x, c.p.y, c.p.z, t.d), px = p.x + r.x, py = p.y + r.y, pz = p.z + r.z;
      const g = env.ground(c.hint, px, pz);
      // sol
      const pen = (g.y - py) * g.ny;
      if (pen > 0) {
        const vp = this.pointVel(r, t.e), vn = vp.x * g.nx + vp.y * g.ny + vp.z * g.nz;
        p.x += g.nx * pen * 0.6; p.y += g.ny * pen * 0.6; p.z += g.nz * pen * 0.6;
        if (vn < 0) { const vt = { x: vp.x - g.nx * vn, y: vp.y - g.ny * vn, z: vp.z - g.nz * vn }; this.impulse(r.x, r.y, r.z, g.nx, g.ny, g.nz, vn, 0.1, 0.5, vt); if (-vn > 3) hit = Math.max(hit, -vn); }
      }
      // murs
      if (Math.abs(g.lat) > g.wallD) {
        const sg = Math.sign(g.lat), nx = g.tz * sg, nz = -g.tx * sg, pw = Math.abs(g.lat) - g.wallD;
        p.x += nx * pw * 0.8; p.z += nz * pw * 0.8;
        const vp = this.pointVel(r, t.e), vn = vp.x * nx + vp.z * nz;
        if (vn < 0) { const vt = { x: vp.x - nx * vn, y: 0, z: vp.z - nz * vn }; this.impulse(r.x, r.y, r.z, nx, 0, nz, vn, 0.08, -vn > 6 ? 0.3 : 0.1, vt); hit = Math.max(hit, -vn); } hw = Math.max(hw, 0.5, -vn); /*MURS-DOUX*/
      }
    }
    // obstacles du décor (troncs, rochers, maisons...) : on teste les coins bas et le milieu de chaque face
    if (env.solids) {
      for (const sp of this.solidPts) {
        const r = qrot(q, sp.x, sp.y, sp.z, t.d), px = p.x + r.x, pz = p.z + r.z, L = env.solids(px, pz);
        for (let k = 0; k < L.length; k++) { const s = L[k], dx = px - s.x, dz = pz - s.z, d = Math.hypot(dx, dz);
          if (d >= s.r || d < 1e-4) continue;
          const nx = dx / d, nz = dz / d, pen = s.r - d; p.x += nx * pen * 0.8; p.z += nz * pen * 0.8;
          const vp = this.pointVel(r, t.e), vn = vp.x * nx + vp.z * nz;
          if (vn < 0) { const vt = { x: vp.x - nx * vn, y: 0, z: vp.z - nz * vn }; this.impulse(r.x, r.y, r.z, nx, 0, nz, vn, 0.05, -vn > 6 ? 0.4 : 0.15, vt); hit = Math.max(hit, -vn); } hw = Math.max(hw, 0.5, -vn); } /*MURS-DOUX2*/
      }
    }
    this.hitV = hit; this.wallV = hw; // wallV : contact mur/barrière/obstacle (0 = aucun)
  }
  updateAliases() {
    const t = this.tmp, ez = qrot(this.q, 0, 0, 1, t.a), ex = qrot(this.q, 1, 0, 0, t.b);
    this.x = this.p.x; this.z = this.p.z; this.y = this.p.y; this.yaw = Math.atan2(ez.x, ez.z);
    this.vx = this.v.x; this.vz = this.v.z; this.r = this.w.y;
    this.lon = dot(this.v, ez); this.latv = -dot(this.v, ex); this.speed = Math.hypot(this.v.x, this.v.y, this.v.z);
  }
}

// collision entre deux voitures : boîtes orientées (coins dans la boîte de l'autre), choc peu élastique avec frottement
function carPair(A, B) {
  if (Math.abs(A.p.x - B.p.x) > 7 || Math.abs(A.p.z - B.p.z) > 7 || Math.abs(A.p.y - B.p.y) > 1.6) return 0;
  const fa = qrot(A.q, 0, 0, 1, v3()), fb = qrot(B.q, 0, 0, 1, v3());
  let l = Math.hypot(fa.x, fa.z) || 1; fa.x /= l; fa.z /= l; l = Math.hypot(fb.x, fb.z) || 1; fb.x /= l; fb.z /= l;
  const boxes = [{ C: A, f: fa, hx: A.P.W / 2, hz: A.P.L / 2 }, { C: B, f: fb, hx: B.P.W / 2, hz: B.P.L / 2 }];
  const contacts = [];
  for (let k = 0; k < 2; k++) {
    const P = boxes[k], Q = boxes[1 - k], sP = { x: P.f.z, z: -P.f.x }, sQ = { x: Q.f.z, z: -Q.f.x };
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const cx = P.C.p.x + P.f.x * P.hz * b + sP.x * P.hx * a, cz = P.C.p.z + P.f.z * P.hz * b + sP.z * P.hx * a;
      const dx = cx - Q.C.p.x, dz = cz - Q.C.p.z, lx = dx * sQ.x + dz * sQ.z, lz = dx * Q.f.x + dz * Q.f.z;
      if (Math.abs(lx) >= Q.hx || Math.abs(lz) >= Q.hz) continue;
      const px = Q.hx - Math.abs(lx), pz = Q.hz - Math.abs(lz);
      let nx, nz, pen; if (px < pz) { nx = sQ.x * Math.sign(lx); nz = sQ.z * Math.sign(lx); pen = px; } else { nx = Q.f.x * Math.sign(lz); nz = Q.f.z * Math.sign(lz); pen = pz; }
      // normale orientée de A vers B
      if (k === 0) { nx = -nx; nz = -nz; }
      contacts.push({ cx, cz, nx, nz, pen });
    }
  }
  if (!contacts.length) return 0;
  contacts.sort((u, w) => w.pen - u.pen);
  let best = 0; const mt = A.m + B.m;
  for (const c of contacts.slice(0, 2)) {
    // correction de position douce (évite les « coups de raquette »)
    const corr = Math.min(c.pen, 0.25) * 0.35;
    A.p.x -= c.nx * corr * B.m / mt; A.p.z -= c.nz * corr * B.m / mt; B.p.x += c.nx * corr * A.m / mt; B.p.z += c.nz * corr * A.m / mt;
    const r1 = { x: c.cx - A.p.x, y: 0, z: c.cz - A.p.z }, r2 = { x: c.cx - B.p.x, y: 0, z: c.cz - B.p.z };
    const v1 = A.pointVel(r1, v3()), v2 = B.pointVel(r2, v3());
    const rvx = v2.x - v1.x, rvz = v2.z - v1.z, vn = rvx * c.nx + rvz * c.nz;
    if (vn >= 0) continue;
    const n = { x: c.nx, y: 0, z: c.nz };
    const kn = 1 / A.m + dot(cross(A.invI(cross(r1, n, v3()), v3()), r1, v3()), n) + 1 / B.m + dot(cross(B.invI(cross(r2, n, v3()), v3()), r2, v3()), n);
    const j = -(1 + 0.08) * vn / kn;
    // frottement tangentiel (tôles qui frottent)
    let tx = rvx - vn * c.nx, tz = rvz - vn * c.nz; const tl = Math.hypot(tx, tz); let jt = 0;
    if (tl > 1e-3) { tx /= tl; tz /= tl; const t = { x: tx, y: 0, z: tz };
      const kt = 1 / A.m + dot(cross(A.invI(cross(r1, t, v3()), v3()), r1, v3()), t) + 1 / B.m + dot(cross(B.invI(cross(r2, t, v3()), v3()), r2, v3()), t);
      jt = Math.min(0.3 * j, tl / kt); }
    A.applyImpulse(r1, -c.nx * j + tx * jt, 0, -c.nz * j + tz * jt); B.applyImpulse(r2, c.nx * j - tx * jt, 0, c.nz * j - tz * jt);
    best = Math.max(best, -vn);
  }
  return best;
}

window.CarPhysics = { Car, carPair, DIMS, RATIOS, tireRadius, buildCurve };
})();
