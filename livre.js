// livre.js : « AUTO-PILOTE », le manuel de pilotage façon revue automobile d'époque.
// Fichier autonome : injecte un bouton « Manuel » dans le menu et la pause, et son propre overlay.
// Pour ajouter une leçon : une entrée dans LESSONS (illustration = fonction qui rend du SVG).
(function () {
  'use strict';
  const D = window.GAME_DATA || { CARS: [], CATS: [], SURF: {}, TYRE_MU: 1.2 };
  const INK = '#2a1d14', RED = '#b8322a', OCH = '#c98a2b', BLU = '#2e5873', PAP = '#efe2c2', ROAD = '#d6c49b', GRY = '#8d7d66';

  // ---------- petits outils SVG ----------
  const svg = (inner, w = 420, h = 300) => `<svg class="lv-ill" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || 12}" fill="${o.c || INK}" text-anchor="${o.a || 'start'}" font-family="${o.f || 'Georgia,serif'}" font-style="${o.i ? 'italic' : 'normal'}" font-weight="${o.b ? 700 : 400}"${o.r ? ` transform="rotate(${o.r} ${x} ${y})"` : ''}>${s}</text>`;
  const arrow = (d, c = RED, w = 2.5, dash) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''} marker-end="url(#lv-a-${c === RED ? 'r' : c === BLU ? 'b' : 'i'})"/>`;
  const line = (d, c = INK, w = 1.5, dash) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  const num = (x, y, n, c = RED) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}" stroke="${INK}" stroke-width="1"/>${T(x, y + 4, n, { fs: 11, c: PAP, a: 'middle', b: 1 })}`;
  const road = (d, w = 60) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 4}" stroke-linecap="butt" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${ROAD}" stroke-width="${w}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="url(#lv-dots)" stroke-width="${w}" stroke-linejoin="round" opacity=".5"/><path d="${d}" fill="none" stroke="${PAP}" stroke-width="1.4" stroke-dasharray="9 9"/>`;
  // voiture vue de dessus (avant vers le haut à rot=0) ; o.st = braquage des roues avant (°), o.lock = roues arrière bloquées
  const car = (x, y, rot, o = {}) => {
    const s = o.s || 1, st = o.st || 0, wc = o.lock ? RED : INK;
    const wh = (wx, wy, a, c) => `<rect x="${wx - 2.6}" y="${wy - 5.5}" width="5.2" height="11" rx="1.5" fill="${c}" transform="rotate(${a} ${wx} ${wy})"/>`;
    return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" opacity="${o.op || 1}">${wh(-11.5, -14, st, INK)}${wh(11.5, -14, st, INK)}${wh(-11.5, 14, 0, wc)}${wh(11.5, 14, 0, wc)}
      <rect x="-10.5" y="-22" width="21" height="44" rx="7" fill="${o.c || OCH}" stroke="${INK}" stroke-width="1.3"/>
      <path d="M-8,-7 L8,-7 L6.5,-1 L-6.5,-1 Z" fill="${INK}" opacity=".85"/><path d="M-7,12 L7,12 L6,16 L-6,16 Z" fill="${INK}" opacity=".7"/>
      <rect x="-3" y="-21" width="6" height="40" fill="${PAP}" opacity=".35"/></g>`;
  };
  // voiture de profil (avant à droite), tangage en degrés, dy = enfoncement
  const sideCar = (x, y, pitch, dy, c = OCH) => `<g transform="translate(${x} ${y})"><g transform="translate(0 ${dy}) rotate(${pitch})">
      <path d="M-62,8 L-60,-6 Q-55,-10 -40,-11 L-22,-12 Q-12,-28 8,-28 L22,-27 Q32,-24 40,-13 L58,-10 Q64,-8 63,4 L62,10 Z" fill="${c}" stroke="${INK}" stroke-width="1.4"/>
      <path d="M-16,-13 Q-8,-25 6,-25 L18,-24 Q26,-21 33,-13 Z" fill="${INK}" opacity=".75"/><path d="M-60,0 L62,0" stroke="${INK}" stroke-width=".8" opacity=".5"/></g>
      <circle cx="-40" cy="12" r="12" fill="${INK}"/><circle cx="-40" cy="12" r="5" fill="${PAP}"/><circle cx="40" cy="12" r="12" fill="${INK}"/><circle cx="40" cy="12" r="5" fill="${PAP}"/></g>`;
  const axes = (x0, y0, x1, y1, lx, ly) => arrow(`M${x0},${y0} L${x1},${y0}`, INK, 1.4) + arrow(`M${x0},${y0} L${x0},${y1}`, INK, 1.4) + T(x1, y0 + 16, lx, { a: 'end', fs: 11, i: 1 }) + T(x0 - 8, y1 - 6, ly, { fs: 11, i: 1 });
  const smoke = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#lv-hatch)" stroke="${GRY}" stroke-width=".8" opacity=".8"/>`;

  // ---------- illustrations ----------
  const ILL = {
    masse() {
      const row = (y, lbl, pitch, dy, fa, ra, txt, mv) => T(14, y - 30, lbl, { fs: 13, b: 1, f: 'Impact,"Barlow Condensed",sans-serif' }) + line(`M110,${y + 25} L330,${y + 25}`, INK, 1.2) + sideCar(220, y, pitch, dy) +
        arrow(`M260,${y - 34 - fa} L260,${y - 30}`, RED, 3) + arrow(`M180,${y - 34 - ra} L180,${y - 30}`, RED, 3) + T(275, y - 36, txt[0], { fs: 11, c: RED, b: 1 }) + T(165, y - 36, txt[1], { fs: 11, c: RED, b: 1, a: 'end' }) + (mv ? arrow(mv.d, BLU, 2) + T(mv.x, mv.y, mv.t, { fs: 10, c: BLU, i: 1 }) : '');
      return svg(row(78, 'FREINAGE', 3.2, 2, 34, 10, ['AV 62 %', 'AR 38 %'], { d: 'M395,60 L350,60', x: 340, y: 50, t: 'décélère' }) +
        row(178, 'NEUTRE', 0, 0, 22, 20, ['AV 53 %', 'AR 47 %']) +
        row(278, 'ACCÉLÉRATION', -2.6, 1, 12, 32, ['AV 45 %', 'AR 55 %'], { d: 'M350,260 L395,260', x: 345, y: 250, t: 'accélère' }), 420, 310);
    },
    cercle() {
      const cx = 210, cy = 150, r = 110;
      return svg(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#lv-dots)" stroke="${INK}" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${RED}" stroke-width="1" stroke-dasharray="3 4" transform="scale(1)" opacity=".0"/>` +
        line(`M${cx - r - 10},${cy} L${cx + r + 10},${cy}`, INK, 1, '4 4') + line(`M${cx},${cy - r - 10} L${cx},${cy + r + 10}`, INK, 1, '4 4') +
        T(cx, cy - r - 16, 'ACCÉLÉRATION', { a: 'middle', fs: 11, b: 1 }) + T(cx, cy + r + 24, 'FREINAGE', { a: 'middle', fs: 11, b: 1 }) + T(cx - r - 14, cy - 6, 'VIRAGE', { a: 'end', fs: 11, b: 1 }) + T(cx - r - 14, cy + 8, 'À GAUCHE', { a: 'end', fs: 11, b: 1 }) + T(cx + r + 14, cy - 6, 'VIRAGE', { fs: 11, b: 1 }) + T(cx + r + 14, cy + 8, 'À DROITE', { fs: 11, b: 1 }) +
        line(`M${cx},${cy} L${cx},${cy + 100} L${cx + 100},${cy} L${cx},${cy - 100}`, GRY, 2, '5 4') +
        arrow(`M${cx},${cy + 104} C${cx + 60},${cy + 90} ${cx + 104},${cy + 50} ${cx + 106},${cy} C${cx + 104},${cy - 50} ${cx + 60},${cy - 90} ${cx + 8},${cy - 103}`, RED, 3.5) +
        num(cx, cy + 104, 1) + num(cx + 106, cy, 2) + num(cx + 8, cy - 103, 3) +
        T(cx + 30, cy + 50, 'débutant', { c: GRY, i: 1, fs: 11 }) + T(cx + 82, cy + 92, 'pilote', { c: RED, i: 1, fs: 12, b: 1 }));
    },
    trajectoire() {
      const d = 'M95,310 L95,170 Q95,75 190,75 L430,75';
      return svg(`<rect width="420" height="300" fill="url(#lv-hatch)" opacity=".25"/>` + road(d, 74) +
        line('M95,310 L95,170 Q95,75 190,75 L430,75', GRY, 2, '2 6') +
        arrow('M66,300 L66,212 C66,150 100,120 140,113 C200,104 250,62 330,46 L405,44', RED, 3.2) +
        car(66, 268, 0, { s: .8, c: OCH }) + num(40, 250, 1) + T(30, 236, 'Freiner', { fs: 11, a: 'end', i: 1 }) +
        num(40, 212, 2) + T(22, 198, 'Tourner', { fs: 11, i: 1 }) + num(140, 128, 3) + T(152, 150, 'Point de corde', { fs: 11, i: 1, b: 1 }) +
        num(330, 30, 4) + T(343, 22, 'Sortie : plein gaz', { fs: 11, i: 1 }) + T(150, 230, 'Extérieur → Intérieur → Extérieur', { fs: 13, b: 1, c: RED }) + T(150, 248, '(ligne grise : le milieu de la route, plus lent)', { fs: 10, i: 1, c: GRY }) +
        `<g transform="translate(330 200)"><ellipse rx="15" ry="9" fill="${PAP}" stroke="${INK}"/><circle r="5" fill="${INK}"/></g>` + arrow('M345,200 C365,180 360,150 340,128', BLU, 1.5, '3 3') + T(320, 228, 'le regard porte loin', { fs: 10, i: 1, c: BLU }));
    },
    seuil() {
      return svg(axes(50, 250, 390, 30, 'glissement du pneu →', 'freinage') +
        `<rect x="96" y="35" width="56" height="215" fill="${OCH}" opacity=".3"/>` + T(124, 48, 'SEUIL', { a: 'middle', fs: 11, b: 1 }) +
        line('M50,250 C78,130 98,72 120,62 C160,50 250,96 380,124', INK, 3) + `<circle cx="120" cy="62" r="5" fill="${RED}"/>` + T(130, 80, 'adhérence maxi', { fs: 11, c: RED, i: 1 }) +
        T(70, 268, '0 %', { fs: 10, a: 'middle' }) + T(124, 268, '≈10 %', { fs: 10, a: 'middle' }) + T(375, 268, '100 %', { fs: 10, a: 'middle' }) +
        `<rect x="255" y="140" width="130" height="58" fill="${PAP}" stroke="${INK}"/>` + T(320, 158, 'ROUES BLOQUÉES', { a: 'middle', fs: 11, b: 1, c: RED }) + T(320, 174, 'moins de freinage', { a: 'middle', fs: 10, i: 1 }) + T(320, 188, 'et plus de direction', { a: 'middle', fs: 10, i: 1 }) +
        arrow('M310,138 L300,108', INK, 1.2));
    },
    trail() {
      const g = (y0, lbl, d, c) => line(`M40,${y0} L390,${y0}`, INK, 1) + T(40, y0 - 70, lbl, { fs: 12, b: 1 }) + `<path d="${d} L390,${y0} L40,${y0} Z" fill="${c}" opacity=".25"/>` + line(d, c, 3);
      return svg(`<rect x="160" y="10" width="120" height="255" fill="url(#lv-hatch)" opacity=".5"/>` + T(220, 280, 'zone de recouvrement', { a: 'middle', fs: 11, i: 1, c: RED, b: 1 }) +
        g(120, 'PÉDALE DE FREIN', 'M40,120 L40,45 L160,45 C200,55 250,95 280,120', RED) +
        g(250, 'BRAQUAGE', 'M40,250 L160,250 C200,215 240,180 280,175 L330,178 C360,200 375,230 390,250', BLU) +
        line('M160,20 L160,260', INK, 1, '3 3') + line('M280,20 L280,260', INK, 1, '3 3') + T(160, 296, 'on commence à tourner', { a: 'middle', fs: 10, i: 1 }) + T(300, 296, 'corde : frein relâché', { a: 'middle', fs: 10, i: 1 }), 420, 305);
    },
    talon() {
      const ped = (x, y, w, h, l) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${GRY}" stroke="${INK}" stroke-width="1.4"/><rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" fill="url(#lv-hatch)"/>` + T(x + w / 2, y + h + 15, l, { a: 'middle', fs: 10, b: 1 });
      return svg(ped(20, 70, 34, 60, 'EMBR.') + ped(80, 80, 44, 52, 'FREIN') + ped(134, 100, 24, 66, 'GAZ') +
        `<g transform="rotate(-12 112 120)"><path d="M92,40 C88,90 90,130 104,160 C112,176 140,176 146,160 C150,140 140,110 128,40 Z" fill="${OCH}" stroke="${INK}" stroke-width="1.5"/></g>` +
        T(80, 30, 'pointe sur le frein,', { fs: 10, i: 1 }) + T(80, 200, 'talon (ou côté) sur le gaz', { fs: 10, i: 1 }) +
        axes(205, 250, 410, 40, 'temps →', 'tr/min') + line('M205,150 L270,150', INK, 1.2) +
        line('M270,150 L282,80 L300,84 L380,100', RED, 3) + line('M270,150 L282,170 L300,96 L380,100', GRY, 2.5, '5 4') +
        T(285, 68, 'coup de gaz', { fs: 11, c: RED, b: 1 }) + T(292, 192, 'sans : à-coup,', { fs: 10, c: GRY, i: 1 }) + T(292, 205, "l'arrière décroche", { fs: 10, c: GRY, i: 1 }) +
        line('M282,40 L282,250', INK, 1, '3 3') + T(282, 266, 'rétrogradage', { a: 'middle', fs: 10, b: 1 }), 420, 280);
    },
    sousvirage() {
      return svg(road('M95,310 L95,170 Q95,75 190,75 L430,75', 74) + arrow('M95,300 L95,190 Q95,110 190,100 L400,95', BLU, 2, '6 5') +
        arrow('M95,300 L95,190 C98,120 110,80 130,40', RED, 3) + car(113, 108, 14, { st: 32, c: OCH }) +
        T(210, 140, 'Les roues avant sont braquées', { fs: 12, b: 1 }) + T(210, 156, '… mais la voiture tire tout droit.', { fs: 12, i: 1 }) +
        T(140, 30, 'la voiture va là', { fs: 11, c: RED, i: 1 }) + T(300, 115, 'trajectoire voulue', { fs: 11, c: BLU, i: 1 }) +
        `<g transform="translate(215 190)"><rect width="190" height="82" fill="${PAP}" stroke="${INK}"/>${T(10, 18, 'REMÈDE', { fs: 11, b: 1, c: RED })}${T(10, 36, '• lever un peu le pied', { fs: 11 })}${T(10, 52, '• DÉ-braquer légèrement', { fs: 11 })}${T(10, 68, '• freiner plus tôt la prochaine fois', { fs: 11 })}</g>`);
    },
    survirage() {
      return svg(road('M95,310 L95,170 Q95,75 190,75 L430,75', 74) + arrow('M95,300 L95,190 Q95,110 190,100 L400,95', BLU, 2, '6 5') +
        car(118, 112, 78, { st: 0, c: OCH }) + arrow('M100,138 C80,150 70,165 66,185', RED, 3) + arrow('M132,92 C150,80 170,74 190,72', INK, 2) +
        T(30, 210, "l'arrière", { fs: 11, c: RED, i: 1, b: 1 }) + T(30, 224, 'chasse', { fs: 11, c: RED, i: 1, b: 1 }) +
        `<path d="M150,140 A40,40 0 0 0 150,90" fill="none" stroke="${INK}" stroke-width="1.5" marker-end="url(#lv-a-i)"/>` + T(160, 125, 'rotation', { fs: 11, i: 1 }) +
        `<g transform="translate(215 170)"><rect width="190" height="100" fill="${PAP}" stroke="${INK}"/>${T(10, 18, 'REMÈDE', { fs: 11, b: 1, c: RED })}${T(10, 36, '• contre-braquer tout de suite', { fs: 11 })}${T(10, 52, '• doser les gaz (ni coupés, ni à fond)', { fs: 11 })}${T(10, 68, '• regarder la sortie, pas le mur', { fs: 11 })}${T(10, 86, 'Cause : trop de gaz ou lever brutal', { fs: 10, i: 1, c: GRY })}</g>`);
    },
    contre() {
      return svg(`<rect width="420" height="300" fill="url(#lv-dots)" opacity=".35"/>` +
        line('M210,280 L210,20', BLU, 1.5, '6 5') + arrow('M210,150 L210,40', BLU, 3) + T(218, 46, 'vitesse (où va la voiture)', { fs: 11, c: BLU, i: 1, b: 1 }) +
        car(210, 150, 35, { s: 2.6, st: -35, c: OCH }) +
        arrow('M210,150 L272,62', INK, 2, '5 4') + T(282, 66, 'nez de la voiture', { fs: 11, i: 1 }) +
        `<path d="M210,95 A55,55 0 0 1 241,105" fill="none" stroke="${RED}" stroke-width="2.5"/>` + T(226, 88, 'β', { fs: 18, c: RED, b: 1 }) +
        T(30, 232, 'Les roues avant tournent à l’inverse', { fs: 12, b: 1 }) + T(30, 248, 'du virage et restent pointées', { fs: 12, b: 1 }) + T(30, 264, 'dans la direction de la vitesse.', { fs: 12, b: 1 }) +
        T(300, 210, 'angle de dérive β', { fs: 11, c: RED, i: 1 }) + T(300, 225, '= angle de braquage', { fs: 11, c: RED, i: 1 }) + T(300, 240, 'en sens inverse', { fs: 11, c: RED, i: 1 }));
    },
    gaz() {
      return svg(axes(40, 240, 400, 30, 'dans le virage →', 'gaz') + T(28, 66, '100 %', { fs: 10, a: 'end' }) + line('M36,60 L44,60', INK, 1) +
        `<path d="M40,60 L120,60 L130,240 L200,240 L210,212 C260,200 300,120 360,62 L395,60 L395,240 L40,240 Z" fill="${RED}" opacity=".15"/>` +
        line('M40,60 L120,60 L130,240 L200,240 L210,212 C260,200 300,120 360,62 L395,60', RED, 3) +
        line('M210,212 L230,60 L250,240 L268,80 L285,240', GRY, 2, '4 4') + T(240, 40, 'à fond / coupé : patinage', { fs: 10, c: GRY, i: 1 }) +
        T(78, 54, 'ligne droite', { a: 'middle', fs: 10, i: 1 }) + T(165, 232, 'freinage', { a: 'middle', fs: 10, i: 1 }) + T(205, 200, 'filet de gaz', { fs: 10, i: 1, c: RED, a: 'middle' }) + T(330, 150, 'on ouvre', { fs: 11, i: 1, c: RED, b: 1 }) + T(330, 164, 'en déployant', { fs: 11, i: 1, c: RED, b: 1 }) + T(330, 178, 'le volant', { fs: 11, i: 1, c: RED, b: 1 }) +
        num(130, 262, 'T') + T(145, 266, 'braquage', { fs: 10 }) + num(210, 262, 'C') + T(225, 266, 'corde', { fs: 10 }), 420, 280);
    },
    drift() {
      const d = 'M60,310 C60,180 120,70 250,60 C330,55 380,90 430,150';
      return svg(road(d, 90) + smoke(70, 250, 14) + smoke(78, 190, 18) + smoke(110, 130, 20) + smoke(170, 92, 18) + smoke(240, 74, 14) +
        car(72, 268, 4, { s: .9 }) + car(95, 175, 45, { s: .9, st: -25 }) + car(170, 98, 95, { s: .9, st: -35 }) + car(280, 70, 120, { s: .9, st: -15 }) +
        num(40, 270, 1) + num(130, 190, 2) + num(170, 140, 3) + num(300, 110, 4) +
        `<g transform="translate(222 165)"><rect width="185" height="122" fill="${PAP}" stroke="${INK}"/>${T(10, 20, '1. Déclencher : lever de pied,', { fs: 11 })}${T(22, 34, 'frein à main ou coup de gaz', { fs: 11 })}${T(10, 54, '2. Contre-braquer aussitôt', { fs: 11 })}${T(10, 74, "3. Tenir l'angle AUX GAZ :", { fs: 11 })}${T(22, 88, '+ de gaz = + d’angle', { fs: 11, i: 1 })}${T(10, 108, '4. Redresser, accélérer', { fs: 11 })}</g>`);
    },
    fam() {
      const d = 'M110,310 L110,150 A80,80 0 0 1 270,150 L270,310';
      return svg(road(d, 70) + line('M100,190 C102,160 104,150 120,120', INK, 2.5) + line('M122,190 C124,160 126,150 140,122', INK, 2.5) +
        car(110, 260, 0, { s: .85 }) + car(115, 175, 12, { s: .85, st: 25 }) + car(150, 100, 70, { s: .85, lock: 1, st: -10 }) + car(240, 95, 140, { s: .85, st: -15 }) + car(270, 210, 180, { s: .85 }) +
        num(80, 262, 1) + num(85, 175, 2) + num(140, 60, 3) + num(268, 70, 4) + num(300, 210, 5) +
        `<g transform="translate(15 0)">${T(320, 40, '1 Freiner droit', { fs: 11 })}${T(320, 56, '2 Tourner un peu', { fs: 11 })}${T(320, 72, '3 Débrayer +', { fs: 11 })}${T(330, 86, 'frein à main,', { fs: 11 })}${T(330, 100, 'l’arrière pivote', { fs: 11, c: RED, b: 1 })}${T(320, 116, '4 Lâcher le frein', { fs: 11 })}${T(330, 130, 'à main, contre-braquer', { fs: 11 })}${T(320, 146, '5 Gaz, sortie !', { fs: 11 })}</g>` +
        T(190, 290, 'roues arrière en rouge = bloquées', { fs: 10, c: RED, i: 1, a: 'middle' }));
    },
    flick() {
      const d = 'M90,310 L90,180 C90,110 140,80 230,80 L430,80';
      return svg(road(d, 80) + car(90, 270, 0, { s: .85 }) + car(108, 200, 14, { s: .85, st: 20 }) + car(85, 140, -30, { s: .85, st: -30 }) + car(145, 90, 60, { s: .85, st: -20 }) + car(250, 82, 85, { s: .85 }) +
        arrow('M120,215 C135,205 138,190 132,175', BLU, 2) + arrow('M70,150 C60,125 70,110 95,104', RED, 2.6) +
        num(60, 272, 1) + num(138, 205, 2) + num(55, 140, 3) + num(160, 125, 4) + num(250, 115, 5) +
        `<g transform="translate(190 150)"><rect width="215" height="128" fill="${PAP}" stroke="${INK}"/>${T(10, 18, "L'EFFET PENDULE", { fs: 11, b: 1, c: RED })}${T(10, 36, '1 Approche, on se place', { fs: 11 })}${T(10, 52, '2 Petit coup de volant à L’OPPOSÉ', { fs: 11 })}${T(10, 68, '3 On braque fort vers le virage :', { fs: 11 })}${T(22, 82, "la masse revient, l'arrière part", { fs: 11, i: 1 })}${T(10, 98, '4 Contre-braquage et gaz', { fs: 11 })}${T(10, 114, '5 Sortie en ligne', { fs: 11 })}</g>`);
    },
    surfaces() {
      const S = D.SURF || {}, mu = D.TYRE_MU || 1.2, list = ['asphalt', 'concrete', 'kerb', 'dirt', 'runoff', 'sand', 'grass'].filter(k => S[k]);
      let bars = '';
      list.forEach((k, i) => { const v = S[k].mu * mu, w = v / 1.3 * 170, y = 40 + i * 30; bars += T(90, y + 14, S[k].name, { fs: 11, a: 'end' }) + `<rect x="98" y="${y}" width="${w.toFixed(0)}" height="18" fill="${S[k].dirt ? OCH : GRY}" stroke="${INK}"/>` + T(104 + w, y + 14, v.toFixed(2), { fs: 10, b: 1 }); });
      return svg(T(20, 22, 'ADHÉRENCE MAXI (µ) DANS LE JEU', { fs: 11, b: 1 }) + bars +
        T(300, 22, 'FORME DE LA COURBE', { fs: 11, b: 1 }) + axes(300, 150, 410, 40, 'glisse', '') +
        line('M300,150 C312,80 318,52 328,50 C345,48 370,70 405,82', INK, 2.5) + line('M300,150 C330,110 350,92 375,88 C390,86 398,88 405,90', OCH, 3) +
        T(330, 44, 'asphalte', { fs: 10, i: 1 }) + T(360, 110, 'terre :', { fs: 10, i: 1, c: OCH, b: 1 }) + T(360, 122, 'pic bas', { fs: 10, i: 1, c: OCH }) + T(360, 134, 'mais large', { fs: 10, i: 1, c: OCH }) +
        `<g transform="translate(20 262)">${T(0, 0, 'Sur terre on garde la voiture en glisse : le pneu travaille au-delà du pic sans perdre grand-chose.', { fs: 10.5, i: 1 })}${T(0, 16, 'Sur asphalte, la même glisse coûte beaucoup de vitesse.', { fs: 10.5, i: 1 })}</g>`, 420, 290);
    },
    touge() {
      const d = 'M40,300 L40,230 C40,180 120,180 160,210 C200,240 300,250 330,200 C360,150 280,120 230,130 C170,140 120,110 140,70 C160,30 300,30 400,40';
      return svg(`<rect width="420" height="300" fill="url(#lv-hatch)" opacity=".35"/>` + road(d, 40) + line(d, INK, 1, '1 0') +
        `<path d="M10,300 L10,220 C10,150 120,150 160,180" fill="none" stroke="${GRY}" stroke-width="3" stroke-dasharray="1 6"/>` +
        car(268, 238, -110, { s: .7, c: RED }) + car(300, 232, -125, { s: .7, c: PAP }) +
        T(220, 275, 'le chasseur colle', { fs: 11, i: 1 }) + T(220, 289, 'sans toucher', { fs: 11, i: 1 }) + T(285, 190, 'le meneur', { fs: 11, i: 1, c: RED, b: 1 }) +
        T(20, 120, 'DESCENTE', { fs: 13, b: 1, c: RED }) + T(20, 136, 'freiner plus tôt :', { fs: 11, i: 1 }) + T(20, 150, 'la pente allonge', { fs: 11, i: 1 }) + T(20, 164, 'le freinage', { fs: 11, i: 1 }) +
        arrow('M360,52 L410,46', INK, 1.5) + T(300, 24, 'Épingles : on vise une corde tardive', { fs: 11, b: 1 }));
    },
    vues() {
      const v = (x, l, k) => `<g transform="translate(${x} 70)"><rect width="88" height="70" rx="3" fill="${PAP}" stroke="${INK}"/>${k}</g>${T(x + 44, 160, l, { a: 'middle', fs: 11, b: 1 })}`;
      return svg(T(210, 40, 'TOUCHE C : LES QUATRE VUES', { a: 'middle', fs: 13, b: 1 }) +
        v(8, 'Poursuite', `<path d="M0,48 L88,48" stroke="${GRY}"/>${sideCar(44, 46, 0, 0).replace('translate(44 46)', 'translate(44 46) scale(.42)')}`) +
        v(112, 'Lointaine', `<path d="M0,48 L88,48" stroke="${GRY}"/>${sideCar(44, 50, 0, 0).replace('translate(44 50)', 'translate(44 50) scale(.25)')}`) +
        v(216, 'Capot', `<path d="M0,30 L88,30" stroke="${GRY}"/><path d="M6,70 Q44,44 82,70 Z" fill="${OCH}" stroke="${INK}"/>`) +
        v(320, 'Cockpit', `<path d="M0,26 L88,26" stroke="${GRY}"/><path d="M0,44 L88,44 L88,70 L0,70 Z" fill="${INK}" opacity=".85"/><circle cx="34" cy="60" r="17" fill="none" stroke="${PAP}" stroke-width="3"/><path d="M0,0 L10,44" stroke="${INK}" stroke-width="6"/>`) +
        T(30, 205, 'CHAMP DE VISION (FOV)', { fs: 12, b: 1, c: RED }) +
        `<path d="M210,280 L120,210 A115,115 0 0 1 300,210 Z" fill="${OCH}" opacity=".25" stroke="${INK}"/><path d="M210,280 L170,205 A85,85 0 0 1 250,205 Z" fill="${RED}" opacity=".25" stroke="${INK}"/>` +
        T(320, 240, 'large : sensation', { fs: 11, i: 1 }) + T(320, 254, 'de vitesse', { fs: 11, i: 1 }) + T(30, 240, 'étroit : distances', { fs: 11, i: 1, c: RED }) + T(30, 254, 'plus justes', { fs: 11, i: 1, c: RED }), 420, 290);
    },
    couverture() {
      const d = 'M-20,330 C80,260 120,120 260,90 C340,72 400,40 460,-20';
      return svg(`<rect width="420" height="320" fill="${OCH}" opacity=".35"/><rect width="420" height="320" fill="url(#lv-dots)" opacity=".7"/>` + road(d, 110) +
        smoke(110, 250, 30) + smoke(140, 200, 36) + smoke(170, 160, 30) + smoke(95, 205, 22) + smoke(200, 130, 22) +
        car(232, 122, 115, { s: 2.3, st: -30, c: RED }) + `<path d="M0,320 L420,320" stroke="${INK}" stroke-width="3"/>`, 420, 320);
    }
  };

  // ---------- leçons ----------
  const KEYS = { gaz: '↑ / Z / W', frein: '↓ / S', dir: '← → / Q D', fam: 'Espace', up: 'Maj', down: 'Ctrl', cam: 'C' };
  const k = s => `<kbd>${s}</kbd>`;
  const LESSONS = [
    { sec: 'Les bases', rub: 'Physique', t: 'Le transfert de masse', ill: 'masse',
      chapo: "Une voiture n'est pas un bloc posé sur quatre roues : c'est une balance. Chaque coup de pédale déplace des centaines de kilos d'un essieu à l'autre.",
      leg: 'Au freinage la masse plonge vers l’avant, à l’accélération elle s’assied sur l’arrière. En virage, elle part vers l’extérieur.',
      body: ["Un pneu accroche d'autant plus qu'on l'écrase. Quand tu freines, le nez plonge : les pneus avant reçoivent du poids et gagnent de l'adhérence, l'arrière s'allège et devient nerveux. Quand tu accélères, c'est l'inverse : l'arrière s'écrase (motricité), l'avant s'allège et la voiture tourne moins bien.",
        "Le transfert dépend de la hauteur du centre de gravité et de l'empattement : une voiture haute et courte bascule plus. Une berline de 1 300 kg freinant à 1 g fait passer environ 250 kg vers l'avant !",
        "Tout l'art du pilotage consiste à placer le poids là où on a besoin d'adhérence : sur l'avant pour tourner, sur l'arrière pour sortir fort. Et à le déplacer doucement : un transfert brutal fait décrocher."],
      ret: ['Freiner = avant lourd = la voiture tourne mieux', 'Accélérer = arrière lourd = elle tourne moins', 'Lever le pied en virage fait glisser l’arrière'],
      jeu: `Le jeu calcule la charge de chaque roue en temps réel. Dans le HUD, la hauteur de chaque pneu (à côté de la vitesse) montre sa charge, sa couleur sa température. Passe l'aide en « Légère » pour bien sentir les transferts.`,
      ex: 'Sur l’Autodrome de Valmont, prends un virage à vitesse constante puis refais-le en lâchant les gaz d’un coup au milieu : sens l’arrière se dérober.' },
    { sec: 'Les bases', rub: 'Physique', t: "Le cercle d'adhérence", ill: 'cercle',
      chapo: "Un pneu possède un « budget » d'adhérence. Tu peux le dépenser pour freiner, pour tourner, ou pour un peu des deux, mais jamais plus que le total.",
      leg: 'En gris, le débutant : il freine, puis tourne, puis accélère. En rouge, le pilote : il passe d’une action à l’autre en restant au bord du cercle.',
      body: ["Imagine un cercle : le haut, c'est l'accélération maximale ; le bas, le freinage maximal ; les côtés, le virage le plus serré possible. Tant que tu restes à l'intérieur, le pneu accroche. Si tu en sors, il glisse.",
        "Freiner à 100 % ET tourner à 100 % en même temps ? Impossible : le pneu sort du cercle. En revanche, freiner à 70 % en tournant à 70 % reste dedans. C'est la base du freinage dégressif (leçon 5).",
        "Les meilleurs pilotes « suivent le bord du cercle » : ils échangent progressivement du freinage contre du virage, puis du virage contre de l'accélération. Aucun moment n'est perdu en ligne droite molle."],
      ret: ['On ne peut pas tout faire à 100 % en même temps', 'Les transitions se font en douceur, en fondu', 'Glisser = être sorti du cercle'],
      jeu: `Regarde la couleur des pneus dans le HUD : un pneu qui glisse trop souvent surchauffe et perd du grip.`,
      ex: 'Contre-la-montre : essaie de garder un peu de frein en entrant dans chaque virage au lieu de tout relâcher avant de tourner.' },
    { sec: 'Le virage', rub: 'Trajectoires', t: 'La trajectoire idéale', ill: 'trajectoire',
      chapo: 'Le plus court chemin n’est pas le plus rapide. Le bon chemin est celui qui rend le virage le plus large possible.',
      leg: 'Extérieur, intérieur, extérieur : on « ouvre » le virage pour garder de la vitesse et réaccélérer tôt.',
      body: ["Un virage pris au milieu de la route est serré, donc lent. En partant de l'extérieur, en frôlant l'intérieur (le point de corde) puis en ressortant à l'extérieur, tu dessines un arc beaucoup plus large : la voiture peut passer plus vite.",
        "Quatre repères : (1) le point de freinage, freiner fort et droit ; (2) le point de braquage, on tourne d'un seul geste ; (3) le point de corde, on frôle l'intérieur ; (4) la sortie, on déroule le volant et on accélère à fond.",
        "Si le virage précède une longue ligne droite, prends une corde tardive : tourne un peu plus tard pour te remettre droit plus tôt et accélérer avant les autres. Ce qui compte, c'est la vitesse en sortie. Et regarde toujours loin : les mains vont là où vont les yeux."],
      ret: ['Extérieur → corde → extérieur', 'Corde tardive avant une ligne droite', 'Regarder le point suivant, pas le capot'],
      jeu: `Utilise toute la largeur de la piste, vibreurs compris (bonne adhérence). L’herbe et les dégagements, eux, divisent ton grip par deux.`,
      ex: 'Course sur l’Autodrome de Valmont : pose un repère visuel (panneau, tribune) pour chaque point de freinage et garde-le à chaque tour.' },
    { sec: 'Le virage', rub: 'Freinage', t: 'Freiner au seuil', ill: 'seuil',
      chapo: "Un pneu qui roule freine mieux qu'un pneu bloqué. Le freinage parfait se tient juste avant le blocage : le seuil.",
      leg: 'Le pneu freine le plus fort quand il glisse un tout petit peu (environ 10 %). Au-delà, l’adhérence chute et la direction ne répond plus.',
      body: ["Un bon freinage commence fort : la voiture est encore droite et l'avant se charge, c'est le moment où les pneus peuvent encaisser le plus. Puis on relâche progressivement, car en ralentissant l'appui (aérodynamique) diminue.",
        "Si les roues se bloquent, la voiture glisse tout droit : impossible de tourner. Sans ABS, relâche un peu la pédale jusqu'à ce que les roues reprennent, puis réappuie. Avec ABS, l'électronique module pour toi, mais tu freines un peu plus long.",
        "Le transfert de masse aide : un freinage franc écrase l'avant, ce qui le rend plus puissant. Un appui trop brutal, lui, fait sautiller les roues et allonge la distance."],
      ret: ['Fort au début, dégressif à la fin', 'Roues bloquées = pas de direction', 'Freiner droit avant de tourner'],
      jeu: `${k(KEYS.frein)} pour freiner. Désactive l'ABS dans les Options pour t'entraîner au vrai seuil (manette conseillée : gâchette progressive).`,
      ex: 'Sans ABS, choisis un panneau et essaie de t’arrêter pile dessus depuis 150 km/h sans bloquer.' },
    { sec: 'Le virage', rub: 'Freinage', t: 'Le freinage dégressif (trail braking)', ill: 'trail',
      chapo: 'La technique des pros : continuer à freiner en commençant à tourner, pour que l’avant reste chargé et morde le virage.',
      leg: 'Le frein diminue pendant que le volant augmente : la somme des deux reste au bord du cercle d’adhérence.',
      body: ["Si tu relâches complètement le frein avant de tourner, le poids repart vers l'arrière : l'avant s'allège et la voiture sous-vire. En gardant un filet de frein pendant que tu braques, l'avant reste écrasé et la voiture pivote d'elle-même vers la corde.",
        "Le geste : freinage fort en ligne droite, puis à l'approche du point de braquage tu relâches doucement la pédale à mesure que tu tournes le volant. À la corde, le frein est à zéro et tu peux reprendre les gaz.",
        "Dosé un peu trop fort, le trail braking fait glisser l'arrière : c'est d'ailleurs une façon de faire tourner une voiture qui sous-vire, ou de lancer un drift en douceur."],
      ret: ['Frein qui diminue, volant qui augmente', 'L’avant reste chargé, la voiture tourne', 'Trop de frein en virage = l’arrière part'],
      jeu: `Au clavier, plus l'avant est chargé, plus le jeu t'autorise de braquage : garde ${k(KEYS.frein)} en tournant. L'aide « Forte » calme beaucoup cet effet, passe en « Légère ».`,
      ex: 'Col du Serpent : sur chaque épingle, garde un peu de frein jusqu’à la corde et observe la voiture tourner plus court.' },
    { sec: 'Le virage', rub: 'Boîte de vitesses', t: 'Le talon-pointe', ill: 'talon',
      chapo: 'Rétrograder en freinant sans déstabiliser la voiture : le geste qui distingue le pilote du conducteur.',
      leg: 'Pendant le freinage, un coup de gaz du talon (ou du côté du pied) fait monter le régime avant d’engager le rapport inférieur.',
      body: ["Quand tu rétrogrades, le moteur doit tourner plus vite pour suivre les roues. Si tu embrayes sans l'aider, il freine brutalement les roues motrices : à-coup, roues arrière qui bloquent sur une propulsion, et voiture qui se met en travers au pire moment.",
        "Le talon-pointe règle ça : la pointe du pied droit reste sur le frein, le talon (ou le côté du pied) donne un petit coup d'accélérateur pendant le changement de rapport. Le régime monte, le rapport s'engage sans heurt, l'arrière reste stable.",
        "On rétrograde un rapport à la fois pendant le freinage, pour arriver à la corde sur le bon rapport, prêt à réaccélérer."],
      ret: ['Freiner + coup de gaz + rapport inférieur', 'Un rapport à la fois', 'Sans coup de gaz : frein moteur brutal'],
      jeu: `En boîte manuelle (Options) : garde ${k(KEYS.frein)}, enfonce ${k(KEYS.gaz)} et appuie sur ${k(KEYS.down)} pendant que les gaz sont enfoncés. En boîte auto, le jeu fait le coup de gaz pour toi.`,
      ex: 'Touge en boîte manuelle avec une propulsion : enchaîne les épingles du Col du Serpent sans à-coup.' },
    { sec: 'Le dérapage', rub: 'Comportement', t: 'Le sous-virage', ill: 'sousvirage',
      chapo: '« La voiture ne veut pas tourner. » L’avant a dépassé sa limite et glisse vers l’extérieur.',
      leg: 'Les roues avant braquées ne mordent plus : la voiture élargit sa trajectoire, quoi que fasse le volant.',
      body: ["Le sous-virage arrive quand les pneus avant saturent avant les arrière : entrée trop rapide, gaz trop tôt sur une traction, ou avant délesté parce qu'on a lâché le frein trop vite.",
        "Le piège : braquer encore plus. Un pneu qui glisse ne retrouve pas d'adhérence en tournant davantage ; au contraire, il frotte et ralentit sans tourner. Il faut d'abord rendre de l'adhérence à l'avant.",
        "Le remède : lever légèrement le pied (le poids revient sur l'avant), réduire un peu l'angle du volant jusqu'à sentir les roues remordre, puis reprendre la courbe. La vraie solution se trouve avant le virage : freiner un peu plus tôt."],
      ret: ['Ne pas braquer davantage', 'Lever le pied pour recharger l’avant', 'Entrer moins vite pour sortir plus vite'],
      jeu: `Les tractions (Tengu EK) et les intégrales sous-virent si tu accélères trop tôt. Les roues avant qui crissent t'avertissent.`,
      ex: 'Avec la Tengu EK Hatch RS, entre trop vite dans une épingle puis corrige en levant le pied plutôt qu’en braquant.' },
    { sec: 'Le dérapage', rub: 'Comportement', t: 'Le survirage', ill: 'survirage',
      chapo: 'L’arrière veut passer devant. Mal maîtrisé, c’est le tête-à-queue ; maîtrisé, c’est le drift.',
      leg: 'Les pneus arrière saturent les premiers : la voiture tourne plus que la route.',
      body: ["Le survirage vient de l'arrière : trop de gaz sur une propulsion, lever de pied brutal en virage (l'arrière se déleste), frein en plein appui, ou rétrogradage sans talon-pointe.",
        "La réaction doit être immédiate : contre-braquer (leçon suivante) et stabiliser les gaz. Couper les gaz d'un coup renvoie le poids sur l'avant et aggrave souvent la glisse ; écraser l'accélérateur aussi. On garde une pression constante, puis on réaccélère doucement quand la voiture se redresse.",
        "Les voitures à moteur central (Akuma SW-20, Sable T16) tournent vite mais pardonnent peu : leur arrière lourd, une fois parti, est difficile à rattraper."],
      ret: ['Contre-braquer tout de suite', 'Gaz stables : ni coupés, ni à fond', 'Regarder où on veut aller'],
      jeu: `Avec l'aide « Forte », l'ESP rattrape une partie du survirage. Passe en « Légère » puis « Désactivée » à mesure que tu progresses.`,
      ex: 'Avec la Vortex GT-8, accélère à fond en sortie d’épingle en 2e : rattrape la glisse sans finir dans le mur.' },
    { sec: 'Le dérapage', rub: 'Technique', t: 'Le contre-braquage', ill: 'contre',
      chapo: 'Quand l’arrière part, on tourne le volant du côté de la glisse : les roues avant suivent la direction réelle de la voiture.',
      leg: 'Voiture en dérive : le nez pointe vers l’intérieur, mais les roues avant restent pointées là où va la voiture.',
      body: ["Si l'arrière part vers la gauche, le nez part vers la droite : tu tournes donc le volant vers la gauche, du côté où glisse l'arrière. L'objectif est simple : garder les roues avant alignées avec la trajectoire réelle de la voiture.",
        "L'angle de contre-braquage égale à peu près l'angle de dérive. Trop peu, et la voiture tourne sur elle-même ; trop, et elle repart violemment de l'autre côté quand l'arrière retrouve de l'adhérence (le « coup de raquette »).",
        "Le bon contre-braquage est rapide mais pas brutal, et il se relâche en même temps que la voiture se redresse. Au volant, beaucoup de pilotes laissent même le volant revenir seul dans leurs mains."],
      ret: ['Volant du côté où part l’arrière', 'Angle de volant ≈ angle de dérive', 'Relâcher à mesure que la voiture se redresse'],
      jeu: `Au clavier, l'angle de braquage s'ouvre quand tu contre-braques. L'aide « Forte » ajoute un peu de contre-braquage automatique.`,
      ex: 'Docks de Brumehaven, aide Légère : provoque une glisse au frein à main et rattrape-la seulement au volant.' },
    { sec: 'Le dérapage', rub: 'Technique', t: 'Le dosage des gaz', ill: 'gaz',
      chapo: 'L’accélérateur n’est pas un interrupteur. C’est le deuxième volant de la voiture.',
      leg: 'Le pilote garde un filet de gaz à la corde, puis ouvre en même temps qu’il déroule le volant. L’à-coup (gris) fait patiner.',
      body: ["Après la corde, plus le volant se redresse, plus tu peux donner de gaz : c'est le cercle d'adhérence. Une ouverture progressive met le poids sur l'arrière sans faire patiner.",
        "Un filet de gaz au point de corde stabilise la voiture : il évite que l'arrière se déleste. Sur une propulsion, le gaz fait tourner la voiture (l'arrière glisse un peu) ; sur une traction, il l'élargit (l'avant tire tout droit).",
        "Attention au turbo : la poussée arrive avec un temps de retard. Sur les voitures très turbo (Sable T16, Kaze S-13R), anticipe et ouvre un peu avant d'en avoir besoin, sinon toute la puissance tombe d'un coup en plein virage."],
      ret: ['Ouvrir en déroulant le volant', 'Un filet de gaz stabilise à la corde', 'Turbo : anticiper le temps de réponse'],
      jeu: `L'antipatinage (Options) coupe les gaz quand les roues patinent. Sans lui, c'est ton pied qui doit doser : regarde le compte-tours monter trop vite.`,
      ex: 'Antipatinage coupé, sors de chaque virage de Port Néon sans faire fumer les pneus.' },
    { sec: 'Le dérapage', rub: 'Discipline', t: 'Le drift', ill: 'drift',
      chapo: 'Glisser volontairement, en travers, et tenir l’angle d’un bout à l’autre du virage : le contrôle absolu de la limite.',
      leg: 'Déclencher, contre-braquer, tenir l’angle aux gaz, sortir. Le volant corrige, mais c’est l’accélérateur qui pilote.',
      body: ["Pour déclencher il faut faire sortir l'arrière du cercle d'adhérence : un coup de frein à main, un lever de pied brutal en appui (transfert de masse), un coup de volant opposé (leçon 13), ou simplement un gros coup de gaz sur une propulsion puissante (le « power over »).",
        "Une fois en glisse, contre-braque aussitôt puis tiens l'angle avec les gaz : plus de gaz = les roues arrière patinent davantage = plus d'angle. Moins de gaz = l'arrière reprend = la voiture se redresse. Le volant ne sert qu'à garder les roues avant dans l'axe.",
        "Garde le moteur dans les tours : un régime trop bas et l'arrière accroche, la glisse meurt. En mode Drift, l'angle, la vitesse et l'enchaînement font grimper le multiplicateur ; un mur le casse."],
      ret: ['Le volant suit, les gaz dirigent', 'Moteur haut dans les tours', 'Enchaîner les virages en passant d’un angle à l’autre'],
      jeu: `Propulsions conseillées : Kaze S-13R, Hayate JZ-80, Brisa AE-86. ${k(KEYS.fam)} pour le frein à main, ${k(KEYS.gaz)} pour tenir l'angle.`,
      ex: 'Mode Drift aux Docks de Brumehaven : tiens un seul virage en glisse sans jamais revenir droit.' },
    { sec: 'Le dérapage', rub: 'Technique', t: 'Le frein à main', ill: 'fam',
      chapo: 'Bloquer volontairement les roues arrière pour faire pivoter la voiture autour de son avant. L’outil des épingles.',
      leg: 'Les roues arrière bloquées n’ont plus d’adhérence latérale : l’arrière glisse et la voiture pivote.',
      body: ["Un pneu bloqué ne tient plus latéralement : en tirant le frein à main au moment où la voiture commence à tourner, l'arrière se met à glisser vers l'extérieur et la voiture pivote, comme une porte sur ses gonds.",
        "Le geste : freine normalement en ligne droite, tourne un peu le volant, puis tire le frein à main un court instant (débrayé, pour que le moteur ne cale pas). Dès que l'angle est bon, relâche-le, contre-braque et remets les gaz.",
        "Il sert dans les épingles très serrées (rallye, touge), pour lancer un drift, ou pour corriger un sous-virage. Trop long, il fait perdre beaucoup de vitesse : un petit coup sec suffit presque toujours."],
      ret: ['Freiner droit d’abord', 'Coup sec, puis relâcher', 'Contre-braquer et gaz juste après'],
      jeu: `${k(KEYS.fam)} : le jeu débraye et autorise plus d'angle de volant ; au relâcher, l'embrayage reprend d'un coup (comme un coup d'embrayage), ce qui relance la glisse si tu es sur les gaz.`,
      ex: 'Rallye, Forêt de Kerval : passe chaque épingle au frein à main sans toucher les arbres.' },
    { sec: 'Le dérapage', rub: 'Technique de rallye', t: 'Le Scandinavian flick', ill: 'flick',
      chapo: 'Inventé par les pilotes nordiques sur la glace : on se balance à l’opposé du virage pour que l’arrière revienne comme un pendule.',
      leg: 'Petit coup de volant à l’opposé, puis braquage franc vers le virage : la masse revient et lance l’arrière.',
      body: ["Juste avant le virage, donne un petit coup de volant du côté opposé. La masse de la voiture part vers l'autre côté. Quand tu braques ensuite franchement vers le virage, cette masse revient d'un coup et emporte l'arrière : la voiture se met en travers, déjà orientée vers la sortie.",
        "Combine-le avec un lever de pied ou un léger coup de frein pendant le balancier : l'arrière, délesté, part encore plus facilement. Puis contre-braquage et gaz, comme pour un drift.",
        "Très efficace sur terre, sable et neige, là où l'adhérence est faible et où il vaut mieux être en travers avant le virage que de découvrir le sous-virage au milieu."],
      ret: ['Opposé, puis franc vers le virage', 'Lever de pied pendant le balancier', 'Arriver déjà en travers'],
      jeu: `Lever le pied freine le moteur (environ 0,2 g) et allège l'arrière : c'est le moteur du flick. Aide « Légère » ou « Désactivée », sinon l'ESP l'étouffe.`,
      ex: 'Pistes des Mille Lacs avec la Boréal Évo VI : enchaîne les longues courbes au flick.' },
    { sec: 'Terrains & disciplines', rub: 'Rallye', t: 'Terre, sable et neige', ill: 'surfaces',
      chapo: 'Moins d’adhérence, mais une adhérence plus « large » : on pilote en glisse permanente, en anticipant tout.',
      leg: 'Chiffres tirés du moteur physique du jeu. Sur terre, le pic d’adhérence est plus bas mais beaucoup plus large qu’en asphalte.',
      body: ["Sur terre, un pneu glisse plus tôt, mais il perd très peu quand il glisse. On pilote donc en légère dérive presque en permanence, avec la voiture orientée vers la sortie avant même la corde. Tout se fait plus tôt : freinage, braquage, mise en travers.",
        "Le freinage du pied gauche (frein et gaz en même temps) est l'arme du rallye : un petit coup de frein charge l'avant pour le faire tourner, sans couper le moteur ni le turbo. Sur une traction ou une intégrale, c'est aussi le moyen de faire glisser l'arrière en plein virage.",
        "Sur neige et glace, tout est encore divisé par deux : gestes lents, anticipation maximale, flick avant chaque virage. Le sable, lui, freine la voiture (résistance au roulement) : garde de l'élan et ne t'arrête jamais en montée."],
      ret: ['Freiner et tourner plus tôt', 'Pied gauche sur le frein, pied droit sur les gaz', 'Rester en glisse douce plutôt que droit'],
      jeu: `Frein et gaz ensemble : ${k(KEYS.frein)} + ${k(KEYS.gaz)}. Les intégrales de rallye (Granit R5, Boréal, Taïga) sont faites pour ça.`,
      ex: 'Canyon Ocre : fais un tour complet sans jamais te remettre complètement droit.' },
    { sec: 'Terrains & disciplines', rub: 'Montagne', t: 'Le touge', ill: 'touge',
      chapo: 'Un duel sur une route de col étroite, entre rail de sécurité et ravin. Ici, la régularité bat la vitesse pure.',
      leg: 'Le meneur choisit la trajectoire ; le chasseur colle, attend la faute, et ne dépasse qu’à coup sûr.',
      body: ["La route est étroite, bosselée et sans dégagement : une erreur se paie cash. Vise des cordes tardives dans les épingles pour ressortir droit et réaccélérer tôt ; dans les enchaînements rapides, privilégie la ligne qui prépare le virage suivant.",
        "En descente, la pente allonge les freinages et charge l'avant en permanence : l'arrière devient léger et vif. Freine plus tôt et plus progressivement qu'à plat, et méfie-toi des lever de pied en appui.",
        "En duel : devant, ferme la porte avant les épingles (reste à l'intérieur) sans zigzaguer. Derrière, colle dans les courbes rapides pour profiter de l'aspiration, et attaque au freinage d'une épingle, par l'intérieur, quand l'autre a élargi."],
      ret: ['Corde tardive dans les épingles', 'Descente : freiner plus tôt', 'Dépasser au freinage, par l’intérieur'],
      jeu: `Les voitures légères (Sora NA, Tengu EK, Brisa AE-86) brillent ici : elles freinent tard et changent de cap vite.`,
      ex: 'Touge sur le Col du Serpent : finis la descente sans toucher le rail une seule fois.' },
    { sec: 'Terrains & disciplines', rub: 'Réglages', t: 'Bien voir : vues et champ de vision', ill: 'vues',
      chapo: 'On pilote avec les yeux. Une vue bien réglée, c’est des distances justes et des freinages au bon endroit.',
      leg: 'Quatre vues à choisir avec C. Chacune a son propre champ de vision, réglable dans les Options.',
      body: ["La vue poursuite montre la voiture et aide à sentir l'angle d'un drift. Les vues capot et cockpit donnent les meilleurs repères de freinage et de trajectoire, comme dans une vraie voiture : le volant tourne avec tes mains, le compte-tours est sous tes yeux.",
        "Le champ de vision (FOV) change tout : large, il donne une grande sensation de vitesse mais déforme les distances (on freine trop tôt) ; étroit, les distances sont justes mais on voit moins les côtés. En cockpit, un FOV proche de la réalité de ton écran (environ 50 à 65°) est le plus précis.",
        "Où regarder ? Jamais juste devant le capot : vise le point suivant (point de freinage, puis corde, puis sortie). Les mains suivent les yeux."],
      ret: ['Cockpit ou capot pour la précision', 'FOV large = vitesse, étroit = précision', 'Regarder toujours un repère plus loin'],
      jeu: `${k(KEYS.cam)} (manette : Y) change de vue. Le FOV de chaque vue se règle dans les Options, ou en course avec ${k('Page préc.')} / ${k('Page suiv.')}.`,
      ex: 'Fais trois tours de Valmont en vue cockpit, puis compare ton chrono à la vue poursuite.' }
  ];

  // ---------- catalogue ----------
  const DRIVE_TIP = {
    RWD: 'Propulsion : tourne au gaz, se met en travers facilement. Gaz progressifs en sortie !',
    FWD: 'Traction : stable et précise, sous-vire si on accélère trop tôt. Le lever de pied la fait pivoter.',
    AWD: 'Intégrale : motricité énorme, sous-vire à l’entrée. Accélère tôt, freine du pied gauche.'
  };
  const DRIVE_FR = { RWD: 'Propulsion', FWD: 'Traction', AWD: 'Intégrale' };
  function carCard(c) {
    const fw = c.fw || 0.52, kg = c.kg || 1200, h = c.cgH || 0.5, wb = c.wb || 2.5;
    const dT = Math.round(kg * h / wb); // kg transférés à l'avant sous 1 g de freinage
    const r = (kg / c.hp).toFixed(1);
    const sil = `<svg viewBox="-70 -34 140 52" class="lv-sil">${sideCar(0, 0, 0, 0, c.color || OCH).replace('translate(0 0)', 'translate(0 0)')}</svg>`;
    return `<div class="lv-card">${sil}<div class="lv-cn">${c.name}</div>
      <table><tr><td>Puissance</td><td>${c.hp} ch</td></tr><tr><td>Masse</td><td>${kg} kg</td></tr><tr><td>Rapport</td><td>${r} kg/ch</td></tr>
      <tr><td>Transmission</td><td>${DRIVE_FR[c.drive] || c.drive}</td></tr><tr><td>Répartition</td><td>${Math.round(fw * 100)} / ${Math.round(100 - fw * 100)}</td></tr>
      <tr><td>Transfert à 1 g</td><td>+${dT} kg AV</td></tr>${c.tire ? `<tr><td>Pneus AR</td><td>${c.tire}</td></tr>` : ''}</table>
      <p class="lv-tip">${DRIVE_TIP[c.drive] || ''}</p></div>`;
  }

  // ---------- pages ----------
  const N = 'AUTO-PILOTE';
  const foot = (n, l) => `<div class="lv-foot"><span>${l ? N + ' · Spécial école de pilotage' : 'N° 1 · Hiver'}</span><b>${n}</b></div>`;
  const pages = [];
  const toc = [];
  pages.push({ cls: 'lv-cover', html: () => `<div class="lv-mast"><div class="lv-mtop"><span>REVUE MENSUELLE DU PILOTAGE</span><span>N° 1 · HIVER · 4 F</span></div><h1>${N}</h1><div class="lv-mbot">L'école de pilotage en 16 leçons illustrées</div></div>
      <div class="lv-covill">${ILL.couverture()}<div class="lv-burst">16<br><small>LEÇONS</small></div></div>
      <div class="lv-heads"><div><b>LE CONTRE-BRAQUAGE</b><br>enfin expliqué simplement</div><div><b>DRIFT, FLICK, FREIN À MAIN</b><br>les secrets des pros</div><div><b>CATALOGUE</b><br>les ${D.CARS.length} voitures du garage passées au crible</div></div>` });
  pages.push({ cls: '', html: () => {
    let s = '', last = '';
    toc.forEach(e => { if (e.sec !== last) { s += `<h4>${e.sec}</h4>`; last = e.sec; } s += `<a data-go="${e.p}"><span>${e.n ? e.n + '. ' : ''}${e.t}</span><i></i><b>${e.p + 1}</b></a>`; });
    return `<div class="lv-kick">Sommaire</div><h2 class="lv-h2">Dans ce numéro</h2><div class="lv-edito"><b>ÉDITORIAL.</b> Aller vite, ce n'est pas appuyer plus fort : c'est comprendre ce que fait la voiture. Chaque leçon tient sur deux pages, avec un dessin, l'explication, ce qu'il faut retenir, comment le faire dans le jeu et un exercice. Lis, roule, recommence. <i>— La rédaction</i></div><div class="lv-toc">${s}</div>${foot(2, 1)}`;
  } });
  LESSONS.forEach((L, i) => {
    const p = pages.length; toc.push({ sec: L.sec, n: i + 1, t: L.t, p });
    pages.push({ cls: 'lv-left', html: () => `<div class="lv-kick">Leçon ${i + 1} · ${L.rub}</div><h2 class="lv-h2">${L.t}</h2><p class="lv-chapo">${L.chapo}</p><figure>${ILL[L.ill]()}<figcaption><b>Fig. ${i + 1}.</b> ${L.leg}</figcaption></figure>${foot(p + 1, 0)}` });
    pages.push({ cls: 'lv-right', html: () => `<div class="lv-cols">${L.body.map((b, j) => `<p${j === 0 ? ' class="lv-drop"' : ''}>${b}</p>`).join('')}</div>
      <div class="lv-boxes"><div class="lv-ret"><h5>À retenir</h5><ul>${L.ret.map(r => `<li>${r}</li>`).join('')}</ul></div>
      <div class="lv-jeu"><h5>Dans le jeu</h5><p>${L.jeu}</p></div></div><div class="lv-ex"><b>EXERCICE</b> ${L.ex}</div>${foot(p + 2, 1)}` });
  });
  const byCat = {};
  for (const c of D.CARS) (byCat[c.cat] = byCat[c.cat] || []).push(c);
  (D.CATS || []).forEach((cat, i) => {
    const list = byCat[cat.id] || []; if (!list.length) return;
    const p = pages.length; if (i === 0) toc.push({ sec: 'Catalogue', t: 'Les voitures du garage', p });
    pages.push({ cls: 'lv-cat', html: () => `<div class="lv-kick">Catalogue · ${cat.name}</div><h2 class="lv-h2">${i === 0 ? 'Le grand catalogue' : cat.name}</h2><div class="lv-grid">${list.map(carCard).join('')}</div>${foot(p + 1, 1)}` });
  });
  if (pages.length % 2 === 0) pages.push({ cls: 'lv-ad', html: () => `<div class="lv-adbox"><div class="lv-adk">PUBLICITÉ</div><h3>PNEUS<br>FERRANT</h3><p>« Ils tiennent la route,<br>même quand vous ne la tenez plus. »</p><svg viewBox="0 0 100 100" class="lv-tyre"><circle cx="50" cy="50" r="46" fill="${INK}"/><circle cx="50" cy="50" r="28" fill="${PAP}"/><circle cx="50" cy="50" r="40" fill="none" stroke="${GRY}" stroke-width="3" stroke-dasharray="4 5"/><circle cx="50" cy="50" r="8" fill="${INK}"/></svg><p class="lv-small">Marque imaginaire. Toute ressemblance serait fortuite.</p></div>${foot(pages.length + 1, 1)}` });
  pages.push({ cls: 'lv-back', html: () => `<div class="lv-adbox"><div class="lv-adk">LE MOT DE LA FIN</div><h3>À TOI<br>DE ROULER</h3><p>Une leçon par séance. Coupe une aide à la fois. Et souviens-toi : on va plus vite en étant doux.</p><p class="lv-small">${N} — revue imaginaire, offerte avec le jeu Asphalte &amp; Poussière.</p></div>` });

  // ---------- interface ----------
  const css = `
#livre{position:fixed;inset:0;z-index:9000;display:none;align-items:center;justify-content:center;flex-direction:column;background:radial-gradient(ellipse at center,#3a2c20 0%,#120c08 80%);font-family:Georgia,"Times New Roman",serif;color:${INK};user-select:none}
#livre.on{display:flex}
#livre .lv-book{display:flex;position:relative;filter:drop-shadow(0 18px 30px rgba(0,0,0,.6))}
#livre .lv-page{position:relative;overflow:hidden auto;box-sizing:border-box;padding:1.6em 1.7em 2.6em;background:${PAP};background-image:radial-gradient(ellipse at 30% 20%,rgba(255,250,230,.55),transparent 60%),radial-gradient(ellipse at 80% 90%,rgba(150,110,60,.18),transparent 55%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 .35 0 0 0 0 .25 0 0 0 0 .12 0 0 0 .13 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");scrollbar-width:thin}
#livre .lv-page.l{box-shadow:inset -2.2em 0 2em -1.6em rgba(60,35,10,.45)}
#livre .lv-page.r{box-shadow:inset 2.2em 0 2em -1.6em rgba(60,35,10,.45)}
#livre .lv-page.solo{box-shadow:none}
#livre .lv-foot{position:absolute;left:1.7em;right:1.7em;bottom:.9em;display:flex;justify-content:space-between;font-size:.62em;letter-spacing:.12em;text-transform:uppercase;border-top:1px solid ${INK};padding-top:.4em}
#livre .lv-kick{font:700 .72em/1 Impact,"Barlow Condensed",sans-serif;letter-spacing:.18em;text-transform:uppercase;color:${PAP};background:${RED};display:inline-block;padding:.35em .6em}
#livre .lv-h2{font:italic 900 2.15em/1 "Bodoni MT",Didot,Georgia,serif;margin:.35em 0 .3em;letter-spacing:-.01em}
#livre .lv-chapo{font-style:italic;font-size:1.02em;line-height:1.35;margin:0 0 .7em;border-left:4px solid ${OCH};padding-left:.6em}
#livre figure{margin:0;border:1.5px solid ${INK};padding:.4em;background:rgba(255,250,235,.35)}
#livre .lv-ill{width:100%;display:block}
#livre figcaption{font-size:.74em;line-height:1.35;font-style:italic;margin-top:.4em}
#livre .lv-cols{column-count:2;column-gap:1.2em;column-rule:1px solid rgba(42,29,20,.35);font-size:.98em;line-height:1.42;text-align:justify;hyphens:auto}
#livre .lv-cols p{margin:0 0 .6em}
#livre .lv-drop::first-letter{float:left;font:900 3.3em/.85 "Bodoni MT",Didot,Georgia,serif;margin:.05em .08em 0 0;color:${RED}}
#livre .lv-boxes{display:grid;grid-template-columns:1fr 1fr;gap:.7em;margin-top:.6em}
#livre .lv-boxes h5{margin:0 0 .3em;font:700 .8em/1 Impact,"Barlow Condensed",sans-serif;letter-spacing:.14em;text-transform:uppercase}
#livre .lv-ret{border:2px solid ${INK};padding:.55em .6em;background:rgba(201,138,43,.18);font-size:.9em}
#livre .lv-ret ul{margin:0;padding-left:1.1em}#livre .lv-ret li{margin:.2em 0}
#livre .lv-jeu{background:${INK};color:${PAP};padding:.55em .6em;font-size:.9em;line-height:1.38}
#livre .lv-jeu p{margin:0}#livre .lv-jeu h5{color:${OCH}}
#livre kbd{font:700 .9em/1 monospace;border:1px solid currentColor;border-bottom-width:2px;border-radius:3px;padding:.1em .35em;white-space:nowrap}
#livre .lv-ex{margin-top:.8em;font-size:.92em;border-top:2px dashed ${INK};padding-top:.5em;line-height:1.35}
#livre .lv-ex b{color:${RED};letter-spacing:.1em;margin-right:.3em}
#livre .lv-cover{padding:1em;display:flex;flex-direction:column}
#livre .lv-mast{border-bottom:3px double ${INK};text-align:center}
#livre .lv-mtop{display:flex;justify-content:space-between;font-size:.6em;letter-spacing:.15em;border-bottom:1px solid ${INK};padding-bottom:.3em}
#livre .lv-mast h1{font:italic 900 4.2em/1 "Bodoni MT",Didot,Georgia,serif;margin:.05em 0 0;color:${RED};letter-spacing:-.02em;text-shadow:.04em .04em 0 ${INK}}
#livre .lv-mbot{font-style:italic;font-size:.9em;padding:.2em 0 .4em}
#livre .lv-covill{position:relative;margin:.6em 0;border:2px solid ${INK}}
#livre .lv-burst{position:absolute;right:.5em;top:.5em;width:4.6em;height:4.6em;border-radius:50%;background:${OCH};border:2px solid ${INK};display:flex;align-items:center;justify-content:center;text-align:center;font:900 1.5em/0.9 Impact,sans-serif;transform:rotate(12deg)}
#livre .lv-burst small{font-size:.38em;letter-spacing:.1em}
#livre .lv-heads{display:grid;grid-template-columns:1fr 1fr 1fr;gap:.6em;font-size:.72em;line-height:1.3}
#livre .lv-heads div{border-top:3px solid ${RED};padding-top:.3em}
#livre .lv-edito{font-size:.8em;line-height:1.4;margin-bottom:.8em;text-align:justify}
#livre .lv-toc h4{font:700 .78em/1 Impact,"Barlow Condensed",sans-serif;letter-spacing:.16em;text-transform:uppercase;color:${RED};margin:.7em 0 .25em}
#livre .lv-toc a{display:flex;align-items:baseline;gap:.4em;font-size:.85em;line-height:1.55;cursor:pointer}
#livre .lv-toc a i{flex:1;border-bottom:1px dotted ${INK}}
#livre .lv-toc a:hover span{color:${RED};text-decoration:underline}
#livre .lv-grid{display:grid;grid-template-columns:1fr 1fr;gap:.6em}
#livre .lv-card{border:1.5px solid ${INK};padding:.4em .5em;background:rgba(255,250,235,.4);font-size:.68em;line-height:1.25}
#livre .lv-sil{width:100%;height:3.4em;display:block}
#livre .lv-cn{font:italic 900 1.25em/1.1 "Bodoni MT",Didot,Georgia,serif;border-bottom:1px solid ${INK};margin-bottom:.25em}
#livre .lv-card table{width:100%;border-collapse:collapse}#livre .lv-card td{padding:.05em 0;white-space:nowrap}#livre .lv-card td+td{text-align:right;font-weight:700}
#livre .lv-tip{margin:.35em 0 0;font-style:italic}
#livre .lv-adbox{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;border:3px double ${INK};padding:1em;box-sizing:border-box}
#livre .lv-adk{font-size:.6em;letter-spacing:.3em}
#livre .lv-adbox h3{font:italic 900 3.4em/0.95 "Bodoni MT",Didot,Georgia,serif;color:${RED};margin:.3em 0}
#livre .lv-adbox p{font-style:italic;font-size:1em;line-height:1.4}
#livre .lv-tyre{width:45%;margin:.6em 0}
#livre .lv-small{font-size:.65em!important;opacity:.7}
#livre .lv-back{background-color:#e6d3a8}
#livre .lv-bar{display:flex;gap:.6em;align-items:center;margin-top:12px;font:600 14px "Barlow",sans-serif;color:#f1e4c8}
#livre .lv-bar button{font:700 14px "Barlow Condensed",sans-serif;letter-spacing:.08em;text-transform:uppercase;background:#f1e4c8;color:${INK};border:0;padding:8px 14px;cursor:pointer;border-radius:2px}
#livre .lv-bar button:hover{background:${OCH}}
#livre .lv-bar button:disabled{opacity:.35;cursor:default}
#livre .lv-x{position:absolute;top:10px;right:14px;font:700 26px sans-serif;color:#f1e4c8;background:none;border:0;cursor:pointer}
#livre .lv-flip{animation:lvflip .28s ease-out}
@keyframes lvflip{from{opacity:.25;transform:translateX(var(--dx,12px))}to{opacity:1;transform:none}}
#livre.narrow .lv-cols{column-count:1}#livre.narrow .lv-boxes{grid-template-columns:1fr}#livre.narrow .lv-bar{gap:.3em}#livre.narrow .lv-bar button{padding:8px 9px;font-size:12px}#livre.narrow .lv-info{font-size:12px}#livre.narrow .lv-x{top:2px;right:6px}
@media (prefers-reduced-motion:reduce){#livre .lv-flip{animation:none}}`;

  let root, book, info, bPrev, bNext, cur = +(localStorage.getItem('ap_livre_p') || 0) || 0, wide = true, open = false;
  function build() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'livre';
    root.innerHTML = `<svg width="0" height="0" style="position:absolute"><defs>
      <marker id="lv-a-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 Z" fill="${RED}"/></marker>
      <marker id="lv-a-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 Z" fill="${BLU}"/></marker>
      <marker id="lv-a-i" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 Z" fill="${INK}"/></marker>
      <pattern id="lv-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 L0,6" stroke="${GRY}" stroke-width="1.2"/></pattern>
      <pattern id="lv-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r=".9" fill="${INK}" opacity=".35"/></pattern></defs></svg>
      <button class="lv-x" title="Fermer (Échap)">×</button><div class="lv-book"></div>
      <div class="lv-bar"><button data-a="prev">◀ Préc.</button><button data-a="toc">Sommaire</button><span class="lv-info"></span><button data-a="next">Suiv. ▶</button></div>`;
    document.body.appendChild(root);
    book = root.querySelector('.lv-book'); info = root.querySelector('.lv-info');
    bPrev = root.querySelector('[data-a=prev]'); bNext = root.querySelector('[data-a=next]');
    root.querySelector('.lv-x').onclick = close;
    bPrev.onclick = () => go(-1); bNext.onclick = () => go(1);
    root.querySelector('[data-a=toc]').onclick = () => show(wide ? 0 : 1, 1);
    root.addEventListener('click', e => { const a = e.target.closest('[data-go]'); if (a) show(+a.dataset.go, 1); });
    let tx = null;
    book.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
    book.addEventListener('touchend', e => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); tx = null; });
    addEventListener('resize', () => { if (open) layout(); });
  }
  function layout() {
    wide = innerWidth > innerHeight * 1.1 && innerWidth > 760;
    const availH = innerHeight - (innerWidth > innerHeight * 1.1 && innerWidth > 760 ? 70 : 64), availW = innerWidth - 24, ratio = 0.72;
    let h = Math.min(availH, availW / ((wide ? 2 : 1) * ratio)); h = Math.max(h, 300);
    let w = Math.min(h * ratio, availW / (wide ? 2 : 1));
    if (!wide) { w = Math.min(availW, 640); h = availH; }
    root.classList.toggle('narrow', !wide);
    book.style.fontSize = Math.max(9, w * 0.03).toFixed(1) + 'px';
    book.dataset.w = w; book.dataset.h = h;
    show(cur, 0);
  }
  function show(p, anim, dir = 1) {
    p = Math.max(0, Math.min(pages.length - 1, p));
    if (wide) p -= p % 2;
    cur = p; try { localStorage.setItem('ap_livre_p', p); } catch (e) { }
    const w = book.dataset.w + 'px', h = book.dataset.h + 'px', idx = wide ? [p, p + 1] : [p];
    book.innerHTML = idx.filter(i => i < pages.length).map((i, j) => `<div class="lv-page ${pages[i].cls} ${wide ? (j ? 'r' : 'l') : 'solo'}" style="width:${w};height:${h}">${pages[i].html()}</div>`).join('');
    if (anim) { book.style.setProperty('--dx', (dir * 14) + 'px'); book.classList.remove('lv-flip'); void book.offsetWidth; book.classList.add('lv-flip'); }
    bPrev.disabled = p === 0; bNext.disabled = p + (wide ? 2 : 1) >= pages.length;
    info.textContent = wide ? `Pages ${p + 1}–${Math.min(p + 2, pages.length)} / ${pages.length}` : `Page ${p + 1} / ${pages.length}`;
  }
  function go(d) { show(cur + d * (wide ? 2 : 1), 1, d); }
  function openBook(p) { if (!root) build(); open = true; root.classList.add('on'); layout(); if (p != null) show(p, 0); }
  function close() { open = false; root.classList.remove('on'); }
  addEventListener('keydown', e => {
    if (!open) return;
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); close(); }
    else if (e.code === 'ArrowRight' || e.code === 'PageDown' || e.code === 'KeyD') { e.preventDefault(); go(1); }
    else if (e.code === 'ArrowLeft' || e.code === 'PageUp' || e.code === 'KeyQ' || e.code === 'KeyA') { e.preventDefault(); go(-1); }
    else if (e.code === 'Home') show(0, 1);
  }, true);
  addEventListener('keyup', e => { if (open) e.stopImmediatePropagation(); }, true);

  // ---------- boutons dans le menu et la pause ----------
  function inject() {
    const mk = (after, id) => { const ref = document.getElementById(after); if (!ref || document.getElementById(id)) return; const b = document.createElement('button'); b.id = id; b.textContent = 'Manuel'; b.title = 'AUTO-PILOTE : leçons et techniques de pilotage'; b.onclick = () => openBook(); ref.parentNode.insertBefore(b, ref.nextSibling); };
    mk('bKeys', 'bLivre'); mk('pOpts', 'pLivre');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject); else inject();
  window.Livre = { open: openBook, close, pages: () => pages.length, lessons: LESSONS };
})();
