// Données du jeu : voitures, cartes, modes. Tout est inventé (aucune marque réelle).
// Pour ajouter une voiture ou une carte, il suffit d'ajouter une entrée ici.
window.GAME_DATA = (function () {
  // style : forme de carrosserie (voir buildCarMesh dans game.js)
  // drive : RWD (propulsion), FWD (traction), AWD (4 roues motrices)
  // grip : adhérence des pneus (1 = pneu route sport), dirt : aisance sur terre
  // lock : angle de braquage max (rad), wb : empattement (m)
  const CARS = [
    // Chaque modèle s'inspire d'une icône réelle (silhouette, phares, feux) mais garde un nom inventé, sans marque ni logo.
    // shape : retouches de silhouette, box : carrosserie anguleuse (0 à 1), flare : élargisseurs d'ailes (m)
    // lights : slim | popup | round | quad | square | hex, tails : box | bar | round2 | round4 | tall, wing : 0 à 3 (3 = arceau)
    // ---------- DRIFT ----------
    { id: 'kaze', lag: 1.2, engineType: 'i4', turbo: true, cat: 'drift', name: 'Kaze S-13R', hp: 280, kg: 1180, drive: 'RWD', grip: 0.98, dirt: 0.75, lock: 0.72, wb: 2.48, style: 'coupe', wing: 1, color: '#e8322b', redline: 7800,
      shape: { L: 4.5, nose: 0.6, roof: 1.27, ws0: 0.55, r1: -0.75, rb: -1.7, fastback: 0.7 }, box: 0.35, lights: 'popup', tails: 'bar',
      desc: 'Fastback japonais de la fin des années 80, phares escamotables et turbo 2 litres. Le roi des parkings industriels.' },
    { id: 'vortex', engineType: 'v8', turbo: false, cat: 'drift', name: 'Vortex GT-8 Fastback', hp: 470, kg: 1420, drive: 'RWD', grip: 1.0, dirt: 0.7, lock: 0.75, wb: 2.7, style: 'muscle', wing: 1, color: '#f2f2f2', redline: 7000,
      shape: { L: 4.8, nose: 0.76, rb: -1.75, fastback: 0.75 }, flare: 0.02, lights: 'slim', tails: 'tall',
      desc: 'Muscle car américaine moderne au long capot, gros V8 atmo : de la fumée à chaque virage.' },
    { id: 'hayate', lag: 1.15, engineType: 'i6', turbo: true, cat: 'drift', name: 'Hayate JZ-80', hp: 360, kg: 1260, drive: 'RWD', grip: 1.0, dirt: 0.72, lock: 0.78, wb: 2.55, style: 'coupe', wing: 3, color: '#ff7a1a', redline: 7200,
      shape: { L: 4.52, nose: 0.6, belt: 0.9, roof: 1.27, ws0: 0.42, ws1: -0.15, r1: -0.85, rb: -1.6, tail: 0.92, fastback: 0.55 }, lights: 'slim', tails: 'round4',
      desc: 'Grand coupé japonais des années 90 au six cylindres en ligne biturbo, aileron en arceau et feux ronds.' },
    { id: 'brisa', engineType: 'i4hi', turbo: false, cat: 'drift', name: 'Brisa AE-86 Hachi', hp: 165, kg: 950, drive: 'RWD', grip: 0.95, dirt: 0.74, lock: 0.68, wb: 2.4, style: 'coupe', wing: 0, color: '#f2f2f2', redline: 7600,
      shape: { L: 4.2, W: 1.66, nose: 0.66, belt: 0.92, roof: 1.33, ws0: 0.6, ws1: 0.1, r1: -0.75, rb: -1.6, tail: 0.92, fastback: 0.5 }, box: 0.85, lights: 'popup', tails: 'bar',
      desc: 'Petit coupé carré des années 80 à phares escamotables, léger et joueur. Parfait pour apprendre le contre-braquage.' },
    // ---------- COURSE DE RUE ----------
    { id: 'strada', lag: 0.6, shiftTime: 0.06, engineType: 'v6', turbo: true, cat: 'street', name: 'Strada GT-35R', hp: 570, kg: 1740, drive: 'AWD', grip: 1.12, dirt: 0.8, lock: 0.55, wb: 2.78, style: 'gt', wing: 1, color: '#9aa0a8', redline: 7100,
      shape: { roof: 1.32, fastback: 0.5, rb: -1.75 }, box: 0.3, lights: 'slim', tails: 'round4',
      desc: 'Supersportive japonaise biturbo à 4 roues motrices, quatre feux ronds : une fusée sur la ligne droite.' },
    { id: 'furia', shiftTime: 0.06, engineType: 'v10', turbo: false, cat: 'street', name: 'Furia V10 Toro', hp: 640, kg: 1520, drive: 'AWD', grip: 1.15, dirt: 0.7, lock: 0.55, wb: 2.62, style: 'super', wing: 0, color: '#9bd12a', redline: 8500,
      box: 0.55, lights: 'hex', tails: 'bar', vents: 1,
      desc: 'Supercar italienne à moteur V10 central, lignes en coin et phares en Y. Exigeante à la remise des gaz.' },
    { id: 'lynx', lag: 0.6, shiftTime: 0.07, engineType: 'flat6', turbo: true, cat: 'street', name: 'Lynx 9-Turbo S', hp: 580, kg: 1640, drive: 'AWD', grip: 1.12, dirt: 0.82, lock: 0.58, wb: 2.45, style: 'gt', wing: 1, color: '#1c1d21', redline: 7200,
      shape: { L: 4.5, nose: 0.6, belt: 0.88, roof: 1.3, ws0: 0.72, ws1: 0.0, r1: -0.6, rb: -2.0, tail: 0.94, fastback: 1 }, flare: 0.03, lights: 'round', tails: 'bar',
      desc: 'Icône allemande à moteur arrière flat-six, toit fuyant et phares ronds : motricité redoutable.' },
    { id: 'mirage', engineType: 'i4hi', turbo: false, cat: 'street', name: 'Mirage E-30 Evo', hp: 320, kg: 1250, drive: 'RWD', grip: 1.06, dirt: 0.72, lock: 0.62, wb: 2.56, style: 'sedan', wing: 1, color: '#1d4fb8', redline: 8000,
      shape: { L: 4.36, W: 1.72, roof: 1.37, ws0: 0.6, ws1: 0.1 }, box: 0.85, flare: 0.05, lights: 'quad', tails: 'box',
      desc: 'Berline sportive allemande des années 80, carrée, élargie, quatre phares ronds. Une légende du tourisme.' },
    // ---------- TOUGE ----------
    { id: 'kitsune', lag: 0.85, engineType: 'rotary', turbo: true, cat: 'touge', name: 'Kitsune FD-7 Rotor', hp: 280, kg: 1250, drive: 'RWD', grip: 1.04, dirt: 0.74, lock: 0.66, wb: 2.43, style: 'coupe', wing: 3, color: '#d9d9d9', redline: 9000,
      shape: { L: 4.3, W: 1.76, nose: 0.56, belt: 0.84, roof: 1.23, ws0: 0.45, ws1: -0.15, r1: -0.75, rb: -1.55, tail: 0.86, fastback: 0.8 }, lights: 'popup', tails: 'round2',
      desc: 'Coupé japonais aux courbes pures, birotor biturbo qui hurle jusqu\'à 9000 tr/min. Très agile dans les épingles.' },
    { id: 'tengu', engineType: 'i4hi', turbo: false, cat: 'touge', name: 'Tengu EK Hatch RS', hp: 185, kg: 1050, drive: 'FWD', grip: 1.06, dirt: 0.8, lock: 0.62, wb: 2.45, style: 'hatch', wing: 1, color: '#f2f2f2', redline: 8900,
      shape: { L: 4.0, W: 1.7, nose: 0.68, roof: 1.38 }, box: 0.4, lights: 'slim', tails: 'box',
      desc: 'Petite compacte japonaise des années 90 au 4 cylindres VTEC hurleur : elle plonge au point de corde.' },
    { id: 'akuma', lag: 1.1, engineType: 'i4', turbo: true, cat: 'touge', name: 'Akuma SW-20 Midship', hp: 245, kg: 1240, drive: 'RWD', grip: 1.08, dirt: 0.72, lock: 0.64, wb: 2.4, style: 'mid', wing: 1, color: '#e8322b', redline: 7200,
      shape: { L: 4.17, W: 1.7, roof: 1.23 }, box: 0.2, lights: 'popup', tails: 'bar',
      desc: 'Petite sportive japonaise à moteur central turbo, phares escamotables : précise, mais l\'arrière ne pardonne pas.' },
    { id: 'sora', engineType: 'i4', turbo: false, cat: 'touge', name: 'Sora NA Roadster', hp: 130, kg: 950, drive: 'RWD', grip: 1.0, dirt: 0.74, lock: 0.66, wb: 2.27, style: 'roadster', wing: 0, color: '#d01818', redline: 7200,
      shape: { L: 3.95, W: 1.68, nose: 0.6 }, lights: 'popup', tails: 'box',
      desc: 'Le petit cabriolet japonais à phares escamotables : peu de puissance mais un équilibre parfait.' },
    { id: 'hachi', engineType: 'i4hi', turbo: false, cat: 'touge', name: 'Brisa Hachi-Roku Tôge 20V', hp: 165, kg: 950, drive: 'RWD', grip: 0.98, dirt: 0.74, lock: 0.7, wb: 2.4, style: 'coupe', wing: 0, color: '#f4f4f4', livery: 'panda', redline: 8000,
      shape: { L: 4.2, W: 1.66, nose: 0.66, belt: 0.92, roof: 1.33, ws0: 0.6, ws1: 0.1, r1: -0.75, rb: -1.6, tail: 0.92, fastback: 0.5 }, box: 0.85, lights: 'popup', tails: 'bar',
      desc: 'Le petit coupé carré à phares escamotables en robe « panda » noir et blanc, 4 cylindres 20 soupapes qui chante jusqu\'à 8000 tr/min. Léger, joueur, imbattable en descente quand on sait le placer.' },
    // ---------- RALLYE ----------
    { id: 'lionne', shiftTime: 0.05, engineType: 'i4hi', turbo: false, cat: 'street', name: 'Lionne 4-06 Supertourisme', hp: 282, kg: 960, drive: 'FWD', grip: 1.04, dirt: 0.95, lock: 0.62, wb: 2.58, style: 'sedan', wing: 1, color: '#ffffff', redline: 9000,
      shape: { L: 4.6, W: 1.8, roof: 1.36 }, box: 0.4, flare: 0.06, lights: 'slim', tails: 'box',
      desc: 'Berline française de Supertourisme de la fin des années 90 : 2 litres atmosphérique à 9000 tr/min, boîte séquentielle, traction affûtée et caisse abaissée. Elle a dominé les championnats de tourisme.' },
    { id: 'granit', lag: 0.7, shiftTime: 0.06, engineType: 'i4', turbo: true, cat: 'rally', name: 'Granit R5 Fiesto', hp: 290, kg: 1230, drive: 'AWD', grip: 1.0, dirt: 1.0, lock: 0.66, wb: 2.49, style: 'rally', wing: 2, color: '#ffffff', redline: 7500,
      flare: 0.05, lights: 'slim', tails: 'tall',
      desc: 'Citadine de rallye R5 moderne, 4 roues motrices : la référence sur la terre et le gravier.' },
    { id: 'boreal', lag: 1.1, shiftTime: 0.18, engineType: 'i4', turbo: true, cat: 'rally', name: 'Boréal Évo VI', hp: 300, kg: 1260, drive: 'AWD', grip: 1.02, dirt: 1.0, lock: 0.64, wb: 2.51, style: 'rallysedan', wing: 2, color: '#d01818', redline: 7200,
      shape: { L: 4.35 }, box: 0.55, flare: 0.03, lights: 'square', tails: 'box', scoop: 1,
      desc: 'Berline japonaise turbo 4x4 de la fin des années 90, écope de capot et grand aileron.' },
    { id: 'sable', lag: 1.7, shiftTime: 0.15, engineType: 'i4', turbo: true, cat: 'rally', name: 'Sable T16 Groupe B', hp: 360, kg: 1000, drive: 'AWD', grip: 0.98, dirt: 0.98, lock: 0.7, wb: 2.54, style: 'mid', wing: 1, color: '#f2f2f2', redline: 7500,
      shape: { L: 3.85, W: 1.74, nose: 0.66, belt: 0.95, roof: 1.36, ws0: 0.42, ws1: -0.05, r1: -0.85, rb: -1.35, tail: 0.98, fastback: 0.2 }, box: 0.8, flare: 0.06, lights: 'square', tails: 'box',
      desc: 'Monstre Groupe B des années 80 : petite citadine à moteur central turbo et 4 roues motrices. Brutal.' },
    { id: 'taiga', lag: 1.2, engineType: 'i4', turbo: true, cat: 'rally', name: 'Taïga HF Évoluzione', hp: 300, kg: 1300, drive: 'AWD', grip: 1.0, dirt: 0.98, lock: 0.64, wb: 2.48, style: 'rally', wing: 1, color: '#c62828', redline: 7000,
      shape: { L: 3.9, W: 1.76, roof: 1.4 }, box: 0.95, flare: 0.07, lights: 'quad', tails: 'box',
      desc: 'Compacte italienne carrée aux ailes élargies, quatre phares ronds, championne du monde en série.' },
    // ---------- NOUVELLES VOITURES (2026-12-12, modèles Sketchfab CC BY) /*CLS-CARS*/ ----------
    // RALLYE
    { id: 'r106', cat: 'rally', cls: 'n', engineType: 'i4hi', turbo: false, name: 'Lionne 1-06 Rallye', hp: 125, kg: 870, drive: 'FWD', grip: 1.0, dirt: 0.92, lock: 0.64, wb: 2.385, style: 'rally', wing: 0, color: '#f2f2f2', redline: 7200, idle: 950,
      torque: 152, torqueRpm: 4800, powerRpm: 6800, gears: [3.42, 2.12, 1.55, 1.21, 0.97], final: 4.43, revRatio: 3.33, tire: '185/65R15', fw: 0.63, cgH: 0.5, track: 1.4, CdA: 0.66, Lm: 3.68, Wm: 1.6,
      shape: { L: 3.68, W: 1.6, roof: 1.37 }, box: 0.5, lights: 'slim', tails: 'box',
      desc: 'La petite bombe française de la fin des années 90 : 1.6 atmosphérique, 870 kg et un train avant qui ne lâche rien. La voiture de tous les débuts en rallye Groupe N.' },
    { id: 'celica', cat: 'rally', cls: 'a', lag: 1.1, shiftTime: 0.08, engineType: 'i4', turbo: true, name: 'Céleste GT-4 ST-205', hp: 299, kg: 1210, drive: 'AWD', grip: 1.0, dirt: 1.0, lock: 0.64, wb: 2.54, style: 'rally', wing: 1, color: '#e8e8e8', redline: 7500, idle: 1100,
      torque: 480, torqueRpm: 4000, powerRpm: 6000, gears: [2.8, 2.0, 1.6, 1.3, 1.1, 0.94], final: 4.1, revRatio: 3.0, tire: '205/65R15', fw: 0.58, cgH: 0.5, track: 1.5, CdA: 0.78, Lm: 4.42, Wm: 1.75, split: 0.45,
      shape: { L: 4.42, roof: 1.3 }, box: 0.3, flare: 0.04, lights: 'round', tails: 'bar',
      desc: 'Coupé japonais 4x4 turbo des années 90, championne du monde Groupe A : stable, rapide, presque trop sage jusqu’à ce que le turbo souffle.' },
    { id: 'impreza', cat: 'rally', cls: 'a', lag: 1.0, shiftTime: 0.08, engineType: 'flat6', turbo: true, name: 'Pléiade WRX 22-B', hp: 300, kg: 1230, drive: 'AWD', grip: 1.0, dirt: 1.02, lock: 0.64, wb: 2.52, style: 'rallysedan', wing: 2, color: '#1d4fb8', redline: 7000, idle: 1000,
      torque: 470, torqueRpm: 4000, powerRpm: 5800, gears: [2.9, 2.0, 1.6, 1.3, 1.1, 0.94], final: 4.4, revRatio: 3.0, tire: '205/65R15', fw: 0.57, cgH: 0.5, track: 1.5, CdA: 0.8, Lm: 4.34, Wm: 1.77, split: 0.45,
      shape: { L: 4.34 }, box: 0.55, flare: 0.06, lights: 'square', tails: 'box', scoop: 1,
      desc: 'La berline bleue au boxer turbo qui a fait trembler les spéciales de la fin des années 90. Le bruit du flat-4 au rupteur est une signature.' },
    { id: 'quattro', cat: 'rally', cls: 'b', lag: 1.6, shiftTime: 0.14, engineType: 'i6', turbo: true, name: 'Quadra S1 Évolution 2', hp: 470, kg: 1090, drive: 'AWD', grip: 0.98, dirt: 1.0, lock: 0.66, wb: 2.22, style: 'rally', wing: 2, color: '#f2f2f2', redline: 8000, idle: 1200,
      torque: 590, torqueRpm: 5000, powerRpm: 7500, gears: [2.86, 1.95, 1.43, 1.13, 0.92], final: 4.4, revRatio: 3.0, tire: '235/45R16', fw: 0.6, cgH: 0.5, track: 1.5, CdA: 0.86, Lm: 4.16, Wm: 1.86, split: 0.5,
      shape: { L: 4.16, W: 1.86, roof: 1.35 }, box: 0.9, flare: 0.08, lights: 'square', tails: 'box',
      desc: 'Le monstre Groupe B à empattement raccourci, cinq cylindres turbo et ailerons de partout. Énorme lag puis une poussée brutale : on le pilote au frein gauche.' },
    { id: 'stratos', cat: 'rally', cls: 'b', shiftTime: 0.12, engineType: 'v6', turbo: false, name: 'Stratège HF Groupe 4', hp: 280, kg: 980, drive: 'RWD', grip: 1.0, dirt: 0.92, lock: 0.68, wb: 2.18, style: 'mid', wing: 1, color: '#f2f2f2', redline: 8000, idle: 1000,
      torque: 265, torqueRpm: 6500, powerRpm: 7800, gears: [2.31, 1.67, 1.25, 1.0, 0.82], final: 4.7, revRatio: 3.0, tire: '225/50R15', fw: 0.42, cgH: 0.45, track: 1.43, CdA: 0.78, Lm: 3.71, Wm: 1.75,
      shape: { L: 3.71, W: 1.75, roof: 1.11 }, box: 0.6, flare: 0.05, lights: 'popup', tails: 'round2',
      desc: 'La berlinette en coin, V6 central et empattement minuscule : elle tourne sur elle-même au moindre lever de pied. Une légende des années 70 encore engagée en Groupe B.' },
    // COURSE
    { id: 'e36', cat: 'street', cls: 'st', shiftTime: 0.1, engineType: 'i6', turbo: false, name: 'Mirage E-36 Tourisme', hp: 321, kg: 1300, drive: 'RWD', grip: 1.06, dirt: 0.72, lock: 0.62, wb: 2.71, style: 'sedan', wing: 1, color: '#d9d9d9', redline: 7600, idle: 850,
      torque: 350, torqueRpm: 3250, powerRpm: 7400, gears: [4.23, 2.51, 1.67, 1.23, 1.0, 0.83], final: 3.23, revRatio: 3.68, tireF: '225/45R17', tire: '245/40R17', fw: 0.51, cgH: 0.47, track: 1.45, CdA: 0.68, Lm: 4.43, Wm: 1.71,
      shape: { L: 4.43, W: 1.71, roof: 1.33 }, box: 0.5, lights: 'quad', tails: 'box',
      desc: 'Le coupé allemand des années 90 et son six cylindres en ligne atmosphérique, préparé tourisme : équilibré, précis, il pardonne peu mais récompense beaucoup.' },
    { id: 'cayman', cat: 'street', cls: 'gt4', shiftTime: 0.09, engineType: 'flat6', turbo: false, name: 'Lynx Kaïman GT-4', hp: 420, kg: 1420, drive: 'RWD', grip: 1.12, dirt: 0.72, lock: 0.6, wb: 2.48, style: 'mid', wing: 1, color: '#c9ccd2', redline: 8000, idle: 900,
      torque: 420, torqueRpm: 5000, powerRpm: 7600, gears: [3.31, 1.95, 1.41, 1.13, 0.95, 0.81], final: 3.89, revRatio: 3.0, tireF: '245/35R20', tire: '295/30R20', fw: 0.45, cgH: 0.45, track: 1.54, CdA: 0.7, Lm: 4.46, Wm: 1.8,
      shape: { L: 4.46, W: 1.8, roof: 1.2 }, box: 0.2, lights: 'slim', tails: 'bar', vents: 1,
      desc: 'Coupé allemand à moteur central, flat-six atmo de 4 litres et aileron fixe : la référence GT4, d’une précision chirurgicale.' },
    { id: 'nsx', cat: 'street', cls: 'gt4', shiftTime: 0.15, engineType: 'v6', turbo: false, name: 'Nexus NS-1 1990', hp: 274, kg: 1370, drive: 'RWD', grip: 1.08, dirt: 0.72, lock: 0.62, wb: 2.53, style: 'mid', wing: 0, color: '#e8e8e8', redline: 8000, idle: 850,
      torque: 285, torqueRpm: 5400, powerRpm: 7300, gears: [3.07, 1.77, 1.24, 0.97, 0.78], final: 4.06, revRatio: 2.9, tireF: '205/50R15', tire: '225/50R16', fw: 0.42, cgH: 0.45, track: 1.51, CdA: 0.62, Lm: 4.43, Wm: 1.81,
      shape: { L: 4.43, W: 1.81, roof: 1.17 }, box: 0.3, lights: 'popup', tails: 'bar',
      desc: 'La supercar japonaise en aluminium des années 90, V6 à distribution variable et cockpit de chasseur. Mise au point par un champion du monde : un équilibre parfait.' },
    { id: 'corvette', cat: 'street', cls: 'gt4', shiftTime: 0.12, engineType: 'v8', turbo: false, name: 'Vortex Stingrae C-7', hp: 460, kg: 1500, drive: 'RWD', grip: 1.1, dirt: 0.7, lock: 0.6, wb: 2.71, style: 'gt', wing: 0, color: '#1b5f8f', redline: 6600, idle: 700,
      torque: 630, torqueRpm: 4600, powerRpm: 6000, gears: [2.97, 2.07, 1.43, 1.0, 0.71, 0.57, 0.48], final: 3.42, revRatio: 2.88, tireF: '245/40R18', tire: '285/35R19', fw: 0.5, cgH: 0.47, track: 1.57, CdA: 0.7, Lm: 4.49, Wm: 1.88,
      shape: { L: 4.49, W: 1.88, roof: 1.23 }, box: 0.3, lights: 'slim', tails: 'bar',
      desc: 'Le coupé américain à long capot et V8 culbuté de 6,2 litres : un couple de camion dans un châssis de sportive.' },
    { id: 'r8lms', cat: 'street', cls: 'gt3', shiftTime: 0.05, engineType: 'v10', turbo: false, name: 'Quadra R-10 LMS GT3', hp: 585, kg: 1235, drive: 'RWD', grip: 1.2, dirt: 0.68, lock: 0.58, wb: 2.65, style: 'super', wing: 2, color: '#f2f2f2', redline: 8500, idle: 1100,
      torque: 550, torqueRpm: 6500, powerRpm: 8000, gears: [3.0, 2.1, 1.65, 1.33, 1.12, 0.97], final: 3.5, revRatio: 3.0, tireF: '305/30R18', tire: '325/30R18', fw: 0.42, cgH: 0.4, track: 1.68, CdA: 0.78, Lm: 4.58, Wm: 1.99,
      shape: { L: 4.58, W: 1.99 }, box: 0.55, flare: 0.08, lights: 'hex', tails: 'bar', vents: 1,
      desc: 'Voiture de course GT3 pure : V10 atmosphérique, boîte séquentielle, gros aileron et appui aérodynamique. Elle colle à la route au-delà de 150 km/h.' },
    { id: 'hgt3', cat: 'street', cls: 'gt3', shiftTime: 0.05, engineType: 'v10', turbo: false, name: 'Furia GT3 Squadra', hp: 585, kg: 1240, drive: 'RWD', grip: 1.2, dirt: 0.68, lock: 0.58, wb: 2.62, style: 'super', wing: 2, color: '#62c22a', redline: 8500, idle: 1100,
      torque: 565, torqueRpm: 6500, powerRpm: 8000, gears: [3.0, 2.1, 1.65, 1.33, 1.12, 0.97], final: 3.5, revRatio: 3.0, tireF: '305/30R18', tire: '325/30R18', fw: 0.43, cgH: 0.4, track: 1.7, CdA: 0.8, Lm: 4.55, Wm: 2.05,
      shape: { L: 4.55, W: 2.05 }, box: 0.55, flare: 0.1, lights: 'hex', tails: 'bar', vents: 1,
      desc: 'La supercar italienne passée à la moulinette GT3 : diffuseur géant, aileron col de cygne et V10 hurlant. Une arme sur circuit.' },
    // DRIFT
    { id: 's14', cat: 'drift', cls: 'proam', lag: 1.1, engineType: 'i4', turbo: true, name: 'Kaze S-14 Kouki', hp: 220, kg: 1240, drive: 'RWD', grip: 0.98, dirt: 0.75, lock: 0.74, wb: 2.525, style: 'coupe', wing: 1, color: '#bfbfbf', redline: 7200, idle: 800,
      torque: 290, torqueRpm: 4400, powerRpm: 6200, gears: [3.32, 1.9, 1.31, 1.0, 0.76], final: 4.08, revRatio: 3.38, tire: '205/55R16', fw: 0.55, cgH: 0.48, track: 1.48, CdA: 0.62, Lm: 4.5, Wm: 1.73,
      shape: { L: 4.5, roof: 1.29 }, box: 0.3, lights: 'slim', tails: 'bar',
      desc: 'Le coupé japonais 2 litres turbo des années 90 aux phares en amande : facile à mettre en travers, parfait pour débuter en compétition.' },
    { id: 'rx8', cat: 'drift', cls: 'proam', engineType: 'rotary', turbo: false, name: 'Kitsune RX-8 Renesis', hp: 231, kg: 1310, drive: 'RWD', grip: 1.0, dirt: 0.74, lock: 0.74, wb: 2.7, style: 'coupe', wing: 0, color: '#c81818', redline: 9000, idle: 900,
      torque: 211, torqueRpm: 5500, powerRpm: 8200, gears: [3.76, 2.27, 1.65, 1.19, 1.0, 0.84], final: 4.44, revRatio: 3.6, tire: '225/45R18', fw: 0.5, cgH: 0.46, track: 1.5, CdA: 0.66, Lm: 4.43, Wm: 1.77,
      shape: { L: 4.43, W: 1.77, roof: 1.34 }, box: 0.2, lights: 'slim', tails: 'round2',
      desc: 'Le coupé à quatre portes et moteur rotatif atmosphérique qui hurle à 9000 tr/min. Équilibre 50/50 : il glisse comme il respire.' },
    { id: 'onesixty', cat: 'drift', cls: 'pro2', lag: 1.3, engineType: 'i4', turbo: true, name: 'Kaze One-Eighty Type X', hp: 300, kg: 1200, drive: 'RWD', grip: 1.0, dirt: 0.74, lock: 0.78, wb: 2.475, style: 'coupe', wing: 2, color: '#1c1c1c', redline: 7500, idle: 850,
      torque: 380, torqueRpm: 5000, powerRpm: 6800, gears: [3.32, 1.9, 1.31, 1.0, 0.76], final: 4.08, revRatio: 3.38, tireF: '225/45R17', tire: '235/45R17', fw: 0.54, cgH: 0.47, track: 1.47, CdA: 0.64, Lm: 4.54, Wm: 1.69,
      shape: { L: 4.54, nose: 0.6, roof: 1.29, fastback: 0.7 }, box: 0.35, lights: 'popup', tails: 'bar',
      desc: 'Fastback à phares escamotables préparé drift : gros turbo, angle de braquage augmenté, aileron. Le classique des compétitions de glisse.' },
    { id: 'chaser', cat: 'drift', cls: 'pro2', lag: 1.2, engineType: 'i6', turbo: true, name: 'Chasseur JZ-100 Tourer', hp: 380, kg: 1450, drive: 'RWD', grip: 1.0, dirt: 0.72, lock: 0.76, wb: 2.73, style: 'sedan', wing: 1, color: '#1f5a2a', redline: 7200, idle: 750,
      torque: 480, torqueRpm: 4000, powerRpm: 6400, gears: [3.25, 1.96, 1.31, 1.0, 0.75], final: 3.92, revRatio: 3.15, tireF: '225/45R17', tire: '245/40R17', fw: 0.53, cgH: 0.5, track: 1.5, CdA: 0.66, Lm: 4.72, Wm: 1.75,
      shape: { L: 4.72, W: 1.75, roof: 1.4 }, box: 0.6, lights: 'slim', tails: 'box',
      desc: 'La grande berline japonaise et son six en ligne biturbo indestructible : longue, lourde, et donc magnifique en dérive à haute vitesse.' },
    { id: 's15', cat: 'drift', cls: 'pro', lag: 1.4, engineType: 'i4', turbo: true, name: 'Kaze S-15 Spec-R Widebody', hp: 450, kg: 1250, drive: 'RWD', grip: 1.04, dirt: 0.72, lock: 0.82, wb: 2.525, style: 'coupe', wing: 2, color: '#b31414', redline: 8000, idle: 900,
      torque: 520, torqueRpm: 5500, powerRpm: 7200, gears: [3.32, 1.9, 1.31, 1.0, 0.76], final: 4.11, revRatio: 3.38, tireF: '255/40R17', tire: '265/35R18', fw: 0.54, cgH: 0.45, track: 1.56, CdA: 0.7, Lm: 4.45, Wm: 1.85,
      shape: { L: 4.45, W: 1.85, roof: 1.27 }, box: 0.3, flare: 0.1, lights: 'slim', tails: 'bar',
      desc: 'Le dernier coupé de la lignée, en kit large, aileron GT et 450 ch : une voiture de drift professionnelle, angle de braquage énorme.' },
    // TOUGE
    { id: 'eg6', cat: 'touge', cls: 'st5', engineType: 'i4hi', turbo: false, name: 'Tengu EG-6 SiR', hp: 170, kg: 1050, drive: 'FWD', grip: 1.02, dirt: 0.78, lock: 0.64, wb: 2.57, style: 'hatch', wing: 0, color: '#e5d21b', redline: 8200, idle: 850,
      torque: 157, torqueRpm: 7000, powerRpm: 7800, gears: [3.23, 2.1, 1.46, 1.1, 0.85], final: 4.4, revRatio: 3.0, tire: '185/60R14', fw: 0.62, cgH: 0.48, track: 1.47, CdA: 0.62, Lm: 4.07, Wm: 1.69,
      shape: { L: 4.07, W: 1.69, roof: 1.33 }, box: 0.3, lights: 'slim', tails: 'box',
      desc: 'La petite compacte japonaise du début des années 90 au 1.6 VTEC : légère, nerveuse, elle vit au-dessus de 6000 tr/min.' },
    { id: 'db8', cat: 'touge', cls: 'st4', engineType: 'i4hi', turbo: false, name: 'Tengu Intégra-R DB-8', hp: 200, kg: 1100, drive: 'FWD', grip: 1.06, dirt: 0.78, lock: 0.63, wb: 2.57, style: 'sedan', wing: 1, color: '#f2f2f2', redline: 8600, idle: 850,
      torque: 188, torqueRpm: 7500, powerRpm: 8000, gears: [3.23, 2.1, 1.58, 1.21, 0.94], final: 4.4, revRatio: 3.0, tire: '195/55R15', fw: 0.62, cgH: 0.48, track: 1.48, CdA: 0.62, Lm: 4.52, Wm: 1.7,
      shape: { L: 4.52, W: 1.7, roof: 1.34 }, box: 0.3, lights: 'quad', tails: 'bar',
      desc: 'La berline Type R allégée à la main, 1.8 VTEC à 8600 tr/min et autobloquant : sans doute la meilleure traction de son époque.' },
    { id: 's2000', cat: 'touge', cls: 'st4', engineType: 'i4hi', turbo: false, name: 'Tengu S-2000 AP-1', hp: 250, kg: 1250, drive: 'RWD', grip: 1.06, dirt: 0.74, lock: 0.64, wb: 2.4, style: 'roadster', wing: 0, color: '#1d3fd8', redline: 9000, idle: 900,
      torque: 218, torqueRpm: 7500, powerRpm: 8300, gears: [3.13, 2.05, 1.48, 1.16, 0.97, 0.81], final: 4.1, revRatio: 2.8, tireF: '205/55R16', tire: '225/50R16', fw: 0.5, cgH: 0.45, track: 1.47, CdA: 0.68, Lm: 4.14, Wm: 1.75,
      shape: { L: 4.14, W: 1.75 }, box: 0.2, lights: 'slim', tails: 'bar',
      desc: 'Le roadster japonais au 2 litres atmosphérique de 250 ch qui prend 9000 tr/min. Propulsion vive : l’arrière se place au moindre écart.' },
    { id: 'fc', cat: 'touge', cls: 'st3', lag: 1.1, engineType: 'rotary', turbo: true, name: 'Kitsune FC-3S Turbo', hp: 205, kg: 1300, drive: 'RWD', grip: 1.02, dirt: 0.74, lock: 0.66, wb: 2.43, style: 'coupe', wing: 0, color: '#e6e6e6', redline: 7000, idle: 850,
      torque: 270, torqueRpm: 3500, powerRpm: 6500, gears: [3.48, 2.02, 1.39, 1.0, 0.72], final: 4.1, revRatio: 3.4, tire: '205/60R15', fw: 0.5, cgH: 0.47, track: 1.45, CdA: 0.64, Lm: 4.31, Wm: 1.69,
      shape: { L: 4.31, W: 1.69, roof: 1.27, fastback: 0.7 }, box: 0.5, lights: 'popup', tails: 'bar',
      desc: 'Le coupé rotatif turbo des années 80 aux phares escamotables : moins connu que son successeur, mais redoutable une fois réglé.' },
    { id: 'r32', cat: 'touge', cls: 'st1', lag: 1.0, shiftTime: 0.15, engineType: 'i6', turbo: true, name: 'Strada R-32 GT-R', hp: 280, kg: 1430, drive: 'AWD', grip: 1.08, dirt: 0.82, lock: 0.62, wb: 2.615, style: 'coupe', wing: 1, color: '#2b2d31', redline: 8000, idle: 900,
      torque: 353, torqueRpm: 4400, powerRpm: 6800, gears: [3.21, 1.93, 1.3, 1.0, 0.75], final: 4.11, revRatio: 3.38, tire: '225/50R16', fw: 0.59, cgH: 0.49, track: 1.48, CdA: 0.66, Lm: 4.55, Wm: 1.75, split: 0.2,
      shape: { L: 4.55, W: 1.75, roof: 1.34 }, box: 0.6, lights: 'slim', tails: 'round4',
      desc: '« Godzilla » : six en ligne biturbo, quatre roues motrices pilotées et quatre feux ronds. Elle a tout gagné en tourisme, et dans les cols aussi.' },
    // ---------- FUSÉE ----------
    { id: 'nova', rocket: 1, price: 5000, lag: 0.3, shiftTime: 0.04, engineType: 'v8', turbo: true, cat: 'fusee', name: 'Nova Jet-Boost', hp: 650, kg: 900, drive: 'AWD', grip: 1.25, dirt: 1.15, lock: 0.75, wb: 2.2, style: 'coupe', wing: 1, color: '#2bd96b', redline: 8000, tire: '285/35R19',
      shape: { L: 4.2, W: 2.05, roof: 1.45 }, box: 0.7, flare: 0.1, lights: 'slim', tails: 'bar',
      desc: 'Une caisse de baston montée sur réacteurs : boost illimité (Maj), saut et double saut (Espace), et en l\'air on la pilote comme un avion. Complètement abusée. Hors classement mondial.' },
  ];

  // Fiches techniques réelles des voitures d'inspiration (masse, couple, rapports, pneus...), voir car-specs.md.
  const SPECS = {
    kaze: {'tireF': '205/60R15', 'kg': 1190, 'hp': 205, 'redline': 7500, 'idle': 800, 'wb': 2.475, 'fw': 0.54, 'cgH': 0.48, 'track': 1.462, 'tire': '205/60R15', 'curve': [[1000, 130], [2000, 170], [3000, 240], [4000, 274], [5000, 265], [6000, 240], [7000, 200], [7500, 180]], 'gears': [3.321, 1.902, 1.308, 1.0, 0.759], 'final': 4.083, 'revRatio': 3.382, 'CdA': 0.611, 'Lm': 4.54, 'Wm': 1.69, 'torque': 274, 'torqueRpm': 4000, 'powerRpm': 6000, 'drive': 'RWD'},
    vortex: {'tireF': '255/40R19', 'kg': 1681, 'hp': 441, 'redline': 7000, 'idle': 700, 'wb': 2.72, 'fw': 0.53, 'cgH': 0.52, 'track': 1.615, 'tire': '275/40R19', 'curve': [[1000, 380], [2000, 450], [3000, 500], [4250, 542], [5000, 530], [6000, 505], [6500, 476], [7000, 430]], 'gears': [3.657, 2.43, 1.686, 1.315, 1.0, 0.651], 'final': 3.73, 'revRatio': 3.17, 'CdA': 0.77, 'Lm': 4.783, 'Wm': 1.915, 'torque': 542, 'torqueRpm': 4250, 'powerRpm': 6500, 'drive': 'RWD'},
    hayate: {'tireF': '235/45R17', 'kg': 1510, 'hp': 280, 'redline': 6800, 'idle': 750, 'wb': 2.55, 'fw': 0.53, 'cgH': 0.48, 'track': 1.522, 'tire': '255/40R17', 'curve': [[1000, 230], [2000, 330], [3000, 430], [3600, 451], [4500, 440], [5600, 351], [6500, 290], [6800, 265]], 'gears': [3.724, 2.246, 1.541, 1.205, 1.0, 0.818], 'final': 3.266, 'revRatio': 3.192, 'CdA': 0.589, 'Lm': 4.52, 'Wm': 1.81, 'torque': 451, 'torqueRpm': 3600, 'powerRpm': 5600, 'drive': 'RWD'},
    brisa: {'tireF': '185/60R14', 'kg': 950, 'hp': 130, 'redline': 7600, 'idle': 850, 'wb': 2.4, 'fw': 0.53, 'cgH': 0.5, 'track': 1.35, 'tire': '185/60R14', 'curve': [[1000, 105], [2000, 120], [3000, 130], [4000, 140], [5200, 149], [6600, 140], [7600, 120]], 'gears': [3.587, 2.022, 1.384, 1.0, 0.861], 'final': 4.3, 'revRatio': 3.484, 'CdA': 0.647, 'Lm': 4.285, 'Wm': 1.625, 'torque': 149, 'torqueRpm': 5200, 'powerRpm': 6600, 'drive': 'RWD'},
    strada: {'tireF': '255/40R20', 'kg': 1765, 'hp': 570, 'redline': 7100, 'idle': 750, 'wb': 2.78, 'fw': 0.54, 'cgH': 0.5, 'track': 1.595, 'tire': '285/35R20', 'curve': [[1000, 300], [2000, 450], [3000, 600], [3300, 632], [5800, 632], [6800, 588], [7100, 560]], 'gears': [4.056, 2.301, 1.595, 1.248, 1.001, 0.796], 'final': 3.7, 'revRatio': 3.383, 'CdA': 0.543, 'Lm': 4.71, 'Wm': 1.895, 'torque': 632, 'torqueRpm': 3300, 'powerRpm': 6800, 'drive': 'AWD', 'split': 0.2},
    furia: {'tireF': '245/30R20', 'kg': 1542, 'hp': 610, 'redline': 8500, 'idle': 1000, 'wb': 2.62, 'fw': 0.42, 'cgH': 0.42, 'track': 1.644, 'tire': '305/30R20', 'curve': [[1000, 300], [2000, 380], [3000, 430], [4000, 470], [5000, 510], [6500, 560], [7500, 550], [8250, 518], [8500, 490]], 'gears': [3.13, 2.59, 1.88, 1.48, 1.21, 0.99, 0.81], 'final': 4.08, 'revRatio': 2.9, 'CdA': 0.663, 'Lm': 4.459, 'Wm': 1.924, 'torque': 560, 'torqueRpm': 6500, 'powerRpm': 8250, 'drive': 'AWD', 'split': 0.3},
    lynx: {'tireF': '245/35R20', 'kg': 1605, 'hp': 560, 'redline': 7200, 'idle': 750, 'wb': 2.45, 'fw': 0.39, 'cgH': 0.45, 'track': 1.565, 'tire': '305/30R20', 'curve': [[1000, 350], [2100, 700], [4250, 700], [5500, 650], [6500, 605], [7200, 540]], 'gears': [3.909, 2.286, 1.577, 1.182, 0.94, 0.786, 0.622], 'final': 3.44, 'revRatio': 3.55, 'CdA': 0.62, 'Lm': 4.506, 'Wm': 1.88, 'torque': 700, 'torqueRpm': 2100, 'powerRpm': 6500, 'drive': 'AWD', 'split': 0.12},
    mirage: {'tireF': '225/45R16', 'kg': 1200, 'hp': 238, 'redline': 7600, 'idle': 900, 'wb': 2.565, 'fw': 0.51, 'cgH': 0.48, 'track': 1.418, 'tire': '225/45R16', 'curve': [[1000, 150], [2000, 180], [3000, 205], [4000, 228], [4750, 240], [6000, 238], [7000, 238], [7600, 215]], 'gears': [3.72, 2.4, 1.77, 1.26, 1.0], 'final': 3.25, 'revRatio': 4.23, 'CdA': 0.627, 'Lm': 4.345, 'Wm': 1.68, 'torque': 240, 'torqueRpm': 4750, 'powerRpm': 7000, 'drive': 'RWD'},
    kitsune: {'tireF': '225/50R16', 'kg': 1260, 'hp': 255, 'redline': 8000, 'idle': 800, 'wb': 2.425, 'fw': 0.5, 'cgH': 0.45, 'track': 1.46, 'tire': '225/50R16', 'curve': [[1000, 150], [2000, 200], [3000, 260], [4000, 285], [5000, 294], [6500, 276], [7500, 240], [8000, 215]], 'gears': [3.483, 2.015, 1.391, 1.0, 0.719], 'final': 4.1, 'revRatio': 3.288, 'CdA': 0.558, 'Lm': 4.295, 'Wm': 1.76, 'torque': 294, 'torqueRpm': 5000, 'powerRpm': 6500, 'drive': 'RWD'},
    tengu: {'tireF': '195/55R15', 'kg': 1090, 'hp': 185, 'redline': 8700, 'idle': 900, 'wb': 2.62, 'fw': 0.62, 'cgH': 0.5, 'track': 1.48, 'tire': '195/55R15', 'curve': [[1000, 110], [3000, 130], [5000, 140], [5800, 148], [7500, 160], [8200, 158], [8700, 145]], 'gears': [3.23, 2.105, 1.458, 1.107, 0.848], 'final': 4.4, 'revRatio': 3.0, 'CdA': 0.627, 'Lm': 4.185, 'Wm': 1.695, 'torque': 160, 'torqueRpm': 7500, 'powerRpm': 8200, 'drive': 'FWD'},
    akuma: {'tireF': '205/55R15', 'kg': 1270, 'hp': 245, 'redline': 7000, 'idle': 850, 'wb': 2.4, 'fw': 0.43, 'cgH': 0.46, 'track': 1.46, 'tire': '225/50R15', 'curve': [[1000, 160], [2000, 220], [3000, 285], [4000, 304], [5000, 300], [6000, 287], [7000, 240]], 'gears': [3.23, 1.913, 1.258, 0.918, 0.731], 'final': 4.285, 'revRatio': 3.545, 'CdA': 0.558, 'Lm': 4.17, 'Wm': 1.695, 'torque': 304, 'torqueRpm': 4000, 'powerRpm': 6000, 'drive': 'RWD'},
    sora: {'tireF': '185/60R14', 'kg': 955, 'hp': 116, 'redline': 7200, 'idle': 850, 'wb': 2.265, 'fw': 0.52, 'cgH': 0.45, 'track': 1.417, 'tire': '185/60R14', 'curve': [[1000, 100], [2000, 112], [3000, 120], [4000, 128], [5500, 136], [6500, 125], [7200, 112]], 'gears': [3.136, 1.888, 1.33, 1.0, 0.814], 'final': 4.3, 'revRatio': 3.758, 'CdA': 0.646, 'Lm': 3.97, 'Wm': 1.675, 'torque': 136, 'torqueRpm': 5500, 'powerRpm': 6500, 'drive': 'RWD'},
    hachi: {'tireF': '185/60R14', 'kg': 950, 'hp': 165, 'redline': 8000, 'idle': 900, 'wb': 2.4, 'fw': 0.53, 'cgH': 0.5, 'track': 1.35, 'tire': '185/60R14', 'curve': [[1000, 100], [2000, 118], [3000, 130], [4000, 145], [5000, 156], [5600, 162], [6500, 158], [7800, 148], [8000, 142]], 'gears': [3.587, 2.022, 1.384, 1.0, 0.861], 'final': 4.3, 'revRatio': 3.484, 'CdA': 0.647, 'Lm': 4.285, 'Wm': 1.625, 'torque': 162, 'torqueRpm': 5600, 'powerRpm': 7800, 'drive': 'RWD'},
    lionne: {'tireF': '235/40R18', 'kg': 960, 'hp': 282, 'redline': 9000, 'idle': 1200, 'wb': 2.58, 'fw': 0.62, 'cgH': 0.44, 'track': 1.62, 'tire': '235/40R18', 'curve': [[2000, 120], [3000, 150], [4000, 180], [5000, 210], [6000, 235], [7000, 255], [8000, 248], [8500, 233], [9000, 210]], 'gears': [2.92, 2.21, 1.76, 1.45, 1.22, 1.05], 'final': 4.4, 'revRatio': 3.0, 'CdA': 0.7, 'Lm': 4.03, 'Wm': 1.9, 'torque': 255, 'torqueRpm': 7000, 'powerRpm': 8500, 'drive': 'FWD'},
    granit: {'tireF': '215/65R15', 'kg': 1230, 'hp': 290, 'redline': 7500, 'idle': 1200, 'wb': 2.48, 'fw': 0.58, 'cgH': 0.5, 'track': 1.57, 'tire': '215/65R15', 'curve': [[2000, 250], [3000, 360], [4000, 400], [5000, 390], [6000, 344], [7000, 280], [7500, 250]], 'gears': [3.08, 2.17, 1.7, 1.39, 1.17], 'final': 3.6, 'revRatio': 3.0, 'CdA': 0.8, 'Lm': 3.965, 'Wm': 1.82, 'torque': 400, 'torqueRpm': 4000, 'powerRpm': 6000, 'drive': 'AWD', 'split': 0.5},
    boreal: {'tireF': '225/45R17', 'kg': 1360, 'hp': 280, 'redline': 7000, 'idle': 850, 'wb': 2.51, 'fw': 0.6, 'cgH': 0.53, 'track': 1.508, 'tire': '225/45R17', 'curve': [[1000, 180], [2000, 280], [3000, 373], [4000, 370], [5000, 350], [6500, 302], [7000, 275]], 'gears': [2.785, 1.95, 1.407, 1.031, 0.761], 'final': 4.529, 'revRatio': 3.416, 'CdA': 0.66, 'Lm': 4.35, 'Wm': 1.77, 'torque': 373, 'torqueRpm': 3000, 'powerRpm': 6500, 'drive': 'AWD', 'split': 0.5},
    sable: {'tireF': '225/55R16', 'kg': 940, 'hp': 450, 'redline': 8500, 'idle': 1200, 'wb': 2.54, 'fw': 0.44, 'cgH': 0.46, 'track': 1.43, 'tire': '225/55R16', 'curve': [[2000, 150], [3000, 220], [4000, 380], [5000, 470], [5500, 490], [6500, 470], [8000, 400], [8500, 360]], 'gears': [2.92, 1.94, 1.42, 1.12, 0.92], 'final': 5.0, 'revRatio': 3.0, 'CdA': 0.76, 'Lm': 3.825, 'Wm': 1.7, 'torque': 490, 'torqueRpm': 5500, 'powerRpm': 8000, 'drive': 'AWD', 'split': 0.33},
    taiga: {'tireF': '205/50R15', 'kg': 1300, 'hp': 210, 'redline': 6500, 'idle': 850, 'wb': 2.48, 'fw': 0.6, 'cgH': 0.53, 'track': 1.501, 'tire': '205/50R15', 'curve': [[1000, 150], [2000, 220], [3000, 285], [3500, 298], [4500, 290], [5750, 260], [6500, 220]], 'gears': [3.5, 2.176, 1.523, 1.156, 0.916], 'final': 3.111, 'revRatio': 3.545, 'CdA': 0.741, 'Lm': 3.9, 'Wm': 1.77, 'torque': 298, 'torqueRpm': 3500, 'powerRpm': 5750, 'drive': 'AWD', 'split': 0.47}
  };
  for (const c of CARS) if (SPECS[c.id]) Object.assign(c, SPECS[c.id]);
  // /*CLS-DATA*/ Catégories réelles par discipline (2026-12-12). r = rang minimal (0 Bitume, 1 Gravier, 2 Chrome, 3 Turbo, 4 Nitro, 5 Apex, 6 Légende)
  // pour ACHETER une voiture de la catégorie. Deux voitures de catégories différentes ne s'affrontent jamais (IA, salons, recherche).
  const CLASSES = {
    rally: [{ id: 'n', name: 'Groupe N', r: 0, d: 'Voitures de série à peine préparées.' }, { id: 'r2', name: 'Rally2', r: 1, d: 'Citadines 4x4 turbo modernes (ex-R5).' },
      { id: 'a', name: 'Groupe A · WRC', r: 3, d: 'Les 4x4 turbo des années 90.' }, { id: 'b', name: 'Groupe B', r: 5, d: 'Les monstres des années 80, sans limite.' }],
    street: [{ id: 'st', name: 'Supertourisme', r: 0, d: 'Berlines et coupés de tourisme préparés.' }, { id: 'gt4', name: 'GT4', r: 1, d: 'Sportives de série préparées pour la piste.' },
      { id: 'gt3', name: 'GT3', r: 3, d: 'Voitures de course à fort appui aérodynamique.' }, { id: 'gt1', name: 'GT1 · Supercar', r: 5, d: 'Supercars de plus de 550 ch.' }],
    drift: [{ id: 'proam', name: 'Pro-Am', r: 0, d: 'Le championnat d’accès.' }, { id: 'pro2', name: 'Pro 2', r: 2, d: 'Préparations sérieuses, gros turbos.' }, { id: 'pro', name: 'Pro', r: 4, d: 'L’élite : 450 ch et plus.' }],
    touge: [{ id: 'st5', name: 'ST-5', r: 0, d: 'Petites cylindrées légères.' }, { id: 'st4', name: 'ST-4', r: 1, d: 'Atmosphériques jusqu’à 2 litres.' },
      { id: 'st3', name: 'ST-3', r: 3, d: 'Turbos et rotatifs propulsion.' }, { id: 'st1', name: 'ST-1', r: 5, d: 'Les 4x4 biturbo.' }],
    fusee: [{ id: 'jet', name: 'Hors catégorie', r: 0, d: 'Voiture-fusée.' }]
  };
  const CLS_OF = { brisa: 'proam', kaze: 'proam', hayate: 'pro2', vortex: 'pro', mirage: 'st', lionne: 'st', lynx: 'gt1', strada: 'gt1', furia: 'gt1',
    sora: 'st5', hachi: 'st5', tengu: 'st4', akuma: 'st3', kitsune: 'st3', boreal: 'n', granit: 'r2', taiga: 'a', sable: 'b', nova: 'jet' };
  for (const c of CARS) if (!c.cls) c.cls = CLS_OF[c.id] || CLASSES[c.cat][0].id;
  const clsOf = c => { const L = CLASSES[c.cat] || []; const i = Math.max(0, L.findIndex(k => k.id === c.cls)); return Object.assign({ i, cat: c.cat }, L[i]); };

  const CATS = [
    { id: 'drift', name: 'Drift' },
    { id: 'street', name: 'Course de rue' },
    { id: 'touge', name: 'Touge' },
    { id: 'rally', name: 'Rallye' },
    { id: 'fusee', name: 'Fusée' }
  ];

  // Thèmes visuels : couleurs du ciel, du sol, de la route, lumières
  const THEMES = {
    day: { sky: ['#5a9be0', '#cfe3f2'], fog: '#cfe3f2', fogFar: 900, ground: '#5f8a3c', sun: 1.15, hemi: 0.55, sunColor: '#fff6e0', road: 'asphalt' },
    night: { sky: ['#04060d', '#1a1f3a'], fog: '#141830', fogFar: 520, ground: '#202226', sun: 0.18, hemi: 0.42, sunColor: '#8fa2ff', road: 'asphalt', night: 1 },
    overcast: { sky: ['#7d8794', '#b9c0c8'], fog: '#aab1b9', fogFar: 650, ground: '#55585c', sun: 0.65, hemi: 0.8, sunColor: '#ffffff', road: 'concrete' },
    dusk: { sky: ['#2b2f63', '#f39a5b'], fog: '#c98a6b', fogFar: 700, ground: '#3f5a2c', sun: 0.95, hemi: 0.45, sunColor: '#ffb070', road: 'asphalt', lowSun: 1 },
    forest: { sky: ['#6fa3c9', '#d6e6ea'], fog: '#b9cfc8', fogFar: 520, ground: '#3c5a26', sun: 1.0, hemi: 0.6, sunColor: '#fff3d0', road: 'dirt' },
    desert: { sky: ['#3b86d9', '#f2d6a8'], fog: '#e8c99a', fogFar: 900, ground: '#c27a43', sun: 1.25, hemi: 0.5, sunColor: '#fff0d0', road: 'sand' },
    coast: { sky: ['#3f8bd8', '#f1e4c8'], fog: '#e6dcc6', fogFar: 950, ground: '#7b8743', sun: 1.25, hemi: 0.55, sunColor: '#fff0d0', road: 'asphalt' },
    nordic: { sky: ['#5f95c9', '#e2ebef'], fog: '#c9d6da', fogFar: 760, ground: '#4f6a31', sun: 0.95, hemi: 0.65, sunColor: '#fff6e0', road: 'dirt' },
    alpine: { sky: ['#3d7fd6', '#dfeaf5'], fog: '#d4e1ee', fogFar: 850, ground: '#4d6b35', sun: 1.15, hemi: 0.55, sunColor: '#ffffff', road: 'asphalt' }
  };

  // Surfaces : mu = adhérence, B = raideur du pneu (plus bas = glisse plus progressive)
  // Surfaces, d'après les « ground models » de BeamNG et les fichiers de surfaces d'Assetto Corsa :
  // mu = adhérence statique relative (pic), slide = rapport glisse/pic (frottement dynamique), vs = vitesse de Stribeck
  // (la glisse perd de l'adhérence en accélérant), pa / pk = élargissement de l'angle / du taux de glissement de pic
  // (sur terre, le pneu laboure : pic plus tardif et courbe plus plate), roll = résistance au roulement.
  const SURF = {
    asphalt: { mu: 1.0, slide: 0.88, vs: 9, pa: 1.0, pk: 1.0, roll: 0.012, dirt: 0, name: 'asphalte' },
    concrete: { mu: 0.94, slide: 0.86, vs: 8, pa: 1.0, pk: 1.0, roll: 0.012, dirt: 0, name: 'béton' },
    dirt: { mu: 0.68, slide: 0.95, vs: 30, pa: 1.75, pk: 1.9, roll: 0.03, dirt: 1, name: 'terre' },
    sand: { mu: 0.6, slide: 0.98, vs: 40, pa: 1.9, pk: 2.2, roll: 0.05, dirt: 1, name: 'sable' },
    runoff: { mu: 0.62, slide: 0.92, vs: 25, pa: 1.6, pk: 1.8, roll: 0.06, dirt: 1, name: 'dégagement' },
    grass: { mu: 0.48, slide: 0.8, vs: 12, pa: 1.5, pk: 1.6, roll: 0.08, dirt: 1, name: 'herbe' },
    kerb: { mu: 0.9, slide: 0.8, vs: 8, pa: 1.0, pk: 1.0, roll: 0.02, dirt: 0, name: 'vibreur' }
  };
  const TYRE_MU = 1.22; // adhérence de pic d'un pneu sport sur asphalte sec à la charge de référence

  // gen.kind : polar (circuit fermé), points (tracé dessiné), road (route ouverte procédurale)
  const MAPS = [
    { id: 'valmont', name: 'Autodrome de Valmont', desc: 'Circuit permanent rapide avec vibreurs et tribunes.', closed: true, theme: 'day', surface: 'asphalt', width: 13, runoff: 8, wall: 'tires', scenery: 'circuit', laps: 3,
      gen: { kind: 'polar', R: 330, harm: [[2, 0.2, 0.3], [3, 0.12, 1.4], [5, 0.068, 2.2], [8, 0.024, 1.1]], elev: 7, seed: 11 }, modes: ['course', 'chrono', 'drift'] },
    { id: 'neon', name: 'Port Néon', desc: 'Course de rue nocturne entre les tours, murs de béton au ras de la piste.', closed: true, theme: 'night', surface: 'asphalt', width: 12, runoff: 1, wall: 'concrete', scenery: 'city', laps: 3,
      gen: { kind: 'points', pts: [[0, 0], [110, 0], [150, -32], [211, -32], [260, 0], [300, 30], [300, 160], [250, 200], [120, 200], [100, 230], [100, 330], [60, 370], [-120, 370], [-160, 330], [-160, 240], [-110, 200], [-60, 190], [-60, 60], [-30, 0]], elev: 0, r: 32 }, modes: ['course', 'chrono', 'drift'] },
    { id: 'docks', name: 'Docks de Brumehaven', desc: 'Zone portuaire très large, idéale pour enchaîner les dérives entre les conteneurs.', closed: true, theme: 'overcast', surface: 'concrete', width: 22, runoff: 3, wall: 'concrete', scenery: 'industrial', laps: 2,
      gen: { kind: 'polar', R: 170, harm: [[2, 0.18, 0.8], [3, 0.14, 0.1], [4, 0.082, 1.9], [6, 0.035, 2.7]], elev: 0, seed: 5 }, modes: ['drift', 'chrono', 'course'] },
    { id: 'serpent', name: 'Col du Serpent', desc: 'Descente de montagne étroite, épingles en lacets et rail de sécurité.', closed: false, theme: 'dusk', surface: 'asphalt', width: 8.5, runoff: 0.8, wall: 'rail', scenery: 'mountain',
      gen: { kind: 'road', len: 2600, grade: -0.065, hairpin: 0.68, seed: 3, wave: 3 }, modes: ['touge', 'chrono', 'drift'] },
    { id: 'cretes', name: 'Route des Crêtes', desc: 'Montée rapide le long des alpages, grandes courbes et quelques épingles.', closed: false, theme: 'alpine', surface: 'asphalt', width: 9, runoff: 1, wall: 'rail', scenery: 'mountain',
      gen: { kind: 'road', len: 2800, grade: 0.05, hairpin: 0.44, seed: 21, wave: 4 }, modes: ['touge', 'chrono', 'drift'] },
    { id: 'kerval', rally: 'gravel', name: 'Forêt de Kerval', desc: 'Spéciale de rallye sur terre, bosses, sauts et sapins au bord de la piste.', closed: false, theme: 'forest', surface: 'dirt', width: 8, runoff: 1.6, wall: 'none', scenery: 'forest',
      gen: { kind: 'road', len: 3200, grade: 0.0, hairpin: 0.15, seed: 8, wave: 9, jumps: 1 }, modes: ['rallye', 'chrono'] },
    { id: 'ocre', rally: 'sand', name: 'Canyon Ocre', desc: 'Boucle de sable rouge au fond d\'un canyon, glisse permanente.', closed: true, theme: 'desert', surface: 'sand', width: 11, runoff: 3, wall: 'none', scenery: 'desert', laps: 2,
      gen: { kind: 'polar', R: 250, harm: [[2, 0.15, 2.0], [3, 0.16, 0.4], [6, 0.051, 1.0], [9, 0.018, 2.4]], elev: 10, seed: 9 }, modes: ['rallye', 'chrono', 'drift'] },
    { id: 'mistral', rally: 'tarmac', name: 'Corniche de Mistral', desc: 'Spéciale de rallye sur asphalte : route étroite bordée de murets, villages de pierre et lacets au-dessus de la mer.', closed: false, theme: 'coast', surface: 'asphalt', width: 7.2, runoff: 1.2, wall: 'none', scenery: 'mountain',
      gen: { kind: 'road', len: 4200, grade: 0.035, hairpin: 0.4, seed: 31, wave: 5 }, modes: ['rallye', 'chrono', 'touge'] },
    { id: 'laponie', rally: 'gravel', lakes: 1, name: 'Pistes des Mille Lacs', desc: 'Spéciale de rallye sur gravier très rapide : longues courbes, crêtes et grands sauts entre les lacs et les bouleaux.', closed: false, theme: 'nordic', surface: 'dirt', width: 8.5, runoff: 1.5, wall: 'none', scenery: 'forest',
      gen: { kind: 'road', len: 4600, grade: 0, hairpin: 0.1, seed: 44, wave: 8, jumps: 9, jumpH: 3.2 }, modes: ['rallye', 'chrono'] },
    /*MONTAGNES*/
    { id: 'kirigane', jp: 1, name: 'Mont Kirigane', desc: 'Descente de col japonais au crépuscule : sections rapides entre les cèdres, cinq épingles enchaînées et glissières au ras de la route.', closed: false, theme: 'dusk', surface: 'asphalt', width: 8.5, runoff: 0.8, wall: 'rail', scenery: 'mountain',
      gen: { kind: 'road', wave: 1.5, h0: 90, seq: [['G', -0.02], ['S', 120], ['G', -0.07], ['R', 140, 30], ['S', 90], ['L', 90, 45], ['S', 60], ['R', 60, 70], ['S', 140], ['L', 160, 40], ['S', 100], ['R', 110, 55], ['S', 80],
        ['L', 35, 95], ['S', 70], ['R', 45, 80], ['S', 180], ['L', 24, 175], ['S', 90], ['R', 23, 178], ['S', 90], ['L', 24, 178], ['S', 90], ['R', 23, 178], ['S', 90], ['L', 26, 170],
        ['S', 120], ['R', 70, 50], ['L', 55, 65], ['R', 40, 85], ['S', 200], ['L', 30, 120], ['S', 60], ['R', 60, 40], ['L', 22, 170], ['S', 90], ['R', 22, 175], ['S', 80],
        ['L', 120, 35], ['R', 90, 40], ['S', 220], ['L', 200, 25], ['S', 120], ['G', -0.02], ['S', 170]] }, modes: ['touge', 'chrono', 'drift'] },
    { id: 'hakuro', jp: 1, name: 'Lacets d\'Hakuro', desc: 'Montée étroite à flanc de montagne : douze lacets numérotés en deux échelles, sous les cèdres.', closed: false, theme: 'forest', surface: 'asphalt', width: 7.6, runoff: 0.8, wall: 'rail', scenery: 'mountain',
      gen: { kind: 'road', wave: 1, h0: 0, seq: [['G', 0.015], ['S', 100], ['G', 0.08], ['L', 80, 40], ['S', 80], ['R', 60, 60], ['S', 60],
        ['L', 21, 178], ['S', 60], ['R', 21, 178], ['S', 60], ['L', 21, 178], ['S', 60], ['R', 21, 178], ['S', 60], ['L', 21, 178], ['S', 60], ['R', 21, 178],
        ['S', 70], ['L', 50, 70], ['S', 90], ['R', 40, 60], ['S', 70], ['L', 80, 40], ['S', 60],
        ['R', 21, 178], ['S', 55], ['L', 21, 178], ['S', 55], ['R', 21, 178], ['S', 55], ['L', 21, 178], ['S', 55], ['R', 21, 178], ['S', 55], ['L', 21, 178],
        ['S', 80], ['R', 60, 80], ['L', 45, 70], ['S', 120], ['G', 0.02], ['S', 160]] }, modes: ['touge', 'chrono', 'drift'] },
    { id: 'akagiri', jp: 1, rally: 'tarmac', name: 'Col d\'Akagiri', desc: 'Spéciale de rallye sur asphalte : route de col étroite, murets, miroirs de virage et cinq lacets serrés.', closed: false, theme: 'alpine', surface: 'asphalt', width: 7.2, runoff: 1.2, wall: 'none', scenery: 'mountain',
      gen: { kind: 'road', wave: 2, h0: 60, seq: [['G', 0.01], ['S', 100], ['G', 0.06], ['R', 60, 50], ['S', 70], ['L', 40, 80], ['S', 90], ['R', 30, 100], ['S', 60], ['L', 80, 40], ['S', 110],
        ['L', 20, 178], ['S', 70], ['R', 20, 178], ['S', 70], ['L', 20, 178], ['S', 100], ['R', 45, 90], ['S', 60], ['L', 35, 90], ['S', 80], ['R', 70, 45], ['S', 140], ['L', 28, 140], ['S', 90], ['R', 50, 70], ['S', 60],
        ['L', 20, 175], ['S', 80], ['R', 20, 178], ['S', 120], ['L', 90, 40], ['S', 100], ['L', 60, 60], ['S', 100], ['G', 0], ['S', 170]] }, modes: ['rallye', 'chrono', 'touge'] },
    { id: 'kurokami', jp: 1, rally: 'gravel', name: 'Piste de Kurokami', desc: 'Spéciale de rallye sur terre en montagne : forêt de cèdres, épingles, crêtes et trois sauts.', closed: false, theme: 'forest', surface: 'dirt', width: 8, runoff: 1.6, wall: 'none', scenery: 'mountain',
      gen: { kind: 'road', wave: 3, jumps: 3, h0: 180, seq: [['G', 0.01], ['S', 100], ['G', 0.045], ['L', 90, 50], ['S', 120], ['R', 60, 70], ['S', 90], ['L', 40, 90], ['S', 150], ['R', 150, 30], ['S', 100],
        ['R', 22, 170], ['S', 110], ['L', 24, 170], ['S', 140], ['G', -0.05], ['L', 70, 60], ['S', 80], ['R', 50, 80], ['S', 200], ['L', 120, 40], ['R', 90, 50], ['S', 160],
        ['L', 23, 175], ['S', 90], ['R', 30, 120], ['S', 140], ['L', 60, 70], ['S', 120], ['R', 200, 30], ['S', 220], ['L', 35, 100], ['S', 100], ['G', -0.01], ['S', 160]] }, modes: ['rallye', 'chrono'] }
  ];

  const MODES = [
    { id: 'course', name: 'Course', desc: 'Trois tours contre cinq pilotes. Premier sous le drapeau à damier.' },
    { id: 'drift', name: 'Drift', desc: 'Glisse, enchaîne et fais grimper le multiplicateur. Les murs cassent ton combo.' },
    { id: 'touge', name: 'Touge', desc: 'Duel en un contre un sur une route de montagne. Arrive en bas le premier.' },
    { id: 'rallye', name: 'Rallye', desc: 'Seul contre le chrono sur terre, avec les notes du copilote.' },
    { id: 'chrono', name: 'Contre-la-montre', desc: 'Roule seul et bats ton meilleur temps sur n\'importe quelle carte.' }
  ];

  const COLORS = ['#e8322b', '#f2f2f2', '#1c1d21', '#2f6fe0', '#ffcc33', '#ff7a1a', '#1f8a70', '#7a2be2', '#9aa0a8', '#ff5fa2'];

  // Catalogue indépendant. Aucun de ces identifiants n'entre dans CARS.
  const CITY_CARS = [
    ['m3g80','BMW M3 G80',480,1705,550,7200,2.857,'sedan',4.79,1.90,1.43,'#125d48','i6',true,'RWD',2400],
    ['m4','BMW M4 Competition',510,1725,650,7200,2.857,'gt',4.79,1.89,1.39,'#dbbd36','i6',true,'RWD',2900],
    ['cgt','Porsche Carrera GT',612,1380,590,8400,2.73,'mid',4.61,1.92,1.17,'#bfc4cb','v10',false,'RWD',4200],
    ['p918','Porsche 918 Spyder',887,1675,1000,9100,2.73,'super',4.64,1.94,1.17,'#465b70','v8',false,'AWD',5900],
    ['italia','Ferrari 458 Italia',570,1485,540,9000,2.65,'mid',4.53,1.94,1.21,'#c71d24','v8',false,'RWD',3650],
    ['laf','Ferrari LaFerrari',963,1585,900,9250,2.65,'super',4.70,1.99,1.12,'#dc2018','v12',false,'RWD',6600],
    ['lp','Lamborghini Aventador LP 700-4',700,1625,690,8500,2.70,'super',4.78,2.03,1.14,'#e99827','v12',false,'AWD',4750],
    ['count','Lamborghini Countach LP500 S',375,1490,418,7500,2.45,'super',4.14,2,1.07,'#e9e4da','v12',false,'RWD',3200]
  ].map(([id,name,hp,kg,torque,redline,wb,style,L,W,roof,color,engineType,turbo,drive,price])=>({
    id,name,hp,kg,torque,redline,wb,style,color,engineType,turbo,drive,price,cityOnly:true,
    cat:'street',cls:'st',idle:900,torqueRpm:turbo?2850:redline*.68,powerRpm:redline*.93,
    shape:{L,W,roof},Lm:L,Wm:W,track:W-.30,fw:turbo?.52:.43,cgH:turbo?.5:.43,
    grip:hp>600?1.15:1.09,dirt:.7,lock:.55,wing:0,shiftTime:id==='count'?.19:.075,
    lights:id==='count'?'popup':id==='cgt'?'round':'hex',tire:'295/30R20',tireF:'255/35R19',
    gears:[3.8,2.4,1.7,1.29,1,.81,.67],final:3.88,revRatio:3.2,CdA:.66,desc:'Collection ville · Balade libre'
  }));
  return { CLASSES, clsOf, CITY_CARS, CARS, CATS, THEMES, SURF, TYRE_MU, MAPS, MODES, COLORS };
})();
