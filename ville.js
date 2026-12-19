// Asphalte & Poussière — la ville du freeroam (Three.js r128), tout procédural sauf voitures (vrais modèles .glb) et arbres (vegetation.js).
// Le garage du lobby est au milieu de la ville : sa porte de droite (x = 13) donne sur l'avenue x = 30.
// Ville.build(opts) → { group, update(dt, cam, player), cols, near(x, z, r) , ... }
// - quadrillage de 6 × 6 carrefours, avenues 2 × 2 voies, rues 2 × 1 voie, stationnement le long des trottoirs
// - feux tricolores, passages piétons, 2 ronds-points, panneaux
// - immeubles (pierre, brique, enduit, béton, verre, moderne), maisons, commerces avec vitrines et enseignes, terrasses
// - centre commercial, station-service, parc, parking public, mobilier urbain, montagnes autour
// - trafic : voitures PNJ sur un graphe de voies (feux, priorités, distances de sécurité), voitures garées
(function () {
'use strict';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- plan de la ville ----------
const XS = [-438, -338, -240, -150, -60, 30, 120, 210], ZS = [-338, -220, -130, -40, 50, 140, 230, 342];
const MAINX = [-150, 30], MAINZ = [-40, 140];
const ROUNDS = [[120, -40], [-60, 140]];
const LW = 3.3, PK = 2.4, RO = 16, RI = 8, RC = 12;
const isMX = x => MAINX.includes(x), isMZ = z => MAINZ.includes(z);
const hwOf = m => m ? 2 * LW + PK : LW + PK, swOf = m => m ? 4 : 3.2;
const CH = 150; // taille des morceaux fusionnés (pour que la caméra élimine ce qui est hors champ)
const GARAGE = { x0: -13.6, x1: 13.6, z0: -11.6, z1: 12.6 }; // emprise du garage du lobby (avec ses murs extérieurs)

// ---------- textures dessinées ----------
function ctex(w, h, draw, srgb) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb !== false) t.encoding = THREE.sRGBEncoding; return t;
}
function grain(g, w, h, n, amp, sz, R) { for (let i = 0; i < n; i++) { const v = (R() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(R() * w, R() * h, sz, sz); } }
function stains(g, w, h, n, R, dark) { for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = 20 + R() * w * 0.25, gr = g.createRadialGradient(x, y, 0, x, y, r); const a = 0.04 + R() * 0.08; gr.addColorStop(0, dark !== false ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } }

// façade : 1 tuile = 2 fenêtres × 2 étages = 6 m × 6,4 m
const FT = { u: 6, v: 6.4 };
function facade(style, S, R) {
  const W = S, H = S, mx = W / 6, my = H / 6.4;
  const win = []; // fenêtres en mètres : [x, y, w, h]
  const P = {
    pierre: { wall: '#d6c5a3', ww: 1.25, wh: 2.15, sy: 0.55, frame: '#efe8da', glass: ['#41505e', '#20262e'] },
    brique: { wall: '#8e4630', ww: 1.3, wh: 1.65, sy: 0.85, frame: '#ecebe6', glass: ['#4b5866', '#1d232b'] },
    enduit: { wall: '#e9e3d6', ww: 1.2, wh: 1.5, sy: 0.9, frame: '#f6f4ef', glass: ['#556574', '#222a33'] },
    beton: { wall: '#a9a8a3', ww: 2.6, wh: 1.35, sy: 0.95, frame: '#c8ccd0', glass: ['#4d5c6c', '#1f2731'] },
    verre: { wall: '#2b3a4a', ww: 2.9, wh: 2.55, sy: 0.3, frame: '#8c99a6', glass: ['#7f9db8', '#2d4258'] },
    moderne: { wall: '#3c3e43', ww: 2.3, wh: 2.5, sy: 0.35, frame: '#1c1d20', glass: ['#5e7286', '#232b35'] },
    maison: { wall: '#efe6d3', ww: 1.1, wh: 1.3, sy: 0.95, frame: '#ffffff', glass: ['#5b6a78', '#262d36'] }
  }[style];
  for (let f = 0; f < 2; f++) for (let c = 0; c < 2; c++) win.push([c * 3 + (3 - P.ww) / 2, f * 3.2 + P.sy, P.ww, P.wh]);
  const X = m => m * mx, Y = m => H - m * my; // mètres → pixels (y vers le haut)
  const lit = win.map(() => R() < 0.32);
  const map = ctex(W, H, g => {
    g.fillStyle = P.wall; g.fillRect(0, 0, W, H);
    stains(g, W, H, 10, R); grain(g, W, H, W * 18, 0.07, 1.5, R);
    if (style === 'pierre') { g.strokeStyle = 'rgba(80,60,30,.18)'; g.lineWidth = 1.2; for (let y = 0; y < 6.4; y += 0.54) { g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); g.stroke(); }
      for (let y = 0, r = 0; y < 6.4; y += 0.54, r++) for (let x = (r % 2) * 0.6; x < 6; x += 1.2) { g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(y + 0.54)); g.stroke(); }
      for (const f of [0, 1]) { g.fillStyle = 'rgba(255,250,235,.55)'; g.fillRect(0, Y(f * 3.2 + 0.18), W, 0.14 * my); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, Y(f * 3.2 + 0.04), W, 0.06 * my); } }
    if (style === 'brique') { for (let y = 0, r = 0; y < 6.4; y += 0.075, r++) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, Y(y), W, 0.012 * my); for (let x = (r % 2) * 0.12; x < 6; x += 0.24) { g.fillRect(X(x), Y(y + 0.075), 0.012 * mx, 0.075 * my); const v = (R() - 0.5) * 0.18; g.fillStyle = v > 0 ? `rgba(255,200,170,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(X(x) + 1, Y(y + 0.075) + 1, 0.22 * mx, 0.06 * my); g.fillStyle = 'rgba(0,0,0,.16)'; } } }
    if (style === 'beton') { g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 2; for (const y of [0, 3.2]) { g.beginPath(); g.moveTo(0, Y(y + 0.02)); g.lineTo(W, Y(y + 0.02)); g.stroke(); } for (const x of [0, 3]) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), H); g.stroke(); } }
    if (style === 'verre') { g.fillStyle = '#1d2834'; for (const f of [0, 1]) g.fillRect(0, Y(f * 3.2 + 0.32), W, 0.32 * my); }
    if (style === 'moderne') { g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; for (let x = 0; x < 6; x += 1) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), H); g.stroke(); } }
    win.forEach(([x, y, w, h], i) => {
      const fr = style === 'verre' ? 0.05 : 0.09;
      if (style !== 'verre' && style !== 'moderne') { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(X(x - 0.06), Y(y + h + 0.06), (w + 0.12) * mx, (h + 0.12) * my); }
      g.fillStyle = P.frame; g.fillRect(X(x), Y(y + h), w * mx, h * my);
      const gr = g.createLinearGradient(0, Y(y + h), 0, Y(y)); gr.addColorStop(0, P.glass[0]); gr.addColorStop(1, P.glass[1]); g.fillStyle = gr;
      g.fillRect(X(x + fr), Y(y + h - fr), (w - 2 * fr) * mx, (h - 2 * fr) * my);
      if (lit[i]) { g.fillStyle = 'rgba(255,214,150,.19)'; g.fillRect(X(x + fr), Y(y + h - fr), (w - 2 * fr) * mx, (h - 2 * fr) * my); }
      // Reflets du ciel, ombre de la traverse et stores partiellement baissés.
      const pane=X(x+fr),top=Y(y+h-fr),pw=(w-2*fr)*mx;
      const shade=g.createLinearGradient(0,top,0,top+.32*my);
      shade.addColorStop(0,'rgba(8,15,28,.58)');shade.addColorStop(1,'rgba(8,15,28,0)');
      g.fillStyle=shade;g.fillRect(pane,top,pw,.32*my);
      if(lit[i]||i===2){
        const depth=h*(lit[i]?.38:.19);
        g.fillStyle='rgba(185,178,160,.52)';g.fillRect(pane,top,pw,depth*my);
        g.fillStyle='rgba(24,30,37,.32)';
        for(let dy=.06;dy<depth;dy+=.07)g.fillRect(pane,top+dy*my,pw,1);
      }
      g.fillStyle = P.frame; // montants
      if (style === 'pierre' || style === 'enduit' || style === 'maison') { g.fillRect(X(x + w / 2 - 0.03), Y(y + h), 0.06 * mx, h * my); g.fillRect(X(x), Y(y + h * 0.7), w * mx, 0.05 * my); }
      if (style === 'beton' || style === 'verre' || style === 'moderne') { for (let k = 1; k < 3; k++) g.fillRect(X(x + w * k / 3 - 0.025), Y(y + h), 0.05 * mx, h * my); }
      if (style === 'pierre') { g.strokeStyle = '#1b1b1d'; g.lineWidth = Math.max(1, 0.03 * mx); g.strokeRect(X(x - 0.05), Y(y + 0.95), (w + 0.1) * mx, 0.95 * my); for (let k = 0; k <= 10; k++) { g.beginPath(); g.moveTo(X(x - 0.05 + (w + 0.1) * k / 10), Y(y + 0.95)); g.lineTo(X(x - 0.05 + (w + 0.1) * k / 10), Y(y)); g.stroke(); } }
      if (style === 'maison' || style === 'enduit') { const sc = style === 'maison' ? '#5f7f95' : '#8c8f88'; g.fillStyle = sc; for (const sd of [-1, 1]) { const sx = sd < 0 ? x - w * 0.5 : x + w; g.fillRect(X(sx), Y(y + h), w * 0.48 * mx, h * my); g.fillStyle = 'rgba(0,0,0,.2)'; for (let k = 0.1; k < h; k += 0.14) g.fillRect(X(sx), Y(y + k), w * 0.48 * mx, 0.02 * my); g.fillStyle = sc; } }
      if (style === 'brique' || style === 'pierre') { g.fillStyle = 'rgba(235,228,210,.9)'; g.fillRect(X(x - 0.08), Y(y + 0.02), (w + 0.16) * mx, 0.08 * my); }
    });
  });
  const emi = ctex(W, H, g => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); win.forEach(([x, y, w, h], i) => { if (!lit[i]) return; const gr = g.createLinearGradient(0, Y(y + h), 0, Y(y)); gr.addColorStop(0, '#5a3a18'); gr.addColorStop(1, '#ffcf8a'); g.fillStyle = gr; g.fillRect(X(x + 0.1), Y(y + h - 0.1), (w - 0.2) * mx, (h - 0.2) * my); }); });
  return { map, emi };
}

// vitrines : atlas 4 × 4, une case = 8 m × 4 m
const SHOPS = [
  ['BOULANGERIE', 'Dupain & fils', '#7a4b2a', 'shop'], ['CAFÉ DU COIN', 'terrasse · wifi', '#1f4d3a', 'resto'], ['PHARMACIE', 'ouverte 7j/7', '#0f8a4a', 'shop'], ['LE BISTROT', 'cuisine maison', '#6b1d1d', 'resto'],
  ['PIZZERIA BELLA', 'au feu de bois', '#b8402a', 'resto'], ['SUPÉRETTE 7/7', 'primeur · épicerie', '#c8352b', 'shop'], ['FLEURISTE', 'Pétale & Tige', '#3f6b2f', 'shop'], ['CISEAUX D\'OR', 'coiffure mixte', '#222326', 'shop'],
  ['TABAC PRESSE', 'loto · journaux', '#a3242b', 'shop'], ['BANQUE DUVAL', 'agence', '#1d3b6b', 'shop'], ['SUSHI KAZE', 'à emporter', '#141414', 'resto'], ['BURGER TURBO', 'smash burgers', '#e0a21a', 'resto'],
  ['LIBRAIRIE PLUME', 'livres · BD', '#4b3a63', 'shop'], ['BOUCHERIE MARTIN', 'charcuterie', '#8c1f24', 'shop'], ['VISION+', 'opticien', '#0d6c8a', 'shop'], ['GARAGE 2 ROUES', 'motos · scooters', '#2a2b30', 'shop']];
function shopAtlas(S, R) {
  const W = S * 4, H = S * 2, cw = S, chh = S / 2; // 4 × 4 cases de S × S/2
  const draw = (g, glow) => {
    for (let i = 0; i < 16; i++) {
      const [name, sub, col] = SHOPS[i], ox = (i % 4) * cw, oy = Math.floor(i / 4) * chh, mx = cw / 8, my = chh / 4, X = m => ox + m * mx, Y = m => oy + chh - m * my;
      if (!glow) { g.fillStyle = '#2c2c30'; g.fillRect(ox, oy, cw, chh); g.fillStyle = '#6d6a64'; g.fillRect(X(0), Y(4), 0.35 * mx, 4 * my); g.fillRect(X(7.65), Y(4), 0.35 * mx, 4 * my); }
      // enseigne
      if (!glow) { g.fillStyle = col; g.fillRect(X(0.35), Y(3.95), 7.3 * mx, 0.85 * my); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(X(0.35), Y(3.95), 7.3 * mx, 0.2 * my); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(0.46 * my)}px "Barlow Condensed", Impact, sans-serif`; g.fillStyle = glow ? '#fff4dc' : '#ffffff';
      g.fillText(name, X(4), Y(3.53), 7 * mx);
      // vitrine
      const gx0 = X(0.55), gy0 = Y(2.95), gw = 6.9 * mx, gh = 2.65 * my;
      if (!glow) { const gr = g.createLinearGradient(0, gy0, 0, gy0 + gh); gr.addColorStop(0, '#6c665c'); gr.addColorStop(1, '#2b2723'); g.fillStyle = gr; g.fillRect(gx0, gy0, gw, gh);
        for (let k = 0; k < 9; k++) { g.fillStyle = `hsl(${(R() * 360) | 0},${20 + R() * 40}%,${30 + R() * 30}%)`; g.fillRect(gx0 + R() * gw * 0.9, gy0 + gh * (0.35 + R() * 0.5), gw * (0.04 + R() * 0.08), gh * (0.1 + R() * 0.2)); }
        g.fillStyle = 'rgba(0,0,0,.35)'; for (let k = 1; k < 3; k++) g.fillRect(gx0, gy0 + gh * k / 3, gw, 2);
        g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(gx0, gy0 + gh * 0.6); g.lineTo(gx0 + gw * 0.35, gy0); g.lineTo(gx0 + gw * 0.5, gy0); g.lineTo(gx0, gy0 + gh); g.fill();
        g.fillStyle = '#1b1c1f'; g.fillRect(gx0, gy0, gw, 0.06 * my); g.fillRect(gx0, gy0 + gh - 0.06 * my, gw, 0.06 * my); g.fillRect(gx0 + gw * 0.62, gy0, 0.06 * mx, gh); g.fillRect(gx0 + gw * 0.8, gy0, 0.06 * mx, gh);
        g.fillStyle = 'rgba(30,30,34,.85)'; g.fillRect(X(0.55), Y(0.3), 6.9 * mx, 0.3 * my);
        g.font = `600 ${Math.round(0.2 * my)}px Barlow, sans-serif`; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(sub, X(2.6), Y(2.62), 4 * mx);
        if (i === 2) { g.fillStyle = '#19c46b'; const cx = X(7.2), cy = Y(2.6), a = 0.18 * mx; g.fillRect(cx - a, cy - a * 3, a * 2, a * 6); g.fillRect(cx - a * 3, cy - a, a * 6, a * 2); } }
      else { const gr = g.createLinearGradient(0, gy0, 0, gy0 + gh); gr.addColorStop(0, 'rgba(255,205,140,.55)'); gr.addColorStop(1, 'rgba(120,80,40,.25)'); g.fillStyle = gr; g.fillRect(gx0, gy0 + 0.06 * my, gw, gh - 0.12 * my); }
    } };
  return { map: ctex(W, H, g => draw(g, false)), emi: ctex(W, H, g => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); draw(g, true); }) };
}
const ADS = [['TURBO COLA', 'Le goût de la vitesse', '#d62828', '#fff'], ['ASPHALTE & POUSSIÈRE', 'Saison 1 · Freeroam', '#111', '#ff3b30'], ['PNEUS KAZE', 'Le grip qui colle', '#ffcc33', '#111'], ['VOLTEX 10W-60', 'Huile moteur compétition', '#e8322b', '#fff'], ['RALLYE DES MILLE LACS', 'Inscriptions ouvertes', '#1c5fa8', '#fff'], ['LES ARCADES', '120 boutiques · ouvert le dimanche', '#2a9d8f', '#fff']];
function adAtlas(S) { // 3 × 2 affiches 4 × 3 m
  return ctex(S * 2, S, (g, W, H) => { ADS.forEach(([t, s, bg, fg], i) => { const w = W / 3, h = H / 2, ox = (i % 3) * w, oy = Math.floor(i / 3) * h;
    const gr = g.createLinearGradient(ox, oy, ox + w, oy + h); gr.addColorStop(0, bg); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(ox, oy, w, h);
    g.globalAlpha = 0.25; g.fillStyle = fg; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(ox + w * (0.4 + k * 0.1), oy + h); g.lineTo(ox + w * (0.6 + k * 0.1), oy); g.lineTo(ox + w * (0.63 + k * 0.1), oy); g.lineTo(ox + w * (0.43 + k * 0.1), oy + h); g.fill(); } g.globalAlpha = 1;
    g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `italic 800 ${Math.round(h * 0.2)}px "Barlow Condensed", Impact, sans-serif`; g.fillText(t, ox + w * 0.06, oy + h * 0.52, w * 0.88);
    g.font = `600 ${Math.round(h * 0.08)}px Barlow, sans-serif`; g.fillText(s, ox + w * 0.06, oy + h * 0.68, w * 0.88); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(ox + w * 0.06, oy + h * 0.76, w * 0.2, h * 0.02); }); });
}
function signAtlas() { // 4 × 2 panneaux
  return ctex(512, 256, g => {
    const c = (i, f) => { const ox = (i % 4) * 128, oy = Math.floor(i / 4) * 128; g.save(); g.translate(ox + 64, oy + 64); f(); g.restore(); };
    c(0, () => { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.fill(); g.strokeStyle = '#d0202a'; g.lineWidth = 13; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.stroke(); g.fillStyle = '#111'; g.font = '800 54px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('50', 0, 3); });
    c(1, () => { g.fillStyle = '#1f5fb8'; g.fillRect(-58, -58, 116, 116); g.fillStyle = '#fff'; g.font = '800 86px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 0, 5); });
    c(2, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-60, -50); g.lineTo(60, -50); g.lineTo(0, 56); g.closePath(); g.fill(); g.strokeStyle = '#d0202a'; g.lineWidth = 12; g.beginPath(); g.moveTo(-48, -43); g.lineTo(48, -43); g.lineTo(0, 40); g.closePath(); g.stroke(); });
    c(3, () => { g.fillStyle = '#1f5fb8'; g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 9; for (let k = 0; k < 3; k++) { g.save(); g.rotate(k * TAU / 3); g.beginPath(); g.arc(0, 0, 30, -0.5, 1.1); g.stroke(); g.beginPath(); g.moveTo(30 * Math.cos(1.1) + 10, 30 * Math.sin(1.1) - 6); g.lineTo(30 * Math.cos(1.1) - 4, 30 * Math.sin(1.1) + 12); g.lineTo(30 * Math.cos(1.1) - 12, 30 * Math.sin(1.1) - 8); g.fillStyle = '#fff'; g.fill(); g.restore(); } });
    c(4, () => { g.fillStyle = '#1f5fb8'; g.fillRect(-58, -58, 116, 116); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-50, 50); g.lineTo(0, -50); g.lineTo(50, 50); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(4, -14, 7, 0, TAU); g.fill(); g.fillRect(-2, -6, 9, 26); g.fillRect(-12, 18, 7, 22); g.fillRect(8, 18, 7, 22); });
    c(5, () => { g.fillStyle = '#d0202a'; g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(-42, -10, 84, 20); });
    c(6, () => { g.fillStyle = '#1f5fb8'; g.fillRect(-58, -58, 116, 116); g.fillStyle = '#fff'; g.font = '800 30px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText('BUS', 0, 12); });
    c(7, () => { g.fillStyle = '#f2f2f2'; g.fillRect(-60, -30, 120, 60); g.fillStyle = '#1f5fb8'; g.font = '800 26px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CENTRE', 0, 2); });
  });
}
// route : la largeur entière en u (0..1), 12 m en v
function roadTex(main, S, R) {
  const hw = hwOf(main), Wm = hw * 2;
  return ctex(S, S, (g, W, H) => { const mx = W / Wm, my = H / 12, X = m => (m + hw) * mx;
    const paving=window.__game.roadTex('asphalt',false,false);
    g.drawImage(paving.image,0,0,W,H);paving.dispose();
    for (const sd of [-1,1]) {
      for (let k=0;k<(main?2:1);k++) for (const tire of [-.79,.79]){
        const x=X(sd*(k+.5)*LW+tire),r=mx*.54;
        const wear=g.createLinearGradient(x-r,0,x+r,0);
        wear.addColorStop(0,'rgba(22,21,19,0)');
        wear.addColorStop(.5,'rgba(22,21,19,.19)');
        wear.addColorStop(1,'rgba(22,21,19,0)');
        g.fillStyle=wear;g.fillRect(x-r,0,r*2,H);
      }
      const curb=g.createLinearGradient(X(sd*hw),0,X(sd*(hw-.78)),0);
      curb.addColorStop(0,'rgba(13,15,17,.6)');curb.addColorStop(1,'rgba(13,15,17,0)');
      g.fillStyle=curb;g.fillRect(X(sd*hw),0,-sd*mx*.78,H);
    }
    for (const sd of [-1, 1]) { const x0 = sd < 0 ? -hw : hw - PK; g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(X(x0), 0, PK * mx, H); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(X(sd < 0 ? -hw : hw - 0.35), 0, 0.35 * mx, H); }
    const line = (x, w, dash) => { g.fillStyle = 'rgba(236,236,230,.88)'; if (!dash) g.fillRect(X(x - w / 2), 0, w * mx, H); else for (let y = 0; y < 12; y += 12 / dash.n) g.fillRect(X(x - w / 2), (y + dash.o) * my, w * mx, dash.l * my); };
    line(-(hw - PK), 0.15); line(hw - PK, 0.15);
    for (const sd of [-1, 1]) { const xe = sd * (hw - PK), xc = sd * (hw - 0.15); for (let y = 0; y < 12; y += 6) { g.fillStyle = 'rgba(236,236,230,.8)'; g.fillRect(Math.min(X(xe), X(xc)), y * my, Math.abs(X(xc) - X(xe)), 0.12 * my); } }
    if (main) { line(-0.12, 0.12); line(0.12, 0.12); line(-LW, 0.13, { n: 1, o: 2, l: 3 }); line(LW, 0.13, { n: 1, o: 8, l: 3 }); }
    else line(0, 0.13, { n: 2, o: 1, l: 3 });
  });
}

// ---------- matériaux ----------
function mats(q, low, env) {
  const S = low ? 256 : q > 1 ? 1024 : 512, R = rng(4242);
  const L = (o) => new THREE.MeshLambertMaterial(o);
  const M = (o, r, m) => low ? L(o) : new THREE.MeshStandardMaterial(Object.assign({ roughness: r == null ? 0.85 : r, metalness: m || 0, envMap: env, envMapIntensity: 0.6 }, o));
  const fac = {}; for (const st of ['pierre', 'brique', 'enduit', 'beton', 'verre', 'moderne', 'maison']) { const t = facade(st, S, R);
    fac[st] = st === 'verre' && !low ? new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emi, emissive: new THREE.Color('#ffd39a'), emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.55, envMap: env, envMapIntensity: 1.3 })
      : M({ map: t.map, emissiveMap: t.emi, emissive: new THREE.Color('#ffd39a'), emissiveIntensity: 0.55 }, st === 'moderne' ? 0.45 : 0.85, st === 'moderne' ? 0.25 : 0); fac[st].userData.cast = true; }
  const tint = (st, col) => { const k = st + col; if (!fac[k]) { fac[k] = fac[st].clone(); fac[k].color = new THREE.Color(col); fac[k].userData.cast = true; } return fac[k]; };
  const sh = shopAtlas(Math.min(S, 512), R);
  const T = (w, h, d) => ctex(w, h, d);
  const tGravel = T(S / 2, S / 2, (g, w, h) => { g.fillStyle = '#7d7b77'; g.fillRect(0, 0, w, h); grain(g, w, h, w * 90, 0.3, 1.5, R); });
  const tTiles = T(S / 2, S / 2, (g, w, h) => { g.fillStyle = '#9e4a32'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += h / 10) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, h / 40); for (let x = (y / (h / 10)) % 2 * w / 16; x < w; x += w / 8) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y, w / 60, h / 10); g.fillStyle = `rgba(255,170,120,${R() * 0.15})`; g.fillRect(x + 2, y + 3, w / 8 - 4, h / 10 - 5); } } });
  const tPave = T(S / 2, S / 2, (g, w, h) => { g.fillStyle = '#a19d97'; g.fillRect(0, 0, w, h); grain(g, w, h, w * 30, 0.08, 1.5, R); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, k * h / 4); g.lineTo(w, k * h / 4); g.stroke(); } stains(g, w, h, 6, R); });
  const tConc = T(S / 2, S / 2, (g, w, h) => { g.fillStyle = '#9a9894'; g.fillRect(0, 0, w, h); stains(g, w, h, 8, R); grain(g, w, h, w * 40, 0.1, 1.5, R); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); });
  const tGrass = T(S / 2, S / 2, (g, w, h) => { g.fillStyle = '#4e6b2f'; g.fillRect(0, 0, w, h); for (let i = 0; i < w * 40; i++) { g.fillStyle = `hsl(${78 + R() * 30},${35 + R() * 25}%,${18 + R() * 22}%)`; g.fillRect(R() * w, R() * h, 1.5, 3); } stains(g, w, h, 8, R); });
  const tAsph=window.__game.roadTex('asphalt',false,false);
  const tLot = T(S / 2, S / 2, (g, w, h) => { g.fillStyle = '#404143'; g.fillRect(0, 0, w, h); grain(g, w, h, w * 50, 0.12, 1.3, R); g.fillStyle = 'rgba(236,236,230,.85)'; g.fillRect(0, 0, w * 0.03, h); g.fillRect(0, h * 0.985, w, h * 0.015); }); // 1 place = 2,6 × 5 m
  const tCladd = T(S / 2, S / 2, (g, w, h) => { g.fillStyle = '#4a4d52'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += w / 12) { const l = g.createLinearGradient(x, 0, x + w / 12, 0); l.addColorStop(0, 'rgba(0,0,0,.3)'); l.addColorStop(0.5, 'rgba(255,255,255,.07)'); l.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = l; g.fillRect(x, 0, w / 12, h); } stains(g, w, h, 5, R); });
  const m = {
    fac, tint, S,
    shop: M({ map: sh.map, emissiveMap: sh.emi, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.9 }, 0.5),
    ads: new THREE.MeshBasicMaterial({ map: adAtlas(S), toneMapped: false }),
    signs: M({ map: signAtlas(), side: THREE.DoubleSide }, 0.6),
    roof: M({ map: tGravel }), tiles: M({ map: tTiles }, 0.75), pave: M({ map: tPave }, 0.9), conc: M({ map: tConc }, 0.9), grass: M({ map: tGrass }, 1),
    asph: M({ map: tAsph }, 0.9), lot: M({ map: tLot }, 0.9), clad: M({ map: tCladd }, 0.55, 0.3),
    roadM: M({ map: roadTex(true, S, R) }, .82), roadS: M({ map: roadTex(false, S, R) }, .82),
    paint: L({ color: '#eceae4' }), curb: M({ color: '#b9b6ae' }, 0.9),
    metal: M({ color: '#2d3034' }, 0.45, 0.6), steel: M({ color: '#9aa0a6' }, 0.35, 0.8), white: M({ color: '#e8e8e4' }, 0.6), black: M({ color: '#151618' }, 0.7), red: M({ color: '#b3261e' }, 0.5),
    wood: M({ color: '#7b5537' }, 0.8), green: M({ color: '#2f5f2a' }, 1), hedge: M({ color: '#355f2a' }, 1), yellow: M({ color: '#e0b21c' }, 0.5),
    glass: new THREE.MeshStandardMaterial({ color: '#a9c4d6', transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.2, envMap: env, depthWrite: false }),
    water: M({ color: '#3d6f8a' }, 0.05, 0.3),
    lamp: new THREE.MeshBasicMaterial({ color: '#ffe2b0', toneMapped: false }), neonR: new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false }), neonB: new THREE.MeshBasicMaterial({ color: '#3d9bff', toneMapped: false }),
    fabric: [M({ color: '#b8322a' }, 0.9), M({ color: '#e9e2cf' }, 0.9), M({ color: '#2d5d8a' }, 0.9), M({ color: '#2f6b3a' }, 0.9)],
    awning: [M({ color: '#8c2320' }, 0.9), M({ color: '#24476b' }, 0.9), M({ color: '#2f5a33' }, 0.9), M({ color: '#3a3a3e' }, 0.9)],
  };
  for (const k of ['metal', 'steel', 'white', 'black', 'red', 'wood', 'curb', 'clad', 'yellow', 'hedge', 'green', 'tiles', 'roof']) m[k].userData.cast = true;
  for (const f of m.fabric.concat(m.awning)) f.userData.cast = true;
  const pool = ctex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,220,160,.55)'); r.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }, false);
  m.pool = new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.22 });
  if(q>=1)for(const road of [m.roadM,m.roadS,m.asph]){road.bumpMap=road.map;road.bumpScale=.024;}
  return m;
}

// ---------- accumulateur de géométrie fusionnée (par matériau et par morceau de ville) ----------
function Acc() { this.map = new Map(); }
Acc.prototype.e = function (mat, x, z) { const k = mat.id + '|' + Math.floor(x / CH + 50) + ',' + Math.floor(z / CH + 50); let e = this.map.get(k); if (!e) this.map.set(k, e = { mat, p: [], n: [], u: [] }); return e; };
Acc.prototype.quad = function (mat, cx, cz, a, b, c, d, ua, ub, uc, ud) {
  const e = this.e(mat, cx, cz);
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const P = [a, b, c, a, c, d], U = [ua, ub, uc, ua, uc, ud];
  for (let i = 0; i < 6; i++) { e.p.push(P[i][0], P[i][1], P[i][2]); e.n.push(nx, ny, nz); e.u.push(U[i][0], U[i][1]); }
};
// boîte alignée : uv en mètres (tu, tv) ; f = faces { px, nx, pz, nz, top } (matériau ou null)
Acc.prototype.box = function (x0, x1, y0, y1, z0, z1, f, tu, tv, uo) {
  tu = tu || 1; tv = tv || 1; uo = uo || 0; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, v0 = y0 / tv, v1 = y1 / tv;
  if (f.pz) this.quad(f.pz, cx, cz, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [uo, v0], [uo + (x1 - x0) / tu, v0], [uo + (x1 - x0) / tu, v1], [uo, v1]);
  if (f.nz) this.quad(f.nz, cx, cz, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [uo, v0], [uo + (x1 - x0) / tu, v0], [uo + (x1 - x0) / tu, v1], [uo, v1]);
  if (f.px) this.quad(f.px, cx, cz, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [uo, v0], [uo + (z1 - z0) / tu, v0], [uo + (z1 - z0) / tu, v1], [uo, v1]);
  if (f.nx) this.quad(f.nx, cx, cz, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [uo, v0], [uo + (z1 - z0) / tu, v0], [uo + (z1 - z0) / tu, v1], [uo, v1]);
  const tt = f.tt || tu;
  if (f.top) this.quad(f.top, cx, cz, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0 / tt, -z1 / tt], [x1 / tt, -z1 / tt], [x1 / tt, -z0 / tt], [x0 / tt, -z0 / tt]);
};
Acc.prototype.flat = function (mat, x0, x1, z0, z1, y, t) { t = t || 1; this.quad(mat, (x0 + x1) / 2, (z0 + z1) / 2, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / t, -z1 / t], [x1 / t, -z1 / t], [x1 / t, -z0 / t], [x0 / t, -z0 / t]); };
const _v = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
Acc.prototype.geo = function (mat, g, m4) {
  _v.set(0, 0, 0).applyMatrix4(m4); const e = this.e(mat, _v.x, _v.z); _n3.getNormalMatrix(m4);
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(m4); e.p.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); e.n.push(_v.x, _v.y, _v.z); if (U) e.u.push(U.getX(i), U.getY(i)); else e.u.push(0, 0); }
};
// gabarit = [[matériau, géométrie non indexée, matrice locale]] posé en (x, y, z) tourné de ry
Acc.prototype.put = function (tpl, x, y, z, ry, s) { _q.setFromAxisAngle(UP, ry || 0); _s.setScalar(s || 1); _p.set(x, y, z); const W = new THREE.Matrix4().compose(_p, _q, _s); for (const [mt, g, lm] of tpl) this.geo(mt, g, _m4.multiplyMatrices(W, lm)); };
Acc.prototype.build = function (parent, shadows) {
  let n = 0;
  for (const e of this.map.values()) { if (!e.p.length) continue; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(e.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(e.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(e.u, 2)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, e.mat); m.matrixAutoUpdate = false; m.receiveShadow = !!shadows && !e.mat.transparent; m.castShadow = !!shadows && !!e.mat.userData.cast; if (e.mat.transparent) m.renderOrder = 3; m.userData.cull = true; parent.add(m); n++; }
  this.map.clear(); return n;
};
const NI = g => { const r = g.index ? g.toNonIndexed() : g; if (!r.attributes.normal) r.computeVertexNormals(); return r; };
const LM = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));

// ---------- construction ----------
// Route des deux cols. Le sol et les pas utilisent les mêmes triangles.
function alpineLoop(group, low, shadows, quality, trees, obstacle) {
  const rand=rng(4139), x0=216, z0=-507, size=1024, n=low?128:192, step=size/n;
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const geo=new THREE.PlaneGeometry(size,size,n,n).rotateX(-Math.PI/2).translate(x0+size/2,0,z0+size/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=p.getZ(i);
    const fade=smooth((x-234)/342)*smooth((1240-x)/100)*smooth((512-Math.abs(z-5))/140);
    const saddle=42+68*smooth((x-580)/535)+7*Math.cos((x-552)/53)+5*Math.sin(z/66)+2*Math.sin((x+z)/38);
    p.setY(i,fade*saddle);
  }
  function altitude(x,z){
    const u=(x-x0)/step,v=(z-z0)/step;
    if(u<0||v<0||u>=n||v>=n)return 0;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+j*(n+1);
    const right=p.getY(k+1),down=p.getY(k+n+1);
    return a+b<=1 ? (1-a-b)*p.getY(k)+a*right+b*down :
      (a+b-1)*p.getY(k+n+2)+(1-b)*right+(1-a)*down;
  }
  const route=new THREE.CatmullRomCurve3([
    [216,-40],[270,-40],[324,-88],[300,-160],[352,-188],[397,-129],
    [370,-57],[407,-26],[469,-65],[449,-150],[496,-183],[560,-114],
    [618,-158],[698,-174],[735,-243],[824,-288],[892,-235],[834,-177],
    [867,-120],[933,-166],[996,-262],[1088,-291],[1126,-238],[1071,-180],
    [1004,-144],[981,-84],[1067,-57],[1121,18],[1083,92],[1004,55],
    [967,112],[1044,189],[1105,238],[1061,300],[970,273],[912,177],
    [861,196],[886,277],[818,307],[758,235],[811,139],[866,79],
    [838,5],[810,-84],[755,-122],[707,-52],[644,-71],[595,-28],
    [624,13],[718,39],[739,111],[684,168],[598,122],[542,184],
    [483,151],[516,79],[477,40],[420,89],[404,167],[342,182],[278,141],[216,140]
  ].map(([x,z])=>new THREE.Vector3(x,0,z))).getPoints(1440);
  // Terrassement : lisser le profil longitudinal, puis raccorder les talus à la chaussée.
  const profile=route.map(p=>altitude(p.x,p.z));
  const levels=profile.map((_,i)=>{
    let sum=0,w=0;
    for(let d=-15;d<=15;d++){
      const weight=16-Math.abs(d);
      sum+=weight*profile[clamp(i+d,0,profile.length-1)];w+=weight;
    }
    return sum/w;
  });
  levels[0]=levels[levels.length-1]=0;
  for(let i=1;i<levels.length;i++)levels[i]=Math.min(levels[i],levels[i-1]+route[i].distanceTo(route[i-1])*.112);
  for(let i=levels.length-2;i>=0;i--)levels[i]=Math.min(levels[i],levels[i+1]+route[i].distanceTo(route[i+1])*.112);
  const nearest=new Float32Array(p.count).fill(Infinity),bed=new Float32Array(p.count);
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],dx=b.x-a.x,dz=b.z-a.z;
    const radius=Math.ceil((42+Math.hypot(dx,dz))/step);
    const u=Math.round((a.x-x0)/step),v=Math.round((a.z-z0)/step);
    for(let row=Math.max(0,v-radius);row<=Math.min(n,v+radius);row++)
      for(let col=Math.max(0,u-radius);col<=Math.min(n,u+radius);col++){
        const j=row*(n+1)+col,x=p.getX(j)-a.x,z=p.getZ(j)-a.z;
        const t=clamp((x*dx+z*dz)/(dx*dx+dz*dz),0,1),dist=(x-t*dx)**2+(z-t*dz)**2;
        if(dist>=nearest[j])continue;
        nearest[j]=dist;bed[j]=lerp(levels[i-1],levels[i],t);
      }
  }
  for(let i=0;i<p.count;i++){
    const blend=smooth((Math.sqrt(nearest[i])-13)/27);
    p.setY(i,lerp(bed[i],p.getY(i),blend));
  }
  geo.computeVertexNormals();
  const res=low?1024:2048;
  const tex=ctex(res,res,(g,w,h)=>{
    g.scale(w/size,h/size);g.translate(-x0,-z0);
    g.fillStyle='#65794a';g.fillRect(x0,z0,size,size);
    for(let i=0;i<1300;i++){
      g.fillStyle=i%2?'rgba(42,65,41,.12)':'rgba(191,176,112,.11)';
      g.beginPath();g.arc(x0+rand()*size,z0+rand()*size,4+rand()*18,0,TAU);g.fill();
    }
    g.beginPath();for(const pt of route)g.lineTo(pt.x,pt.z);
    g.lineJoin='round';
    for(const [width,color] of [[12,'#918975'],[10,'#777366']]){

      g.strokeStyle=color;g.lineWidth=width;g.stroke();
    }
    grain(g,size,size,45000,.14,.6,rand);
  });
  tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;tex.anisotropy=low?2:8;
  const land=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:tex}));
  if(!low&&window.Veg?.groundTex){
    const soil=Veg.groundTex(1,1);
    land.material.detailMap=soil;
    land.material.onBeforeCompile=shader=>{
      shader.uniforms.soil={value:soil};
      shader.fragmentShader='uniform sampler2D soil;\n'+shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\nvec3 ground=texture2D(soil,vUv*148.).rgb; diffuseColor.rgb*=clamp(ground*ground*3.1+.18,.32,1.42);');
    };
  }
  land.receiveShadow=shadows;land.userData.cull=true;geo.computeBoundingSphere();group.add(land);
  // Découpage aux arêtes de la grille : la chaussée épouse les mêmes triangles
  // que les suspensions, même aux raccords de pente dans les épingles.
  const positions=[],uvs=[];
  function halves(poly,axis,k){
    const lower=[],upper=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],da=axis(a)-k,db=axis(b)-k;
      if(da<=0)lower.push(a);
      if(da>=0)upper.push(a);
      if(da*db<0){
        const hit=a.map((v,j)=>lerp(v,b[j],da/(da-db)));
        lower.push(hit);upper.push(hit);
      }
    }
    return [lower,upper];
  }
  function roadPatch(corners){
    let pieces=[corners];
    for(const axis of [p=>p[0],p=>p[1],p=>p[0]+p[1]]){
      const values=corners.map(axis),end=Math.max(...values);
      for(let k=Math.floor(Math.min(...values))+1;k<end;k++){
        pieces=pieces.flatMap(poly=>halves(poly,axis,k).filter(v=>v.length>2));
      }
    }
    for(const poly of pieces)for(let i=1;i<poly.length-1;i++){
      for(const [a,b,u,v] of [poly[0],poly[i],poly[i+1]]){
        const x=x0+a*step,z=z0+b*step;
        positions.push(x,altitude(x,z)+.019,z);uvs.push(u,v);
      }
    }
  }
  let previous=null,meters=0;
  route.forEach((pt,i)=>{
    const dir=route[Math.min(route.length-1,i+1)].clone().sub(route[Math.max(0,i-1)]).normalize();
    if(i)meters+=pt.distanceTo(route[i-1]);
    const edge=[-4.25,4.25].map((r,j)=>[(pt.x+dir.z*r-x0)/step,(pt.z-dir.x*r-z0)/step,j,meters/20]);
    if(previous)roadPatch([previous[0],edge[0],edge[1],previous[1]]);
    previous=edge;
  });
  const asphalt=new THREE.BufferGeometry();
  asphalt.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  asphalt.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));asphalt.computeVertexNormals();
  const surface=window.__game.roadTex('asphalt',true);
  const roadMat=low?new THREE.MeshLambertMaterial({map:surface}):new THREE.MeshStandardMaterial({
    map:surface,roughness:.82,bumpMap:quality>=1?surface:null,bumpScale:.024});
  roadMat.polygonOffset=true;roadMat.polygonOffsetFactor=-1;roadMat.polygonOffsetUnits=-4;
  const asphaltMesh=new THREE.Mesh(asphalt,roadMat);asphaltMesh.name='Route des cols';
  asphaltMesh.receiveShadow=shadows;group.add(asphaltMesh);
  const count=low?490:[760,1250,1850,2600][quality],matrix=new THREE.Matrix4();
  const samples=new Map();
  for(const p of route){
    const key=Math.floor(p.x/24)*1000+Math.floor(p.z/24);
    if(!samples.has(key))samples.set(key,[]);
    samples.get(key).push(p);
  }
  function clearRoad(x,z,r){
    const k=Math.floor(x/24)*1000+Math.floor(z/24);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const list=samples.get(k+i*1000+j);
      if(list&&list.some(p=>(p.x-x)**2+(p.z-z)**2<r*r))return false;
    }
    return true;
  }
  // Les premiers bosquets gardent le même emplacement quel que soit le préréglage.
  const forest=rng(5091);
  for(let i=0;i<count;i++){
    const side=forest()<.5?-1:1, anchor=route[Math.floor(forest()*route.length)];
    const x=i%3?anchor.x+forest()*112-56:260+forest()*900;
    const z=i%3?anchor.z+side*(forest()*60+7):forest()*720-355;
    const h=7+forest()*12,kind=forest();
    if(x<245||x>1175||Math.abs(z)>365||!clearRoad(x,z,9.5))continue;
    const y=altitude(x,z);
    trees.push({x,z,y:y-.18,s:h,k:y<39&&kind<.31?'bouleau':kind<.58?'sapin':'pin'});
  }
  if(!low)for(let i=0;i<route.length;i+=quality>=2?1:3){
    const pt=route[i],dir=route[Math.min(i+1,route.length-1)].clone().sub(route[Math.max(0,i-1)]).normalize();
    const d=(rand()<.5?-1:1)*(6.6+rand()*5);
    const x=pt.x+dir.z*d,z=pt.z-dir.x*d;
    if(x>239&&clearRoad(x,z,6))trees.push({x,z,y:altitude(x,z)-.06,s:.42+rand()*1.14,k:rand()<.5?'buisson':'herbe'});
  }
  const crag=new THREE.DodecahedronGeometry(1,low?0:1);
  const rp=crag.attributes.position;
  for(let i=0;i<rp.count;i++){
    const x=rp.getX(i),y=rp.getY(i),z=rp.getZ(i);
    const f=1+.13*Math.cos(x*7+y*5)*Math.sin(z*12-y);
    rp.setXYZ(i,x*f,y*f,z*f);
  }
  crag.computeVertexNormals();
  const rock=new THREE.InstancedMesh(crag,
    new THREE.MeshLambertMaterial(),low?130:415);
  const orientation=new THREE.Quaternion(),scale=new THREE.Vector3(),base=new THREE.Vector3();
  for(let i=0;i<rock.count;i++){
    const x=280+rand()*870,z=rand()*710-345;
    if(!clearRoad(x,z,15)){i--;continue;}
    const r=1+rand()*6;
    scale.set(r,.45*r+rand()*r,r*.73);
    orientation.setFromEuler(new THREE.Euler(rand()*.35,rand()*TAU,rand()*.45));
    rock.setMatrixAt(i,matrix.compose(base.set(x,altitude(x,z)-.25*r,z),orientation,scale));
    rock.setColorAt(i,new THREE.Color(0x736e64).convertSRGBToLinear().multiplyScalar(.68+rand()*.55));
  }
  rock.frustumCulled=false;rock.receiveShadow=shadows;group.add(rock);
  // Glissières galvanisées sur le côté aval des pentes et l'extérieur des virages.
  const beams=[],poles=[];
  function railPoint(i,sign){
    const dir=route[i+1].clone().sub(route[i-1]).normalize();
    const x=route[i].x+sign*5*dir.z,z=route[i].z-sign*5*dir.x;
    return new THREE.Vector3(x,altitude(x,z)+.72,z);
  }
  for(let i=3;i<route.length-3;i++){
    const a=route[i-2],b=route[i],c=route[i+2];
    if(b.x<265)continue;
    const bend=(b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x);
    for(const sign of [-1,1]){
      const from=railPoint(i,sign);
      const drop=altitude(b.x,b.z)-altitude(b.x+6*(from.x-b.x),b.z+6*(from.z-b.z));
      if(drop<3.6&&bend*sign<4.2)continue;
      const to=railPoint(i+1,sign),dir=to.clone().sub(from);
      const mid=from.clone().lerp(to,.5),len=dir.length();
      const rot=Math.atan2(dir.x,dir.z);
      obstacle(mid.x,mid.z,.12,Math.hypot(dir.x,dir.z)*.51,rot,mid.y-.73,mid.y+.15);
      orientation.setFromUnitVectors(new THREE.Vector3(0,0,1),dir.normalize());
      beams.push(matrix.compose(mid,orientation,scale.set(.127,.26,len+.095)).clone());
      poles.push(matrix.makeScale(.105,.85,.115).setPosition(from.x,from.y-.39,from.z).clone());
    }
  }
  for(const [items,color] of [[beams,0x939fa7],[poles,0x535e64]]){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial({color:new THREE.Color(color).convertSRGBToLinear()}),items.length);
    items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.receiveShadow=shadows;mesh.frustumCulled=false;group.add(mesh);
  }
  // Balises réfléchissantes en bord de chaussée, espacées selon la distance réelle.
  const posts=[];
  let distance=0;
  for(let i=1;i<route.length-1;i++){
    distance+=route[i].distanceTo(route[i-1]);
    if(distance<18)continue;
    distance-=18;
    const dir=route[i+1].clone().sub(route[i-1]).normalize();
    for(const side of [-5.2,5.2]){
      const x=route[i].x+side*dir.z,z=route[i].z-side*dir.x;
      posts.push([x,altitude(x,z),z]);
    }
  }
  for(const [w,h,dy,color] of [[.16,1,.46,0xe6e5d8],[.18,.19,.77,0xc34323]]){
    const markers=new THREE.InstancedMesh(new THREE.BoxGeometry(w,h,w),new THREE.MeshLambertMaterial({color}),posts.length);
    posts.forEach(([x,y,z],i)=>markers.setMatrixAt(i,matrix.makeTranslation(x,y+dy,z)));
    markers.geometry.boundingSphere=geo.boundingSphere.clone();
    markers.userData.cull=true;
    group.add(markers);
  }
  altitude.road=route;
  return altitude;
}

function build(opts) {
  const q = opts.q, low = !!opts.low, R = rng(1234567), shadows = q > 0 && !low;
  const group = new THREE.Group(); group.name = 'ville';
  const env = opts.env || null;
  const M = mats(q, low, env), A = new Acc();
  const cols = []; // collisions statiques (personnage)
  const B = (x0, x1, z0, z1, y0, y1, tag) => cols.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, rot: 0, y0, y1, tag });
  const Cy = (x, z, r, y0, y1, tag) => cols.push({ x, z, r, y0, y1, cyl: 1, tag });
  const OB = (x, z, hx, hz, rot, y0, y1) => cols.push({ x, z, hx, hz, rot, y0, y1 });
  const parked = []; // voitures garées {x, z, yaw}
  const trees = []; // {x, z, s, k}
  const lensList = []; // feux : {x, y, z, ry, node, axis, c}
  const stats = { buildings: 0, shops: 0, houses: 0, lamps: 0, trees: 0, parked: 0 };

  // nœuds (carrefours)
  const nodes = [], nodeAt = {};
  XS.forEach((x, i) => ZS.forEach((z, j) => { const corner = (i === 0 || i === XS.length - 1) && (j === 0 || j === ZS.length - 1);
    const round = ROUNDS.some(r => r[0] === x && r[1] === z);
    const n = { x, z, i, j, corner, round, sig: !corner && !round, bx: hwOf(isMX(x)), bz: hwOf(isMZ(z)), off: R() * 42, inc: [], out: [], st: -1 };
    nodes.push(n); nodeAt[i + ',' + j] = n; }));
  const edgeOf = (n, axis) => n.round ? RO + 3 : n.corner ? (axis === 'x' ? n.bx : n.bz) + 1.2 : (axis === 'x' ? n.bx : n.bz) + 4.3; // distance du centre au bout de voie
  const boxOf = (n, axis) => n.round ? Math.sqrt(RO * RO - Math.pow(axis === 'x' ? n.bz : n.bx, 2)) + 0.3 : (axis === 'x' ? n.bx : n.bz);
  // voies
  const lanes = [];
  const mkLane = (x0, z0, x1, z1, axis, k, n, from, to, main) => { const len = Math.hypot(x1 - x0, z1 - z0), L = { id: lanes.length, x0, z0, x1, z1, dx: (x1 - x0) / len, dz: (z1 - z0) / len, len, axis, k, n, from, to, main, vmax: 13.9, man: {} };
    L.path = mkPath([x0, x1], [z0, z1]); lanes.push(L); from.out.push(L); to.inc.push(L); return L; };
  // routes est-ouest (z constant) et nord-sud (x constant) : géométrie + voies
  const roadSeg = (A1, B1, axis) => { // A1 → B1 dans le sens croissant
    const main = axis === 'x' ? isMZ(A1.z) : isMX(A1.x), hw = hwOf(main), nl = main ? 2 : 1, mat = main ? M.roadM : M.roadS;
    if (axis === 'x') { const z = A1.z, xa = A1.x + boxOf(A1, 'x'), xb = B1.x - boxOf(B1, 'x'), ea = A1.x + edgeOf(A1, 'x'), eb = B1.x - edgeOf(B1, 'x');
      A.quad(mat, (xa + xb) / 2, z, [xa, 0.02, z + hw], [xb, 0.02, z + hw], [xb, 0.02, z - hw], [xa, 0.02, z - hw], [1, xa / 12], [1, xb / 12], [0, xb / 12], [0, xa / 12]);
      for (let k = 0; k < nl; k++) { mkLane(ea, z + (k + 0.5) * LW, eb, z + (k + 0.5) * LW, 'x', k, nl, A1, B1, main); mkLane(eb, z - (k + 0.5) * LW, ea, z - (k + 0.5) * LW, 'x', k, nl, B1, A1, main); }
      return { main, hw, a: xa, b: xb, c: z }; }
    const x = A1.x, za = A1.z + boxOf(A1, 'z'), zb = B1.z - boxOf(B1, 'z'), ea = A1.z + edgeOf(A1, 'z'), eb = B1.z - edgeOf(B1, 'z');
    A.quad(mat, x, (za + zb) / 2, [x - hw, 0.02, zb], [x + hw, 0.02, zb], [x + hw, 0.02, za], [x - hw, 0.02, za], [0, -zb / 12], [1, -zb / 12], [1, -za / 12], [0, -za / 12]);
    for (let k = 0; k < nl; k++) { mkLane(x - (k + 0.5) * LW, ea, x - (k + 0.5) * LW, eb, 'z', k, nl, A1, B1, main); mkLane(x + (k + 0.5) * LW, eb, x + (k + 0.5) * LW, ea, 'z', k, nl, B1, A1, main); }
    return { main, hw, a: za, b: zb, c: x };
  };
  const segs = [];
  for (let j = 0; j < ZS.length; j++) for (let i = 0; i < XS.length - 1; i++) segs.push(Object.assign(roadSeg(nodeAt[i + ',' + j], nodeAt[(i + 1) + ',' + j], 'x'), { axis: 'x' }));
  for (let i = 0; i < XS.length; i++) for (let j = 0; j < ZS.length - 1; j++) segs.push(Object.assign(roadSeg(nodeAt[i + ',' + j], nodeAt[i + ',' + (j + 1)], 'z'), { axis: 'z' }));

  // carrefours : bitume, passages piétons, lignes d'arrêt, feux / rond-point
  const zebra = (n, axis, sd) => { // sd = côté (+1 / -1) le long de l'axe
    const hw = axis === 'x' ? n.bz : n.bx, b = axis === 'x' ? n.bx : n.bz, d0 = b + 0.6, d1 = b + 3.6;
    for (let w = -hw + 0.6; w < hw - 0.5; w += 1.1) {
      if (axis === 'x') { const xa = n.x + sd * d0, xb = n.x + sd * d1; A.flat(M.paint, Math.min(xa, xb), Math.max(xa, xb), n.z + w, n.z + w + 0.55, 0.04); }
      else { const za = n.z + sd * d0, zb = n.z + sd * d1; A.flat(M.paint, n.x + w, n.x + w + 0.55, Math.min(za, zb), Math.max(za, zb), 0.04); } }
    // ligne d'arrêt (voies entrantes = côté droit en arrivant)
    const s0 = b + 4.0;
    if (axis === 'x') { const x = n.x + sd * s0, zz = sd > 0 ? [n.z - hw + PK, n.z] : [n.z, n.z + hw - PK]; A.flat(M.paint, x - 0.2, x + 0.2, zz[0], zz[1], 0.04); }
    else { const z = n.z + sd * s0, xx = sd > 0 ? [n.x, n.x + hw - PK] : [n.x - hw + PK, n.x]; A.flat(M.paint, xx[0], xx[1], z - 0.2, z + 0.2, 0.04); }
  };
  const has = (n, di, dj) => !!nodeAt[(n.i + di) + ',' + (n.j + dj)];
  const tlHead = (() => { const t = []; t.push([M.metal, NI(new THREE.CylinderGeometry(0.07, 0.08, 3.4, 8)), LM(0, 1.7, 0)]); t.push([M.black, NI(new THREE.BoxGeometry(0.34, 0.95, 0.26)), LM(0, 2.95, 0)]); t.push([M.black, NI(new THREE.BoxGeometry(0.5, 1.15, 0.04)), LM(0, 2.95, -0.15)]); return t; })();
  const tlArm = (len) => [[M.metal, NI(new THREE.CylinderGeometry(0.06, 0.06, len, 6)), LM(len / 2, 5.3, 0, 0, 0, Math.PI / 2)], [M.black, NI(new THREE.BoxGeometry(0.34, 0.95, 0.26)), LM(len - 0.4, 4.75, 0)], [M.metal, NI(new THREE.CylinderGeometry(0.09, 0.1, 5.5, 8)), LM(0, 2.75, 0)]];
  for (const n of nodes) {
    if (n.round) {
      // anneau de bitume + îlot central
      const seg = 48; for (let k = 0; k < seg; k++) { const a0 = k / seg * TAU, a1 = (k + 1) / seg * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        A.quad(M.asph, n.x, n.z, [n.x + c0 * RI, 0.018, n.z + s0 * RI], [n.x + c1 * RI, 0.018, n.z + s1 * RI], [n.x + c1 * RO, 0.018, n.z + s1 * RO], [n.x + c0 * RO, 0.018, n.z + s0 * RO], [c0 * RI / 8, s0 * RI / 8], [c1 * RI / 8, s1 * RI / 8], [c1 * RO / 8, s1 * RO / 8], [c0 * RO / 8, s0 * RO / 8]);
        A.quad(M.grass, n.x, n.z, [n.x, 0.32, n.z], [n.x + c1 * (RI - 0.3), 0.32, n.z + s1 * (RI - 0.3)], [n.x + c0 * (RI - 0.3), 0.32, n.z + s0 * (RI - 0.3)], [n.x + c0 * (RI - 0.3), 0.32, n.z + s0 * (RI - 0.3)], [0, 0], [c1, s1], [c0, s0], [c0, s0]);
        A.quad(M.curb, n.x, n.z, [n.x + c1 * RI, 0, n.z + s1 * RI], [n.x + c0 * RI, 0, n.z + s0 * RI], [n.x + c0 * (RI - 0.3), 0.32, n.z + s0 * (RI - 0.3)], [n.x + c1 * (RI - 0.3), 0.32, n.z + s1 * (RI - 0.3)], [0, 0], [1, 0], [1, 1], [0, 1]);
        if (k % 2 === 0) A.quad(M.paint, n.x, n.z, [n.x + c0 * (RI + 0.3), 0.04, n.z + s0 * (RI + 0.3)], [n.x + c1 * (RI + 0.3), 0.04, n.z + s1 * (RI + 0.3)], [n.x + c1 * (RI + 0.45), 0.04, n.z + s1 * (RI + 0.45)], [n.x + c0 * (RI + 0.45), 0.04, n.z + s0 * (RI + 0.45)], [0, 0], [0, 0], [0, 0], [0, 0]); }
      Cy(n.x, n.z, RI, 0, 0.32, 'island');
      // sculpture : arches d'acier
      for (let k = 0; k < 3; k++) A.put([[M.steel, NI(new THREE.TorusGeometry(3.2 + k * 0.6, 0.12, 8, 32, Math.PI)), LM(0, 0.3, 0)]], n.x, 0, n.z, k * 1.05);
      for (let k = 0; k < 3; k++) trees.push({ x: n.x + Math.cos(k * 2.1 + 0.5) * 5, z: n.z + Math.sin(k * 2.1 + 0.5) * 5, s: 7, k: 'bouleau' });
      // céder le passage + sens giratoire à chaque entrée
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!has(n, di, dj)) continue; const ax = di ? 'x' : 'z', hw = ax === 'x' ? n.bz : n.bx, d = RO + 3.5;
        // ligne de cédez-le-passage (pointillés) sur les voies entrantes
        for (let w = 0.2; w < hw - PK; w += 1.0) { if (ax === 'x') { const x = n.x + di * d, z = n.z - di * (w + 0.25); A.flat(M.paint, x - 0.15, x + 0.15, z - 0.25, z + 0.25, 0.04); } else { const z = n.z + dj * d, x = n.x + dj * (w + 0.25); A.flat(M.paint, x - 0.25, x + 0.25, z - 0.15, z + 0.15, 0.04); } }
        const px = ax === 'x' ? n.x + di * (d + 1) : n.x + dj * (hw + 1.2), pz = ax === 'x' ? n.z - di * (hw + 1.2) : n.z + dj * (d + 1), ry = ax === 'x' ? (di > 0 ? Math.PI / 2 : -Math.PI / 2) : (dj > 0 ? 0 : Math.PI);
        signPost(px, pz, ry, [2, 3]); }
      continue; }
    A.flat(M.asph, n.x - n.bx, n.x + n.bx, n.z - n.bz, n.z + n.bz, 0.019, 8);
    if (n.corner) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (has(n, di, dj)) zebra(n, di ? 'x' : 'z', di || dj);
    // feux : un mât à droite de chaque arrivée, potence au-dessus des avenues
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!has(n, di, dj)) continue;
      const ax = di ? 'x' : 'z', sd = di || dj, hw = ax === 'x' ? n.bz : n.bx, b = (ax === 'x' ? n.bx : n.bz) + 4.0, main = hw > 8;
      // l'arrivée vient du côté sd et roule vers -sd ; sa droite :
      const fx = ax === 'x' ? -sd : 0, fz = ax === 'z' ? -sd : 0, rx = -fz, rz = fx;
      const px = n.x + sd * (ax === 'x' ? b : 0) + rx * (hw + 0.7), pz = n.z + sd * (ax === 'z' ? b : 0) + rz * (hw + 0.7), ry = Math.atan2(-fx, -fz); // tête tournée vers le trafic
      A.put(tlHead, px, 0.15, pz, ry); Cy(px, pz, 0.12, 0, 3.6);
      const lens = (lx, ly, lz) => { for (let c = 0; c < 3; c++) lensList.push({ x: lx, y: ly + (1 - c) * 0.29, z: lz, ry, node: n, axis: ax, c }); };
      const ox = Math.sin(ry) * 0.14, oz = Math.cos(ry) * 0.14; lens(px + ox, 3.1, pz + oz);
      if (main) { const len = hw - 1.2, armRy = Math.atan2(-rx, -rz) - Math.PI / 2;
        A.put(tlArm(len), px, 0.15, pz, Math.atan2(rz, -rx)); // potence vers le centre de la route
        const hx = px - rx * (len - 0.4), hz = pz - rz * (len - 0.4); lens(hx + ox, 4.9, hz + oz); }
    }
  }
  function signPost(x, z, ry, kinds) { const t = [[M.metal, NI(new THREE.CylinderGeometry(0.04, 0.04, 2.6 + kinds.length * 0.7, 6)), LM(0, (2.6 + kinds.length * 0.7) / 2, 0)]];
    kinds.forEach((k, i) => { const g = NI(new THREE.PlaneGeometry(0.65, 0.65)); const u = g.attributes.uv, row = Math.floor(k / 4); for (let v = 0; v < u.count; v++) u.setXY(v, ((k % 4) + u.getX(v)) / 4, 1 - (row + 1) / 2 + u.getY(v) / 2); t.push([M.signs, g, LM(0, 2.4 + i * 0.72, 0.05)]); });
    A.put(t, x, 0.15, z, ry); Cy(x, z, 0.06, 0, 2.6); }

  // ---------- gabarits de mobilier ----------
  const lampT = [[M.metal, NI(new THREE.CylinderGeometry(0.07, 0.11, 7, 8)), LM(0, 3.5, 0)], [M.metal, NI(new THREE.BoxGeometry(0.08, 0.08, 1.5)), LM(0, 6.9, 0.7)], [M.metal, NI(new THREE.BoxGeometry(0.34, 0.12, 0.7)), LM(0, 6.85, 1.35)], [M.lamp, NI(new THREE.BoxGeometry(0.28, 0.02, 0.6)), LM(0, 6.78, 1.35)]];
  const benchT = [[M.wood, NI(new THREE.BoxGeometry(1.8, 0.06, 0.45)), LM(0, 0.45, 0)], [M.wood, NI(new THREE.BoxGeometry(1.8, 0.4, 0.05)), LM(0, 0.72, -0.22, -0.15)], [M.metal, NI(new THREE.BoxGeometry(0.06, 0.45, 0.45)), LM(-0.8, 0.22, 0)], [M.metal, NI(new THREE.BoxGeometry(0.06, 0.45, 0.45)), LM(0.8, 0.22, 0)]];
  const binT = [[M.green, NI(new THREE.CylinderGeometry(0.26, 0.22, 0.85, 12)), LM(0, 0.42, 0)], [M.metal, NI(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12)), LM(0, 0.87, 0)]];
  const bollT = [[M.metal, NI(new THREE.CylinderGeometry(0.08, 0.09, 0.9, low ? 6 : 8, 1, true)), LM(0, 0.45, 0)], [M.steel, NI(new THREE.SphereGeometry(0.09, low ? 6 : 8, low ? 3 : 5, 0, Math.PI * 2, 0, Math.PI / 2)), LM(0, 0.9, 0)]];
  const hydrT = [[M.red, NI(new THREE.CylinderGeometry(0.14, 0.16, 0.7, 10)), LM(0, 0.35, 0)], [M.red, NI(new THREE.SphereGeometry(0.15, 10, 6)), LM(0, 0.72, 0)], [M.steel, NI(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 6)), LM(0, 0.5, 0, 0, 0, Math.PI / 2)]];
  const shelterT = (() => { const t = [[M.metal, NI(new THREE.BoxGeometry(4.2, 0.12, 1.7)), LM(0, 2.55, 0)], [M.glass, NI(new THREE.BoxGeometry(4.0, 2.2, 0.03)), LM(0, 1.35, -0.8)], [M.glass, NI(new THREE.BoxGeometry(0.03, 2.2, 1.5)), LM(-2.0, 1.35, 0)]];
    for (const x of [-2.05, 2.05]) for (const z of [-0.82, 0.8]) t.push([M.metal, NI(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6)), LM(x, 1.25, z)]);
    t.push([M.metal, NI(new THREE.BoxGeometry(1.6, 0.05, 0.38)), LM(0.6, 0.48, -0.55)]);
    const g = NI(new THREE.PlaneGeometry(1.2, 1.75)), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 1 / 3 + u.getX(i) / 3 * 0.75, 0.5 + u.getY(i) * 0.5); t.push([M.ads, g, LM(2.05, 1.3, 0.05, 0, Math.PI / 2)]);
    return t; })();
  const mupiT = (k) => { const g = NI(new THREE.PlaneGeometry(1.2, 1.75)), u = g.attributes.uv, u0 = (k % 3) / 3, v1 = 1 - Math.floor(k / 3) / 2; for (let i = 0; i < u.count; i++) u.setXY(i, u0 + 0.04 + u.getX(i) / 3 * 0.75, v1 - 0.5 + u.getY(i) * 0.5); const g2 = g.clone();
    return [[M.metal, NI(new THREE.BoxGeometry(1.4, 2.0, 0.22)), LM(0, 1.75, 0)], [M.ads, g, LM(0, 1.75, 0.115)], [M.ads, g2, LM(0, 1.75, -0.115, 0, Math.PI)], [M.metal, NI(new THREE.BoxGeometry(0.3, 0.75, 0.15)), LM(0, 0.37, 0)]]; };
  const terraceT = (fab) => [[M.white, NI(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 14)), LM(0, 0.74, 0)], [M.metal, NI(new THREE.CylinderGeometry(0.04, 0.04, 0.74, 6)), LM(0, 0.37, 0)], [M.metal, NI(new THREE.BoxGeometry(0.42, 0.05, 0.42)), LM(-0.6, 0.45, 0)], [M.metal, NI(new THREE.BoxGeometry(0.42, 0.45, 0.04)), LM(-0.8, 0.68, 0, 0, Math.PI / 2)], [M.metal, NI(new THREE.BoxGeometry(0.42, 0.05, 0.42)), LM(0.6, 0.45, 0)], [M.metal, NI(new THREE.BoxGeometry(0.42, 0.45, 0.04)), LM(0.8, 0.68, 0, 0, Math.PI / 2)],
    [M.metal, NI(new THREE.CylinderGeometry(0.025, 0.025, 2.3, 6)), LM(0, 1.15, 0)], [fab, NI(new THREE.ConeGeometry(1.25, 0.45, 8, 1, true)), LM(0, 2.35, 0)]];
  const pitT = [[M.black, NI(new THREE.BoxGeometry(1.3, 0.02, 1.3)), LM(0, 0.0, 0)]];

  let stationArea = null;
  const buildingsList = [];
  // ---------- îlots (blocs) ----------
  const blocks = [];
  for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < ZS.length - 1; j++) {
    const xa = XS[i], xb = XS[i + 1], za = ZS[j], zb = ZS[j + 1];
    const c = { i:i-2, j:j-1, x0: xa + hwOf(isMX(xa)), x1: xb - hwOf(isMX(xb)), z0: za + hwOf(isMZ(za)), z1: zb - hwOf(isMZ(zb)), sw: [swOf(isMX(xa)), swOf(isMX(xb)), swOf(isMZ(za)), swOf(isMZ(zb))], mainSide: [isMX(xa), isMX(xb), isMZ(za), isMZ(zb)] };
    c.ix0 = c.x0 + c.sw[0]; c.ix1 = c.x1 - c.sw[1]; c.iz0 = c.z0 + c.sw[2]; c.iz1 = c.z1 - c.sw[3]; blocks.push(c); }
  const roundNear = (x, z, r) => ROUNDS.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < r);
  const inGarage = (x0, x1, z0, z1) => !(x1 < GARAGE.x0 - 1 || x0 > 21 || z1 < GARAGE.z0 - 1 || z0 > GARAGE.z1 + 1);
  // trottoirs (bordure + dalles) : 4 bandes par îlot, coupées près des ronds-points
  for (const c of blocks) {
    const side = (x0, x1, z0, z1) => { // retire la partie qui mord sur un rond-point
      for (const [rx, rz] of ROUNDS) { const lim = RO + 0.6;
        if (x1 - x0 > z1 - z0) { const zc = Math.abs((z0 + z1) / 2 - rz); if (zc < lim + 6) { const a = Math.sqrt(Math.max(0, lim * lim - Math.min(zc, lim) ** 2)) + 3; if (rx > x0 - a && rx < x1 + a) { if (rx < (x0 + x1) / 2) x0 = Math.max(x0, rx + a); else x1 = Math.min(x1, rx - a); } } }
        else { const xc = Math.abs((x0 + x1) / 2 - rx); if (xc < lim + 6) { const a = Math.sqrt(Math.max(0, lim * lim - Math.min(xc, lim) ** 2)) + 3; if (rz > z0 - a && rz < z1 + a) { if (rz < (z0 + z1) / 2) z0 = Math.max(z0, rz + a); else z1 = Math.min(z1, rz - a); } } } }
      if (x1 - x0 < 0.5 || z1 - z0 < 0.5) return;
      A.box(x0, x1, 0, 0.15, z0, z1, { top: M.pave, px: M.curb, nx: M.curb, pz: M.curb, nz: M.curb, tt: 2 }, 1, 1); B(x0, x1, z0, z1, 0, 0.15, 'side'); };
    side(c.x0, c.x1, c.z0, c.iz0); side(c.x0, c.x1, c.iz1, c.z1); side(c.x0, c.ix0, c.iz0, c.iz1); side(c.ix1, c.x1, c.iz0, c.iz1);
  }
  // sol des cours / jardins
  const ground = (mat, x0, x1, z0, z1, t) => { A.flat(mat, x0, x1, z0, z1, 0.03, t || 4); };

  // ---------- bâtiments ----------
  const SHOPN = SHOPS.length;
  function building(x0, x1, z0, z1, h, style, face, shop, tintCol) { // face : 'nx' | 'px' | 'nz' | 'pz' = côté rue
    stats.buildings++; buildingsList.push({ x0, x1, z0, z1, h, face });
    const mat = tintCol ? M.tint(style, tintCol) : M.fac[style], uo = Math.floor(R() * 4) * 0.5 * 0;
    A.box(x0, x1, 0, h, z0, z1, { px: mat, nx: mat, pz: mat, nz: mat }, FT.u, FT.v, uo);
    // toit : gravier, acrotère, édicules
    A.box(x0, x1, h, h + 0.05, z0, z1, { top: M.roof, tt: 4 }, 4, 4);
    const pt = 0.25, ph = 0.9; A.box(x0, x1, h, h + ph, z0, z0 + pt, { pz: M.conc, nz: M.conc, px: M.conc, nx: M.conc, top: M.conc }, 4, 4); A.box(x0, x1, h, h + ph, z1 - pt, z1, { pz: M.conc, nz: M.conc, px: M.conc, nx: M.conc, top: M.conc }, 4, 4);
    A.box(x0, x0 + pt, h, h + ph, z0, z1, { px: M.conc, nx: M.conc, top: M.conc }, 4, 4); A.box(x1 - pt, x1, h, h + ph, z0, z1, { px: M.conc, nx: M.conc, top: M.conc }, 4, 4);
    const w = x1 - x0, d = z1 - z0;
    if (w > 8 && d > 8) { for (let k = 0; k < 1 + (R() * 3 | 0); k++) { const bx = x0 + 2 + R() * (w - 5), bz = z0 + 2 + R() * (d - 5); A.box(bx, bx + 1.6, h, h + 1.2, bz, bz + 1.1, { px: M.steel, nx: M.steel, pz: M.steel, nz: M.steel, top: M.steel }, 2, 2); }
      if (R() < 0.35) { const bx = x0 + 2 + R() * (w - 6), bz = z0 + 2 + R() * (d - 6); A.box(bx, bx + 3, h, h + 2.6, bz, bz + 3, { px: M.conc, nx: M.conc, pz: M.conc, nz: M.conc, top: M.roof }, 4, 4); } }
    // Repère local le long de la rue. Les modules sont fusionnés par quartier.
    const alongX=face==='nz'||face==='pz', span=alongX?w:d;
    const out=face==='pz'||face==='px'?1:-1;
    const edge=alongX?(out>0?z1:z0):(out>0?x1:x0);
    function detail(u,y,offset,width,height,depth,material){
      const center=(alongX?x0:z0)+u, v=edge+offset*out;
      const cx=alongX?center:v, cz=alongX?v:center;
      const dx=(alongX?width:depth)/2,dz=(alongX?depth:width)/2;
      A.box(cx-dx,cx+dx,y,y+height,cz-dz,cz+dz,
        {top:material,px:material,nx:material,pz:material,nz:material},2,2);
      if(y>2.3)A.quad(M.metal,cx,cz,[cx-dx,y,cz-dz],[cx+dx,y,cz-dz],
        [cx+dx,y,cz+dz],[cx-dx,y,cz+dz],[0,0],[1,0],[1,1],[0,1]);
    }
    const modern=style==='moderne', bays=Math.max(1,Math.floor(span/6));
    const topMat=modern?M.steel:M.curb;
    detail(span/2,h-.28,.14,span+.25,.32,.38,topMat);
    detail(span/2,shop?4.18:3.14,.19,span,.16,.46,topMat);
    if(!shop){
      detail(span/2,.12,.065,2.1,2.58,.15,M.metal);
      detail(span/2,2.72,.59,3.2,.15,1.26,topMat);
      detail(span/2,.17,.155,.055,2.38,.043,M.steel);
      for(const s of [-1,1])detail(span/2+s*1.14,.12,.115,.22,2.6,.33,topMat);
    }
    if(!low&&q>0){
      const glassTower=modern||style==='verre';
      const trim=glassTower?M.metal:topMat;
      for(const side of [.19,span-.19]){
        detail(side,.18,.11,.34,h-.34,.28,trim);
        if(q>=2)detail(side,.18,.29,.085,h-.34,.105,M.steel);
      }
      if(glassTower){
        for(let u=3;u<span-.3;u+=3)detail(u,4.35,.06,.085,Math.max(.1,h-4.35),.17,M.steel);
      }else{
        const sill=style==='pierre'?.55:style==='beton'?.95:style==='brique'?.85:.9;
        for(let y=6.4+sill;y<Math.min(h-1,q===1?11:q===2?18:32);y+=3.2){
          for(let u=1.5;u<span-.6;u+=3){
            detail(u,y-.11,.113,style==='beton'?2.78:1.55,.105,.26,trim);
          }
        }
        detail(span/2,h-.57,.13,span,.1,.31,M.conc);
      }
      // Couronnements en retrait, linteaux et conduites sur les façades de rue.
      if(q>=2&&h>8){
        if(!glassTower){
          const pipe=span-.53;
          detail(pipe,.24,.18,.092,h-.64,.12,M.steel);
          for(let y=3.2;y<h-.9;y+=6.4)detail(pipe,y,.18,.145,.074,.15,M.metal);
          if(style==='pierre'||style==='brique'){
            detail(span/2,h-.18,.29,span+.38,.16,.68,M.curb);
            for(let u=.74;u<span-.3;u+=1.5)detail(u,h-.54,.32,.23,.36,.41,M.curb);
            for(let u=1.5;u<span-.6;u+=3){
              detail(u,6.4+(style==='pierre'?2.74:2.55),.14,1.64,.15,.32,M.curb);
              if(q===3)for(const side of [-1,1])detail(u+side*.73,6.94,.09,.13,2.2,.22,M.curb);
            }
          }
        }else if(h>16){
          detail(span/2,h-1.08,.24,span,.17,.55,M.steel);
          const accent=M.awning[Math.abs(Math.round(x0+z0))%4];
          for(let u=.65;u<span-.4;u+=6)detail(u,4.38,.29,.12,h-5.48,.46,accent);
        }
      }
      if(q>=2&&!shop){
        for(const s of [-1,1]){
          detail(span/2+s*.54,.32,.151,.93,2.1,.027,M.glass);
          detail(span/2+s*.17,.98,.216,.045,.56,.078,M.steel);
          detail(span/2+s*1.41,1.78,.19,.12,.43,.21,M.lamp);
        }
      }
    }
    if(modern && h>4.5){
      for(let j=0;j<=bays;j++)detail(.14+(span-.28)*j/bays,4.35,.124,.23,h-4.35,.32,M.steel);
      if(!low)for(let y=6.4;y<h-.5;y+=6.4)detail(span/2,y,.21,span,.16,.51,M.metal);
    }
    if(!modern||q>0){
      const phase=Math.floor(Math.abs(x0+z1))%3;
      for(let floor=2;floor*3.2+1.3<h;floor+=low?4:q===0?3:q===1?2:1){
        const y=floor*3.2;
        for(let j=0;j<bays;j++){
          if(bays>1&&q<3&&(phase+j)%3===2)continue;
          const u=(j+.5)*span/bays, width=Math.min(4.4,span/bays-.4);
          detail(u,y,.54,width,.16,1.12,M.curb);
          detail(u,y+.17,1.045,width,.87,.075,low?M.metal:M.glass);
          detail(u,y+1.04,1.045,width,.065,.09,M.metal);
          if(q>=1)for(const s of [-1,1]){
            detail(u+s*(width/2-.05),y+.16,.54,.092,.92,1.06,topMat);
            if(q>1)detail(u+s*width*.21,y+.16,1.05,.045,.88,.056,M.metal);
            if(q===3&&s===1&&(floor+j+phase)%3===0){
              detail(u+.45,y+.16,.8,1.06,.28,.33,M.wood);
              detail(u+.45,y+.44,.8,.99,.24,.31,M.hedge);
            }
          }
        }
      }
    }
    B(x0, x1, z0, z1, 0, h + ph);
    // rez-de-chaussée commerçant
    if (shop) { const along = face === 'nz' || face === 'pz', len = along ? w : d, n = Math.max(1, Math.round(len / 9)), cw = len / n;
      for (let k = 0; k < n; k++) { const si = (R() * SHOPN) | 0; stats.shops++; const u0 = (si % 4) / 4, u1 = u0 + 0.25, row = Math.floor(si / 4), v1 = 1 - row / 4, v0 = v1 - 0.25, e = 0.04, hh = 4.2;
        let a, b, c2, d2;
        if (face === 'nz') { const xa = x1 - k * cw, xb = xa - cw, z = z0 - e; a = [xa, 0, z]; b = [xb, 0, z]; c2 = [xb, hh, z]; d2 = [xa, hh, z]; }
        if (face === 'pz') { const xa = x0 + k * cw, xb = xa + cw, z = z1 + e; a = [xa, 0, z]; b = [xb, 0, z]; c2 = [xb, hh, z]; d2 = [xa, hh, z]; }
        if (face === 'nx') { const za = z0 + k * cw, zb = za + cw, x = x0 - e; a = [x, 0, za]; b = [x, 0, zb]; c2 = [x, hh, zb]; d2 = [x, hh, za]; }
        if (face === 'px') { const za = z1 - k * cw, zb = za - cw, x = x1 + e; a = [x, 0, za]; b = [x, 0, zb]; c2 = [x, hh, zb]; d2 = [x, hh, za]; }
        A.quad(M.shop, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2, a, b, c2, d2, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
        // store banne de couleur sur certains commerces
        const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, nx = face === 'px' ? 1 : face === 'nx' ? -1 : 0, nz = face === 'pz' ? 1 : face === 'nz' ? -1 : 0;
        // Encadrements, vitrines et enseignes en drapeau, dans les lots du quartier.
        if(!low){
          const u=(face==='nz'||face==='px')?len-(k+.5)*cw:(k+.5)*cw;
          for(const s of [-1,1])detail(u+s*(cw*.5-.09),.16,.114,.135,3.98,.24,M.metal);
          detail(u,2.95,.148,cw,.13,.29,M.steel);
          detail(u,.15,.13,cw,.15,.27,M.conc);
          if(q>0){
            detail(u,.35,.08,cw-.34,2.48,.022,M.glass);
            detail(u+.72,.22,.115,.065,2.72,.085,M.metal);
            detail(u+.59,1.08,.165,.029,.42,.04,M.steel);
            if(k===0){
              detail(u-cw*.35,3.88,.61,.082,.08,1.28,M.metal);
              detail(u-cw*.35,3.01,.94,.13,.83,.72,M.awning[si%4]);
              detail(u-cw*.35,3.18,.94,.14,.08,.56,M.lamp);
            }
          }
        }
        if (R() < 0.45) { const aw = M.awning[(R() * 4) | 0], wl = cw * 0.86, ry = Math.atan2(nx, nz); A.put([[aw, NI(new THREE.BoxGeometry(wl, 0.06, 1.5)), LM(0, 0, 0.75, 0.32, 0, 0)]], mx, 3.15, mz, ry); }
        if (SHOPS[si][3] === 'resto') shopsResto.push({ x: mx, z: mz, nx, nz, w: cw });
      } }
  }
  const shopsResto = [];
  function house(x0, x1, z0, z1, face) { stats.houses++;
    const h = R() < 0.6 ? 5.8 : 3.0, mat = M.tint('maison', ['#f1e8d6', '#f3dcc4', '#e8e4da', '#efe2b8', '#dde3e6'][(R() * 5) | 0]);
    A.box(x0, x1, 0, h, z0, z1, { px: mat, nx: mat, pz: mat, nz: mat }, FT.u, FT.v);
    // toit à deux pans (faîtage le long de la façade)
    const along = face === 'nz' || face === 'pz', rh = 2.4, o = 0.45;
    if (along) { const zm = (z0 + z1) / 2; A.quad(M.tiles, (x0 + x1) / 2, zm, [x0 - o, h - 0.25, z1 + o], [x1 + o, h - 0.25, z1 + o], [x1 + o, h + rh, zm], [x0 - o, h + rh, zm], [0, 0], [(x1 - x0) / 3, 0], [(x1 - x0) / 3, 2], [0, 2]);
      A.quad(M.tiles, (x0 + x1) / 2, zm, [x1 + o, h - 0.25, z0 - o], [x0 - o, h - 0.25, z0 - o], [x0 - o, h + rh, zm], [x1 + o, h + rh, zm], [0, 0], [(x1 - x0) / 3, 0], [(x1 - x0) / 3, 2], [0, 2]);
      for (const x of [x0, x1]) { const s = x === x0 ? -1 : 1; A.quad(mat, x, zm, s > 0 ? [x, h, z1] : [x, h, z0], s > 0 ? [x, h, z0] : [x, h, z1], [x, h + rh - 0.3, zm], [x, h + rh - 0.3, zm], [0, 0], [1, 0], [0.5, 0.4], [0.5, 0.4]); } }
    else { const xm = (x0 + x1) / 2; A.quad(M.tiles, xm, (z0 + z1) / 2, [x1 + o, h - 0.25, z1 + o], [x1 + o, h - 0.25, z0 - o], [xm, h + rh, z0 - o], [xm, h + rh, z1 + o], [0, 0], [(z1 - z0) / 3, 0], [(z1 - z0) / 3, 2], [0, 2]);
      A.quad(M.tiles, xm, (z0 + z1) / 2, [x0 - o, h - 0.25, z0 - o], [x0 - o, h - 0.25, z1 + o], [xm, h + rh, z1 + o], [xm, h + rh, z0 - o], [0, 0], [(z1 - z0) / 3, 0], [(z1 - z0) / 3, 2], [0, 2]);
      for (const z of [z0, z1]) { const s = z === z0 ? -1 : 1; A.quad(mat, xm, z, s > 0 ? [x0, h, z] : [x1, h, z], s > 0 ? [x1, h, z] : [x0, h, z], [xm, h + rh - 0.3, z], [xm, h + rh - 0.3, z], [0, 0], [1, 0], [0.5, 0.4], [0.5, 0.4]); } }
    const cx = x0 + (x1 - x0) * (0.25 + R() * 0.5), cz = z0 + (z1 - z0) * (0.25 + R() * 0.5); A.box(cx - 0.35, cx + 0.35, h, h + rh + 0.8, cz - 0.35, cz + 0.35, { px: M.conc, nx: M.conc, pz: M.conc, nz: M.conc, top: M.black }, 2, 2);
    B(x0, x1, z0, z1, 0, h + rh * 0.6);
    // porte d'entrée + perron
    const doorT = [[M.wood, NI(new THREE.BoxGeometry(1.0, 2.1, 0.08)), LM(0, 1.05, 0)], [M.conc, NI(new THREE.BoxGeometry(1.8, 0.18, 1.0)), LM(0, 0.09, 0.5)]];
    const fx = face === 'px' ? x1 : face === 'nx' ? x0 : (x0 + x1) / 2 + (R() - 0.5) * 2, fz = face === 'pz' ? z1 : face === 'nz' ? z0 : (z0 + z1) / 2 + (R() - 0.5) * 2;
    A.put(doorT, fx, 0.03, fz, face === 'px' ? Math.PI / 2 : face === 'nx' ? -Math.PI / 2 : face === 'pz' ? 0 : Math.PI);
  }
  // lots le long des 4 côtés d'un îlot ; pour chaque lot : fn(x0, x1, z0, z1, face, mainRoad)
  function lots(c, depth, wmin, wmax, fn, gap) {
    gap = gap || 0; const D = depth;
    const run = (a0, a1, cb) => { let a = a0; while (a1 - a > wmin) { let w = wmin + R() * (wmax - wmin); if (a1 - a - w < wmin) w = a1 - a; cb(a, a + w); a += w + gap; } };
    run(c.ix0, c.ix1, (a, b) => fn(a, b, c.iz0, c.iz0 + D, 'nz', c.mainSide[2]));
    run(c.ix0, c.ix1, (a, b) => fn(a, b, c.iz1 - D, c.iz1, 'pz', c.mainSide[3]));
    run(c.iz0 + D + gap, c.iz1 - D - gap, (a, b) => fn(c.ix0, c.ix0 + D, a, b, 'nx', c.mainSide[0]));
    run(c.iz0 + D + gap, c.iz1 - D - gap, (a, b) => fn(c.ix1 - D, c.ix1, a, b, 'px', c.mainSide[1]));
  }
  const okLot = (x0, x1, z0, z1) => !inGarage(x0, x1, z0, z1) && !(stationArea && x0 < stationArea.x1 && x1 > stationArea.x0 && z0 < stationArea.z1 && z1 > stationArea.z0) && !roundNear((x0 + x1) / 2, (z0 + z1) / 2, RO + 14) && !roundNear(x0, z0, RO + 8) && !roundNear(x1, z1, RO + 8) && !roundNear(x0, z1, RO + 8) && !roundNear(x1, z0, RO + 8);
  const TINTS = ['#ffffff', '#f3e6cf', '#f0d9c6', '#e5e9e4', '#f2e5b8', '#e8d2cf', '#dfe6ee'];
  const zoneOf = (c) => {
    if(c.i===-2)return c.j===2?'parc':'maisons';
    if(c.j===-1)return c.i<1?'haussmann':'affaires';
    if(c.j===5)return c.i===2?'parc':'maisons';
    if(c.i===-1)return c.j===3?'parking':'haussmann';
    if (c.i === 2 && c.j === 2) return 'garage';
    if (c.i === 1 && c.j === 2) return 'parc';
    if (c.i === 4 && c.j === 2) return 'centre';
    if (c.i === 3 && c.j === 3) return 'parking';
    if (c.i === 3 && c.j === 2) return 'vitrine';
    if ((c.i === 3 || c.i === 4) && (c.j === 0 || c.j === 1)) return 'affaires';
    if (c.i === 0 || (c.j === 4 && c.i <= 1)) return 'maisons';
    if (c.j === 1 && c.i <= 2) return 'haussmann';
    return 'mixte';
  };
  const dealers=[];
  const salons=[
    {block:[2,1],face:'pz',name:'BAVARIA',brand:'BMW',ids:['m3g80','m4'],accent:'#57b9ff'},
    {block:[3,2],face:'nx',name:'MODENA',brand:'Ferrari  /  Lamborghini',ids:['italia','laf','lp','count'],accent:'#ff603e'},
    {block:[2,3],face:'nz',name:'FLAT SIX',brand:'Porsche',ids:['cgt','p918'],accent:'#f2ca78'}
  ];
  function showroom(lot,x0,x1,z0,z1){
    const side=lot.face==='nx',yaw=side?-Math.PI/2:lot.face==='nz'?Math.PI:0;
    const x=side?x0:(x0+x1)/2,z=side?(z0+z1)/2:lot.face==='nz'?z0:z1;
    const width=side?z1-z0:x1-x0,depth=side?x1-x0:z1-z0;
    const t=[],box=(m,u,y,v,w,h,d)=>t.push([m,NI(new THREE.BoxGeometry(w,h,d)),LM(u,y,v)]);
    const alloy=new THREE.MeshStandardMaterial({color:0x27323b,roughness:.43,metalness:.48});
    const stripe=new THREE.MeshBasicMaterial({color:lot.accent});
    const glass=new THREE.MeshStandardMaterial({color:0x92cbd5,transparent:true,opacity:.13,depthWrite:false,roughness:.18});
    box(alloy,0,2.7,-(depth+6)/2,width,5.4,depth-6);
    box(M.pave,0,.09,-3,width,.18,6);
    box(alloy,0,4.87,-2.5,width,1.3,7.1);
    box(stripe,0,4.28,1.07,width,.055,.05);
    box(M.steel,0,5.61,-depth/2,width,.27,depth);
    for(const s of [-1,1]){
      const u=s*(width/2-.15);
      box(alloy,u,2.2,-3,.29,4.4,6);
      box(M.steel,s*1.1,2.2,0,.07,4.25,.1);
      const pane=width/2-1.22;
      box(glass,s*(1.1+pane/2),2.17,0,pane,4,.028);
      box(stripe,u,2.24,.035,.038,3.8,.045);
      box(M.lamp,s*width*.24,4.19,-3,.14,.08,4.9);
      box(M.wood,u*.975,1.9,-3,.12,3.7,5.6);
      for(let j=0;j<7;j++)box(M.metal,u*.95,2,-.5-j*.8,.17,4,.06);
    }
    if(!low){
      // Mur de présentation et comptoir d’accueil.
      for(let j=0;j<width-1;j++){
        const u=(j-(Math.ceil(width-1)-1)/2)*.94;
        box(M.steel,u,2.2,-5.9,.038,4,.09);
      }
      box(M.black,0,2.81,-5.82,4.9,1.55,.14);
      t.push([new THREE.MeshBasicMaterial({map:ctex(512,128,(g,w,h)=>{
        g.fillStyle='#111721';g.fillRect(0,0,w,h);g.fillStyle=lot.accent;
        g.font='bold 54px Arial';g.textAlign='center';g.fillText(lot.name,256,68);
        g.font='22px Arial';g.fillStyle='white';g.fillText('COLLECTION   /   '+lot.ids.length+' MODÈLES',256,105);
      })}),NI(new THREE.PlaneGeometry(4.5,1.2)),LM(0,2.81,-5.73)]);
      for(const s of [-1,1]){
        box(M.steel,s*.87,1.63,-5.48,.045,.36,.05);
        box(M.black,s*.87,1.86,-5.47,.65,.38,.07);
        box(M.glass,s*.87,1.86,-5.425,.58,.32,.025);
        box(M.steel,s*1.08,1.32,.08,.05,.69,.08);
        for(let j=0;j<3;j++)box(M.lamp,s*width*.27,4.185,-1.15-j*1.45,2.45,.045,.1);
      }
    }
    box(M.metal,0,.82,-5.45,3.6,1.32,.68);
    box(M.wood,0,1.49,-5.45,3.72,.09,.8);
    box(stripe,0,1.2,-5.09,3.42,.022,.02);
    const sign=ctex(1024,128,(ctx,w,h)=>{
      ctx.fillStyle='#19232c';ctx.fillRect(0,0,w,h);ctx.textAlign='center';
      ctx.fillStyle='#fff';ctx.font='bold 72px Arial';ctx.fillText(lot.name.split('').join(' '),512,78);
      ctx.fillStyle=lot.accent;ctx.font='bold 30px Arial';ctx.fillText(lot.brand.toUpperCase(),512,116);
    });
    t.push([new THREE.MeshBasicMaterial({map:sign}),NI(new THREE.PlaneGeometry(Math.min(width-.6,8),1)),LM(0,4.92,1.065)]);
    A.put(t,x,0,z,yaw);
    const point=(u,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,z-Math.sin(yaw)*u+Math.cos(yaw)*v];
    const hit=(u,v,w,d,h)=>{const [cx,cz]=point(u,v);OB(cx,cz,w/2,d/2,yaw,0,h)};
    hit(0,-(depth+5)/2,width,depth-5,5.7);
    for(const s of [-1,1]){
      hit(s*(width/2-.15),-2.5,.3,5,4.3);
      hit(s*(width/4+.55),0,width/2-1.1,.08,4.3);
    }
    const display=new THREE.Group();display.position.set(x,0,z);display.rotation.y=yaw;group.add(display);
    const stands=width>=11?[-width*.24,width*.24]:[0];
    for(const u of stands){
      boxStand(u);
      hit(u,-2.58,4.6,2.73,1.62);
    }
    function boxStand(u){
      const podium=new THREE.Mesh(new THREE.CylinderGeometry(2.42,2.45,.12,36),alloy);
      podium.position.set(u,.24,-2.6);podium.scale.z=.63;display.add(podium);
    }
    dealers.push({...lot,x,z,display,stands,loaded:false});
  }
  function displayCars(player){
    for(const d of dealers){
      d.display.visible=Math.hypot(d.x-player.x,d.z-player.z)<(low?35:85);
      if(!d.display.visible||d.loaded||!window.CarModels||!window.CarPhysics)continue;
      d.loaded=true;
      d.stands.forEach((u,i)=>{
        const id=d.ids[d.ids.length-1-i],spec=GAME_DATA.CITY_CARS.find(c=>c.id===id);
        const c=new CarPhysics.Car(spec,spec.color,false);
        const mesh=CarModels.build(spec,spec.color,{a:c.a,b:c.b,tw:c.P.tw,R:c.P.R,mat:opts.minimal?0:2,lo:!!opts.minimal});
        mesh.position.set(u,.31,-2.6);mesh.rotation.y=1.32;d.display.add(mesh);
      });
    }
  }
  function urban(c, styles, hmin, hmax, shopP, depthR, noGround) {
    lots(c, depthR[0] + R() * (depthR[1] - depthR[0]), 9, 22, (x0, x1, z0, z1, face, main) => {
      if (!okLot(x0, x1, z0, z1)) return;
      const salon=salons.find(d=>d.block[0]===c.i&&d.block[1]===c.j&&d.face===face&&!dealers.some(b=>b.name===d.name));
      if(salon){showroom(salon,x0,x1,z0,z1);return;}
      const st = styles[(R() * styles.length) | 0], floors = Math.round(hmin + R() * (hmax - hmin)), h = floors * 3.2 + (st === 'verre' ? 0 : 0.6);
      const tint = st === 'enduit' || st === 'pierre' ? TINTS[(R() * TINTS.length) | 0] : null;
      building(x0, x1, z0, z1, h, st, face, R() < (main ? shopP : shopP * 0.45), tint);
    });
    if (noGround) return;
    // cour : moitié jardin, moitié béton
    const g = R() < 0.5 ? M.grass : M.conc; ground(g, c.ix0, c.ix1, c.iz0, c.iz1);
    if (g === M.grass) for (let k = 0; k < 4; k++) trees.push({ x: lerp(c.ix0 + 22, c.ix1 - 22, R()), z: lerp(c.iz0 + 22, c.iz1 - 22, R()), s: 7 + R() * 4, k: R() < 0.5 ? 'chene' : 'bouleau' });
  }
  for (const c of blocks) {
    const z = zoneOf(c); c.zone = z;
    if (z === 'garage') { // le garage du lobby : immeubles autour, cour devant la porte
      urban(c, ['pierre', 'enduit', 'brique'], 4, 6, 0.8, [14, 18], true);
      ground(M.conc, c.ix0, GARAGE.x0, c.iz0, c.iz1); ground(M.conc, GARAGE.x0, c.ix1, c.iz0, GARAGE.z0); ground(M.conc, GARAGE.x0, c.ix1, GARAGE.z1, c.iz1);
      continue; }
    if (z === 'haussmann') { urban(c, ['pierre', 'pierre', 'enduit'], 5, 7, 0.9, [15, 18]); continue; }
    if (z === 'mixte') { urban(c, ['brique', 'enduit', 'beton', 'moderne', 'pierre'], 3, 8, 0.75, [13, 18]); continue; }
    if (z === 'vitrine') { stationArea = { x0: c.ix0, x1: c.ix0 + 38, z0: c.iz0, z1: c.iz0 + 34 }; urban(c, ['moderne', 'enduit', 'brique'], 3, 5, 1, [13, 16]); stationService(c); continue; }
    if (z === 'affaires') { // tours de bureaux
      lots(c, 24 + R() * 6, 18, 30, (x0, x1, z0, z1, face, main) => { if (!okLot(x0, x1, z0, z1)) return; const st = R() < 0.6 ? 'verre' : R() < 0.5 ? 'moderne' : 'beton'; building(x0, x1, z0, z1, (st === 'verre' ? 12 + R() * 16 : 6 + R() * 8) * 3.2 | 0, st, face, R() < 0.3, null); });
      ground(M.pave, c.ix0, c.ix1, c.iz0, c.iz1); for (let k = 0; k < 5; k++) trees.push({ x: lerp(c.ix0 + 28, c.ix1 - 28, R()), z: lerp(c.iz0 + 28, c.iz1 - 28, R()), s: 8, k: 'chene' }); continue; }
    if (z === 'maisons') { lots(c, 20, 13, 17, (x0, x1, z0, z1, face) => { if (!okLot(x0, x1, z0, z1)) return; // jardin devant, maison en retrait
        const set = 5, w = (face === 'nz' || face === 'pz') ? x1 - x0 : z1 - z0, hw2 = Math.min(5.5, w / 2 - 2.2), cxm = (x0 + x1) / 2, czm = (z0 + z1) / 2;
        let hx0, hx1, hz0, hz1; if (face === 'nz') { hx0 = cxm - hw2; hx1 = cxm + hw2; hz0 = z0 + set; hz1 = hz0 + 9; } else if (face === 'pz') { hx0 = cxm - hw2; hx1 = cxm + hw2; hz1 = z1 - set; hz0 = hz1 - 9; } else if (face === 'nx') { hz0 = czm - hw2; hz1 = czm + hw2; hx0 = x0 + set; hx1 = hx0 + 9; } else { hz0 = czm - hw2; hz1 = czm + hw2; hx1 = x1 - set; hx0 = hx1 - 9; }
        house(hx0, hx1, hz0, hz1, face);
        // haie sur rue
        const hedge = (a, b, cc, dd) => { A.box(a, b, 0, 1.1, cc, dd, { px: M.hedge, nx: M.hedge, pz: M.hedge, nz: M.hedge, top: M.hedge }, 1, 1); B(a, b, cc, dd, 0, 1.1); };
        if (face === 'nz') { hedge(x0 + 0.3, cxm - 1.6, z0, z0 + 0.6); hedge(cxm + 1.6, x1 - 0.3, z0, z0 + 0.6); } else if (face === 'pz') { hedge(x0 + 0.3, cxm - 1.6, z1 - 0.6, z1); hedge(cxm + 1.6, x1 - 0.3, z1 - 0.6, z1); }
        else if (face === 'nx') { hedge(x0, x0 + 0.6, z0 + 0.3, czm - 1.6); hedge(x0, x0 + 0.6, czm + 1.6, z1 - 0.3); } else { hedge(x1 - 0.6, x1, z0 + 0.3, czm - 1.6); hedge(x1 - 0.6, x1, czm + 1.6, z1 - 0.3); }
        if (R() < 0.6) trees.push({ x: lerp(x0 + 2, x1 - 2, R()), z: lerp(z0 + 2, z1 - 2, R()), s: 6 + R() * 3, k: R() < 0.5 ? 'bouleau' : 'chene' });
      }, 1.5);
      ground(M.grass, c.ix0, c.ix1, c.iz0, c.iz1); continue; }
    if (z === 'parc') { parc(c); continue; }
    if (z === 'centre') { centre(c); continue; }
    if (z === 'parking') { parking(c, c.ix0, c.ix1, c.iz0, c.iz1); continue; }
  }

  // ---------- lieux particuliers ----------
  // Vélo de ville et arceau, fondus dans le maillage du quartier.
  const cycleRack = (paint)=>{
    const t=[],box=(m,x,y,z,w,h,d)=>t.push([m,NI(new THREE.BoxGeometry(w,h,d)),LM(x,y,z)]);
    function rod(m,x,y,u,v,r=.018,z=0){
      t.push([m,NI(new THREE.CylinderGeometry(r,r,Math.hypot(u-x,v-y),6)),LM((x+u)/2,(y+v)/2,z,0,0,Math.atan2(x-u,v-y))]);
    }
    for(const x of [-.54,.54]){
      t.push([M.black,NI(new THREE.TorusGeometry(.322,.025,5,24)),LM(x,.35,0)]);
      t.push([M.steel,NI(new THREE.TorusGeometry(.301,.009,4,24)),LM(x,.35,0)]);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/6,u=Math.sin(a)*.3,v=Math.cos(a)*.3;
        rod(M.steel,x-u,.35-v,x+u,.35+v,.003);
      }
      rod(M.steel,x*.65,0,x*.65,.82,.026,-.14);
    }
    rod(M.steel,-.35,.82,.35,.82,.026,-.14);
    for(const p of [[-.54,.35,-.1,.31],[-.54,.35,-.23,.8],[-.1,.31,-.26,.94],[-.1,.31,.36,.83],[-.23,.8,.36,.83],[.54,.35,.31,1.04]])rod(paint,...p);
    box(M.black,-.26,.95,0,.24,.055,.14);
    box(M.black,.31,1.04,0,.04,.04,.51);
    box(M.red,-.59,.73,0,.045,.045,.08);
    t.push([M.metal,NI(new THREE.TorusGeometry(.09,.016,5,14)),LM(-.1,.31,.05)]);
    return t;
  };
  const cycles=!low&&q>0?[cycleRack(M.red),cycleRack(M.steel)]:null;
  function lampAt(x, z, ry, h) { stats.lamps++; A.put(lampT, x, 0.15, z, ry); Cy(x, z, 0.1, 0, 5); if (!low) poolQ(x + Math.sin(ry) * 0.8, z + Math.cos(ry) * 0.8, 4); }
  function poolQ(x, z, r) { A.quad(M.pool, x, z, [x - r, 0.165, z + r], [x + r, 0.165, z + r], [x + r, 0.165, z - r], [x - r, 0.165, z - r], [0, 0], [1, 0], [1, 1], [0, 1]); }
  function bench(x, z, ry) { A.put(benchT, x, 0.15, z, ry); OB(x, z, 0.9, 0.3, ry, 0, 0.55); }
  function bin(x, z) { A.put(binT, x, 0.15, z, 0); Cy(x, z, 0.28, 0, 1.0); }
  function parc(c) {
    ground(M.grass, c.x0, c.x1, c.z0, c.z1, 4);
    const cx = (c.ix0 + c.ix1) / 2, cz = (c.iz0 + c.iz1) / 2;
    // allées en croix + diagonales
    A.flat(M.pave, c.ix0, c.ix1, cz - 2, cz + 2, 0.055, 2); A.flat(M.pave, cx - 2, cx + 2, c.iz0, c.iz1, 0.075, 2);
    // fontaine
    const fT = [[M.conc, NI(new THREE.CylinderGeometry(6, 6.2, 0.6, 40)), LM(0, 0.3, 0)], [M.water, NI(new THREE.CylinderGeometry(5.6, 5.6, 0.1, 40)), LM(0, 0.52, 0)], [M.conc, NI(new THREE.CylinderGeometry(0.8, 1.1, 1.6, 16)), LM(0, 1.1, 0)], [M.conc, NI(new THREE.CylinderGeometry(2.2, 1.4, 0.35, 24)), LM(0, 1.9, 0)], [M.water, NI(new THREE.CylinderGeometry(2.0, 2.0, 0.05, 24)), LM(0, 2.06, 0)]];
    A.put(fT, cx, 0.04, cz, 0); Cy(cx, cz, 6.2, 0, 0.62);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.39; bench(cx + Math.cos(a) * 9, cz + Math.sin(a) * 9, -a + Math.PI / 2); }
    for (const [x, z] of [[cx - 12, cz - 12], [cx + 12, cz + 12], [cx + 12, cz - 12], [cx - 12, cz + 12]]) lampAt(x, z, 0);
    for (let k = 0; k < 6; k++) { bin(cx - 26 + k * 10.5, cz - 3.2); }
    // arbres en masse, hors allées et fontaine
    for (let k = 0; k < 70; k++) { const x = lerp(c.ix0 + 3, c.ix1 - 3, R()), z = lerp(c.iz0 + 3, c.iz1 - 3, R()); if (Math.abs(x - cx) < 4.5 || Math.abs(z - cz) < 4.5 || Math.hypot(x - cx, z - cz) < 13) continue; trees.push({ x, z, s: 7 + R() * 6, k: ['chene', 'chene', 'bouleau', 'pin'][(R() * 4) | 0] }); }
    // kiosque
    const kx = cx + 20, kz = cz + 18; A.put([[M.white, NI(new THREE.CylinderGeometry(4, 4, 0.5, 8)), LM(0, 0.25, 0)], [M.metal, NI(new THREE.ConeGeometry(4.6, 1.8, 8)), LM(0, 4.4, 0)]], kx, 0.04, kz, 0);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; A.put([[M.white, NI(new THREE.CylinderGeometry(0.1, 0.1, 3.0, 6)), LM(0, 2.0, 0)]], kx + Math.cos(a) * 3.6, 0.04, kz + Math.sin(a) * 3.6, 0); Cy(kx + Math.cos(a) * 3.6, kz + Math.sin(a) * 3.6, 0.12, 0, 3.5); }
    B(kx - 3.6, kx + 3.6, kz - 3.6, kz + 3.6, 0, 0.5, 'kiosque');
  }
  function parking(c, x0, x1, z0, z1) {
    A.flat(M.asph, x0, x1, z0, z1, 0.055, 8);
    // rangées de places perpendiculaires (2,6 × 5 m), allées de 7 m
    const rows = []; for (let z = z0 + 2; z + 5 <= z1 - 2; z += 17) { rows.push([z, 1]); if (z + 12 + 5 <= z1 - 2) rows.push([z + 12, -1]); }
    for (const [rz, dir] of rows) { const nb = Math.floor((x1 - x0 - 6) / 2.6), ox = x0 + 3;
      A.quad(M.lot, (x0 + x1) / 2, rz + 2.5, [ox, 0.075, rz + 5], [ox + nb * 2.6, 0.075, rz + 5], [ox + nb * 2.6, 0.075, rz], [ox, 0.075, rz], [0, 0], [nb, 0], [nb, 1], [0, 1]);
      for (let k = 0; k < nb; k++) if (R() < 0.62) parked.push({ x: ox + k * 2.6 + 1.3, z: rz + 2.5, yaw: dir > 0 ? 0 : Math.PI, lot: true });
      for (let k = 6; k < nb; k += 12) lampAt(ox + k * 2.6, dir > 0 ? rz + 5.4 : rz - 0.4, dir > 0 ? 0 : Math.PI); }
    // guérite + barrière + panneau P
    const gx = x0 + 3, gz = z1 - 4; A.box(gx - 1.5, gx + 1.5, 0, 2.6, gz - 1.2, gz + 1.2, { px: M.white, nx: M.white, pz: M.white, nz: M.white, top: M.metal }, 2, 2); B(gx - 1.5, gx + 1.5, gz - 1.2, gz + 1.2, 0, 2.6);
    A.put([[M.red, NI(new THREE.BoxGeometry(5, 0.1, 0.1)), LM(2.6, 1.0, 0)], [M.yellow, NI(new THREE.BoxGeometry(0.4, 1.1, 0.4)), LM(0, 0.55, 0)]], gx + 2, 0, gz + 2.5, 0);
    signPost(x0 + 1, z0 + 1, Math.PI, [1]);
  }
  function centre(c) { // centre commercial + parking devant
    const x0 = c.ix0 + 4, x1 = c.ix1 - 4, zb = c.iz0 + 4, ze = zb + 30; ground(M.pave, c.ix0, c.ix1, c.iz0, c.iz1);
    building(x0, x1, zb, ze, 14, 'moderne', 'pz', false, null); stats.buildings--;
    // grande entrée vitrée + enseigne
    const ex = (x0 + x1) / 2; A.box(ex - 10, ex + 10, 0, 9, ze, ze + 3, { pz: M.glass, px: M.glass, nx: M.glass, top: M.clad }, 1, 1); B(ex - 10, ex + 10, ze, ze + 3, 0, 9);
    A.box(ex - 11, ex + 11, 9, 10.5, ze - 0.2, ze + 4, { pz: M.clad, px: M.clad, nx: M.clad, nz: M.clad, top: M.clad }, 2, 2);
    const t = ctex(1024, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.font = 'italic 800 100px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#7ff3e0'; g.shadowColor = '#2a9d8f'; g.shadowBlur = 24; g.fillText('LES ARCADES', w / 2, h / 2 + 4); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(16, 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); sg.position.set(ex, 11.8, ze + 0.2); group.add(sg);
    // vitrines intérieures le long de la façade
    for (let x = x0 + 2; x < ex - 12; x += 9) { const si = (R() * 16) | 0, u0 = (si % 4) / 4, v1 = 1 - Math.floor(si / 4) / 4; A.quad(M.shop, x, ze, [x, 0, ze + 0.04], [x + 8, 0, ze + 0.04], [x + 8, 4.2, ze + 0.04], [x, 4.2, ze + 0.04], [u0, v1 - 0.25], [u0 + 0.25, v1 - 0.25], [u0 + 0.25, v1], [u0, v1]); }
    for (let x = ex + 12; x < x1 - 8; x += 9) { const si = (R() * 16) | 0, u0 = (si % 4) / 4, v1 = 1 - Math.floor(si / 4) / 4; A.quad(M.shop, x, ze, [x, 0, ze + 0.04], [x + 8, 0, ze + 0.04], [x + 8, 4.2, ze + 0.04], [x, 4.2, ze + 0.04], [u0, v1 - 0.25], [u0 + 0.25, v1 - 0.25], [u0 + 0.25, v1], [u0, v1]); }
    // affiche géante sur le toit
    billboard(x1 - 14, ze - 6, 0, 14, 5, 14);
    parking(c, c.ix0 + 2, c.ix1 - 2, ze + 8, c.iz1 - 2);
  }
  function stationService(c) { // dans le coin nord-ouest de l'îlot d'en face (carrefour x = 30 / z = -40)
    const x0 = c.ix0, z0 = c.iz0, x1 = x0 + 34, z1 = z0 + 30;
    A.flat(M.conc, x0, x1, z0, z1, 0.07, 4);
    const cx = x0 + 16, cz = z0 + 13;
    A.box(cx - 10, cx + 10, 5, 5.9, cz - 6, cz + 6, { px: M.white, nx: M.white, pz: M.white, nz: M.white, top: M.metal }, 2, 2);
    A.box(cx - 10, cx + 10, 4.98, 5.0, cz - 6, cz + 6, { top: null }, 1, 1);
    A.quad(M.conc, cx, cz, [cx - 9.5, 4.97, cz - 5.5], [cx + 9.5, 4.97, cz - 5.5], [cx + 9.5, 4.97, cz + 5.5], [cx - 9.5, 4.97, cz + 5.5], [0, 0], [1, 0], [1, 1], [0, 1]);
    const t = ctex(512, 64, (g, w, h) => { g.fillStyle = '#0f7a3a'; g.fillRect(0, 0, w, h); g.font = 'italic 800 46px "Barlow Condensed", Impact, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RHÔNE ÉNERGIE', w / 2, h / 2 + 2); });
    const bandM = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
    for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(20, 0.9), bandM); m.position.set(cx, 5.45, cz + sd * 6.02); m.rotation.y = sd > 0 ? 0 : Math.PI; group.add(m); }
    for (const [px, pz] of [[cx - 8, cz - 4], [cx + 8, cz - 4], [cx - 8, cz + 4], [cx + 8, cz + 4]]) { A.box(px - 0.2, px + 0.2, 0, 5, pz - 0.2, pz + 0.2, { px: M.white, nx: M.white, pz: M.white, nz: M.white }, 1, 1); B(px - 0.2, px + 0.2, pz - 0.2, pz + 0.2, 0, 5); }
    for (const ix of [-4, 4]) { A.box(cx + ix - 2.5, cx + ix + 2.5, 0.06, 0.3, cz - 0.6, cz + 0.6, { px: M.conc, nx: M.conc, pz: M.conc, nz: M.conc, top: M.conc }, 1, 1);
      for (const k of [-1, 1]) { const px = cx + ix + k * 1.3; A.box(px - 0.4, px + 0.4, 0.3, 2.0, cz - 0.3, cz + 0.3, { px: M.white, nx: M.white, pz: M.red, nz: M.red, top: M.white }, 1, 1); } B(cx + ix - 2.5, cx + ix + 2.5, cz - 0.6, cz + 0.6, 0, 2.0); }
    if(!low&&q>0){
      const parts=[], panel=(mat,x,y,z,w,h,d)=>parts.push([mat,NI(new THREE.BoxGeometry(w,h,d)),LM(x,y,z)]);
      panel(M.metal,0,.4,0,.86,.21,.65);
      panel(M.steel,0,1.56,0,.86,.75,.66);
      panel(M.metal,0,2,0,.91,.12,.72);
      for(const side of [-1,1]){
        panel(M.black,0,1.62,side*.34,.68,.39,.04);
        panel(M.glass,0,1.69,side*.364,.54,.17,.015);
        for(let i=-1;i<=1;i++)panel(i?M.white:M.yellow,i*.16,1.49,side*.365,.1,.041,.018);
        const path=new THREE.CatmullRomCurve3([[.4,1.83],[.58,1.69],[.63,.65],[.49,.62],[.46,1.29]].map(([x,y])=>new THREE.Vector3(side*x,y,side*.17)));
        parts.push([M.black,NI(new THREE.TubeGeometry(path,15,.026,6,false)),LM(0,0,0)]);
        panel(M.yellow,.466*side,1.28,side*.17,.083,.22,.11);
      }
      for(const ix of [-4,4])for(const k of [-1,1])A.put(parts,cx+ix+k*1.3,0,cz,0);
      const roof=[];
      for(let j=-4;j<=4;j++){
        roof.push([M.metal,NI(new THREE.BoxGeometry(.09,.13,11.98)),LM(j*2.35,4.91,0)]);
        if(j%2)for(const z of [-3,3])roof.push([M.lamp,NI(new THREE.BoxGeometry(1.34,.07,.45)),LM(j*2.35+.87,4.91,z)]);
      }
      A.put(roof,cx,0,cz,0);
    }
    // boutique de la station
    building(x0 + 22, x0 + 34, z0 + 20, z0 + 30, 4.2, 'moderne', 'nx', true, null);
    // totem des prix
    const tt = ctex(128, 256, (g, w, h) => { g.fillStyle = '#0f7a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '800 22px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText('RHÔNE', w / 2, 34); g.fillText('ÉNERGIE', w / 2, 58);
      const rows = [['SP95', '1,79'], ['SP98', '1,86'], ['GAZOLE', '1,69'], ['E85', '0,89']]; rows.forEach(([a, b], i) => { g.fillStyle = '#111'; g.fillRect(8, 80 + i * 42, w - 16, 34); g.fillStyle = '#ffd23a'; g.font = '700 15px Barlow, sans-serif'; g.textAlign = 'left'; g.fillText(a, 14, 102 + i * 42); g.textAlign = 'right'; g.font = '800 20px Barlow, sans-serif'; g.fillText(b, w - 12, 104 + i * 42); }); });
    const tm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.2, 0.4), [M.metal, M.metal, M.metal, M.metal, new THREE.MeshBasicMaterial({ map: tt, toneMapped: false }), new THREE.MeshBasicMaterial({ map: tt, toneMapped: false })]); tm.position.set(x0 + 2, 1.75, z0 + 2); tm.rotation.y = Math.PI / 4; group.add(tm); B(x0 + 1.2, x0 + 2.8, z0 + 1.2, z0 + 2.8, 0, 3.4);
  }
  function billboard(x, z, ry, w, h, y) { // panneau 4×3 éclairé sur 2 poteaux
    const k = (R() * ADS.length) | 0, u0 = (k % 3) / 3, v1 = 1 - Math.floor(k / 3) / 2, g = NI(new THREE.PlaneGeometry(w, h)), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u0 + u.getX(i) / 3, v1 - 0.5 + u.getY(i) * 0.5);
    A.put([[M.ads, g, LM(0, 2.6 + h / 2, 0.16)], [M.metal, NI(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.3)), LM(0, 2.6 + h / 2, 0)], [M.metal, NI(new THREE.CylinderGeometry(0.15, 0.15, 2.7, 8)), LM(-w / 3, 1.35, 0)], [M.metal, NI(new THREE.CylinderGeometry(0.15, 0.15, 2.7, 8)), LM(w / 3, 1.35, 0)]], x, y == null ? 0.15 : y, z, ry);
  }

  // ---------- mobilier le long des rues ----------
  for (const s of segs) {
    const L = s.b - s.a; if (L < 20) continue;
    for (const sd of [-1, 1]) {
      const sw = swOf(s.main), off = s.hw + 0.55, offIn = s.hw + sw - 0.6; // bord de trottoir côté rue / côté façades
      const P = (t, o) => s.axis === 'x' ? [t, s.c + sd * o] : [s.c + sd * o, t];
      const rot = s.axis === 'x' ? (sd > 0 ? Math.PI : 0) : (sd > 0 ? -Math.PI / 2 : Math.PI / 2); // lampadaire : bras vers la chaussée
      const blocked = (x, z) => dealers.some(d=>Math.hypot(x-d.x,z-d.z)<10) || (x > 13 && x < 23 && z > -7 && z < 4) || (stationArea && x > stationArea.x0 - 1 && x < stationArea.x1 && z > stationArea.z0 - 4 && z < stationArea.z1) || roundNear(x, z, RO + 4);
      for (let t = s.a + 9 + (sd > 0 ? 0 : 11); t < s.b - 8; t += 22) { const [x, z] = P(t, off); if (blocked(x, z)) continue; lampAt(x, z, rot); }
      if (s.main) for (let t = s.a + 20; t < s.b - 12; t += 22) { const [x, z] = P(t, off + 0.4); if (blocked(x, z)) continue; trees.push({ x, z, s: 7.5 + R() * 2, k: 'chene' }); A.put(pitT, x, 0.152, z, 0); Cy(x, z, 0.3, 0, 3); }
      // bornes près des carrefours
      for (const t of [s.a + 4.5, s.b - 4.5]) for (let k = 0; k < 4; k++) { const [x, z] = P(t + (t > (s.a + s.b) / 2 ? -k * 1.4 : k * 1.4), s.hw + 0.35); if (blocked(x, z)) continue; A.put(bollT, x, 0.15, z, 0); Cy(x, z, 0.1, 0, 0.95); }
      let tt = s.a + 14 + R() * 20;
      while (tt < s.b - 14) { const [x, z] = P(tt, offIn - (s.main ? 0.2 : 0)), r = R();
        if (!blocked(x, z)) {
          if(cycles && (r>.88||r<.08)){
            const [bx,bz]=P(tt,off+.48);
            A.put(cycles[+(r>.94)],bx,.15,bz,rot);
            OB(bx,bz,.88,.24,rot,0,1.23);
          }
          else if (r < 0.28) { const [bx, bz] = P(tt, off + 0.3); bin(bx, bz); }
          else if (r < 0.45) { const [bx, bz] = P(tt, off + 0.6); bench(bx, bz, rot + Math.PI); }
          else if (r < 0.6 && s.main) { const [bx, bz] = P(tt, off + 1.4); A.put(shelterT, bx, 0.15, bz, rot); OB(bx - Math.sin(rot) * 0.8, bz - Math.cos(rot) * 0.8, 2.1, 0.12, rot, 0, 2.6); const [sx, sz] = P(tt + 2.8, off); signPost(sx, sz, rot, [6]); }
          else if (r < 0.72) { const [bx, bz] = P(tt, off + 0.5); A.put(mupiT((R() * ADS.length) | 0), bx, 0.15, bz, rot); OB(bx, bz, 0.7, 0.12, rot, 0, 2.8); }
          else if (r < 0.8) { const [bx, bz] = P(tt, off - 0.1); A.put(hydrT, bx, 0.15, bz, 0); Cy(bx, bz, 0.18, 0, 0.8); }
          else if (r < 0.88) { const [bx, bz] = P(tt, off - 0.15); signPost(bx, bz, rot + Math.PI / 2 * 0, [R() < 0.5 ? 0 : 1]); }
        }
        tt += 9 + R() * 16; }
      // stationnement le long du trottoir
      const po = s.hw - PK / 2;
      for (let t = s.a + 9; t < s.b - 9; t += 6) { const [x, z] = P(t + 3, po); if (blocked(x, z) || R() > 0.42) continue; const yaw = s.axis === 'x' ? (sd > 0 ? Math.PI / 2 : -Math.PI / 2) : (sd > 0 ? Math.PI : 0); parked.push({ x, z, yaw: yaw + (R() - 0.5) * 0.03 }); }
    }
  }
  // terrasses de restaurants (devant les vitrines, côté trottoir)
  for (const r of shopsResto) { const n = Math.max(1, Math.floor(r.w / 3)); for (let k = 0; k < n; k++) { const t = (k - (n - 1) / 2) * 2.8, x = r.x + r.nx * 1.4 + (r.nz ? t : 0), z = r.z + r.nz * 1.4 + (r.nx ? t : 0); A.put(terraceT(M.fabric[(R() * 4) | 0]), x, 0.15, z, Math.atan2(r.nx, r.nz)); Cy(x, z, 0.45, 0, 0.78); } }
  // affiches géantes sur quelques murs aveugles de toits
  for (let k = 0; k < 14; k++) { const b = buildingsList[(R() * buildingsList.length) | 0]; if (!b || b.h > 24 || b.x1 - b.x0 < 10) continue; const ry = { nz: Math.PI, pz: 0, nx: -Math.PI / 2, px: Math.PI / 2 }[b.face]; billboard((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, ry, 8, 4, b.h + 0.4); }

  // ---------- le garage du lobby vu de dehors : coque, auvent, enseigne ----------
  { const g = GARAGE, H = 7.4, DZ0 = -4.6, DZ1 = 1.4, DH = 4.4, mat = M.clad;
    A.box(g.x0, g.x1, 0, H, g.z0, -11, { nz: mat, px: mat, nx: mat, top: M.roof }, 4, 4);
    A.box(g.x0, g.x1, 0, H, 12, g.z1, { pz: mat, px: mat, nx: mat, top: M.roof }, 4, 4);
    A.box(g.x0, -13, 0, H, -11, 12, { nx: mat, top: M.roof }, 4, 4);
    A.box(13, g.x1, 0, H, -11, DZ0, { px: mat, top: M.roof, pz: mat }, 4, 4); A.box(13, g.x1, 0, H, DZ1, 12, { px: mat, top: M.roof, nz: mat }, 4, 4); A.box(13, g.x1, DH, H, DZ0, DZ1, { px: mat, top: M.roof }, 4, 4);
    A.box(-13, 13, 6.6, H, -11, 12, { top: M.roof }, 4, 4);
    A.flat(M.conc, 13.6, 17, -11.6, 12.6, 0.05, 4); // cour devant la porte
    A.quad(M.metal, 13.3, -1.6, [13.6, DH, DZ1], [13, DH, DZ1], [13, DH, DZ0], [13.6, DH, DZ0], [0, 0], [1, 0], [1, 1], [0, 1]);
    // auvent + bandeau néon
    A.box(13.6, 16.2, 4.7, 4.95, DZ0 - 1.4, DZ1 + 1.4, { px: M.metal, nx: M.metal, pz: M.metal, nz: M.metal, top: M.metal }, 1, 1);
    const t = ctex(1024, 160, (gg, w, h) => { gg.fillStyle = '#000'; gg.fillRect(0, 0, w, h); gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.font = 'italic 800 104px "Barlow Condensed", Impact, sans-serif'; gg.shadowColor = '#ff3b30'; gg.shadowBlur = 26; gg.strokeStyle = '#ff6a5c'; gg.lineWidth = 6; gg.strokeText('ASPHALTE & POUSSIÈRE', w / 2, h / 2 + 6); gg.fillStyle = '#fff'; gg.shadowBlur = 8; gg.fillText('ASPHALTE & POUSSIÈRE', w / 2, h / 2 + 6); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.0), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); sg.position.set(g.x1 + 0.05, 6.0, (DZ0 + DZ1) / 2); sg.rotation.y = Math.PI / 2; group.add(sg);
    lampAt(19.5, -8, Math.PI / 2); lampAt(19.5, 5, Math.PI / 2);
    // collisions extérieures de la coque (les murs intérieurs sont gérés par le garage)
    B(g.x0, g.x1, g.z0, -11, 0, H); B(g.x0, g.x1, 12, g.z1, 0, H); B(g.x0, -13, g.z0, g.z1, 0, H); B(13, g.x1, -11, DZ0, 0, H); B(13, g.x1, DZ1, 12, 0, H); B(13, g.x1, DZ0, DZ1, DH, H);
    B(13.6, 16.2, DZ0 - 1.4, DZ1 + 1.4, 4.7, 4.95);
    for (let k = 0; k < 3; k++) parked.push({ x: 17.2, z: 4 + k * 2.7, yaw: Math.PI / 2, lot: true });
  }

  // ---------- sol hors ville, montagnes, ciel ----------
  { const t = ctex(256, 256, (g, w, h) => { g.fillStyle = '#5f6e3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `hsl(${60 + R() * 40},${25 + R() * 25}%,${22 + R() * 20}%)`; g.fillRect(R() * w, R() * h, 2, 2); } stains(g, w, h, 10, R); });
    // sol en 4 morceaux autour du garage : rien sous le sol brillant du lobby (sinon l'herbe se voit au travers)
    const gmat = low ? new THREE.MeshLambertMaterial({ map: t }) : new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), E = 2500, gg = GARAGE;
    for (const [x0, x1, z0, z1] of [[-E, E, -E, gg.z0], [-E, E, gg.z1, E], [-E, gg.x0, gg.z0, gg.z1], [gg.x1, E, gg.z0, gg.z1]]) {
      const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 12.5, -p.getZ(i) / 12.5);
      const gm = new THREE.Mesh(geo, gmat); gm.position.y = -0.03; gm.receiveShadow = shadows; group.add(gm); }
  }
  const mount = (() => { // anneau de montagnes : relief bruité, neige en haut, voile atmosphérique
    const segA = low ? 96 : 192, segR = low ? 14 : 26, r0 = 1280, r1 = 2410, pos = [], col = [], idx = [], hz = new THREE.Color('#aab6c4'), c = new THREE.Color();
    const nz = (x, z) => { let v = 0, a = 1, f = 0.0016; for (let o = 0; o < 5; o++) { v += a * (Math.sin(x * f * 1.7 + o * 1.3) * Math.cos(z * f * 1.3 - o * 0.7) + Math.sin((x + z) * f * 0.9 + o)) * 0.5; a *= 0.5; f *= 2.03; } return v; };
    for (let j = 0; j <= segR; j++) { const t = j / segR, r = lerp(r0, r1, t * t); for (let i = 0; i <= segA; i++) { const a = i / segA * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const ridge = Math.sin(t * Math.PI) ** 0.8, h = Math.max(0, (90 + 330 * (0.5 + 0.5 * nz(x, z))) * ridge * (0.75 + 0.25 * Math.sin(a * 3 + 1)) - (t < 0.12 ? (0.12 - t) * 1500 : 0));
      pos.push(x, h, z); const sn = h > 300 + 40 * nz(z, x) ? 1 : 0; c.set(sn ? '#f1f1f4' : h > 190 ? '#6f6a64' : '#3f5230'); if (!sn && h > 110 && h <= 190) c.lerp(new THREE.Color('#6f6a64'), (h - 110) / 80); c.lerp(hz, clamp(0.5 + t * 0.35, 0, 0.88)); col.push(c.r, c.g, c.b); } }
    for (let j = 0; j < segR; j++) for (let i = 0; i < segA; i++) { const a = j * (segA + 1) + i, b = a + segA + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })); m.position.set(0, -2, 0); return m; })();
  group.add(mount);
  // Bruit périodique précalculé, une seule lecture pour les nuages sur les petits GPU.
  const clouds=ctex(low?128:512,low?128:512,(ctx,w,h)=>{
    const random=rng(5213),data=ctx.createImageData(w,h),field=new Float32Array(w*h);
    for(let n=4;n<w;n*=2){
      const samples=Float32Array.from({length:n*n},()=>random()-.5);
      const weight=.78*Math.pow(4/n,.77);
      for(let j=0;j<h;j++){
        const v=j*n/h,iz=Math.floor(v),t=v-iz,fy=t*t*(3-2*t);
        const row=iz*n,next=(iz+1)%n*n;
        for(let i=0;i<w;i++){
          const u=i*n/w,ix=Math.floor(u),s=u-ix,fx=s*s*(3-2*s),k=(ix+1)%n;
          field[j*w+i]+=weight*lerp(lerp(samples[row+ix],samples[row+k],fx),lerp(samples[next+ix],samples[next+k],fx),fy);
        }
      }
    }
    for(let i=0;i<field.length;i++){data.data[i*4]=(field[i]+.5)*255;data.data[i*4+3]=255;}
    ctx.putImageData(data,0,0);
  },false);
  const sky = (() => { const m = new THREE.Mesh(new THREE.SphereGeometry(2800, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { clouds:{value:clouds}, sunDir: { value: new THREE.Vector3(-0.6, 0.52, 0.62).normalize() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D clouds; uniform vec3 sunDir; varying vec3 vD; void main(){ float h = max(vD.y, 0.); vec3 hor = vec3(0.80,0.85,0.90), zen = vec3(0.26,0.46,0.80); vec3 c = mix(hor, zen, pow(h, 0.55)); vec2 uv=vD.xz/(max(.0,vD.y)+.08)*.083; float noiseCloud=texture2D(clouds,uv).r; float haze=smoothstep(.04,.31,h)*smoothstep(.48,.8,noiseCloud); c=mix(c,vec3(.98,.98,.99),haze*.82); float s = max(dot(vD, sunDir), 0.); c += vec3(1.0,0.85,0.6) * pow(s, 8.) * 0.35 + vec3(1.,0.9,0.7) * pow(s, 400.) * 3.; if (vD.y < 0.) c = mix(hor, vec3(0.5,0.52,0.5), min(1., -vD.y * 4.)); gl_FragColor = vec4(c, 1.); }' }));
    m.material.cloudTexture=clouds; m.renderOrder = -10; m.frustumCulled = false; return m; })();
  group.add(sky);
  // lumières de la ville
  const sunDir = new THREE.Vector3(-0.6, 0.52, 0.62).normalize();
  const sun = new THREE.DirectionalLight('#fff0da', 1.65); group.add(sun, sun.target);
  if (shadows) { sun.castShadow = true; const S = q===3 ? 4096 : q > 1 ? 2048 : 1024; sun.shadow.mapSize.set(S, S); const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; }
  const hemi = new THREE.HemisphereLight('#b8cde8', '#6f604f', 0.62); group.add(hemi);

  // ---------- arbres (modèles de vegetation.js, instanciés par morceau) ----------
  const altitude=alpineLoop(group,low,shadows,q,trees,OB);
  const treeGroup = new THREE.Group(); group.add(treeGroup);
  stats.trees = trees.length;
  for (const t of trees)if(t.s>3){const base=t.y??0;Cy(t.x,t.z,.28,base,base+3.5);}
  function plantTrees() {
    if (!window.Veg || !Veg.load) return;
    const kinds = [...new Set(trees.map(t => t.k))];
    for (const k of kinds) Veg.load(k).then(md => { if (!md) return; const full=q>=1 && md.hi!==md.lo;
      const byChunk = new Map(); for (const t of trees) { if (t.k !== k) continue; const key = Math.floor(t.x / CH + 50) + ',' + Math.floor(t.z / CH + 50); if (!byChunk.has(key)) byChunk.set(key, []); byChunk.get(key).push(t); }
      for (const list of byChunk.values()) { let cx = 0, cz = 0; for (const t of list) { cx += t.x; cz += t.z; } cx /= list.length; cz /= list.length; let rad = 0; for (const t of list) rad = Math.max(rad, Math.hypot(t.x - cx, t.z - cz) + t.s);
        const baseY=list.reduce((sum,t)=>sum+(t.y||0),0)/list.length;
        for(const level of full?[1,2]:[0])for(const p of level===2?md.hi:md.lo){ const g = new THREE.BufferGeometry(); for (const a in p.geo.attributes) g.setAttribute(a, p.geo.attributes[a]); if (p.geo.index) g.setIndex(p.geo.index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, baseY+6, cz), rad + 14);
          const im = new THREE.InstancedMesh(g, p.mat, list.length); const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ss = new THREE.Vector3();
          list.forEach((t, i) => { qq.setFromAxisAngle(UP, (t.x * 7.13 + t.z * 3.1) % TAU); ss.setScalar(t.s); m4.compose(new THREE.Vector3(t.x, t.y??.12, t.z), qq, ss); im.setMatrixAt(i, m4); });
          im.castShadow=shadows&&level!==1;im.receiveShadow=q>1;
          im.userData.lod=level;im.userData.cull=true;im.visible=level!==2;treeGroup.add(im); } } });
  }
  plantTrees();

  // ---------- feux : lentilles instanciées ----------
  const lensGeo = new THREE.CircleGeometry(0.12, 14), lensMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const lensIM = new THREE.InstancedMesh(lensGeo, lensMat, Math.max(1, lensList.length)); lensIM.frustumCulled = false;
  { const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(); lensList.forEach((L, i) => { qq.setFromAxisAngle(UP, L.ry); m4.compose(new THREE.Vector3(L.x, L.y, L.z), qq, new THREE.Vector3(1, 1, 1)); lensIM.setMatrixAt(i, m4); lensIM.setColorAt(i, new THREE.Color(0, 0, 0)); }); }
  group.add(lensIM);
  const LC = [[new THREE.Color(3, 0.18, 0.12), new THREE.Color(0.16, 0.02, 0.02)], [new THREE.Color(3, 1.6, 0.1), new THREE.Color(0.16, 0.1, 0.02)], [new THREE.Color(0.2, 3, 0.9), new THREE.Color(0.02, 0.12, 0.05)]];
  // cycle : X vert 16 s, jaune 3, rouge partout 2, Z vert 16, jaune 3, rouge partout 2
  const CYC = 42;
  function sigState(n, axis, t) { const u = ((t + n.off) % CYC + CYC) % CYC; const x = u < 16 ? 'G' : u < 19 ? 'Y' : 'R', z = u < 21 ? 'R' : u < 37 ? 'G' : u < 40 ? 'Y' : 'R'; return axis === 'x' ? x : z; }

  // ---------- fusion ----------
  const nMesh = A.build(group, shadows);

  // ---------- trafic ----------
  const T = traffic({ lanes, nodes, parked, q, low, shadows, group, env, sigState, R });

  // grille des collisions (cases de 16 m)
  const live = cols.filter(o => !o.dead), grid = new Map(), GC = 16;
  for (const o of live) { const r = o.cyl ? o.r : Math.hypot(o.hx, o.hz); const i0 = Math.floor((o.x - r) / GC), i1 = Math.floor((o.x + r) / GC), j0 = Math.floor((o.z - r) / GC), j1 = Math.floor((o.z + r) / GC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i + ',' + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); } }
  const nearBuf = [], seen = new Set();
  function near(x, z, r) { nearBuf.length = 0; seen.clear(); const i0 = Math.floor((x - r) / GC), i1 = Math.floor((x + r) / GC), j0 = Math.floor((z - r) / GC), j1 = Math.floor((z + r) / GC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = grid.get(i + ',' + j); if (l) for (const o of l) if (!seen.has(o)) { seen.add(o); nearBuf.push(o); } }
    T.carCols(x, z, r, nearBuf); return nearBuf; }
  // limites de la ville
  // Borne double face, de part et d’autre de la porte du garage.
  const terminalTex=ctex(512,256,(ctx,w,h)=>{
    ctx.fillStyle='#101922';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#50d79e';ctx.fillRect(0,0,w,10);
    ctx.font='bold 34px sans-serif';ctx.fillText('GARAGE   /   01',32,65);
    ctx.fillStyle='#ffffff';ctx.font='bold 52px sans-serif';ctx.fillText('MES VOITURES',32,143);
    ctx.font='bold 32px sans-serif';ctx.fillText('[ E ]   SÉLECTION',32,217);
  });
  const panelMat=new THREE.MeshBasicMaterial({map:terminalTex,toneMapped:false});
  for(const s of [-1,1]){
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(1.38,.69),panelMat);
    panel.position.set(13.3+s*.83,1.52,2.55);panel.rotation.y=s*Math.PI/2;group.add(panel);
  }

  const BX0 = XS[0] - 22, BX1 = 1160, BZ0 = ZS[0] - 22, BZ1 = ZS[ZS.length - 1] + 22;

  let time = 0, lastSig = '', cullT = 0, cullL = null, cullN = 0;
  const camFwd = new THREE.Vector3();
  function update(dt, cam, player, inside) {
    time += dt;
    // feux
    let sig = ''; for (const n of nodes) if (n.sig) { const s = sigState(n, 'x', time) + sigState(n, 'z', time); if (s !== n.st) { n.st = s; sig = 'x'; } }
    if (sig) { lensList.forEach((L, i) => { const s = sigState(L.node, L.axis, time), on = (L.c === 0 && s === 'R') || (L.c === 1 && s === 'Y') || (L.c === 2 && s === 'G'); lensIM.setColorAt(i, LC[L.c][on ? 0 : 1]); }); lensIM.instanceColor.needsUpdate = true; }
    displayCars(player);
    T.update(dt, time, cam, player);
    // soleil qui suit le joueur (ombres nettes autour de lui)
    sun.target.position.set(Math.round(player.x / 4) * 4, altitude(player.x,player.z), Math.round(player.z / 4) * 4); sun.position.copy(sun.target.position).addScaledVector(sunDir, 200); sun.target.updateMatrixWorld();
    const k = inside ? 0.25 : 1; sun.intensity = lerp(sun.intensity, 1.65 * k, 1 - Math.exp(-3 * dt)); hemi.intensity = lerp(hemi.intensity, 0.62 * (0.4 + 0.6 * k), 1 - Math.exp(-3 * dt));
    sky.position.copy(cam.position); sky.scale.setScalar(Math.min(1, cam.far * 0.92 / 2800));
    // morceaux au-delà du brouillard : pas dessinés (le brouillard les cache de toute façon)
    cullT -= dt; if (cullT < 0) { cullT = 0.25; if (!cullL || cullN-- <= 0) { cullL = []; group.traverse(o => { if (o.userData.cull && o.geometry.boundingSphere) cullL.push(o); }); cullN = 8; }
      const far = (cam.userData.fogFar || 500) + 10, px = cam.position.x, pz = cam.position.z;
      for (const o of cullL) { const bs = o.geometry.boundingSphere; const dist=Math.hypot(bs.center.x-px,bs.center.z-pz);
        const lod=o.userData.lod,high=dist<[0,95,135,180][q];
        o.visible=dist-bs.radius<far&&(!lod||(high?lod===2:lod===1)); } }
  }
  const info = Object.assign(stats, { meshes: nMesh, cols: live.length, lanes: lanes.length, nodes: nodes.length, parked: parked.length, cars: T.cars.length });
  return { group, dealers, alpineRoad:altitude.road, altitude, update, near, cols: live, limits: { x0: BX0, x1: BX1, z0: BZ0, z1: BZ1 }, stats: info, traffic: T, sigState: (n, a) => sigState(n, a, time), nodes, lanes, fog: '#c3ccd6', sunDir };
}

// ---------- chemins (polylignes) ----------
function mkPath(xs, zs) {
  const n = xs.length, X = new Float32Array(xs), Z = new Float32Array(zs), C = new Float32Array(n), H = new Float32Array(n);
  for (let i = 1; i < n; i++) C[i] = C[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); H[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); }
  return { X, Z, C, H, n, len: C[n - 1] };
}
function at(p, s, o) { // position et cap à l'abscisse s
  if (s <= 0) { o.x = p.X[0]; o.z = p.Z[0]; o.h = p.H[0]; return o; } if (s >= p.len) { o.x = p.X[p.n - 1]; o.z = p.Z[p.n - 1]; o.h = p.H[p.n - 1]; return o; }
  let lo = 0, hi = p.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.C[m] <= s) lo = m; else hi = m; }
  const t = (s - p.C[lo]) / (p.C[hi] - p.C[lo] || 1); o.x = p.X[lo] + (p.X[hi] - p.X[lo]) * t; o.z = p.Z[lo] + (p.Z[hi] - p.Z[lo]) * t;
  let dh = p.H[hi] - p.H[lo]; if (dh > Math.PI) dh -= TAU; if (dh < -Math.PI) dh += TAU; o.h = p.H[lo] + dh * t; return o;
}
function chaikin(xs, zs, it) { for (let k = 0; k < it; k++) { const nx = [xs[0]], nz = [zs[0]]; for (let i = 0; i < xs.length - 1; i++) { nx.push(0.75 * xs[i] + 0.25 * xs[i + 1], 0.25 * xs[i] + 0.75 * xs[i + 1]); nz.push(0.75 * zs[i] + 0.25 * zs[i + 1], 0.25 * zs[i] + 0.75 * zs[i + 1]); } nx.push(xs[xs.length - 1]); nz.push(zs[zs.length - 1]); xs = nx; zs = nz; } return [xs, zs]; }

// ---------- trafic PNJ ----------
const PAINTS = ['#e9e9e6', '#e9e9e6', '#1a1b1e', '#1a1b1e', '#9ea3a8', '#9ea3a8', '#5d6167', '#24324d', '#7d1418', '#b8241c', '#2c4f3a', '#c9b48f', '#3d5f86', '#d9d2c3', '#6a1f3a', '#e0b030'];
function traffic(o) {
  const { lanes, nodes, parked, q, low, shadows, group, R } = o;
  const NMOV = low ? 18 : [28,42,58,74][q];
  const DN = low ? 28 : [55,80,110,145][q]; // distance des vrais modèles (au-delà : silhouettes)

  // Modèles de secours pendant le chargement du lot de circulation.
  const MOD = [
    {id:'citadine', length:3.86, roof:1.48, back:-1.55, front:1.08},
    {id:'break', length:4.52, roof:1.54, back:-1.96, front:1.12},
    {id:'fourgon', length:4.46, roof:2.08, back:-2.16, front:1.58},
    {id:'berline', length:4.38, roof:1.42, back:-1.37, front:1.1}
  ];
  // silhouette basse définition (couleurs par sommet, multipliées par la peinture)
  const proxy = (() => { const parts = [], col = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), cc = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const shell=new THREE.BoxGeometry(1.76,.68,4.23,1,1,3), cabin=new THREE.BoxGeometry(1.63,.53,2.77);
    for(const shape of [shell,cabin]){
      const p=shape.attributes.position;
      for(let i=0;i<p.count;i++){
        const top=p.getY(i)>0, end=Math.abs(p.getZ(i))>2;
        if(shape===shell && end)p.setXYZ(i,p.getX(i)*.88,p.getY(i)-(top?.115:0),p.getZ(i));
        if(shape===cabin && top)p.setXYZ(i,p.getX(i)*.86,p.getY(i),p.getZ(i)*.68-.14);
      }
      shape.computeVertexNormals();
    }
    parts.push(col(NI(shell).translate(0,.55,0),'#ffffff'));
    parts.push(col(NI(cabin).translate(0,1.14,-.15),'#293440'));
    parts.push(col(NI(new THREE.BoxGeometry(1.41,.054,1.89)).translate(0,1.41,-.29),'#ffffff'));
    for (const x of [-0.82, 0.82]) for (const z of [-1.35, 1.35]) parts.push(col(NI(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 10)).rotateZ(Math.PI / 2).translate(x, 0.31, z), '#0b0b0c'));
    const n = parts.reduce((s, g) => s + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let k = 0;
    for (const g of parts) { P.set(g.attributes.position.array, k * 3); N.set(g.attributes.normal.array, k * 3); C.set(g.attributes.color.array, k * 3); k += g.attributes.position.count; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; })();
  const total = NMOV + parked.length;
  const proxyIM = new THREE.InstancedMesh(proxy, new THREE.MeshLambertMaterial({ vertexColors: true }), total); proxyIM.frustumCulled = false; group.add(proxyIM);
  proxyIM.setColorAt(0, new THREE.Color(1, 1, 1));
  proxyIM.count = 0;
  const blobT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const blobIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 5.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false, toneMapped: false }), total); blobIM.frustumCulled = false; blobIM.count = 0; blobIM.renderOrder = 2; group.add(blobIM);

  function prep(md) {
    const body=[], trim=[], van=md.id==='fourgon', half=md.length/2;
    const {back,front,roof}=md;
    function add(g,x,y,z,color) {
      g=NI(g).translate(x,y,z);
      if(color!==undefined) {
        const c=new THREE.Color(color).convertSRGBToLinear(), a=new Float32Array(g.attributes.position.count*3);
        for(let i=0;i<a.length;i+=3)c.toArray(a,i);
        g.setAttribute('color',new THREE.BufferAttribute(a,3));
      }
      (color===undefined?body:trim).push(g);
    }
    const box=(w,h,d,x,y,z,c)=>add(new THREE.BoxGeometry(w,h,d),x,y,z,c);
    // Sections transversales jointes par des bandes, du coffre vers le capot.
    const windows=[], sedan=md.id==='berline', estate=md.id==='break';
    const axle=half-(van?.76:estate?.89:.78), dark=0x171b20;
    function loft(rows,target) {
      const xyz=[], indices=[], n=rows[0].length;
      rows.forEach((row,j)=>{
        for(let i=0;i<n;i++){
          xyz.push(...row[i]);
          const a=j*n+i,b=j*n+(i+1)%n;
          if(j)indices.push(a-n,b-n,b,a-n,b,a);
        }
      });
      const base=(rows.length-1)*n;
      for(let i=1;i<n-1;i++)indices.push(0,i+1,i,base,base+i,base+i+1);
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      geo.setIndex(indices);geo.computeVertexNormals();target.push(NI(geo));
    }
    const stations=[-half,-half+.08,-half+.26,0,half-.32,half-.085,half];
    for(const s of [-1,1]){
      stations.push(s*axle-.368,s*axle+.368);
      const steps=low?8:14;
      for(let j=0;j<=steps;j++)stations.push(s*axle+.356*Math.cos(Math.PI*j/steps));
    }
    loft(stations.sort((a,b)=>a-b).map(z=>{
      const end=Math.max(0,1-(half-Math.abs(z))/.36), dist=Math.abs(Math.abs(z)-axle);
      const sill=dist<=.357?.313+Math.sqrt(Math.max(0,.356**2-dist**2)):.175+.055*end;
      const w=.882-.118*end**2+.023*Math.max(0,1-dist/.52);
      const top=.945-.056*z/half-.108*end+(van?.075:0);
      const side=[[w-.105,sill],[w-.028,sill+.022],[w,sill+.062],[w,top-.125],[w-.035,top-.065],[w-.106,top-.023],[w*.58,top]];
      return [...side,[0,top+.018],...side.slice().reverse().map(([x,y])=>[-x,y])].map(([x,y])=>[x,y,z]);
    }),body);
    const rear=back+(van?.07:sedan?.69:estate?.25:.35), nose=front-(van?.5:.72);
    const belt=van?.982:.912;
    function cabin(z,t){
      const h=belt+(roof-belt)*t,w=.832-.122*t;
      return [[.81,belt-.052],[.837,belt],[w,h-.057],[w-.064,h-.011],[0,h+.01],
        [-w+.064,h-.011],[-w,h-.057],[-.837,belt],[-.81,belt-.052]].map(([x,y])=>[x,y,z]);
    }
    loft([cabin(back,.14),cabin(rear,.91),cabin(nose,.91),cabin(front,.14)],windows);
    const crown=(z,y)=>[[.727,y-.059],[.696,y-.012],[.52,y+.007],[0,y+.024],[-.52,y+.007],[-.696,y-.012],[-.727,y-.059]].map(([x,h])=>[x,h,z]);
    loft([crown(rear-.022,roof-.025),crown(rear+.14,roof),crown((rear+nose)/2,roof+.017),crown(nose-.11,roof),crown(nose+.032,roof-.035)],body);
    function bar(a,b,width,depth,color){
      const u=new THREE.Vector3(...a),v=new THREE.Vector3(...b),dir=v.clone().sub(u);
      const g=new THREE.BoxGeometry(width,dir.length(),depth);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize())));
      u.lerp(v,.5); add(g,u.x,u.y,u.z,color);
    }
    if(van){
      box(1.69,roof-.95,2.52,0,(roof+.91)/2,-.89);
      box(.014,.95,.02,0,1.42,-2.154,dark);
    }
    for(const s of [-1,1]){
      const pillar=van?.39:-.18;
      bar([s*.827,belt,front],[s*.702,roof-.042,nose],.072,.081);
      bar([s*.827,belt,back],[s*.702,roof-.042,rear],.096,.125);
      bar([s*.839,belt,pillar],[s*.726,roof-.05,pillar-.05],.053,.109,dark);
      bar([s*.84,belt,back],[s*.84,belt,front],.026,.03,0x353b42);
      if(estate||van)box(.045,.054,nose-rear,s*.578,roof+.044,(rear+nose)/2,0x45494e);
      box(.031,.085,2*axle-.76,s*.861,.224,0,dark);
      for(const z of [pillar,pillar-.91]){
        if(van&&z<0)continue;
        box(.028,.035,.16,s*.886,.767,z+.19,0xa7acb0);
        box(.012,.51,.012,s*.882,.545,z,0x35373a);
      }
      bar([s*.825,.96,front-.24],[s*.956,1.018,front-.29],.047,.062,dark);
      add(new THREE.SphereGeometry(.106,10,6).scale(1,.58,.78),s*.956,1.027,front-.29);
      box(.134,.063,.018,s*.961,1.025,front-.354,0x8798a6);
      for(const end of [-1,1]){
        const z=end*axle,seg=low?12:24;
        const disc=(r,d,x,c)=>add(new THREE.CylinderGeometry(r,r,d,seg).rotateZ(Math.PI/2),s*x,.314,z,c);
        disc(.337,.17,.725,0x090a0b);
        disc(.314,.207,.799,0x161719);
        disc(.213,.014,.907,0x8e9397);
        disc(.183,.016,.91,0x303437);
        disc(.057,.025,.917,0xbec1c5);
        for(let k=0;k<5;k++)add(new THREE.BoxGeometry(.016,.16,.043).translate(0,.11,0).rotateX(k*TAU/5),s*.922,.314,z,0xb0b6bc);
      }
      for(const e of [-1,1]){
        const z=e*half, y=e>0?.657:.743;
        const lamp=(w,h,dy,c)=>add(new THREE.BoxGeometry(w,h,.072).rotateY(e*s*.19),s*.593,y+dy,z-e*.013,c);
        lamp(.377,.14,0,e>0?0x586371:0x870916);
        lamp(.334,.044,.032,e>0?0xfffbea:0xff3021);
        box(.062,.04,.027,s*.73,y-.034,z-e*.001,0xff9836);
        box(.463,.108,.018,0,.472,z+e*.017,0xedece3);
        box(.027,.11,.022,-.218,.472,z+e*.017,0x28549a);
      }
    }
    box(.735,.155,.031,0,.659,half,0x141619);
    box(1.13,.124,.03,0,.327,half,0x141619);
    for(let i=0;i<3;i++)box(.726,.009,.021,0,.61+.048*i,half+.017,0x82858a);
    box(1.43,.107,.041,0,.291,-half,dark);
    box(.137,.065,.09,-.52,.23,-half,0x56595a);
    md.parts=[body,trim,windows].map((list,i)=>{
      const geo=new THREE.BufferGeometry();
      for(const key of Object.keys(list[0].attributes).filter(k=>k!=='uv')){
        const arr=new Float32Array(list.reduce((n,g)=>n+g.attributes[key].array.length,0));
        let offset=0;
        for(const g of list){const a=g.attributes[key].array;arr.set(a,offset);offset+=a.length;}
        geo.setAttribute(key,new THREE.BufferAttribute(arr,3));
      }
      const mat=i===2 ? (low?new THREE.MeshLambertMaterial({color:0x1c2a38}):new THREE.MeshStandardMaterial({color:0x172636,metalness:.48,roughness:.105,envMap:o.env,envMapIntensity:1.55})) : i||low||q===0?new THREE.MeshLambertMaterial({vertexColors:!!i}):
        new THREE.MeshStandardMaterial({metalness:.36,roughness:.29,envMap:o.env});
      const im=new THREE.InstancedMesh(geo,mat,md.cap);
      im.frustumCulled=false; im.castShadow=shadows&&q>1&&!i;
      // Three r128 allocates instance colors from the current count.
      if(!i)im.setColorAt(0,new THREE.Color());
      im.count=0;
      group.add(im); return {im,paint:!i};
    });
  }
  // voitures
  const cars = [], all = [];
  let nid = 0;
  const pickModel = () => MOD.length ? (R() * MOD.length) | 0 : -1;
  const paint = () => new THREE.Color(PAINTS[(R() * PAINTS.length) | 0]).convertSRGBToLinear();
  for (const p of parked) all.push({ id: nid++, parked: true, x: p.x, z: p.z, h: p.yaw, v: 0, m: pickModel(), col: paint() });
  for (let k = 0; k < NMOV; k++) { const c = { id: nid++, parked: false, x: 0, z: 0, h: 0, v: 0, m: pickModel(), col: paint(), drv: 0.85 + R() * 0.25, stuck: 0, obs: null }; cars.push(c); all.push(c); }
  for (const md of MOD) { md.cap = all.filter(c => c.m === MOD.indexOf(md)).length + 1; }
  MOD.forEach(prep);
  // Les voitures de circulation ne font pas partie du catalogue jouable.
  // Une instance par véhicule visible, des géométries partagées par modèle.
  const variants=[['compact','hatch'],['wagon','suv'],['van','pickup','offroad'],['sedan','coupe','sport']];
  const fleet=[];
  for(const c of all){
    const choices=variants[c.m];
    c.variant=choices[Math.floor(((c.id+1)*.61803398875%1)*choices.length)];
    c.travel=0;
  }
  function importTraffic(scene){
    scene.updateMatrixWorld(true);
    const pending=[];
    for(const id of variants.flat()){
      const src=scene.getObjectByName(id);
      if(!src)throw new Error('Modèle de circulation absent : '+id);
      const size=new THREE.Box3().setFromObject(src).getSize(new THREE.Vector3());
      const cap=all.reduce((n,c)=>n+(c.variant===id),0)+1;
      const md={id,length:size.z,roof:size.y,width:size.x,parts:[],n:0};
      const axles=[];
      src.traverse(node=>{
        if(!node.isMesh)return;
        const geo=node.geometry.clone().applyMatrix4(node.matrixWorld);
        const paint=node.name.startsWith('paint'),glass=node.name.startsWith('glass');
        const wheel=node.name.startsWith('wheel');
        const mat=node.material.clone();
        if(glass){
          mat.color.setHex(0x172b3e);mat.metalness=.42;mat.roughness=.15;
          mat.transparent=false;mat.opacity=1;mat.depthWrite=true;
        }
        if(paint){mat.metalness=.28;mat.roughness=.31;mat.metalnessMap=null;mat.roughnessMap=null}
        if(wheel){mat.metalness=.16;mat.roughness=.64}
        if(o.env){mat.envMap=o.env;mat.envMapIntensity=glass?1.35:.78;}
        const im=new THREE.InstancedMesh(geo,mat,cap);
        im.frustumCulled=false;im.castShadow=shadows&&q>1&&paint;
        if(paint)im.setColorAt(0,new THREE.Color());
        im.count=0;
        const part={im,paint};
        if(wheel){
          geo.computeBoundingBox();
          const center=geo.boundingBox.getCenter(new THREE.Vector3());
          part.center=center;
          if(geo.boundingBox.max.y-geo.boundingBox.min.y>.36)axles.push(center);
        }
        md.parts.push(part);
      });
      // Les enjoliveurs séparés du SUV suivent l’axe du pneu voisin.
      for(const part of md.parts)if(part.center){
        const p=part.center;
        if(axles.length)part.center=axles.reduce((a,b)=>a.distanceToSquared(p)<b.distanceToSquared(p)?a:b);
        const {x,y,z}=part.center;
        part.im.geometry.translate(-x,-y,-z);
      }
      pending.push(md);
    }
    for(const md of pending){
      for(const p of md.parts)group.add(p.im);
      for(const c of all)if(c.variant===md.id){c.model=md;c.col3=null}
      fleet.push(md);
    }
    for(const md of MOD)for(const p of md.parts){
      group.remove(p.im);p.im.geometry.dispose();p.im.material.dispose();
    }
  }
  const ready=THREE.GLTFLoader?new Promise(resolve=>{
    new THREE.GLTFLoader().load('cars/traffic.glb?v=1',asset=>{
      try{importTraffic(asset.scene);resolve(true)}
      catch(err){console.warn('Trafic de secours',err);resolve(false)}
    },undefined,err=>{console.warn('Trafic de secours',err);resolve(false)});
  }):Promise.resolve(false);
  const localWheel=new THREE.Matrix4(),wheelWorld=new THREE.Matrix4();
  function drawVehicle(md,c,matrix){
    for(const p of md.parts){
      let transform=matrix;
      if(p.center){
        localWheel.makeRotationX(c.travel/Math.max(.18,p.center.y));
        localWheel.setPosition(p.center);
        transform=wheelWorld.multiplyMatrices(matrix,localWheel);
      }
      p.im.setMatrixAt(md.n,transform);
      if(p.paint)p.im.setColorAt(md.n,c.col);
    }
    md.n++;
  }


  // --- graphe : manœuvres aux carrefours ---
  const turnOf = (L, O) => { const dot = L.dx * O.dx + L.dz * O.dz, cr = L.dx * O.dz - L.dz * O.dx; return dot > 0.7 ? 'S' : dot < -0.7 ? 'U' : cr > 0 ? 'R' : 'L'; };
  function options(L) { const n = L.to, out = n.out.filter(O => turnOf(L, O) !== 'U');
    let ok = out.filter(O => { const t = turnOf(L, O); if (n.round) return t === 'S' ? O.k === Math.min(L.k, O.n - 1) : O.k === O.n - 1;
      if (t === 'S') return O.k === Math.min(L.k, O.n - 1); if (t === 'R') return L.k === L.n - 1 && O.k === O.n - 1; return L.k === 0 && O.k === 0; });
    if (!ok.length) ok = out.filter(O => turnOf(L, O) === 'S' ? true : O.k === (turnOf(L, O) === 'R' ? O.n - 1 : 0)); if (!ok.length) ok = out; return ok; }
  function chooseNext(L) { const op = options(L); if (!op.length) return null; const st = op.filter(O => turnOf(L, O) === 'S'); if (st.length && R() < 0.5) return st[(R() * st.length) | 0]; return op[(R() * op.length) | 0]; }
  function man(L, O) { const key = O.id; if (L.man[key]) return L.man[key]; const n = L.to; let xs, zs;
    if (n.round) { const aE = Math.atan2(L.z1 - n.z, L.x1 - n.x) - 0.42, aX0 = Math.atan2(O.z0 - n.z, O.x0 - n.x) + 0.42; let span = aE - aX0; while (span <= 0.15) span += TAU; while (span > TAU + 0.15) span -= TAU;
      xs = [L.x1]; zs = [L.z1]; const N = Math.max(4, Math.ceil(span * RC / 1.5)); for (let i = 0; i <= N; i++) { const a = aE - span * i / N; xs.push(n.x + Math.cos(a) * RC); zs.push(n.z + Math.sin(a) * RC); } xs.push(O.x0); zs.push(O.z0); [xs, zs] = chaikin(xs, zs, 2); }
    else { const t = turnOf(L, O), D = Math.hypot(O.x0 - L.x1, O.z0 - L.z1); if (t === 'S') { xs = [L.x1, O.x0]; zs = [L.z1, O.z0]; }
      else { const k = D * 0.5, p1 = [L.x1 + L.dx * k, L.z1 + L.dz * k], p2 = [O.x0 - O.dx * k, O.z0 - O.dz * k]; xs = []; zs = []; const N = Math.max(6, Math.ceil(D * 1.2)); for (let i = 0; i <= N; i++) { const u = i / N, a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3; xs.push(a * L.x1 + b * p1[0] + c * p2[0] + d * O.x0); zs.push(a * L.z1 + b * p1[1] + c * p2[1] + d * O.z0); } } }
    const p = mkPath(xs, zs); p.turn = n.round ? 'O' : turnOf(L, O);
    let rmin = 1e9; for (let i = 1; i < p.n - 1; i++) { const a = Math.hypot(p.X[i] - p.X[i - 1], p.Z[i] - p.Z[i - 1]), b = Math.hypot(p.X[i + 1] - p.X[i], p.Z[i + 1] - p.Z[i]), c = Math.hypot(p.X[i + 1] - p.X[i - 1], p.Z[i + 1] - p.Z[i - 1]); const cr = Math.abs((p.X[i] - p.X[i - 1]) * (p.Z[i + 1] - p.Z[i - 1]) - (p.Z[i] - p.Z[i - 1]) * (p.X[i + 1] - p.X[i - 1])); if (cr > 1e-6) rmin = Math.min(rmin, a * b * c / (2 * cr)); }
    p.vlim = clamp(Math.sqrt(3.4 * rmin), 4.2, 13.9); L.man[key] = p; return p; }
  const lenTot = lanes.reduce((s, L) => s + L.len, 0);
  function place(c, far) { // place une voiture sur une voie libre (loin du joueur si far)
    for (let tries = 0; tries < 60; tries++) { let r = R() * lenTot, L = lanes[0]; for (const l of lanes) { r -= l.len; if (r <= 0) { L = l; break; } }
      if (L.len < 25) continue; const s = 6 + R() * (L.len - 14), x = L.x0 + L.dx * s, z = L.z0 + L.dz * s;
      if (far && Math.hypot(x - far.x, z - far.z) < 90) continue;
      if (cars.some(o => o !== c && o.lane && Math.hypot(o.x - x, o.z - z) < 12)) continue;
      Object.assign(c, { lane: L, kind: 'lane', path: L.path, s, x, z, h: Math.atan2(L.dx, L.dz), v: 6, next: chooseNext(L), stuck: 0, obs: null }); return true; }
    return false; }
  for (const c of cars) place(c, null);

  const tmp = { x: 0, z: 0, h: 0 }, look = [];
  function nextPath(c) { return c.kind === 'lane' ? (c.next ? man(c.lane, c.next) : null) : (c.next ? c.next.path : null); }
  function segDist(px, pz, o) { const fx = Math.sin(o.h), fz = Math.cos(o.h), dx = px - o.x, dz = pz - o.z, t = clamp(dx * fx + dz * fz, -2.1, 2.1), ex = dx - fx * t, ez = dz - fz * t; return Math.hypot(ex, ez); }
  function step(dt, t, player) {
    for (const c of cars) { // positions avant de décider
      at(c.path, c.s, tmp); c.x = tmp.x; c.z = tmp.z; c.h = tmp.h; }
    for (const c of cars) {
      if (!c.lane) continue;
      let vmax = c.lane.vmax * c.drv; const P = c.path, rem = P.len - c.s;
      if (c.kind === 'man') vmax = Math.min(vmax, P.vlim * (0.9 + 0.2 * c.drv));
      let stopAt = 1e9; // distance au point d'arrêt
      if (c.kind === 'lane') {
        const np = nextPath(c); if (np) vmax = Math.min(vmax, Math.sqrt(np.vlim * np.vlim + 2 * 2.6 * Math.max(0, rem)));
        const n = c.lane.to;
        if (n.sig) { const st = o.sigState(n, c.lane.axis, t); if (st !== 'G') { const d = rem - 0.6; if (!(st === 'Y' && c.v * c.v / (2 * 4.5) > d)) stopAt = Math.min(stopAt, d); } }
        if (n.round && rem < 14) { const aE = Math.atan2(c.lane.z1 - n.z, c.lane.x1 - n.x); for (const oo of cars) { if (oo === c || oo.kind !== 'man' || oo.lane.to !== n) continue; const ao = Math.atan2(oo.z - n.z, oo.x - n.x); let da = ao - aE; while (da < 0) da += TAU; while (da > TAU) da -= TAU; if (da > 0.05 && da < 1.35 && Math.hypot(oo.x - n.x, oo.z - n.z) < RO + 2) { stopAt = Math.min(stopAt, rem - 0.5); break; } } }
        // tourne-à-gauche : on laisse passer ceux d'en face qui vont tout droit ou à droite
        if (c.next && rem < 14 && !n.round && turnOf(c.lane, c.next) === 'L') for (const oo of cars) { const Lo = oo.lane; if (oo === c || !Lo || Lo.to !== n || !oo.next) continue;
          if (Lo.dx * c.lane.dx + Lo.dz * c.lane.dz > -0.5 || turnOf(Lo, oo.next) === 'L') continue;
          if (oo.kind === 'man' || (Lo.path.len - oo.s < 32 && oo.v > 0.8 && (!n.sig || o.sigState(n, Lo.axis, t) !== 'R'))) { stopAt = Math.min(stopAt, rem - 0.6); break; } }
        // pas d'engagement si la sortie est bouchée
        if (c.next && rem < 10) { for (const oo of cars) if (oo.lane === c.next && oo.kind === 'lane' && oo.s < 7 && oo.v < 2) { stopAt = Math.min(stopAt, rem - 0.6); break; } }
      }
      // obstacles sur la trajectoire (voitures et joueur)
      const L = clamp(6 + c.v * 2.3, 10, 40); let dObs = 1e9, who = null; look.length = 0;
      for (let d = 2.6; d <= L; d += 1.5) { let px, pz; if (c.s + d <= P.len) { at(P, c.s + d, tmp); px = tmp.x; pz = tmp.z; } else { const np = nextPath(c); if (!np) break; at(np, c.s + d - P.len, tmp); px = tmp.x; pz = tmp.z; } look.push(d, px, pz); }
      for (const oo of all) { if (oo === c || Math.abs(oo.x - c.x) > L + 6 || Math.abs(oo.z - c.z) > L + 6) continue;
        for (let i = 0; i < look.length; i += 3) { if (look[i] >= dObs) break; if (segDist(look[i + 1], look[i + 2], oo) < 1.55) { // priorité réciproque : celui qui est déjà engagé passe
            if (!oo.parked && oo.obs === c && ((oo.kind === 'man' && c.kind !== 'man') || (oo.kind === c.kind && oo.id < c.id))) break;
            dObs = look[i]; who = oo; break; } } }
      if(player?.parkedCar)for(let i=0;i<look.length&&look[i]<dObs;i+=3){
        if(Math.hypot(look[i+1]-player.parkedCar.x,look[i+2]-player.parkedCar.z)<2.9){
          dObs=look[i];who=player.parkedCar;break;
        }
      }
      if (player) for (let i = 0; i < look.length; i += 3) { if (look[i] >= dObs) break; if (Math.hypot(look[i + 1] - player.x, look[i + 2] - player.z) < (player.onFoot?1.5:2.9) && player.y < 2) { dObs = look[i]; who = player; break; } }
      c.obs = who;
      if (dObs < 1e9) stopAt = Math.min(stopAt, dObs - 3.4);
      if (stopAt < 1e9) vmax = Math.min(vmax, stopAt <= 0.15 ? 0 : Math.sqrt(2 * 4.2 * stopAt));
      let a = clamp((vmax - c.v) * 2.2, -8, 2.4);
      if (stopAt < 1e9) { const req = stopAt > 0.05 ? -c.v * c.v / (2 * stopAt) : -9; if (req < -0.6) a = Math.min(a, Math.max(-9, req * 1.2)); } // freinage cinématique : on s'arrête à la ligne
      c.v = Math.max(0, c.v + a * dt);
      c.s += c.v * dt;
      c.travel += c.v * dt;
      if (c.s >= P.len) { const over = c.s - P.len;
        if (c.kind === 'lane') { if (!c.next) { place(c, player); continue; } c.path = man(c.lane, c.next); c.kind = 'man'; c.s = over; }
        else { c.lane = c.next; c.path = c.lane.path; c.kind = 'lane'; c.s = over; c.next = chooseNext(c.lane); } }
      // coincée trop longtemps (rare) : on la replace loin du joueur
      const waitRed = stopAt < 1e9 && !who; c.stuck = c.v < 0.3 && !waitRed ? c.stuck + dt : 0;
      if (c.stuck > 22 && player && Math.hypot(c.x - player.x, c.z - player.z) > 60) place(c, player);
    }
  }
  // rendu : vrais modèles près de la caméra, silhouettes plus loin
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), pp = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), fwd = new THREE.Vector3();
  let acc = 0;
  function update(dt, t, cam, player) {
    acc += Math.min(dt, 0.1); while (acc >= 1 / 30) { step(1 / 30, t, player); acc -= 1 / 30; }
    for (const c of cars) if (c.lane) { at(c.path, c.s, tmp); c.x = tmp.x; c.z = tmp.z; c.h = tmp.h; }
    cam.getWorldDirection(fwd); const cx = cam.position.x, cz = cam.position.z, far = cam.userData.fogFar || 400;
    const activeModels=fleet.length?fleet:MOD;
    for (const md of activeModels) md.n = 0; let np = 0, nb = 0;
    for (const c of all) { const dx = c.x - cx, dz = c.z - cz, d2 = dx * dx + dz * dz; if (d2 > far * far) continue; if (dx * fwd.x + dz * fwd.z < -12 && d2 > 400) continue;
      qq.setFromAxisAngle(UP, c.h); pp.set(c.x, 0.02, c.z); m4.compose(pp, qq, one);
      const md=c.model||MOD[c.m];
      if (md && md.parts && d2 < DN * DN) { drawVehicle(md,c,m4); if (nb < total) blobIM.setMatrixAt(nb++, m4); }
      else { proxyIM.setMatrixAt(np, m4); proxyIM.setColorAt(np, c.col); np++; if (d2 < 120 * 120 && nb < total) blobIM.setMatrixAt(nb++, m4); } }
    for (const md of activeModels) if (md.parts) for (const p of md.parts) { p.im.count = md.n; p.im.instanceMatrix.needsUpdate = true; if (p.paint && p.im.instanceColor) p.im.instanceColor.needsUpdate = true; }
    proxyIM.count = np; proxyIM.instanceMatrix.needsUpdate = true; if (proxyIM.instanceColor) proxyIM.instanceColor.needsUpdate = true; blobIM.count = nb; blobIM.instanceMatrix.needsUpdate = true;
  }
  // boîtes de collision des voitures proches du joueur
  function carCols(x, z, r, out) { for (const c of all) { if (Math.abs(c.x - x) > r + 3 || Math.abs(c.z - z) > r + 3) continue; const model=c.model||MOD[c.m]; c.col3 = c.col3 || { hx: (model.width||1.88)/2, hz: model.length/2, y0: 0, y1: model.roof, car: c }; const b = c.col3; b.x = c.x; b.z = c.z; b.rot = c.h; out.push(b); } }
  return { cars, all, update, carCols, ready, get MOD(){return fleet.length?fleet:MOD}, stats: () => ({ moving: cars.length, parked: all.length - cars.length, models: fleet.length||MOD.length, near: (fleet.length?fleet:MOD).reduce((s, m) => s + m.n, 0), proxies: proxyIM.count }) };
}

window.Ville = { build, XS, ZS, GARAGE };
})();
