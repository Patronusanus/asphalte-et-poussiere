// Asphalte & Poussière : tuning des voitures de touge (pièces achetées en speedcoins, montées / démontées à volonté).
// API (utilisée par atelier.js pour l'affichage 3D) :
//   Tuning.can(carId)                       → la voiture est-elle préparable (catégorie touge) ?
//   Tuning.parts(carId)                     → [{ id, slot, nom, niveaux:[{lvl, nom, prix, desc, item, owned}], owned, equipped }]
//   Tuning.buy(carId, slot, lvl)            → Promise<bool> (il faut posséder le niveau précédent ; la pièce est montée)
//   Tuning.equip(carId, slot, lvl)          → monte le niveau lvl (0 = pièce d'origine)
//   Tuning.stats(carId)                     → { stock:{...}, tuned:{...} } (ch, kg, couple, 0-100, vmax, moteur...)
//   Tuning.spec(spec, mode)                 → copie de la fiche avec les pièces montées (appelé par game.js pour la voiture du joueur)
//   évènement window 'tuning' { car, slot } à chaque achat / montage.
// Objets d'inventaire : tu_<voiture>_<slot><niveau> (ex. tu_hachi_turbo2). Prix identiques pour toutes les voitures (règles Firebase plus simples).
(() => {
'use strict';
const G = window.__game, D = window.GAME_DATA; if (!G || !D) return;
const CARS = D.CARS;
const ls = { get(k, d) { try { const v = localStorage.getItem('ap_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ap_' + k, JSON.stringify(v)); } catch (e) {} } };

// ---------------- Catalogue des pièces ----------------
// e(lvl, ctx) : effets du niveau. ctx = { turbo } (moteur suralimenté après swap / kit turbo)
const SLOTS = [
  { id: 'admission', nom: 'Admission', grp: 'Moteur', lv: [
    { nom: 'Filtre à air sport', prix: 150, desc: 'Filtre conique haute perméabilité : +4 % de puissance.', pm: 1.04 },
    { nom: 'Boîte à air carbone + cornets', prix: 350, desc: 'Admission directe, papillons agrandis : +7 % de puissance.', pm: 1.07 }] },
  { id: 'echappement', nom: 'Échappement', grp: 'Moteur', lv: [
    { nom: 'Ligne inox', prix: 200, desc: 'Ligne complète sans silencieux intermédiaire : +5 %, −4 kg.', pm: 1.05, kg: -4 },
    { nom: 'Collecteur 4-2-1 + ligne titane', prix: 450, desc: 'Collecteur à tubes égaux et ligne titane : +9 %, −9 kg.', pm: 1.09, kg: -9 }] },
  { id: 'culasse', nom: 'Culasse & arbres à cames', grp: 'Moteur', lv: [
    { nom: 'Arbres à cames 272°', prix: 300, desc: 'Plus de levée et de durée : +6 % en atmo (+4 % turbo), +300 tr/min.', pm: [1.06, 1.04], red: 300 },
    { nom: 'Culasse travaillée + soupapes forgées', prix: 700, desc: 'Conduits polis, ressorts renforcés : +12 % en atmo (+8 % turbo), +600 tr/min.', pm: [1.12, 1.08], red: 600 }] },
  { id: 'ecu', nom: 'Calculateur', grp: 'Moteur', lv: [
    { nom: 'Reprogrammation', prix: 250, desc: 'Avance et richesse optimisées : +4 % en atmo, +10 % en turbo.', pm: [1.04, 1.1] },
    { nom: 'Calculateur programmable', prix: 600, desc: 'Gestion moteur complète : +8 % en atmo (+200 tr/min), +18 % en turbo.', pm: [1.08, 1.18], red: [200, 0] }] },
  { id: 'injection', nom: 'Injection', grp: 'Moteur', lv: [
    { nom: 'Injecteurs gros débit + pompe', prix: 350, desc: 'Plus d’essence pour plus d’air : +5 % (+8 % en turbo).', pm: [1.05, 1.08] }] },
  { id: 'allumage', nom: 'Allumage', grp: 'Moteur', lv: [
    { nom: 'Bobines crayon + bougies iridium', prix: 120, desc: 'Étincelle plus forte, combustion plus complète : +2 %.', pm: 1.02 }] },
  { id: 'radiateur', nom: 'Refroidissement', grp: 'Moteur', lv: [
    { nom: 'Radiateur aluminium', prix: 150, desc: 'Le moteur reste au frais en course : +2 % de puissance tenue.', pm: 1.02 }] },
  { id: 'turbo', nom: 'Turbo', grp: 'Suralimentation', lv: [
    { nom: 'Kit turbo route', prix: 750, desc: 'Atmo : kit turbo complet, +30 %. Turbo d’origine : turbine plus grosse, +15 %.', pm: [1.3, 1.15], lag: [1.0, 1.05] },
    { nom: 'Turbo hybride', prix: 1400, desc: 'Atmo : +55 %. Turbo : +30 %. Un peu plus de temps de réponse.', pm: [1.55, 1.3], lag: [1.25, 1.2] },
    { nom: 'Gros turbo à roulement', prix: 2250, desc: 'Atmo : +85 %. Turbo : +50 %. Gros trou sous 4000 tr/min, puis ça arrache.', pm: [1.85, 1.5], lag: [1.65, 1.4] }] },
  { id: 'intercooler', nom: 'Échangeur', grp: 'Suralimentation', lv: [
    { nom: 'Échangeur frontal', prix: 300, desc: 'Air d’admission plus froid : +6 % (nécessite un turbo).', pm: [1, 1.06] }] },
  { id: 'swap', nom: 'Swap moteur', grp: 'Suralimentation', lv: [
    { nom: 'Swap moteur', prix: 3000, desc: 'Remplace le moteur d’origine (voir le moteur proposé pour cette voiture).' }] },
  { id: 'embrayage', nom: 'Embrayage', grp: 'Transmission', lv: [
    { nom: 'Embrayage renforcé', prix: 200, desc: 'Passages plus rapides (−25 %).', shift: 0.75 },
    { nom: 'Embrayage bidisque céramique', prix: 450, desc: 'Passages éclair (−45 %), moteur plus vif.', shift: 0.55, ie: 0.9 }] },
  { id: 'volant_moteur', nom: 'Volant moteur', grp: 'Transmission', lv: [
    { nom: 'Volant moteur allégé', prix: 250, desc: 'Le moteur monte et redescend en régime 35 % plus vite (talon-pointe, relances).', ie: 0.65 }] },
  { id: 'boite', nom: 'Boîte de vitesses', grp: 'Transmission', lv: [
    { nom: 'Pont court', prix: 400, desc: 'Rapport final +8 % : meilleures relances, vitesse max un peu plus basse.', fin: 1.08 },
    { nom: 'Boîte séquentielle à crabots', prix: 1100, desc: 'Pont court + passages en 60 ms.', fin: 1.08, shiftAbs: 0.06 }] },
  { id: 'lsd', nom: 'Différentiel', grp: 'Transmission', lv: [
    { nom: 'Autobloquant 1,5 voie', prix: 450, desc: 'Motricité en sortie d’épingle, l’arrière se place.', lsd: 0.62 },
    { nom: 'Autobloquant 2 voies', prix: 900, desc: 'Blocage fort à l’accélération et au frein : précis mais exigeant.', lsd: 0.82 }] },
  { id: 'suspension', nom: 'Suspensions', grp: 'Châssis', lv: [
    { nom: 'Ressorts courts sport', prix: 450, desc: 'Caisse abaissée de 25 mm, ressorts plus fermes : moins de roulis.', fhz: 1.18, h: -0.02, arb: 1.15 },
    { nom: 'Combinés filetés', prix: 1200, desc: 'Hauteur et amortissement réglés pour le col : −35 mm, roulis et tangage maîtrisés.', fhz: 1.32, h: -0.035, arb: 1.3, damp: 1.15 }] },
  { id: 'barres', nom: 'Barres anti-roulis', grp: 'Châssis', lv: [
    { nom: 'Barres renforcées', prix: 300, desc: 'Roulis réduit de 25 %, direction plus directe.', arb: 1.25 }] },
  { id: 'freins', nom: 'Freins', grp: 'Châssis', lv: [
    { nom: 'Plaquettes et durites aviation', prix: 350, desc: 'Freinage +15 %, endurance au fil de la descente.', brk: 1.15 },
    { nom: 'Kit gros freins 4 pistons', prix: 800, desc: 'Freinage +30 %.', brk: 1.3 }] },
  { id: 'pneus', nom: 'Pneus', grp: 'Châssis', lv: [
    { nom: 'Pneus sport', prix: 300, desc: 'Gomme plus tendre : +4 % d’adhérence.', grip: 1.04 },
    { nom: 'Semi-slicks', prix: 750, desc: 'Gomme de course homologuée route : +9 % d’adhérence.', grip: 1.09 }] },
  { id: 'allegement', nom: 'Allègement', grp: 'Châssis', lv: [
    { nom: 'Stage 1 : banquette, roue de secours, insonorisant', prix: 250, desc: '−35 kg.', kg: -35 },
    { nom: 'Stage 2 : baquets, capot carbone', prix: 650, desc: '−80 kg, centre de gravité abaissé.', kg: -80, h: -0.005 },
    { nom: 'Stage 3 : vitres polycarbonate, arceau soudé, caisse dénudée', prix: 1300, desc: '−140 kg et caisse rigidifiée.', kg: -140, h: -0.01 }] },
  { id: 'aero', nom: 'Aérodynamique', grp: 'Châssis', lv: [
    { nom: 'Lame avant + aileron réglable', prix: 600, desc: 'Appui à haute vitesse (+0,3 m² de portance négative), un peu plus de traînée.', cla: 0.3, cda: 1.04 }] }
];
// moteurs de swap proposés pour chaque voiture (cylindrée, architecture et chiffres réels des moteurs d'inspiration)
const SWAPS = {
  hachi: { n: '2.0 16V turbo (3S)', hp: 260, torque: 324, torqueRpm: 4000, powerRpm: 6000, redline: 7200, turbo: true, engineType: 'i4', lag: 1.2, kg: 40 },
  sora: { n: 'V8 6,2 L culbuté', hp: 430, torque: 575, torqueRpm: 4600, powerRpm: 5900, redline: 6600, turbo: false, engineType: 'v8', kg: 75 },
  eg6: { n: '2.0 i-VTEC (K20)', hp: 220, torque: 206, torqueRpm: 7000, powerRpm: 8000, redline: 8600, turbo: false, engineType: 'i4hi', kg: 15 },
  tengu: { n: '2.0 i-VTEC turbo (K20)', hp: 330, torque: 360, torqueRpm: 5500, powerRpm: 7200, redline: 8000, turbo: true, engineType: 'i4', lag: 1.0, kg: 30 },
  db8: { n: '2.4 i-VTEC turbo (K24)', hp: 360, torque: 420, torqueRpm: 5000, powerRpm: 7000, redline: 7800, turbo: true, engineType: 'i4', lag: 1.1, kg: 35 },
  s2000: { n: 'V8 6,2 L culbuté', hp: 430, torque: 575, torqueRpm: 4600, powerRpm: 5900, redline: 6600, turbo: false, engineType: 'v8', kg: 75 },
  akuma: { n: 'V6 3,5 L à compresseur', hp: 380, torque: 420, torqueRpm: 4800, powerRpm: 6800, redline: 7200, turbo: false, engineType: 'v6', kg: 35 },
  kitsune: { n: 'Trirotor 20B biturbo', hp: 450, torque: 520, torqueRpm: 5500, powerRpm: 7500, redline: 8500, turbo: true, engineType: 'rotary', lag: 1.1, kg: 45 },
  fc: { n: 'Birotor 13B-REW biturbo', hp: 320, torque: 400, torqueRpm: 5000, powerRpm: 6800, redline: 8000, turbo: true, engineType: 'rotary', lag: 0.9, kg: 10 },
  r32: { n: '6 en ligne 2,8 L biturbo (RB28)', hp: 550, torque: 620, torqueRpm: 5000, powerRpm: 7200, redline: 8200, turbo: true, engineType: 'i6', lag: 1.3, kg: 15 }
};
const ENGINE_FR = { i4: '4 cylindres', i4hi: '4 cylindres haut régime', i6: '6 en ligne', v6: 'V6', flat6: 'Flat 6', v8: 'V8', v10: 'V10', rotary: 'Rotatif' };
const can = id => { const c = CARS.find(x => x.id === id); return !!c && c.cat === 'touge'; };
const item = (car, slot, lvl) => `tu_${car}_${slot}${lvl}`;
const slotOf = id => SLOTS.find(s => s.id === id);
function priceOf(it) { const m = /^tu_([a-z0-9]+)_([a-z_]+?)(\d)$/.exec(it || ''); if (!m || !can(m[1])) return null; const s = slotOf(m[2]); const l = s && s.lv[+m[3] - 1]; return l ? l.prix : null; }

// ---------------- Inventaire / pièces montées ----------------
const ECO = () => window.ECO || {};
const owns = it => { const E = ECO(); return E.owns ? E.owns(it) : !!ls.get('tuneInv', {})[it]; };
function ownedLvl(car, slot) { const s = slotOf(slot); let l = 0; if (!s) return 0; for (let i = 1; i <= s.lv.length; i++) if (owns(item(car, slot, i))) l = i; else break; return l; }
function eqMap(car) { const all = ls.get('tune', {}); return all[car] || {}; }
function equipped(car, slot) { const v = eqMap(car)[slot]; const o = ownedLvl(car, slot); return v == null ? o : Math.min(v, o); }
function fire(car, slot) { try { dispatchEvent(new CustomEvent('tuning', { detail: { car, slot } })); } catch (e) {} }
function equip(car, slot, lvl) {
  if (!can(car) || !slotOf(slot)) return false; lvl = Math.max(0, Math.min(lvl | 0, ownedLvl(car, slot)));
  const all = ls.get('tune', {}); all[car] = Object.assign({}, all[car], { [slot]: lvl }); ls.set('tune', all); fire(car, slot); return true;
}
async function buy(car, slot, lvl) {
  const s = slotOf(slot); if (!can(car) || !s || !s.lv[lvl - 1]) return false;
  if (ownedLvl(car, slot) >= lvl) { equip(car, slot, lvl); return true; }
  if (ownedLvl(car, slot) < lvl - 1) { toast('Achète d’abord le niveau ' + (lvl - 1) + '.'); return false; }
  const E = ECO(), it = item(car, slot, lvl); let ok = false;
  if (E.buy) ok = await E.buy(it); else { const inv = ls.get('tuneInv', {}); inv[it] = true; ls.set('tuneInv', inv); ok = true; }
  if (ok) { equip(car, slot, lvl); }
  return ok;
}
function toast(t) { const el = document.getElementById('scToast'); if (el) { el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); } }
function parts(car) {
  if (!can(car)) return [];
  return SLOTS.map(s => ({ id: s.id, slot: s.id, nom: s.nom, grp: s.grp,
    niveaux: s.lv.map((l, i) => ({ lvl: i + 1, nom: s.id === 'swap' && SWAPS[car] ? 'Swap ' + SWAPS[car].n : l.nom, prix: l.prix,
      desc: s.id === 'swap' && SWAPS[car] ? `Moteur ${SWAPS[car].n} : ${SWAPS[car].hp} ch, ${SWAPS[car].torque} Nm, ${SWAPS[car].redline} tr/min (${SWAPS[car].kg > 0 ? '+' : ''}${SWAPS[car].kg} kg). Les autres pièces moteur s’appliquent par-dessus.` : l.desc,
      item: item(car, s.id, i + 1), owned: owns(item(car, s.id, i + 1)) })),
    owned: ownedLvl(car, s.id), equipped: equipped(car, s.id) })).filter(p => p.id !== 'swap' || SWAPS[car]);
}

// ---------------- Effets sur la fiche technique ----------------
const pick = (v, turbo) => Array.isArray(v) ? v[turbo ? 1 : 0] : v;
function tunedSpec(base, eq) {
  const s = Object.assign({}, base); const mods = []; let pm = 1, kg = 0, h = 0;
  const lv = id => { const S = slotOf(id), l = eq[id] | 0; return l && S ? S.lv[l - 1] : null; };
  // 1. swap moteur : nouvelle courbe reconstruite depuis les chiffres du moteur
  const sw = lv('swap') && SWAPS[base.id];
  if (sw) { Object.assign(s, { hp: sw.hp, torque: sw.torque, torqueRpm: sw.torqueRpm, powerRpm: sw.powerRpm, redline: sw.redline, turbo: sw.turbo, engineType: sw.engineType, lag: sw.lag || s.lag, idle: 850 }); delete s.curve; delete s.final; kg += sw.kg; s.engineName = sw.n; } // boîte adaptée au nouveau moteur : pont recalculé par la physique
  // 2. turbo ajouté sur un atmo
  const tb = lv('turbo'), natTurbo = !!s.turbo;
  if (tb) { const k = pick(tb.pm, natTurbo); pm *= k; if (!natTurbo) { s.turbo = true; s.lag = pick(tb.lag, false); s.kgT = 25; kg += 25; s.lowBoost = 1; } else s.lag = (s.lag || 1) * pick(tb.lag, true); }
  const turbo = !!s.turbo;
  for (const id of ['admission', 'echappement', 'culasse', 'ecu', 'injection', 'allumage', 'radiateur', 'intercooler']) { const l = lv(id); if (!l) continue;
    if (l.pm) pm *= pick(l.pm, turbo); if (l.kg) kg += l.kg; if (l.red) s.redline += pick(l.red, turbo); }
  // 3. couple / puissance
  if (pm !== 1 || s.lowBoost) {
    const T0 = s.torque || base.torque || 200;
    if (s.curve) s.curve = s.curve.map(([r, t]) => [r, t * pm * (s.lowBoost && r < 0.5 * s.redline ? 0.55 + 0.45 * Math.min(1, r / (0.5 * s.redline)) : 1)]);
    s.hp = Math.round(s.hp * pm); s.torque = Math.round(T0 * pm);
  }
  if (s.curve && s.redline > (base.redline || 0)) { const last = s.curve[s.curve.length - 1]; if (last[0] < s.redline) s.curve = [...s.curve, [s.redline, last[1] * 0.92]]; }
  // 4. transmission
  const em = lv('embrayage'), vm = lv('volant_moteur'), bt = lv('boite'), ld = lv('lsd');
  if (em) { s.shiftTime = (s.shiftTime || 0.2) * em.shift; if (em.ie) s.inertia = (s.inertia || 0.16) * em.ie; }
  if (vm) s.inertia = (s.inertia || 0.16) * vm.ie;
  if (bt) { if (s.final) s.final *= bt.fin; s.finalK = bt.fin; if (bt.shiftAbs) s.shiftTime = Math.min(s.shiftTime || 0.2, bt.shiftAbs); }
  // 5. châssis
  const su = lv('suspension'), ba = lv('barres'), fr = lv('freins'), pn = lv('pneus'), al = lv('allegement'), ae = lv('aero');
  if (al) { kg += al.kg; h += al.h || 0; }
  if (su) h += su.h;
  if (pn) s.grip = (s.grip || 1) * pn.grip;
  s.kg = Math.round((base.kg || 1200) + kg);
  if (s.cgH) s.cgH = Math.max(0.3, s.cgH + h);
  if (ae && s.CdA) s.CdA *= ae.cda;
  const fin = s.finalK, arbK = (su ? su.arb : 1) * (ba ? ba.arb : 1);
  if (su || ba || ld || ae || h || fin) s.tuneP = P => { if (su) { P.fHz = P.fHz.map(f => f * su.fhz); if (su.damp) P.damp = [P.damp[0] * su.damp, P.damp[1] * su.damp, P.damp[2]]; }
    if (arbK !== 1) P.arb = P.arb.map(a => Math.min(1.4, a * arbK)); if (ld) P.lsd = Math.max(P.lsd, ld.lsd); if (ae) P.ClA += ae.cla; if (!s.cgH && h) P.h = Math.max(0.3, P.h + h); };
  if (fr || (fin && !s.final)) s.tuneC = car => { if (fr) car.Tbmax *= fr.brk; if (fin && !s.final) { car.final *= fin; } };
  s.tuned = true;
  return s;
}
function eqOf(car) { const r = {}; for (const S of SLOTS) { const l = equipped(car, S.id); if (l) r[S.id] = l; } return r; }
function spec(base, mode) { if (!base || !can(base.id)) return base; const eq = eqOf(base.id); if (!Object.keys(eq).length) return base; return tunedSpec(base, eq); }
let perfN = 0;
function perf(s) { try { const c = Object.assign({}, s, { id: s.id + '#t' + (++perfN) }); return G.carPerf(c); } catch (e) { return { t100: 0, vmax: 0 }; } }
function sum(s, base) { const p = perf(s); return { hp: s.hp, kg: s.kg, torque: s.torque || null, redline: s.redline, grip: s.grip, turbo: !!s.turbo, engineType: s.engineType,
  engineName: s.engineName || ((ENGINE_FR[s.engineType] || '') + (s.turbo ? ' turbo' : '') + (base && s.turbo && !base.turbo ? ' (kit)' : '')), t100: +p.t100.toFixed(2), vmax: Math.round(p.vmax), pkg: +(s.hp / s.kg * 1000).toFixed(1) }; }
function stats(car) { const b = CARS.find(x => x.id === car); if (!b) return null; const t = spec(b); return { stock: sum(b), tuned: sum(t, b) }; }
// règles Firebase : prix identiques pour chaque voiture → une expression régulière par pièce et par niveau
function ruleItems() { const ids = CARS.filter(c => can(c.id)).map(c => c.id).join('|'); const out = [];
  for (const S of SLOTS) S.lv.forEach((l, i) => out.push([`tu_(${ids})_${S.id}${i + 1}`, l.prix])); return out; }

window.Tuning = { SLOTS, SWAPS, can, parts, buy, equip, stats, spec, priceOf, ruleItems, item, ownedLvl, equipped };

// ---------------- Écran de préparation de secours (si l'atelier 3D n'est pas chargé) ----------------
const css = document.createElement('style');
css.textContent = `#tuneBox{display:none;gap:8px;align-items:center;margin-top:8px}#tuneBox.on{display:flex}#tuneBox .chip{background:rgba(255,204,51,.15);color:#ffd75a}
#oTune .box{width:min(980px,100%);max-height:92vh}#oTune .shead{display:flex;align-items:center;gap:12px}#oTune .shead h2{flex:1;font-size:34px}#oTune .tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px}#oTune .tp{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 12px}
#oTune .tp h4{margin:0 0 6px;font:700 17px "Barlow Condensed",sans-serif;letter-spacing:.03em;text-transform:uppercase}#oTune .tl{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}
#oTune .tl button{font-size:13px;padding:5px 9px}#oTune .tl button.on{outline:2px solid var(--acc,#ffcc33)}#oTune .tp p{margin:4px 0 0;font-size:13px;opacity:.75}
#oTune .tsum{display:flex;gap:16px;flex-wrap:wrap;margin:6px 0 12px;font:600 15px Barlow,sans-serif}#oTune .tsum b{color:#ffd75a}#oTune h3.tg{margin:14px 0 6px;font:800 italic 20px "Barlow Condensed",sans-serif;opacity:.85}`;
document.head.appendChild(css);
const ov = document.createElement('div'); ov.className = 'over'; ov.id = 'oTune';
ov.innerHTML = '<div class="box"><div class="shead"><h2 id="tuTitle">Préparation</h2><button class="go" id="tuClose">Fermer</button></div><div id="tuBody"></div></div>';
document.body.appendChild(ov);
ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('on'); });
document.getElementById('tuClose').onclick = () => ov.classList.remove('on');
const box = document.createElement('div'); box.id = 'tuneBox';
box.innerHTML = '<button id="tuOpen">🔧 Préparer la voiture</button><span class="chip" id="tuSum"></span>';
const anchor = document.getElementById('ecoLock') || document.getElementById('carDesc'); if (anchor) anchor.after(box);
const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const nf = n => Math.round(n).toLocaleString('fr-FR');
function cur() { const s = G.sel && G.sel(); return s && s.car; }
function refreshBox() { const c = cur(); const on = !!c && can(c.id) && owns('car_' + c.id) !== false; box.classList.toggle('on', !!c && can(c.id));
  if (c && can(c.id)) { const st = stats(c.id); const n = Object.keys(eqOf(c.id)).length; document.getElementById('tuSum').textContent = n ? `${n} pièce${n > 1 ? 's' : ''} · ${st.tuned.hp} ch · ${st.tuned.kg} kg` : 'Voiture d’origine'; } }
function openTune() {
  const c = cur(); if (!c || !can(c.id)) return;
  if (window.Atelier && typeof window.Atelier.open === 'function') { try { window.Atelier.open(c.id); return; } catch (e) { console.warn(e); } }
  ov.classList.add('on'); renderTune();
}
document.getElementById('tuOpen').onclick = openTune;
function renderTune() {
  const c = cur(); if (!c) return; const st = stats(c.id), E = ECO();
  document.getElementById('tuTitle').textContent = 'Préparation · ' + c.name;
  const d = (a, b, u, inv) => { const x = b - a; return x ? ` <small style="color:${(inv ? -x : x) > 0 ? '#6fe08a' : '#ff7a6a'}">${x > 0 ? '+' : ''}${u === 's' ? x.toFixed(2) : nf(x)}</small>` : ''; };
  let h = `<div class="tsum"><span>Moteur <b>${esc(st.tuned.engineName)}</b></span><span>Puissance <b>${st.tuned.hp} ch</b>${d(st.stock.hp, st.tuned.hp)}</span><span>Poids <b>${st.tuned.kg} kg</b>${d(st.stock.kg, st.tuned.kg, '', 1)}</span>
  <span>0-100 <b>${st.tuned.t100.toFixed(1)} s</b>${d(st.stock.t100, st.tuned.t100, 's', 1)}</span><span>Vmax <b>${st.tuned.vmax} km/h</b>${d(st.stock.vmax, st.tuned.vmax)}</span><span>Speedcoins <b>${nf(E.W ? E.W.c : 0)}</b></span></div>`;
  let grp = '';
  for (const p of parts(c.id)) {
    if (p.grp !== grp) { if (grp) h += '</div>'; grp = p.grp; h += `<h3 class="tg">${esc(grp)}</h3><div class="tgrid">`; }
    const cur = p.niveaux[Math.max(0, p.equipped - 1)];
    h += `<div class="tp"><h4>${esc(p.nom)}</h4><div class="tl"><button data-ts="${p.id}" data-tl="0" class="${p.equipped === 0 ? 'on' : ''}">Origine</button>` +
      p.niveaux.map(l => `<button data-ts="${p.id}" data-tl="${l.lvl}" class="${p.equipped === l.lvl ? 'on' : ''}" title="${esc(l.nom)}">${l.owned ? (p.niveaux.length > 1 ? 'Niv. ' + l.lvl : 'Monter') : '🔒 ' + nf(l.prix)}</button>`).join('') +
      `</div><p>${esc(p.equipped ? cur.nom + ' : ' + cur.desc : (p.niveaux.length > 1 ? 'Niv. 1 : ' : '') + p.niveaux[0].nom + ' : ' + p.niveaux[0].desc)}</p></div>`;
  }
  h += '</div>';
  const body = document.getElementById('tuBody'); body.innerHTML = h;
  for (const b of body.querySelectorAll('[data-ts]')) b.onclick = async () => { const s = b.dataset.ts, l = +b.dataset.tl;
    if (l === 0 || ownedLvl(c.id, s) >= l) { equip(c.id, s, l); renderTune(); return; }
    const S = slotOf(s), pr = S.lv[l - 1].prix;
    if (!b.classList.contains('conf')) { for (const x of body.querySelectorAll('.conf')) x.classList.remove('conf'); b.classList.add('conf'); b.textContent = 'Acheter ' + nf(pr) + ' ?'; return; }
    b.disabled = true; if (await buy(c.id, s, l)) toast('Pièce montée !'); renderTune(); };
}
addEventListener('tuning', () => { refreshBox(); if (ov.classList.contains('on')) renderTune(); });
const carName = document.getElementById('carName'); if (carName) new MutationObserver(refreshBox).observe(carName, { childList: true, characterData: true, subtree: true });
refreshBox();
})();
