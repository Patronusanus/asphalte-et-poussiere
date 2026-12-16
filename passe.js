// Asphalte & Poussière : RACE PASS (passe de saison façon passe de combat).
// 50 paliers, XP gagnée en course et avec 3 quêtes quotidiennes. Piste gratuite pour tout le monde,
// piste Premium pour ceux qui ont acheté le pass (objet d'inventaire pass_s1, en speedcoins ; Stripe plus tard).
// Récompenses : speedcoins, auras exclusives, éléments esthétiques (custo.js, ids cos_*), style de garage (garages.js, gar_s1),
// pièces de tuning pour la Hachi (tu_hachi_*), bonus temporaires (XP ×2, grip, couple).
// Version publique : XP dans rp/<saison>/<uid>, récompenses réclamées dans rc/<saison>/<uid>/<f|p><palier>, tout vérifié
// par les règles Firebase (RacePass.rules(), branché dans ECO.rules()). Version claude.ai : tout reste dans le navigateur.
(() => {
'use strict';
const G = window.__game, E = window.ECO; if (!G || !E) return;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ls = { get(k, d) { try { const v = localStorage.getItem('ap_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ap_' + k, JSON.stringify(v)); } catch (e) {} } };
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const nf = n => Math.round(n).toLocaleString('fr-FR');

// ======================= Saison =======================
const SEASON = { id: 's1', n: 1, name: 'Bitume brûlant', start: Date.UTC(2026, 11, 15), end: Date.UTC(2027, 2, 1) };
const PASS_ITEM = 'pass_' + SEASON.id, PASS_PRICE = 2000, PASS_EUR = '4,99 €';
const TIERS = 50, XP_TIER = 1500;                          // 75 000 XP pour tout débloquer
const XP_MAX = 1500, XP_GAP = 30000, XP_DAY = 30000;       // limites côté serveur : 1 500 XP par écriture, toutes les 30 s, 30 000 par 24 h
const DAY_MS = 86400000;

// ======================= Auras exclusives (ajoutées au catalogue d'eco.js, jamais vendues) =======================
const PASS_AURAS = [
  { id: 'comete', name: 'Comète', col: '#7df9ff', d: 'Race pass, Saison 1. Une queue de comète glacée derrière ta voiture.', pass: 's1', b: { vit: 3, grip: 2 } },
  { id: 'eclipse', name: 'Éclipse', col: '#ff7a1a', d: 'Race pass Premium, Saison 1. Couronne de feu autour d’une caisse noire.', pass: 's1', spark: 1, b: { acc: 4, frein: 10 } },
  { id: 'couronne', name: 'Couronne Saison 1', col: '#ffd54a', d: 'Palier 50 du Race pass Premium. Or liquide, étincelles et arc-en-ciel.', pass: 's1', spark: 1, rainbow: 1, b: { acc: 5, vit: 4, grip: 5, frein: 8 } }
];
for (const a of PASS_AURAS) if (!E.AURAS.some(x => x.id === a.id)) E.AURAS.push(a);

// ======================= Récompenses =======================
// t : coins (n speedcoins) | item (id d'inventaire, ref = speedcoins rendus si on l'a déjà) | boost (b, q = quantité)
const BOOSTS = {
  xp2: { n: 'XP ×2', d: 'Double l’XP de course pendant 1 h.', ms: 3600000, col: '#5ad1ff' },
  grip: { n: 'Grip +4 %', d: 'Pneus survitaminés pendant 3 courses.', races: 3, pct: 4, col: '#8ff0b4' },
  couple: { n: 'Couple +5 %', d: 'Cartographie moteur agressive pendant 3 courses.', races: 3, pct: 5, col: '#ff8a5c' }
};
const COSN = { cos_paint_holo: 'Peinture holographique', cos_paint_magma: 'Peinture Magma', cos_paint_chromenoir: 'Chrome fumé', cos_rim_turbine: 'Jantes Turbine',
  cos_rim_or: 'Jantes dorées', cos_wing_gt: 'Aileron GT carbone', cos_kit_s1: 'Kit large Saison 1', cos_livery_s1: 'Livrée damier Saison 1', gar_s1: 'Garage « Paddock Saison 1 »' };
const C = n => ({ t: 'coins', n }), I = (id, ref) => ({ t: 'item', id, ref: ref || 200 }), B = (b, q = 1) => ({ t: 'boost', b, q });
const FREE = { 1: C(100), 3: B('grip'), 5: C(150), 6: I('tu_hachi_admission1', 150), 8: B('xp2'), 10: C(200), 12: B('couple'), 14: I('tu_hachi_echappement1', 200),
  15: I('cos_rim_or'), 17: C(150), 19: B('xp2'), 20: C(200), 22: I('tu_hachi_allumage1', 120), 24: B('grip'), 25: I('aura_comete', 300), 27: C(150), 30: I('cos_wing_gt'),
  32: B('couple'), 34: I('tu_hachi_suspension1', 450), 35: C(200), 37: B('xp2'), 40: C(250), 42: B('grip'), 45: C(250), 47: B('xp2'), 50: C(500) };
const PREM = { 1: I('cos_paint_magma'), 4: I('cos_rim_turbine'), 7: I('gar_s1'), 9: I('cos_paint_chromenoir'), 12: I('tu_hachi_pneus1', 300), 18: I('tu_hachi_admission2', 350),
  20: I('cos_paint_holo'), 24: I('tu_hachi_echappement2', 450), 29: I('tu_hachi_lsd1', 450), 33: I('tu_hachi_turbo1', 750), 35: I('cos_kit_s1'), 40: I('aura_eclipse', 500),
  44: I('tu_hachi_suspension2', 1200), 45: I('cos_livery_s1'), 50: I('aura_couronne', 1000) };
{ // le reste de la piste Premium : speedcoins et bonus en alternance
  const fill = [C(150), B('xp2'), C(150), B('grip'), C(200), B('couple')]; let k = 0;
  for (let t = 1; t <= TIERS; t++) if (!PREM[t]) PREM[t] = fill[k++ % fill.length];
}
const reward = cl => (cl[0] === 'f' ? FREE : PREM)[+cl.slice(1)] || null;
const CLAIMS = []; for (let t = 1; t <= TIERS; t++) { if (FREE[t]) CLAIMS.push('f' + t); CLAIMS.push('p' + t); }
const coinsOf = r => r && r.t === 'coins' ? r.n : 0;

// ======================= État =======================
const LB = window.LB, API = LB && LB.on && LB.api ? LB.api : null;
const SK = k => k + '_' + SEASON.id;
const P = { x: ls.get(SK('px'), 0), pend: ls.get(SK('pxp'), 0), cl: ls.get(SK('pcl'), {}), srv: null, skew: 0, busy: false, ready: !API };
const saveP = () => { ls.set(SK('px'), P.x); ls.set(SK('pxp'), P.pend); ls.set(SK('pcl'), P.cl); };
const xpAll = () => P.x + P.pend;                                 // XP affichée (y compris en attente d'envoi)
const level = x => Math.min(TIERS, Math.floor(x / XP_TIER));      // paliers atteints
const premium = () => E.owns(PASS_ITEM);
const now = () => Date.now() + (P.skew || 0);
const live = () => Date.now() < SEASON.end;
function claimable(cl) { const t = +cl.slice(1); if (P.cl[cl] || level(P.x) < t || !reward(cl)) return false; return cl[0] === 'f' || premium(); }
const nClaimable = () => CLAIMS.filter(claimable).length;

// ======================= XP : file d'envoi vers le serveur (comme les speedcoins) =======================
async function loadRemote() {
  if (!API) return;
  try {
    const a = await API.token(), t0 = Date.now();
    const [x, cl] = await Promise.all([API.dbGet(`rp/${SEASON.id}/${a.uid}`, { auth: a.id }), API.dbGet(`rc/${SEASON.id}/${a.uid}`, { auth: a.id })]);
    if (x) { P.srv = x; P.x = x.x; } else P.srv = null;
    P.cl = cl || {}; P.ready = true; P.skew = x ? P.skew : 0; saveP(); refresh();
    if (P.pend > 0) flushXP();
  } catch (e) { console.warn('[race pass]', e.message || e); P.ready = true; setTimeout(loadRemote, 30000); }
}
function addXP(n) {
  n = Math.round(n); if (!(n > 0) || !live()) return;
  if (!API) { P.x += n; saveP(); refresh(); return; }
  P.pend += n; saveP(); refresh(); flushXP();
}
async function flushXP() {
  if (!API || P.busy || !P.ready || P.pend <= 0) return;
  const w = P.srv, t = now();
  let d, nx;
  if (!w) { d = Math.min(P.pend, XP_MAX); nx = { x: d, e: { '.sv': 'timestamp' }, w: d, s: { '.sv': 'timestamp' } }; }
  else {
    const wait = w.e + XP_GAP + 1500 - t; if (wait > 0) { clearTimeout(P.ft); P.ft = setTimeout(flushXP, wait); return; }
    if (Math.abs(t - (w.s + DAY_MS)) < 5000) { clearTimeout(P.ft); P.ft = setTimeout(flushXP, 11000); return; }
    const fresh = t >= w.s + DAY_MS + 5000, left = fresh ? XP_DAY : XP_DAY - w.w;
    if (left <= 0) { clearTimeout(P.ft); P.ft = setTimeout(flushXP, w.s + DAY_MS + 6000 - t); return; }
    d = Math.min(P.pend, XP_MAX, left);
    nx = { x: w.x + d, e: { '.sv': 'timestamp' }, w: fresh ? d : w.w + d, s: fresh ? { '.sv': 'timestamp' } : w.s };
  }
  P.busy = true;
  try {
    const a = await API.token(), t0 = Date.now();
    await API.dbPut(`rp/${SEASON.id}/${a.uid}`, nx);
    const back = await API.dbGet(`rp/${SEASON.id}/${a.uid}`, { auth: a.id }); P.skew = back.e - (t0 + Date.now()) / 2;
    P.srv = back; P.x = back.x; P.pend -= d; saveP(); refresh();
  } catch (e) { console.warn('[race pass] XP refusée', e.message || e); try { const a = await API.token(); P.srv = await API.dbGet(`rp/${SEASON.id}/${a.uid}`, { auth: a.id }); if (P.srv) P.x = P.srv.x; } catch (er) {} }
  P.busy = false;
  if (P.pend > 0) { clearTimeout(P.ft); P.ft = setTimeout(flushXP, 2000); }
}

// ======================= Réclamer une récompense =======================
const W = E.W;
function grantLocal(r) {
  if (r.t === 'boost') { const st = ls.get('pbStock', {}); st[r.b] = (st[r.b] || 0) + r.q; ls.set('pbStock', st); }
}
async function claim(cl) {
  if (!claimable(cl)) return false;
  const r = reward(cl), had = r.t === 'item' && E.owns(r.id), add = coinsOf(r) + (had ? r.ref : 0);
  if (!API) {
    W.c += add; if (r.t === 'item' && !had) W.inv[r.id] = true; P.cl[cl] = true; grantLocal(r); saveP(); E.save && E.save(); E.refresh && E.refresh(); return true;
  }
  for (let tr = 0; tr < 2; tr++) {
    for (let i = 0; i < 40 && W.busy; i++) await new Promise(res => setTimeout(res, 250)); // un gain de speedcoins est en cours d'écriture
    const w = W.srv; if (!w) { E.toast && E.toast('Race pass hors ligne pour le moment. Réessaie dans un instant.'); return false; }
    try {
      const a = await API.token();
      const patch = { [`wal/${a.uid}`]: { c: w.c + add, e: w.e, w: w.w, s: w.s, k: 'pass', i: cl }, [`rc/${SEASON.id}/${a.uid}/${cl}`]: true };
      if (r.t === 'item' && !had) patch[`inv/${a.uid}/${r.id}`] = true;
      await API.http(`${API.DB}/.json?auth=${a.id}${API.NS}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
      W.srv = Object.assign({}, w, { c: w.c + add, k: 'pass', i: cl }); W.c = W.srv.c; if (r.t === 'item' && !had) W.inv[r.id] = true;
      P.cl[cl] = true; grantLocal(r); saveP(); E.save && E.save(); E.refresh && E.refresh(); return true;
    } catch (e) {
      console.warn('[race pass] réclamation refusée', e.message || e);
      if (E.reload) await E.reload(); await loadRemote();
      if (P.cl[cl]) return false;
    }
  }
  E.toast && E.toast('Le serveur a refusé la récompense. Réessaie.');
  return false;
}
async function claimAll() { let n = 0; for (const cl of CLAIMS) if (claimable(cl) && await claim(cl)) n++; return n; }

// ======================= Bonus temporaires =======================
function boostState() { return Object.assign({ xpUntil: 0, grip: 0, couple: 0 }, ls.get('pbAct', {})); }
function activate(b) {
  const st = ls.get('pbStock', {}); if (!(st[b] > 0)) return false; const a = boostState();
  if (b === 'xp2') a.xpUntil = Math.max(Date.now(), a.xpUntil) + BOOSTS.xp2.ms; else a[b] += BOOSTS[b].races;
  st[b]--; ls.set('pbStock', st); ls.set('pbAct', a); return true;
}
const xpMul = () => boostState().xpUntil > Date.now() ? 2 : 1;

// ======================= Quêtes quotidiennes =======================
// Trois quêtes par jour (heure locale), tirées d'après la date. Toutes faites : +300 XP de bonus.
const QUESTS = [
  { id: 'fin3', n: 'Termine 3 courses', goal: 3, xp: 400, ev: r => 1 },
  { id: 'win1', n: 'Gagne une course (IA ou en ligne)', goal: 1, xp: 500, ev: r => r.n > 1 && r.pos === 1 ? 1 : 0 },
  { id: 'pod2', n: 'Monte 2 fois sur le podium', goal: 2, xp: 450, ev: r => r.n > 1 && r.pos <= 3 ? 1 : 0 },
  { id: 'drift20', n: 'Marque 20 000 pts en une session de drift', goal: 1, xp: 500, ev: r => r.mode === 'drift' && r.val >= 20000 ? 1 : 0 },
  { id: 'rally2', n: 'Termine 2 spéciales de rallye', goal: 2, xp: 450, ev: r => r.mode === 'rallye' ? 1 : 0 },
  { id: 'touge2', n: 'Termine 2 descentes de touge', goal: 2, xp: 450, ev: r => r.mode === 'touge' ? 1 : 0 },
  { id: 'course2', n: 'Termine 2 courses de rue ou de circuit', goal: 2, xp: 400, ev: r => r.mode === 'course' ? 1 : 0 },
  { id: 'chrono2', n: 'Fais 2 contre-la-montre', goal: 2, xp: 400, ev: r => r.mode === 'chrono' ? 1 : 0 },
  { id: 'maps3', n: 'Cours sur 3 cartes différentes', goal: 3, xp: 500, ev: (r, q) => { q.m = q.m || []; if (q.m.includes(r.map)) return 0; q.m.push(r.map); return 1; } },
  { id: 'cats2', n: 'Pilote 2 catégories de voitures différentes', goal: 2, xp: 450, ev: (r, q) => { q.m = q.m || []; if (q.m.includes(r.cat)) return 0; q.m.push(r.cat); return 1; } },
  { id: 'multi1', n: 'Termine une course en ligne', goal: 1, xp: 600, ev: r => r.multi ? 1 : 0, on: 1 },
  { id: 'ranked1', n: 'Joue une course classée', goal: 1, xp: 600, ev: r => r.ranked ? 1 : 0, on: 1 }
];
const ALL_BONUS = 300;
const dayKey = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return (n ^ (n >>> 15)) >>> 0; }
function todays() {
  const k = dayKey(); let st = ls.get('pq', null);
  if (!st || st.d !== k) {
    const pool = QUESTS.slice(), pick = []; let h = hash(k);
    while (pick.length < 3) { h = hash(h + 7); const q = pool.splice(h % pool.length, 1)[0]; if (q.on && pick.some(p => QUESTS.find(x => x.id === p).on)) continue; pick.push(q.id); }
    st = { d: k, q: pick.map(id => ({ id, p: 0, done: false })), all: false }; ls.set('pq', st);
  }
  return st;
}
function questEvent(r) {
  const st = todays(), done = [];
  for (const q of st.q) { if (q.done) continue; const Q = QUESTS.find(x => x.id === q.id); if (!Q) continue;
    q.p = Math.min(Q.goal, q.p + Q.ev(r, q)); if (q.p >= Q.goal) { q.done = true; done.push(Q); } }
  let xp = done.reduce((s, Q) => s + Q.xp, 0), all = false;
  if (!st.all && st.q.every(q => q.done)) { st.all = true; all = true; xp += ALL_BONUS; }
  ls.set('pq', st); return { done, all, xp };
}
function untilMidnight() { const d = new Date(), m = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); const s = Math.max(0, (m - d) / 1000); return `${Math.floor(s / 3600)} h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}`; }

// ======================= Styles =======================
const css = document.createElement('style');
css.textContent = `
#sHome .hb.pass{--acc:#ff7a1a;background:linear-gradient(90deg,rgba(255,122,26,.18),#26282e 62%);position:relative}
#sHome .hb.pass .rpN{position:absolute;right:12px;top:10px;background:#e8322b;color:#fff;border-radius:999px;font:700 13px Barlow,sans-serif;padding:1px 9px;display:none}
#sHome .hb.pass .rpN.on{display:block}
.rpLv{display:inline-grid;place-items:center;width:56px;height:56px;border-radius:12px;transform:rotate(45deg);background:linear-gradient(135deg,#ff9a3c,#e8322b);box-shadow:0 0 18px rgba(255,122,26,.5)}
.rpLv b{transform:rotate(-45deg);font:800 italic 26px/1 "Barlow Condensed",sans-serif;color:#fff}
#oPass{z-index:22}
#oPass .box{width:min(1180px,100%);max-height:94vh;border-top-color:#ff7a1a;gap:14px;background:radial-gradient(120% 80% at 0% 0%,rgba(255,122,26,.12),transparent 60%),var(--bg)}
.rpHead{display:grid;grid-template-columns:auto 1fr auto;gap:6px 18px;align-items:center}
.rpHead h2{font:800 italic 46px/0.95 "Barlow Condensed",sans-serif;margin:0}.rpHead h2 small{display:block;font:600 15px Barlow,sans-serif;color:#ff9a3c;letter-spacing:.06em;text-transform:uppercase}
.rpXP{grid-column:2;display:grid;gap:4px}.rpXP .bar{height:12px;border-radius:6px;background:#2a2c33;overflow:hidden}.rpXP .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff7a1a,#ffcc33);transition:width .5s}
.rpXP small{color:var(--mute)}
.rpBuy{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.rpBuy .prem{background:linear-gradient(90deg,#ffcc33,#ff9a3c);color:#241400;border:0;font-weight:800}
.rpBuy .prem.conf{background:#e8322b;color:#fff}.rpOwn{font:800 italic 22px "Barlow Condensed",sans-serif;color:#ffcc33;align-self:center}
.rpMain{display:grid;grid-template-columns:1fr 300px;gap:14px;min-height:0}
@media (max-width:900px){.rpMain{grid-template-columns:1fr}.rpHead{grid-template-columns:auto 1fr}.rpBuy{grid-column:1/-1;justify-content:flex-start}}
.rpTrackW{overflow-x:auto;overflow-y:hidden;padding-bottom:8px;scrollbar-width:thin}
.rpTrack{display:grid;grid-auto-flow:column;grid-auto-columns:112px;grid-template-rows:26px 150px 150px;gap:6px 8px;padding:2px 2px 4px 88px;position:relative}
.rpRowL{position:absolute;left:0;width:80px;font:800 italic 18px/1.1 "Barlow Condensed",sans-serif;color:var(--mute);display:grid;align-content:center;height:150px}
.rpRowL.f{top:34px}.rpRowL.p{top:190px;color:#ffcc33}
.rpT{font:800 italic 18px "Barlow Condensed",sans-serif;text-align:center;color:var(--mute);border-bottom:3px solid #2a2c33}
.rpT.ok{color:#ff9a3c;border-color:#ff7a1a}.rpT.cur{color:#fff;border-color:#fff}
.rpC{border-radius:8px;background:#1d1f24;border:1px solid var(--line);display:grid;grid-template-rows:1fr auto;padding:8px;gap:4px;text-align:center;position:relative;cursor:default;overflow:hidden}
.rpC.p{background:linear-gradient(160deg,#2c2613,#1d1f24 70%);border-color:rgba(255,204,51,.3)}
.rpC .ic{display:grid;place-items:center;min-height:0}.rpC .ic svg{width:52px;height:52px}
.rpC .nm{font:600 12.5px/1.2 Barlow,sans-serif}.rpC .nm small{display:block;color:var(--mute);font-weight:400;font-size:11px}
.rpC.lock{opacity:.45}.rpC.plock::after{content:"🔒";position:absolute;top:4px;right:6px;font-size:13px}
.rpC.can{cursor:pointer;border-color:#ffcc33;box-shadow:0 0 0 1px #ffcc33,0 0 18px rgba(255,204,51,.45);animation:rpGlow 1.4s ease-in-out infinite}
.rpC.can::before{content:"RÉCUPÉRER";position:absolute;left:0;right:0;bottom:0;background:#ffcc33;color:#241400;font:800 11px Barlow,sans-serif;padding:2px 0}
.rpC.got::after{content:"✓";position:absolute;top:3px;right:7px;color:#7fe0a8;font-weight:800}
.rpC.got{opacity:.75}
@keyframes rpGlow{50%{box-shadow:0 0 0 1px #ffcc33,0 0 28px rgba(255,204,51,.75)}}
.rpSide{display:grid;gap:10px;align-content:start}
.rpPanel{background:#1d1f24;border:1px solid var(--line);border-radius:8px;padding:12px;display:grid;gap:8px}
.rpPanel h3{font:800 italic 24px/1 "Barlow Condensed",sans-serif;margin:0;display:flex;align-items:baseline;gap:8px}.rpPanel h3 small{font:400 12px Barlow,sans-serif;color:var(--mute);margin-left:auto}
.rpQ{display:grid;gap:3px}.rpQ span{font-size:14px}.rpQ .bar{height:6px;border-radius:3px;background:#2a2c33;overflow:hidden}.rpQ .bar i{display:block;height:100%;background:#5ad1ff}
.rpQ.done span{color:#7fe0a8}.rpQ.done .bar i{background:#7fe0a8}.rpQ small{color:var(--mute);font-size:12px}
.rpBo{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;font-size:14px}.rpBo i{width:12px;height:12px;border-radius:50%;background:var(--c);box-shadow:0 0 8px var(--c)}
.rpBo small{display:block;color:var(--mute);font-size:12px}.rpBo button{min-height:32px;padding:2px 10px;font-size:13px}
.rpEarn{display:grid;gap:4px;background:linear-gradient(90deg,rgba(255,122,26,.18),transparent);border-left:4px solid #ff7a1a;border-radius:4px;padding:8px 12px;margin-top:6px}
.rpEarn b{font:800 italic 26px "Barlow Condensed",sans-serif;color:#ff9a3c}.rpEarn small{color:var(--mute)}.rpEarn .bar{height:6px;border-radius:3px;background:#2a2c33;overflow:hidden}.rpEarn .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff7a1a,#ffcc33)}
.rpEarn .q{color:#7fe0a8;font-size:14px}
`;
document.head.appendChild(css);

// ======================= Icônes =======================
const svgI = (body, col = '#fff') => `<svg viewBox="0 0 48 48" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const COINI = () => (E.COIN || '').replace('class="scI"', 'class="scI" style="width:52px;height:52px;margin:0"');
const ICO = {
  wrench: svgI('<path d="M30 8a9 9 0 0 0-8.5 12L9 32.5a3.5 3.5 0 0 0 5 5L26.5 25A9 9 0 0 0 38 16l-5.5 5.5-5-1-1-5L32 10a9 9 0 0 0-2-2z"/>', '#c9d3e0'),
  bolt: c => svgI('<path d="M27 4L11 27h11l-2 17 17-24H26z" fill="' + c + '" fill-opacity=".25"/>', c),
  garage: svgI('<path d="M6 20L24 8l18 12v20H6z" fill="#ffcc33" fill-opacity=".12"/><path d="M13 40V26h22v14M13 31h22M13 36h22"/>', '#ffcc33'),
  paint: c => svgI(`<path d="M10 34c0-6 6-8 6-14a8 8 0 0 1 16 0c0 6 6 8 6 14a14 6 0 0 1-28 0z" fill="${c}" fill-opacity=".85"/>`, '#fff'),
  rim: c => svgI(`<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="4" fill="${c}"/>${[0, 72, 144, 216, 288].map(a => `<path d="M24 24L${24 + 14 * Math.cos(a * Math.PI / 180)} ${24 + 14 * Math.sin(a * Math.PI / 180)}" stroke="${c}"/>`).join('')}`, '#ddd'),
  wing: svgI('<path d="M6 16h36l-4 6H10z" fill="#9aa4b2" fill-opacity=".35"/><path d="M14 22v12M34 22v12M10 34h28"/>', '#cfd6e0'),
  kit: svgI('<path d="M4 30l6-9h10l5-6h10l7 8 2 7z" fill="#ff7a1a" fill-opacity=".2"/><circle cx="14" cy="32" r="4.5"/><circle cx="36" cy="32" r="4.5"/>', '#ff9a3c'),
  livery: svgI('<rect x="6" y="12" width="36" height="24" rx="3"/>' + Array.from({ length: 12 }, (_, i) => `<rect x="${6 + (i % 6) * 6}" y="${12 + Math.floor(i / 6) * 12 + ((i % 2) ? 0 : 6)}" width="6" height="6" fill="#fff" stroke="none"/>`).join(''), '#fff'),
  aura: c => `<svg viewBox="0 0 48 48"><defs><radialGradient id="rg${c.slice(1)}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset=".55" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><circle cx="24" cy="24" r="22" fill="url(#rg${c.slice(1)})"/><path d="M12 28l4-6h12l5 5 4 1v3H12z" fill="#15161a"/></svg>`
};
const COSCOL = { cos_paint_holo: '#b8f3ff', cos_paint_magma: '#ff4a1f', cos_paint_chromenoir: '#5c6068', cos_rim_turbine: '#c9d3e0', cos_rim_or: '#ffcc33' };
function tuName(id) { const m = /^tu_([a-z0-9]+)_([a-z_]+?)(\d)$/.exec(id); const T = window.Tuning; const s = T && T.SLOTS.find(x => x.id === m[2]); const l = s && s.lv[+m[3] - 1];
  return { n: l ? l.nom : 'Pièce de tuning', s: m[1][0].toUpperCase() + m[1].slice(1) + ' · ' + (s ? s.nom + ' niv. ' + m[3] : '') }; }
function look(r) { // { ic, n, s }
  if (r.t === 'coins') return { ic: COINI(), n: nf(r.n), s: 'speedcoins' };
  if (r.t === 'boost') { const b = BOOSTS[r.b]; return { ic: ICO.bolt(b.col), n: b.n + (r.q > 1 ? ' ×' + r.q : ''), s: b.ms ? '1 h · bonus' : b.races + ' courses · bonus' }; }
  const id = r.id, X = window.Custo;
  if (id.startsWith('aura_')) { const a = E.AURAS.find(x => 'aura_' + x.id === id); return { ic: ICO.aura(a ? a.col : '#fff'), n: 'Aura ' + (a ? a.name : ''), s: 'exclusive' }; }
  if (id.startsWith('tu_')) { const t = tuName(id); return { ic: ICO.wrench, n: t.n, s: t.s }; }
  if (id.startsWith('gar_')) return { ic: ICO.garage, n: COSN[id] || 'Style de garage', s: 'garage' };
  if (id.startsWith('cos_')) {
    let name = COSN[id] || id, sw = ''; try { if (X && X.label) name = X.label(id) || name; if (X && X.swatch) sw = X.swatch(id) || ''; } catch (e) {}
    const type = id.split('_')[1], col = COSCOL[id] || '#ffcc33';
    const ic = sw || (type === 'paint' ? ICO.paint(col) : type === 'rim' ? ICO.rim(col) : type === 'wing' ? ICO.wing : type === 'kit' ? ICO.kit : ICO.livery);
    return { ic, n: name, s: 'esthétique' };
  }
  return { ic: ICO.wrench, n: id, s: '' };
}

// ======================= Bouton d'accueil =======================
const home = $('sHome');
let hb = null;
if (home) {
  hb = document.createElement('button'); hb.className = 'hb pass'; hb.id = 'hPass';
  hb.innerHTML = `<span class="rpLv" style="grid-row:span 2;width:44px;height:44px;margin:6px"><b id="hPassLv" style="font-size:22px">0</b></span><h3>RACE PASS</h3><p id="hPassP">Saison ${SEASON.n} · ${esc(SEASON.name)}</p><span class="rpN" id="hPassN"></span>`;
  const big = home.querySelector('.big2'); big && big.appendChild(hb);
  hb.onclick = () => open();
}

// ======================= Fenêtre du pass =======================
const ov = document.createElement('div'); ov.className = 'over'; ov.id = 'oPass';
ov.innerHTML = `<div class="box"><div class="rpHead">
  <span class="rpLv"><b id="rpLv">0</b></span>
  <h2><small>Race pass · Saison ${SEASON.n}</small>${esc(SEASON.name)}</h2>
  <div class="rpBuy" id="rpBuy"></div>
  <div class="rpXP"><div class="bar"><i id="rpBar"></i></div><small id="rpXPt"></small></div>
</div>
<div class="rpMain"><div style="min-width:0;display:grid;gap:8px;align-content:start">
  <div class="rpTrackW" id="rpTW"><div class="rpTrack" id="rpTrack"></div></div>
  <div class="row" style="gap:8px"><button id="rpAll">Tout récupérer</button><span class="tag" id="rpHint" style="font-size:13px;flex:1"></span><button class="go" id="rpClose">Fermer</button></div>
</div><div class="rpSide" id="rpSide"></div></div></div>`;
document.body.appendChild(ov);
$('rpClose').onclick = () => ov.classList.remove('on');
ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('on'); });
$('rpAll').onclick = async () => { const b = $('rpAll'); b.disabled = true; const n = await claimAll(); b.disabled = false; if (n) E.toast && E.toast(`${n} récompense${n > 1 ? 's' : ''} récupérée${n > 1 ? 's' : ''} !`); render(); };
function open() { ov.classList.add('on'); render(true); if (API) loadRemote(); }

function render(scroll) {
  const x = xpAll(), lv = level(x), inTier = lv >= TIERS ? XP_TIER : x - lv * XP_TIER, prem = premium(), cur = lv + 1;
  $('rpLv').textContent = lv;
  $('rpBar').style.width = (inTier / XP_TIER * 100).toFixed(1) + '%';
  const days = Math.max(0, Math.ceil((SEASON.end - Date.now()) / DAY_MS));
  $('rpXPt').innerHTML = (lv >= TIERS ? 'Pass terminé, bravo !' : `${nf(inTier)} / ${nf(XP_TIER)} XP vers le palier ${cur}`) + ` · ${nf(x)} XP au total` + (P.pend > 0 ? ` (${nf(P.pend)} en cours d’envoi)` : '') + ` · ${live() ? 'fin de saison dans ' + days + ' jour' + (days > 1 ? 's' : '') : 'saison terminée'}` + (xpMul() > 1 ? ' · <b style="color:#5ad1ff">XP ×2 actif</b>' : '');
  $('rpBuy').innerHTML = prem ? `<span class="rpOwn">★ PREMIUM</span>` : `<button class="prem" id="rpPrem">Passer Premium · ${E.sc ? E.sc(PASS_PRICE) : nf(PASS_PRICE) + ' speedcoins'}</button><button disabled title="Paiement par carte bientôt disponible">${PASS_EUR} · bientôt</button>`;
  if (!prem) $('rpPrem').onclick = async () => { const b = $('rpPrem');
    if (W.c < PASS_PRICE) { E.toast && E.toast(`Il te manque ${nf(PASS_PRICE - W.c)} speedcoins pour le pass Premium.`); return; }
    if (!b.classList.contains('conf')) { b.classList.add('conf'); b.textContent = 'Confirmer l’achat ?'; return; }
    b.disabled = true; if (await E.buy(PASS_ITEM)) { E.toast && E.toast('Race pass Premium débloqué ! Toutes les cases dorées sont à toi.'); } render(); refresh(); };
  // piste
  let h = `<div class="rpRowL f">GRATUIT</div><div class="rpRowL p">PREMIUM ★</div>`;
  for (let t = 1; t <= TIERS; t++) h += `<div class="rpT ${t <= lv ? 'ok' : ''} ${t === cur ? 'cur' : ''}" style="grid-column:${t};grid-row:1">${t}</div>`;
  for (const [row, tab, k] of [[2, FREE, 'f'], [3, PREM, 'p']]) for (let t = 1; t <= TIERS; t++) {
    const r = tab[t], cl = k + t; if (!r) { h += `<div style="grid-column:${t};grid-row:${row}"></div>`; continue; }
    const L = look(r), got = !!P.cl[cl], can = claimable(cl), lock = t > level(P.x), pl = k === 'p' && !prem;
    const owned = r.t === 'item' && !got && E.owns(r.id);
    h += `<div class="rpC ${k === 'p' ? 'p' : ''} ${got ? 'got' : can ? 'can' : lock ? 'lock' : ''} ${pl && !got ? 'plock' : ''}" data-cl="${cl}" style="grid-column:${t};grid-row:${row}" title="${esc(L.n)}${owned ? ' (déjà possédé : tu recevras ' + r.ref + ' speedcoins à la place)' : ''}"><div class="ic">${L.ic}</div><div class="nm">${esc(L.n)}<small>${esc(L.s)}</small></div></div>`;
  }
  $('rpTrack').innerHTML = h;
  for (const el of $('rpTrack').querySelectorAll('.rpC.can')) el.onclick = async () => { el.classList.remove('can'); if (await claim(el.dataset.cl)) { const L = look(reward(el.dataset.cl)); E.toast && E.toast('Récupéré : ' + esc(L.n)); } render(); };
  const n = nClaimable(); $('rpAll').disabled = !n; $('rpAll').textContent = n ? `Tout récupérer (${n})` : 'Tout récupérer';
  $('rpHint').textContent = prem ? 'Clique sur une case qui brille pour la récupérer.' : 'Les cases dorées sont réservées au pass Premium. Ce que tu as déjà atteint se débloque dès l’achat.';
  if (scroll) { const tw = $('rpTW'); tw.scrollLeft = Math.max(0, (cur - 3) * 120); }
  // quêtes + bonus
  const st = todays();
  let s = `<div class="rpPanel"><h3>Quêtes du jour <small>nouvelles dans ${untilMidnight()}</small></h3>` + st.q.map(q => { const Q = QUESTS.find(x => x.id === q.id); if (!Q) return '';
    return `<div class="rpQ ${q.done ? 'done' : ''}"><span>${q.done ? '✓ ' : ''}${esc(Q.n)}</span><div class="bar"><i style="width:${q.p / Q.goal * 100}%"></i></div><small>${q.p} / ${Q.goal} · +${Q.xp} XP</small></div>`; }).join('')
    + `<small style="color:var(--mute)">${st.all ? '✓ Bonus des 3 quêtes récupéré' : 'Les 3 quêtes faites : +' + ALL_BONUS + ' XP de bonus'}</small></div>`;
  const stock = ls.get('pbStock', {}), act = boostState();
  s += `<div class="rpPanel"><h3>Bonus temporaires</h3>` + Object.entries(BOOSTS).map(([k, b]) => {
    const on = k === 'xp2' ? (act.xpUntil > Date.now() ? Math.ceil((act.xpUntil - Date.now()) / 60000) + ' min restantes' : '') : act[k] ? act[k] + ' course' + (act[k] > 1 ? 's' : '') + ' restante' + (act[k] > 1 ? 's' : '') : '';
    return `<div class="rpBo" style="--c:${b.col}"><i></i><div>${b.n} · ${stock[k] || 0} en stock<small>${on ? '<b style="color:' + b.col + '">Actif : ' + on + '</b>' : esc(b.d)}</small></div><button data-bo="${k}" ${stock[k] > 0 ? '' : 'disabled'}>Activer</button></div>`; }).join('')
    + `</div><div class="rpPanel"><h3>Gagner de l’XP</h3><small style="color:var(--mute);font-size:13px;line-height:1.4">Chaque course terminée : 150 à 400 XP selon ta place, ton chrono ou ton score (+25 % en ligne, +15 % en classé). Quêtes du jour : 400 à 600 XP chacune. ${nf(XP_TIER)} XP par palier.</small></div>`;
  $('rpSide').innerHTML = s;
  for (const b of $('rpSide').querySelectorAll('[data-bo]')) b.onclick = () => { if (activate(b.dataset.bo)) E.toast && E.toast(BOOSTS[b.dataset.bo].n + ' activé !'); render(); };
}
function refresh() {
  const lv = level(xpAll()), n = nClaimable();
  if ($('hPassLv')) $('hPassLv').textContent = lv;
  if ($('hPassN')) { $('hPassN').textContent = n + ' à récupérer'; $('hPassN').classList.toggle('on', n > 0); }
  if ($('hPassP')) $('hPassP').textContent = `Saison ${SEASON.n} · palier ${lv}/${TIERS}${premium() ? ' · Premium ★' : ''}`;
  if (ov.classList.contains('on')) render();
}

// ======================= Branchement sur la course (via les points d'accroche d'eco.js) =======================
const H = window.ECOH, RS = { ranked: false, multi: false, cat: '', paid: 0, id: 0 };
if (H) {
  const oRace = H.race, oResult = H.result;
  H.race = function (cars, player, mode, map) {
    const aiRanked = !!(E.M && E.M.aiRace);
    const r = oRace.apply(this, arguments);
    RS.id++; RS.multi = cars.some(c => c.remote); RS.ranked = aiRanked || (RS.multi && document.body.classList.contains('mmRoom') && E.M && E.M.k === 'r');
    RS.cat = player && player.spec ? player.spec.cat : '';
    // bonus temporaires (grip / couple) : décomptés à chaque départ
    try {
      const a = boostState();
      if (a.grip > 0 && player) { player.TMU *= 1 + BOOSTS.grip.pct / 100; a.grip--; }
      if (a.couple > 0 && player && player.engineTorque) { const e0 = player.engineTorque, m = 1 + BOOSTS.couple.pct / 100; player.engineTorque = function (rpm, thr) { const t = e0.call(this, rpm, thr); return t > 0 ? t * m : t; }; a.couple--; }
      ls.set('pbAct', a);
    } catch (e) { console.warn(e); }
    return r;
  };
  H.result = function (mode, map, p, order, val) {
    const r = oResult.apply(this, arguments);
    try { if (RS.paid !== RS.id && p && p.done) { RS.paid = RS.id; passResult(mode, map, p, order, val); } } catch (e) { console.warn('[race pass]', e); }
    return r;
  };
}
function passResult(mode, map, p, order, val) {
  if (!live()) return;
  let ord = order; if (mode.id === 'drift' && order.length > 1) ord = order.slice().sort((a, b) => (b === p ? val : b.netScore || 0) - (a === p ? val : a.netScore || 0));
  const n = ord.length, pos = ord.indexOf(p) + 1;
  let s;
  if (n > 1) s = (n - pos) / (n - 1); else if (mode.id === 'drift') s = clamp(val / 40000, 0, 1); else s = 0.5;
  let xp = 150 + Math.round(s * 250 / 5) * 5;
  if (mode.id === 'libre') xp *= 0.5; /*LIBRE-XP*/
  if (RS.multi) xp *= 1.25; if (RS.ranked) xp *= 1.15;
  const mul = xpMul(); xp = Math.round(xp * mul / 5) * 5;
  const lv0 = level(xpAll());
  const q = questEvent({ mode: mode.id, map: map.id, n, pos, val, cat: RS.cat, multi: RS.multi, ranked: RS.ranked });
  addXP(xp + q.xp);
  const lv1 = level(xpAll()), x = xpAll(), inT = lv1 >= TIERS ? XP_TIER : x - lv1 * XP_TIER;
  const box = document.createElement('div'); box.className = 'rpEarn';
  box.innerHTML = `<div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><b>+${nf(xp + q.xp)} XP</b><small>Race pass · course ${nf(xp)}${mul > 1 ? ' (×2)' : ''}${q.xp ? ' · quêtes ' + nf(q.xp) : ''}</small><span class="spacer" style="flex:1"></span><small>Palier <b style="font-size:18px">${lv1}</b>${lv1 > lv0 ? ' · <b style="color:#ffcc33;font-size:18px">PALIER SUPÉRIEUR !</b>' : ''}</small></div>
    <div class="bar"><i style="width:${(inT / XP_TIER * 100).toFixed(1)}%"></i></div>`
    + q.done.map(Q => `<div class="q">✓ Quête terminée : ${esc(Q.n)} (+${Q.xp} XP)</div>`).join('') + (q.all ? `<div class="q">✓ Les 3 quêtes du jour : +${ALL_BONUS} XP</div>` : '');
  if (lv1 > lv0 && nClaimable()) { const b = document.createElement('button'); b.textContent = 'Voir le Race pass'; b.style.justifySelf = 'start'; b.onclick = () => open(); box.appendChild(b); }
  const eb = $('eBody'); if (eb) { const ec = eb.querySelector('.ecoEarn'); ec && ec.nextSibling ? eb.insertBefore(box, ec.nextSibling) : eb.insertBefore(box, eb.firstChild); }
}

// ======================= Règles Firebase (appelées par ECO.rules()) =======================
function rules() {
  const S = SEASON.id, W_ = `newData.parent().parent().parent().parent().child('wal').child($uid)`;
  const diff = `newData.child('c').val() - data.child('c').val()`, iv = `newData.child('i').val()`;
  const coinExpr = CLAIMS.map(cl => { const r = reward(cl);
    if (r.t === 'item') return `(${iv} === '${cl}' && (${diff} === 0 || (${diff} === ${r.ref} && root.child('inv').child($uid).child('${r.id}').val() === true)))`;
    return `(${iv} === '${cl}' && ${diff} === ${coinsOf(r)})`; }).join(' || ');
  const wal = `(data.exists() && newData.child('k').val() === 'pass' && newData.child('e').val() === data.child('e').val() && newData.child('s').val() === data.child('s').val() && newData.child('w').val() === data.child('w').val()`
    + ` && newData.child('i').isString() && newData.parent().parent().child('rc').child('${S}').child($uid).child(${iv}).val() === true && !root.child('rc').child('${S}').child($uid).child(${iv}).exists() && (${coinExpr}))`;
  const Wi = `newData.parent().parent().parent().child('wal').child($uid)`;
  const items = CLAIMS.map(cl => [cl, reward(cl)]).filter(([, r]) => r.t === 'item');
  const inv = `(newData.val() === true && ${Wi}.child('k').val() === 'pass' && (${items.map(([cl, r]) => `(${Wi}.child('i').val() === '${cl}' && $item === '${r.id}')`).join(' || ')}))`;
  const need = CLAIMS.map(cl => `($cl === '${cl}' && x >= ${+cl.slice(1) * XP_TIER})`).join(' || ').replace(/x >= /g, `root.child('rp').child('${S}').child($uid).child('x').val() >= `);
  const nd = k => `newData.child('${k}').val()`, od = k => `data.child('${k}').val()`;
  const rp = { $s: { $uid: { '.read': 'auth != null && auth.uid === $uid', '.write': 'auth != null && auth.uid === $uid && newData.exists()',
    '.validate': `$s === '${S}' && newData.hasChildren(['x','e','w','s']) && ${nd('e')} === now && now < ${SEASON.end} && ((!data.exists() && ${nd('x')} > 0 && ${nd('x')} <= ${XP_MAX} && ${nd('w')} === ${nd('x')} && ${nd('s')} === now) || (data.exists() && now >= ${od('e')} + ${XP_GAP} && ${nd('x')} > ${od('x')} && ${nd('x')} - ${od('x')} <= ${XP_MAX} && ${nd('w')} <= ${XP_DAY} && ((now < ${od('s')} + ${DAY_MS} && ${nd('s')} === ${od('s')} && ${nd('w')} === ${od('w')} + ${nd('x')} - ${od('x')}) || (now >= ${od('s')} + ${DAY_MS} && ${nd('s')} === now && ${nd('w')} === ${nd('x')} - ${od('x')}))))`,
    x: { '.validate': 'newData.isNumber() && newData.val() % 1 === 0' }, e: { '.validate': 'newData.isNumber()' }, w: { '.validate': 'newData.isNumber()' }, s: { '.validate': 'newData.isNumber()' }, $other: { '.validate': false } } } };
  const rc = { $s: { $uid: { '.read': 'auth != null && auth.uid === $uid', $cl: { '.write': 'auth != null && auth.uid === $uid && newData.exists() && !data.exists()',
    '.validate': `$s === '${S}' && newData.val() === true && ${W_}.child('k').val() === 'pass' && ${W_}.child('i').val() === $cl && ($cl.beginsWith('f') || root.child('inv').child($uid).child('${PASS_ITEM}').val() === true) && (${need})` } } } };
  return { wal, inv, ids: CLAIMS.concat([PASS_ITEM]), items: [[PASS_ITEM, PASS_PRICE]], nodes: { rp, rc } };
}
function priceOf(item) { return item === PASS_ITEM ? PASS_PRICE : null; }

window.RacePass = { SEASON, FREE, PREM, CLAIMS, QUESTS, BOOSTS, P, open, claim, claimAll, addXP, activate, rules, priceOf, level, premium, todays, refresh, reward, xpAll };
refresh(); if (API) loadRemote();
setInterval(() => { if (ov.classList.contains('on')) render(); else refresh(); }, 30000);
addEventListener('custo', () => { if (ov.classList.contains('on')) render(); });
})();
