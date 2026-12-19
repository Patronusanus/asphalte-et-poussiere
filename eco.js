// Asphalte & Poussière : speedcoins, boutique (voitures, auras, boost de grip), accueil Solo / Multi,
// multijoueur classé / non classé avec rangs et recherche d'adversaires (Firebase), IA de ton rang si personne n'est en ligne.
// Version publique : porte-monnaie, inventaire et rang sur Firebase, protégés par les règles (ECO.rules()).
// Version claude.ai (Firebase bloqué) : tout est gardé dans le navigateur.
(() => {
'use strict';
const G = window.__game; if (!G) return;
const { CARS, MODES, MAPS } = G;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ls = { get(k, d) { try { const v = localStorage.getItem('ap_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ap_' + k, JSON.stringify(v)); } catch (e) {} } };
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const nf = n => Math.round(n).toLocaleString('fr-FR');

// ======================= Catalogue =======================
const WELCOME = 10000, EARN_MAX = 300, EARN_GAP = 40000, DAY_MAX = 12000, GAIN_MIN = 100; // fin de course : 100 à 300 selon la performance
// voitures : les 2 moins puissantes de chaque catégorie sont offertes, les autres se paient selon le rapport poids/puissance
const FREE = new Set();
const GD = window.GAME_DATA, CLASSES = GD.CLASSES, clsOf = GD.clsOf; /*CLS-ECO*/
for (const cat of new Set(CARS.map(c => c.cat))) if (cat !== 'fusee') { const k0 = (CLASSES[cat] || [])[0]; CARS.filter(c => c.cat === cat && k0 && c.cls === k0.id).sort((a, b) => a.hp / a.kg - b.hp / b.kg).slice(0, 2).forEach(c => FREE.add(c.id)); }
['brisa', 'kaze', 'mirage', 'lionne', 'sora', 'hachi', 'taiga', 'boreal'].forEach(id => FREE.add(id)); // offertes avant les catégories : le restent
const carPrice = c => FREE.has(c.id) ? 0 : c.price ? c.price : Math.round((300 + c.hp / c.kg * 6000) / 50) * 50;
// b = bonus de l'aura en % : acc (couple moteur), vit (vitesse de pointe, via la traînée), grip (adhérence), frein (force de freinage)
const AURAS = [
  { id: 'eclair', name: 'Éclair bleu', col: '#38b6ff', price: 600, d: 'Un halo électrique qui s’allume quand tu prends de la vitesse.', b: { vit: 4 } },
  { id: 'braise', name: 'Braise', col: '#ff4a1f', price: 600, d: 'La caisse rougeoie comme un moteur chauffé à blanc.', b: { acc: 4 } },
  { id: 'spectre', name: 'Spectre blanc', col: '#e6f3ff', price: 900, d: 'Une silhouette fantôme qui laisse des traînées pâles dans la nuit.', b: { frein: 12 } },
  { id: 'neon', name: 'Néon violet', col: '#b45cff', price: 900, d: 'Néon sous caisse et contour violet, parfait en ville.', b: { grip: 4 } },
  { id: 'jade', name: 'Dragon de jade', col: '#2bff9a', price: 1200, d: 'Une aura verte qui s’embrase dans les épingles.', b: { grip: 4, frein: 8 } },
  { id: 'or', name: 'Roi de la descente', col: '#ffcc33', price: 2000, d: 'Aura dorée et étincelles : on sait qui mène.', spark: 1, b: { acc: 5, grip: 5 } },
  { id: 'prisme', name: 'Prisme', col: '#ff3bd4', price: 3000, d: 'Toutes les couleurs à la fois, qui tournent en continu.', spark: 1, rainbow: 1, b: { acc: 5, vit: 4, grip: 5, frein: 8 } }
];
const BN = { acc: 'Accélération', vit: 'Vitesse max', grip: 'Grip', frein: 'Freinage' };
const RANKED_K = 1; // bonus en classé (Lucas, 2026-12-11 : pleins partout)
const bonusTxt = (b, k = 1) => Object.entries(b).map(([n, v]) => `${BN[n]} +${+(v * k).toFixed(1)} %`);
const GRIP = [{ id: 'grip_1', price: 700, pct: 3 }, { id: 'grip_2', price: 1500, pct: 6 }, { id: 'grip_3', price: 3000, pct: 9 }];
const PACKS = [{ n: 500, e: '0,99 €' }, { n: 1200, e: '1,99 €', b: '+20 %' }, { n: 2600, e: '3,99 €', b: '+30 %' }, { n: 6000, e: '7,99 €', b: '+50 %' }];
const inventoryCars = CARS.concat(GD.CITY_CARS);
function priceOf(item) {
  if (item.startsWith('car_')) { const c = inventoryCars.find(x => 'car_' + x.id === item); return c ? carPrice(c) : null; }
  if (item.startsWith('aura_')) { const a = AURAS.find(x => 'aura_' + x.id === item); return a ? a.price : null; }
  if (item.startsWith('tu_')) return window.Tuning ? window.Tuning.priceOf(item) : null;
  if (item.startsWith('cos_') && window.Custo && window.Custo.priceOf(item) != null) return window.Custo.priceOf(item); /*CUSTO*/
  const g = GRIP.find(x => x.id === item); if (g) return g.price; return window.RacePass ? RacePass.priceOf(item) : null; /*RACE-PASS*/
}
// rangs du multijoueur classé (points de rang « RP »)
const TIERS = [
  { n: 'Bitume', col: '#9aa0a8' }, { n: 'Gravier', col: '#c08a4a' }, { n: 'Chrome', col: '#d7dee8' }, { n: 'Turbo', col: '#2f9fe0' },
  { n: 'Nitro', col: '#b46cff' }, { n: 'Apex', col: '#e8322b' }, { n: 'Légende', col: '#ffcc33' }];
const TIER_W = 200;
function tierOf(rp) { const k = Math.min(TIERS.length - 1, Math.floor(rp / TIER_W)), t = TIERS[k];
  const div = k === TIERS.length - 1 ? '' : [' III', ' II', ' I'][Math.min(2, Math.floor((rp - k * TIER_W) / (TIER_W / 3)))];
  return { k, name: t.n + div, col: t.col, p: k === TIERS.length - 1 ? 1 : (rp - k * TIER_W) / TIER_W }; }
const RANKED_MODES = ['course', 'drift', 'touge', 'rallye'], AI_MODES = ['course', 'touge'];

// ======================= Symbole speedcoin =======================
const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
defs.setAttribute('width', 0); defs.setAttribute('height', 0); defs.style.position = 'absolute';
defs.innerHTML = `<defs><radialGradient id="scG" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff6c2"/><stop offset=".45" stop-color="#ffcc33"/><stop offset="1" stop-color="#c77700"/></radialGradient>
<linearGradient id="scR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset="1" stop-color="#8a4b00"/></linearGradient></defs>`;
document.body.appendChild(defs);
const COIN = `<svg class="scI" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="url(#scR)"/><circle cx="16" cy="16" r="13" fill="url(#scG)"/>
<circle cx="16" cy="16" r="10.6" fill="none" stroke="#9a5a00" stroke-opacity=".45" stroke-width=".8" stroke-dasharray="1.6 1.3"/>
<path d="M3.5 13.2h4.4M2.6 16.4h3.8M3.5 19.6h3.2" stroke="#7a3f00" stroke-width="1.5" stroke-linecap="round"/>
<path d="M23 8.6h-7.4c-3 0-4.9 1.8-4.9 4 0 2.4 1.9 3.3 4.3 3.6l2.2.3c1.1.15 1.6.6 1.6 1.2 0 .8-.8 1.3-2 1.3H9.6l-1.7 3.4h8.2c3.3 0 5.3-1.9 5.3-4.3 0-2.3-1.7-3.3-4.2-3.6l-2.2-.3c-1-.13-1.5-.5-1.5-1.1 0-.7.6-1.2 1.6-1.2h6.2z" fill="#4a2600"/>
<path d="M22.4 9.2h-6.6" stroke="#fff3b0" stroke-width=".7" stroke-linecap="round" opacity=".7"/></svg>`;
const sc = (n, plus) => `<span class="scN">${COIN}${plus && n >= 0 ? '+' : ''}${nf(n)}</span>`;

// ======================= Styles =======================
const css = document.createElement('style');
css.textContent = `
.scI{width:1.15em;height:1.15em;vertical-align:-.22em;margin-right:.22em;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
.scN{white-space:nowrap;font-weight:700;color:#ffd75a}
#scBadge{position:fixed;right:24px;top:86px;z-index:12;display:flex;align-items:center;gap:8px;background:rgba(18,19,23,.85);border:1px solid rgba(255,204,51,.45);border-radius:999px;padding:4px 6px 4px 14px;font:800 italic 22px "Barlow Condensed",sans-serif}
#scBadge .scI{width:26px;height:26px}#scBadge button{min-height:34px;padding:2px 12px;font:700 14px Barlow,sans-serif;border-radius:999px;background:#ffcc33;color:#241400;border:0}
body[data-view=race] #scBadge{display:none}
@media (max-width:760px){#scBadge{top:auto;bottom:12px;right:12px;font-size:18px}}
#sHome .big2{display:grid;gap:12px}
#sHome .hb{display:grid;grid-template-columns:64px 1fr;gap:2px 16px;text-align:left;padding:16px 18px;border-left:5px solid var(--acc,#e8322b);align-items:center}
#sHome .hb svg{grid-row:span 2;width:56px;height:56px;color:var(--acc)}#sHome .hb h3{font-size:40px;line-height:1}#sHome .hb p{margin:0;color:var(--mute);font-size:14px}
#sHome .hb.shop{--acc:#ffcc33;background:linear-gradient(90deg,rgba(255,204,51,.14),#26282e 60%)}
.rkCard{display:grid;grid-template-columns:auto 1fr;gap:2px 14px;align-items:center;background:#202227;border-radius:8px;padding:10px 14px;border-left:4px solid var(--tc,#9aa0a8)}
.rkCard svg{grid-row:span 3;width:54px;height:54px}.rkCard b{font:800 italic 28px/1 "Barlow Condensed",sans-serif;color:var(--tc)}
.rkCard small{color:var(--mute)}.rkBar{height:6px;background:#30323a;border-radius:3px;overflow:hidden}.rkBar i{display:block;height:100%;background:var(--tc)}
.segs{display:grid;grid-template-columns:1fr 1fr;gap:6px}.segs button{font:800 italic 22px "Barlow Condensed",sans-serif}.segs button.sel{background:var(--ink);color:#111}
.mgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.mgrid button{text-align:left;border-left:4px solid var(--acc,#666);padding:8px 12px}.mgrid button.sel{background:#3a3d45;outline:2px solid var(--acc)}
.mgrid button small{display:block;color:var(--mute);font-weight:400;font-size:12px}
#mmStat{background:#202227;border-radius:6px;padding:10px 14px;display:none}#mmStat.on{display:block}
#mmStat .spin{display:inline-block;width:14px;height:14px;border:2px solid #ffcc33;border-right-color:transparent;border-radius:50%;animation:scSpin .8s linear infinite;vertical-align:-2px;margin-right:8px}
@keyframes scSpin{to{transform:rotate(360deg)}}
#rkTop{font-size:14px}#rkTop table{width:100%;border-collapse:collapse}#rkTop td{padding:3px 6px;border-bottom:1px solid var(--line)}#rkTop td:last-child{text-align:right}
body.mmRoom #sNet .ncode,body.mmRoom #nHostSet,body.mmRoom #nStart{display:none!important}
#bNet{display:none}
#oShop .box{width:min(980px,100%);max-height:92vh}
#oShop .shead{display:flex;align-items:center;gap:12px;flex-wrap:wrap}#oShop .shead h2{font-size:42px;flex:1}
#oShop .bal{font:800 italic 30px "Barlow Condensed",sans-serif}
.sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.sitem{background:#202227;border:1px solid var(--line);border-radius:8px;padding:12px;display:grid;gap:6px;align-content:start;position:relative}
.sitem h3{font-size:24px}.sitem p{margin:0;color:var(--mute);font-size:13px}.sitem .chips{display:flex;gap:4px;flex-wrap:wrap;grid-column:auto;margin:0}
.sitem .chip{font-size:12px;background:#2c2f36;border-radius:4px;padding:1px 6px;color:var(--mute)}
.sitem .own{color:#7fe0a8;font-weight:600;font-size:14px}.sitem button.buy{background:#ffcc33;color:#241400;border:0;font-weight:700}
.sitem button.buy.conf{background:#e8322b;color:#fff}.sitem button[disabled]{opacity:.5;cursor:default}
.sitem.eq{outline:2px solid #ffcc33}.sitem .chip.bn{background:#1f3a2a;color:#8ff0b4;font-weight:600}
.aprev{height:86px;border-radius:6px;background:#0c0d10;position:relative;overflow:hidden}
.aprev i{position:absolute;left:50%;top:56%;width:96px;height:30px;margin:-15px 0 0 -48px;border-radius:14px 22px 6px 6px;background:#1b1c20;box-shadow:0 0 14px 4px var(--ac),0 0 40px 8px var(--ac),inset 0 0 8px var(--ac);animation:scPulse 1.6s ease-in-out infinite}
.aprev b{position:absolute;left:8%;right:8%;bottom:10px;height:8px;border-radius:50%;background:var(--ac);filter:blur(6px);opacity:.8}
.aprev s{position:absolute;top:calc(50% + 4px);right:calc(50% + 46px);width:70px;height:2px;background:linear-gradient(90deg,transparent,var(--ac));animation:scStreak 1s linear infinite}
.aprev s+s{top:calc(50% + 12px);animation-delay:.4s;width:50px}
.aprev.rb i,.aprev.rb b,.aprev.rb s{animation:scPulse 1.6s ease-in-out infinite,scHue 3s linear infinite}
@keyframes scPulse{50%{filter:brightness(1.5)}}@keyframes scStreak{from{transform:translateX(30px);opacity:0}50%{opacity:1}to{transform:translateX(-20px);opacity:0}}
@keyframes scHue{to{filter:hue-rotate(360deg)}}
.pack{text-align:center}.pack .big{font-size:40px;color:#ffd75a}.pack .bonus{position:absolute;top:8px;right:8px;background:#e8322b;border-radius:4px;padding:0 6px;font-size:12px;font-weight:700}
#scToast{position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:40;background:#202227;border:1px solid #ffcc33;border-radius:8px;padding:10px 18px;font-weight:600;display:none;box-shadow:0 6px 24px rgba(0,0,0,.5)}
#scToast.on{display:block}
.ecoEarn{display:flex;gap:10px;flex-wrap:wrap;align-items:center;background:linear-gradient(90deg,rgba(255,204,51,.18),transparent);border-left:4px solid #ffcc33;border-radius:4px;padding:8px 12px}
.ecoEarn .scN{font:800 italic 30px "Barlow Condensed",sans-serif}.ecoEarn small{color:var(--mute)}
#ecoLock{display:none;align-items:center;gap:10px;flex-wrap:wrap;background:#202227;border-left:4px solid #ffcc33;border-radius:6px;padding:8px 12px}
.shCats{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 2px}.shCats button.sel{background:var(--acc,#e8322b);color:#fff}
h3.shCls{margin:14px 0 8px;font:800 italic 24px "Barlow Condensed",sans-serif;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}h3.shCls small{font:400 13px Barlow,sans-serif;color:var(--mute)}h3.shCls .lockR{font:600 14px Barlow,sans-serif;margin-left:auto}
#ecoLock.on{display:flex}#ecoLock button{background:#ffcc33;color:#241400;border:0;font-weight:700}
`;
document.head.appendChild(css);
const toastEl = document.createElement('div'); toastEl.id = 'scToast'; document.body.appendChild(toastEl);
let toastT = 0;
function toast(h, ms = 2600) { toastEl.innerHTML = h; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms); }

// ======================= Porte-monnaie =======================
// Firebase (version publique) : wal/<uid> = { c solde, e dernier gain (horodatage serveur), w gagné dans la fenêtre de 24 h,
// s début de la fenêtre, k type d'écriture (init | earn | buy), i objet acheté } ; inv/<uid>/<objet> = true.
const LB = window.LB, API = LB && LB.on && LB.api ? LB.api : null;
const W = { c: 0, inv: {}, ready: false, srv: null, skew: 0, pend: 0, busy: false };
const local = ls.get('eco', null) || { c: WELCOME, inv: {}, pend: 0 };
function saveLocal() { local.c = W.c; local.inv = W.inv; local.pend = W.pend; ls.set('eco', local); }
W.c = local.c; W.inv = local.inv || {}; W.pend = local.pend || 0;
const owns = item => !!W.inv[item] || (item.startsWith('car_') && FREE.has(item.slice(4)));
async function dbPatch(obj) { const a = await API.token(); return API.http(`${API.DB}/.json?auth=${a.id}${API.NS}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj) }); }
async function loadRemote() {
  if (!API) { W.ready = true; refresh(); return; }
  try {
    const a = await API.token(), t0 = Date.now();
    let [w, inv] = await Promise.all([API.dbGet(`wal/${a.uid}`, { auth: a.id }), API.dbGet(`inv/${a.uid}`, { auth: a.id })]);
    if (!w) { await API.dbPut(`wal/${a.uid}`, { c: WELCOME, e: 0, w: 0, s: { '.sv': 'timestamp' }, k: 'init' }); w = await API.dbGet(`wal/${a.uid}`, { auth: a.id }); W.skew = w.s - (t0 + Date.now()) / 2; }
    W.srv = w; W.c = w.c; W.inv = inv || {}; W.ready = true; saveLocal(); refresh();
    if (W.pend > 0) flushEarn();
  } catch (e) { console.warn('[speedcoins]', e.message || e); W.ready = true; W.offline = true; refresh(); setTimeout(loadRemote, 30000); }
}
function earn(n) { // les gains passent par une file : une écriture serveur au plus toutes les 40 s, 250 max
  n = Math.round(n); if (!(n > 0)) return;
  if (!API) { W.c += n; saveLocal(); refresh(); return; }
  W.pend += n; saveLocal(); refresh(); flushEarn();
}
async function flushEarn() {
  if (!API || W.busy || !W.srv || W.pend <= 0) return;
  const w = W.srv, now = Date.now() + W.skew, wait = w.e + EARN_GAP + 1500 - now;
  if (wait > 0) { clearTimeout(W.ft); W.ft = setTimeout(flushEarn, wait); return; }
  const fresh = now >= w.s + 86400000 + 5000, near = Math.abs(now - (w.s + 86400000)) < 5000;
  if (near) { clearTimeout(W.ft); W.ft = setTimeout(flushEarn, 11000); return; }
  const left = fresh ? DAY_MAX : DAY_MAX - w.w; if (left <= 0) { clearTimeout(W.ft); W.ft = setTimeout(flushEarn, w.s + 86400000 + 6000 - now); return; }
  const d = Math.min(W.pend, EARN_MAX, left);
  W.busy = true;
  try {
    const a = await API.token(), t0 = Date.now();
    const nw = { c: w.c + d, e: { '.sv': 'timestamp' }, w: fresh ? d : w.w + d, s: fresh ? { '.sv': 'timestamp' } : w.s, k: 'earn' };
    await API.dbPut(`wal/${a.uid}`, nw);
    const back = await API.dbGet(`wal/${a.uid}`, { auth: a.id }); W.skew = back.e - (t0 + Date.now()) / 2;
    W.srv = back; W.c = back.c; W.pend -= d; saveLocal(); refresh();
  } catch (e) { console.warn('[speedcoins] gain refusé', e.message || e); try { const a = await API.token(); W.srv = await API.dbGet(`wal/${a.uid}`, { auth: a.id }); W.c = W.srv.c; } catch (er) {} }
  W.busy = false;
  if (W.pend > 0) { clearTimeout(W.ft); W.ft = setTimeout(flushEarn, 2000); }
}
async function buy(item) {
  const p = priceOf(item); if (p == null || owns(item)) return false;
  if (W.c < p) { toast('Pas assez de speedcoins : il te manque ' + sc(p - W.c)); return false; }
  if (item.startsWith('car_')) { const car = inventoryCars.find(x => 'car_' + x.id === item); if (car && !rankOk(car)) { toast('Catégorie ' + esc(clsOf(car).name) + ' : il faut le rang ' + TIERS[clsOf(car).r].n + ' pour l’acheter.'); return false; } }
  if (!API) { W.c -= p; W.inv[item] = true; saveLocal(); refresh(); return true; }
  if (!W.srv) { toast('Boutique hors ligne pour le moment. Réessaie dans un instant.'); return false; }
  try {
    const a = await API.token(), w = W.srv;
    await dbPatch({ [`wal/${a.uid}`]: { c: w.c - p, e: w.e, w: w.w, s: w.s, k: 'buy', i: item }, [`inv/${a.uid}/${item}`]: true });
    W.srv = Object.assign({}, w, { c: w.c - p, k: 'buy', i: item }); W.c = W.srv.c; W.inv[item] = true; saveLocal(); refresh(); return true;
  } catch (e) { console.warn('[boutique]', e.message || e); toast('Achat refusé par le serveur. Réessaie.'); loadRemote(); return false; }
}

// ======================= Rang =======================
// rang requis pour ACHETER dans une catégorie (data.js CLASSES[].r = niveau de rang : 0 Bitume … 6 Légende)
function rankOk(car) { return tierOf(R.rp).k >= (clsOf(car).r || 0); }
function clsLocked(cat, id) { const k = (CLASSES[cat] || []).find(x => x.id === id); if (!k || tierOf(R.rp).k >= k.r) return false; return !CARS.some(c => c.cat === cat && c.cls === id && owns('car_' + c.id)); }
const R = { rp: ls.get('rp', 0), g: ls.get('rpg', 0), st: ls.get('rps', 0), srv: null }; /*CLASSE-SERIE*/
// RP : victoire = 50 (40 minimum), + bonus de série 10 par victoire d'affilée (max +50) → 5 victoires de suite ≥ 300 RP (1,5 rang)
const RP_MAX = 120, RP_WIN_MIN = 40, STREAK_STEP = 10, STREAK_MAX = 50;
const streakBonus = st => Math.min(STREAK_MAX, STREAK_STEP * Math.max(0, st - 1));
async function loadRank() {
  if (!API) return;
  try { const a = await API.token(); const r = await API.dbGet(`rk/${a.uid}`); if (r) { R.srv = r; R.rp = r.r; R.g = r.g; if (typeof r.s === 'number') R.st = r.s; ls.set('rp', R.rp); ls.set('rpg', R.g); ls.set('rps', R.st); } refreshRank(); } catch (e) {}
}
async function addRP(d, st) {
  d = clamp(Math.round(d), -RP_MAX, RP_MAX); const old = R.rp; R.rp = Math.max(0, R.rp + d); R.g++; if (st != null) R.st = st; ls.set('rp', R.rp); ls.set('rpg', R.g); ls.set('rps', R.st); refreshRank();
  if (!API) return R.rp - old;
  try { const a = await API.token();
    const e = R.srv ? R.srv.e : 0; const wait = e + 31000 - (Date.now() + W.skew); if (wait > 0) await new Promise(r => setTimeout(r, wait));
    await API.dbPut(`rk/${a.uid}`, { r: R.rp, g: (R.srv ? R.srv.g : 0) + 1, n: API.nick(), s: R.st | 0, e: { '.sv': 'timestamp' } });
    R.srv = await API.dbGet(`rk/${a.uid}`); } catch (e) { console.warn('[rang]', e.message || e); loadRank(); }
  return R.rp - old;
}

// ======================= Accueil Solo / Multi =======================
const ICON = {
  solo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3v6.8M4.6 16.5l5.5-3.2M19.4 16.5l-5.5-3.2"/></svg>',
  multi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l3-6h5l2 3h5l3 3"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/><path d="M8 7l2-3 2 3M14 6l2-3 2 3"/></svg>',
  shop: COIN.replace('class="scI"', 'class="scI" style="width:56px;height:56px;margin:0"')
};
const home = document.createElement('section'); home.className = 'screen'; home.id = 'sHome';
home.innerHTML = `<div class="side">
  <div class="logobar"><i></i>Garage · Saison 1</div>
  <h1 class="logo">ASPHALTE<br><span>&amp; POUSSIÈRE</span></h1>
  <p class="tag">Course, drift, touge et rallye. Seul contre l’IA ou en ligne contre de vrais pilotes.</p>
  <div class="big2">
    <button class="hb" id="hSolo" style="--acc:#e8322b">${ICON.solo}<h3>SOLO</h3><p>Tous les modes contre l’IA ou le chrono. Gagne des speedcoins.</p></button>
    <button class="hb" id="hMulti" style="--acc:#2f9fe0">${ICON.multi}<h3>MULTIJOUEUR</h3><p>Classé ou non classé, tous les modes en ligne. Monte en grade.</p></button>
    <button class="hb shop" id="hShop">${ICON.shop}<h3>BOUTIQUE</h3><p>Voitures plus performantes et auras qui boostent ta conduite.</p></button>
  </div>
  <div class="spacer"></div>
  <div class="row"><button id="hOpts">Options</button><button id="hKeys">Commandes</button></div>
</div>`;
document.body.insertBefore(home, $('sMain'));
const badge = document.createElement('div'); badge.id = 'scBadge'; badge.innerHTML = `${COIN}<span id="scBal">0</span><button id="scShopB">Boutique</button>`; document.body.appendChild(badge);
$('scShopB').onclick = () => openShop(); $('hShop').onclick = () => openShop();
$('hSolo').onclick = () => G.show('sMain');
$('hMulti').onclick = () => openMulti();
$('hOpts').onclick = () => $('bOpts').click(); $('hKeys').onclick = () => $('bKeys').click();
// retour vers l'accueil depuis le menu Solo
{ const row = $('sMain').querySelector('.row'); const b = document.createElement('button'); b.textContent = 'Retour'; b.onclick = () => G.show('sHome'); row.insertBefore(b, row.firstChild); }

// ======================= Écran Multijoueur =======================
const sm = document.createElement('section'); sm.className = 'screen'; sm.id = 'sMulti';
sm.innerHTML = `<div class="side">
  <div class="crumbs"><span>En ligne</span></div>
  <h2 style="font-size:44px">Multijoueur</h2>
  <div class="segs" id="mSeg"><button data-k="r" class="sel">CLASSÉ</button><button data-k="u">NON CLASSÉ</button></div>
  <div id="mRank"></div>
  <p class="tag" id="mDesc" style="font-size:14px"></p>
  <div class="mgrid" id="mModes"></div>
  <div class="row"><span class="tag" style="font-size:14px">Ta voiture :</span><b id="mCar" style="flex:1"></b><button id="mCarB">Changer</button></div>
  <div id="mmStat"></div>
  <div class="list" id="mBtns"></div>
  <div id="rkTop"></div>
  <div class="spacer"></div>
  <div class="row"><button id="mBack">Retour</button></div>
</div>`;
document.body.insertBefore(sm, $('hud'));
const M = { k: 'r', mode: ls.get('mmode', 'course'), search: null, aiRace: false, picking: false, timer: 0 };
const ACC = (window.Lobby3D && window.Lobby3D.ACCENT) || {};
function rankBadge(rp, size) { const t = tierOf(rp), s = size || 54;
  return `<svg viewBox="0 0 40 40" width="${s}" height="${s}" aria-hidden="true"><path d="M20 2l15 6v11c0 9-6.5 15.5-15 19C11.5 34.5 5 28 5 19V8z" fill="#1a1b20" stroke="${t.col}" stroke-width="2.2"/>
  ${Array.from({ length: Math.min(t.k + 1, 7) }, (_, i) => `<path d="M${12 + (i % 2) * 0} ${27 - i * 2.6}l8-4 8 4" fill="none" stroke="${t.col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="${0.45 + 0.55 * (i === t.k ? 1 : 0.6)}"/>`).join('')}
  ${t.k === TIERS.length - 1 ? `<circle cx="20" cy="11" r="2.6" fill="${t.col}"/>` : ''}</svg>`; }
function refreshRank() {
  const t = tierOf(R.rp), el = $('mRank'); if (!el) return;
  el.innerHTML = `<div class="rkCard" style="--tc:${t.col}">${rankBadge(R.rp)}<b>${esc(t.name)}</b><small>${nf(R.rp)} RP · ${R.g} course${R.g > 1 ? 's' : ''} classée${R.g > 1 ? 's' : ''}${R.st > 1 ? ' · 🔥 série de ' + R.st + ' victoires' : ''}${t.k < TIERS.length - 1 ? ' · ' + (TIER_W * (t.k + 1) - R.rp) + ' RP avant ' + TIERS[t.k + 1].n : ''}</small><span class="rkBar"><i style="width:${Math.round(t.p * 100)}%"></i></span></div>`;
}
function modeOk(id) { return id !== 'libre' && (M.k === 'u' || RANKED_MODES.includes(id)); } /*LIBRE-MM*/
function renderMulti() {
  for (const b of $('mSeg').children) b.classList.toggle('sel', b.dataset.k === M.k);
  $('mRank').style.display = M.k === 'r' ? '' : 'none'; refreshRank();
  if (!modeOk(M.mode)) M.mode = 'course';
  $('mDesc').textContent = M.k === 'r'
    ? 'Tu affrontes des pilotes de ton niveau, dans la catégorie de ta voiture. Gagner rapporte des points de rang (RP) et plus de speedcoins, avec un bonus de série à chaque victoire d’affilée (5 de suite = au moins un rang) ; plus tu montes, plus les adversaires (et l’IA) sont féroces.'
    : 'Sans enjeu de rang : partie rapide avec n’importe qui, ou salon privé avec tes potes.';
  $('mModes').innerHTML = MODES.filter(m => modeOk(m.id)).map(m => `<button data-m="${m.id}" style="--acc:${ACC[m.id] || '#e8322b'}" class="${m.id === M.mode ? 'sel' : ''}">${esc(m.name)}<small>${MAPS.filter(x => x.modes.includes(m.id)).length} cartes</small></button>`).join('');
  for (const b of $('mModes').children) b.onclick = () => { if (M.search) return; M.mode = b.dataset.m; ls.set('mmode', M.mode); pickMap(); renderMulti(); };
  const car = G.sel().car; $('mCar').textContent = car ? car.name + ' · ' + clsOf(car).name : '—';
  const can = !!API, aiOk = AI_MODES.includes(M.mode), t = tierOf(R.rp);
  let h = '';
  if (M.k === 'r') {
    h += `<button class="go" id="mFind" ${can ? '' : 'disabled'}>TROUVER DES ADVERSAIRES</button>`;
    if (aiOk) h += `<button id="mAI">Course classée contre l’IA (niveau ${esc(t.name)})</button>`;
    if (!can) h += `<p class="tag" style="font-size:13px">La recherche d’adversaires marche sur la version publique du jeu. Ici, tu peux monter en grade contre l’IA${aiOk ? '' : ' (en Course ou en Touge)'}.</p>`;
    else if (!aiOk) h += `<p class="tag" style="font-size:13px">Si personne n’est en ligne, la course classée contre l’IA est possible en Course et en Touge.</p>`;
  } else {
    h += `<button class="go" id="mQuick" ${can ? '' : 'disabled'}>PARTIE RAPIDE</button><button id="mPriv">Salon privé avec un code</button>`;
    if (!can) h += `<p class="tag" style="font-size:13px">La partie rapide marche sur la version publique du jeu. Le salon privé marche partout.</p>`;
  }
  $('mBtns').innerHTML = h;
  if ($('mFind')) $('mFind').onclick = () => startSearch(true);
  if ($('mQuick')) $('mQuick').onclick = () => startSearch(false);
  if ($('mAI')) $('mAI').onclick = () => aiRanked();
  if ($('mPriv')) $('mPriv').onclick = () => { M.k = 'u'; NETR().rq = false; document.body.classList.remove('mmRoom'); $('bNet').click(); };
  loadTop();
}
let topT = 0;
async function loadTop() {
  const el = $('rkTop'); if (!API || M.k !== 'r') { el.innerHTML = ''; return; }
  if (Date.now() - topT < 20000 && el.innerHTML) return; topT = Date.now();
  try { const top = await API.dbGet('rk', { orderBy: 'r', limitToLast: 10 }); const a = API.authInfo();
    const rows = Object.entries(top || {}).sort((x, y) => y[1].r - x[1].r);
    el.innerHTML = rows.length ? '<p class="tag" style="font-size:13px;margin-bottom:4px">Meilleurs pilotes classés</p><table>' + rows.map(([k, e], i) => { const t = tierOf(e.r); return `<tr${a && a.uid === k ? ' style="color:#ffd75a"' : ''}><td>${i + 1}</td><td>${esc(e.n || 'Pilote')}</td><td style="color:${t.col}">${esc(t.name)} · ${nf(e.r)}</td></tr>`; }).join('') + '</table>' : '';
  } catch (e) { el.innerHTML = ''; }
}
function pickMap(random) {
  const maps = MAPS.filter(m => m.modes.includes(M.mode)), cur = G.sel().map;
  const mp = random || !cur || !maps.includes(cur) ? maps[Math.floor(Math.random() * maps.length)] : cur;
  G.setMode(M.mode, mp.id); fixCar();
}
function fixCar() { // voiture autorisée par le mode ET possédée
  const al = G.allowedCats(), car = G.sel().car;
  if (al.includes(car.cat) && owns('car_' + car.id)) return;
  const c = (G.autoCar && G.autoCar()) || CARS.find(x => al.includes(x.cat) && owns('car_' + x.id)); if (c && al.includes(c.cat) && owns('car_' + c.id)) G.setCar(c.id); /*AUTOCAR-MULTI*/
}
function openMulti() { pickMap(); renderMulti(); G.show('sMulti'); loadRank(); }
for (const b of $('mSeg').children) b.onclick = () => { if (M.search) return; M.k = b.dataset.k; renderMulti(); };
$('mBack').onclick = () => { stopSearch(); G.show('sHome'); };
$('mCarB').onclick = () => { if (M.search) return; pickMap(); M.picking = true; garageBack('sMulti'); G.openGarage(); };

// ---------- recherche d'adversaires (Firebase sert de tableau d'annonces, la course passe par les salons du jeu) ----------
const NETR = () => window.__net || {};
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
function stat(h, spin) { const e = $('mmStat'); e.innerHTML = (spin ? '<span class="spin"></span>' : '') + h; e.classList.toggle('on', !!h); }
async function startSearch(ranked) {
  const N = NETR(); if (!API || !N.api) return;
  fixCar(); const q = (ranked ? 'r_' : 'u_') + M.mode + '_' + (G.sel().car.cls || 'x');
  M.search = { q, ranked, t0: Date.now(), host: false, code: null, hb: 0, n: 0 };
  N.rq = ranked; document.body.classList.add('mmRoom');
  $('mBtns').innerHTML = '<button id="mCancel">Annuler la recherche</button>'; $('mCancel').onclick = () => { stopSearch(); renderMulti(); };
  stat('Recherche de pilotes' + (ranked ? ' de ton niveau' : '') + '…', true);
  searchLoop();
}
async function mmList(q) { const all = await API.dbGet(`mm/${q}`, { orderBy: 't', limitToLast: 30 }).catch(() => null) || {}; return all; }
async function searchLoop() {
  const s = M.search; if (!s) return;
  const N = NETR(), a = await API.token().catch(() => null); if (M.search !== s) return;
  if (!a) { stopSearch(); renderMulti(); stat('Service en ligne injoignable pour le moment. Réessaie dans un instant.'); return; }
  const el = (Date.now() - s.t0) / 1000, band = 150 + Math.floor(el / 5) * 60, now = Date.now() + W.skew;
  const list = await mmList(s.q); if (M.search !== s) return;
  const cands = Object.entries(list).filter(([k, e]) => k !== a.uid && e && typeof e.c === 'string' && /^[A-Z0-9]{4}$/.test(e.c) && now - e.t < 30000 && (e.n | 0) < 8 && (!s.ranked || Math.abs((e.r | 0) - R.rp) <= band))
    .sort((x, y) => (y[1].n | 0) - (x[1].n | 0) || x[1].t - y[1].t);
  if (!s.host) {
    if (cands.length) { // on rejoint le salon déjà annoncé
      stat('Adversaire trouvé, connexion…', true);
      const ok = await N.api.enter(cands[0][1].c, false);
      if (M.search !== s) return;
      if (ok !== false && N.nroom) { s.joined = true; G.show('sNet'); stat(''); watchRoom(); return; }
    }
    // personne : on ouvre un salon et on l'annonce
    s.host = true; s.code = newCode();
    await N.api.enter(s.code, true); if (M.search !== s) return;
    if (!N.nroom) { stat('Impossible d’ouvrir un salon. Réessaie.', false); stopSearch(); renderMulti(); return; }
    s.code = N.code; announce(); G.show('sNet'); watchRoom();
  } else {
    // seul dans mon salon : s'il existe un salon plus ancien, on va plutôt dans celui-là (évite deux salons vides)
    const alone = N.api.players().length < 2, older = cands.find(([k, e]) => e.c !== s.code && (e.t < s.tA || (e.t === s.tA && k < a.uid)));
    if (alone && older) { await unannounce(); await N.api.leave(); s.host = false; if (M.search === s) setTimeout(searchLoop, 50); return; }
  }
  clearTimeout(s.lt); s.lt = setTimeout(searchLoop, 4000);
}
async function announce() {
  const s = M.search, N = NETR(); if (!s || !s.host) return;
  try { const a = await API.token(); const n = N.api.players().length || 1;
    await API.dbPut(`mm/${s.q}/${a.uid}`, { c: s.code, r: R.rp, n, t: { '.sv': 'timestamp' } });
    if (!s.tA) { const e = await API.dbGet(`mm/${s.q}/${a.uid}`); s.tA = e ? e.t : Date.now(); } } catch (e) {}
  clearTimeout(s.hb); s.hb = setTimeout(announce, 10000);
}
async function unannounce() { const s = M.search; if (!s) return; clearTimeout(s.hb); s.hb = 0; try { const a = await API.token(); await API.dbPut(`mm/${s.q}/${a.uid}`, null); } catch (e) {} }
function stopSearch(keepRoom) {
  const s = M.search; if (!s) return; clearTimeout(s.lt); clearInterval(M.timer); if (s.host) unannounce(); M.search = null; stat('');
  const N = NETR(); if (!keepRoom && N.api && N.nroom) N.api.leave();
  if (!keepRoom) { document.body.classList.remove('mmRoom'); N.rq = false; }
}
// dans le salon trouvé : départ automatique (8 s après le dernier arrivé, dès 2 pilotes)
function watchRoom() {
  const s = M.search; clearInterval(M.timer); let last = 0, cnt = 0, goAt = 0;
  M.timer = setInterval(() => {
    const N = NETR(); if (M.search !== s || !N.nroom) { clearInterval(M.timer); return; }
    if (G.state !== 'menu') { clearInterval(M.timer); return; }
    const n = N.api.players().length, el = Math.floor((Date.now() - s.t0) / 1000);
    if (n !== cnt) { cnt = n; last = Date.now(); goAt = n >= 2 ? Date.now() + 8000 : 0; if (s.host) announce(); }
    const info = $('nInfo');
    if (n < 2) {
      info.textContent = `Recherche de pilotes${s.ranked ? ' de ton niveau' : ''}… ${el} s`;
      if (s.ranked && el >= 25 && AI_MODES.includes(M.mode) && !$('mmAI')) { const b = document.createElement('button'); b.id = 'mmAI'; b.textContent = 'Personne ? Course classée contre l’IA de ton niveau'; b.onclick = () => { stopSearch(); aiRanked(); }; $('nStart').before(b); }
    } else if (s.host) {
      const left = Math.ceil((goAt - Date.now()) / 1000);
      info.textContent = `${n} pilotes · départ dans ${Math.max(0, left)} s${n < 8 ? ' (on attend d’autres pilotes)' : ''}`;
      if (left <= 0 || n >= 8) { clearInterval(M.timer); unannounce(); pickMap(true); N.api.start(); }
    } else info.textContent = `${n} pilotes · départ imminent…`;
  }, 500);
}
// course classée contre l'IA : niveau de l'IA selon ton rang
function aiRanked() {
  if (!AI_MODES.includes(M.mode)) return;
  pickMap(true); M.aiRace = true; NETR().rq = false;
  try { G.startRace(); } catch (e) { console.error(e); M.aiRace = false; }
}

// ======================= Garage : voitures verrouillées =======================
const lockBox = document.createElement('div'); lockBox.id = 'ecoLock';
$('carDesc').after(lockBox);
function garageBack(view) { const b = document.querySelector('#sCar [data-back]'); b.dataset.ecoBack = view; $('bGo').dataset.ecoT = $('bGo').textContent; $('bGo').textContent = 'VALIDER'; }
document.querySelector('#sCar [data-back]').addEventListener('click', e => { const b = e.currentTarget; if (b.dataset.ecoBack) { e.stopImmediatePropagation(); const v = b.dataset.ecoBack; delete b.dataset.ecoBack; M.picking = false; $('bGo').textContent = $('bGo').dataset.ecoT || 'PILOTER'; G.show(v); renderMulti(); } }, true);
function lockUI() {
  const car = G.sel().car; if (!car) return; const it = 'car_' + car.id, locked = !owns(it), p = carPrice(car);
  lockBox.classList.toggle('on', locked); $('bGo').disabled = locked;
  if (locked && !rankOk(car)) { const k = clsOf(car); lockBox.innerHTML = `<span>🔒 Catégorie ${esc(k.name)} : atteins le rang <b style="color:${TIERS[k.r].col}">${TIERS[k.r].n}</b> en multijoueur classé pour l’acheter (${sc(p)}).</span>`; return; }
  if (locked) { lockBox.innerHTML = `<span>🔒 Voiture à débloquer : ${sc(p)}</span><span class="spacer"></span><button id="ecoBuyCar">Acheter</button>`;
    $('ecoBuyCar').onclick = async () => { if (W.c < p) { openShop('cars'); return; } const b = $('ecoBuyCar'); if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Confirmer (' + nf(p) + ')'; return; }
      b.disabled = true; if (await buy(it)) toast(`${esc(car.name)} est à toi !`); lockUI(); }; }
}
new MutationObserver(lockUI).observe($('carName'), { childList: true, characterData: true, subtree: true });
// en ouvrant le garage, on se place sur une voiture possédée
new MutationObserver(() => { if ($('sCar').classList.contains('on')) { const car = G.sel().car; if (car && !owns('car_' + car.id)) { const list = CARS.filter(c => c.cat === car.cat && c.cls === car.cls); for (let i = 0; i < list.length && !owns('car_' + G.sel().car.id); i++) $('nextCar').click(); } lockUI(); } })
  .observe($('sCar'), { attributes: true, attributeFilter: ['class'] });
{ const go = $('bGo').onclick; $('bGo').onclick = () => {
  const car = G.sel().car; if (!owns('car_' + car.id)) { lockUI(); return; }
  if (M.picking) { M.picking = false; const b = document.querySelector('#sCar [data-back]'); delete b.dataset.ecoBack; $('bGo').textContent = $('bGo').dataset.ecoT || 'PILOTER'; G.show('sMulti'); renderMulti(); return; }
  go(); }; }

// ======================= Boutique =======================
const ov = document.createElement('div'); ov.className = 'over'; ov.id = 'oShop';
ov.innerHTML = `<div class="box"><div class="shead"><h2>Boutique</h2><span class="bal" id="shBal"></span><button class="go" id="shClose">Fermer</button></div>
<div class="tabs" id="shTabs"><button data-t="cars" class="sel">Voitures</button><button data-t="auras">Auras</button><button data-t="coins">Speedcoins</button></div>
<div id="shBody"></div></div>`;
document.body.appendChild(ov);
let shTab = 'cars', shCat = ls.get('shCat', 'street');
function openShop(tab) { if (tab) shTab = tab; ov.classList.add('on'); renderShop(); }
$('shClose').onclick = () => ov.classList.remove('on');
ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('on'); });
for (const b of $('shTabs').children) b.onclick = () => { shTab = b.dataset.t; renderShop(); };
const CATN = { drift: 'Drift', street: 'Course', touge: 'Touge', rally: 'Rallye', fusee: 'Fusée' };
function buyBtn(item, p) { return owns(item) ? '' : `<button class="buy" data-buy="${item}" ${W.c < p ? 'title="Pas assez de speedcoins"' : ''}>${COIN}${nf(p)}</button>`; }
function renderShop() {
  for (const b of $('shTabs').children) b.classList.toggle('sel', b.dataset.t === shTab);
  $('shBal').innerHTML = sc(W.c) + (W.pend > 0 ? ` <small style="font:400 13px Barlow;color:var(--mute)">(+${nf(W.pend)} en cours de crédit)</small>` : '');
  const eqA = ls.get('aura', ''), gripOn = ls.get('gripOn', 1);
  let h = '';
  if (shTab === 'cars') {
    const rk = tierOf(R.rp);
    h = `<p class="tag" style="font-size:14px">Chaque discipline a ses vraies catégories : tu ne cours que contre des voitures de la même catégorie. Ton rang en multijoueur classé (actuellement <b style="color:${rk.col}">${esc(rk.name)}</b>) débloque l’achat des catégories supérieures. Survole une voiture pour la faire tourner.</p><div class="shCats">` +
      ['street', 'drift', 'touge', 'rally', 'fusee'].map(cat => `<button data-sc="${cat}" class="${shCat === cat ? 'sel' : ''}">${CATN[cat]}</button>`).join('') + '</div>';
    for (const k of CLASSES[shCat] || []) {
      const cars = CARS.filter(c => c.cat === shCat && c.cls === k.id).sort((a, b) => carPrice(a) - carPrice(b)); if (!cars.length) continue;
      const lock = rk.k < k.r;
      h += `<h3 class="shCls">${esc(k.name)} <small>${esc(k.d || '')}</small>${lock ? `<span class="lockR">🔒 rang <b style="color:${TIERS[k.r].col}">${TIERS[k.r].n}</b> requis</span>` : ''}</h3><div class="sgrid">` + cars.map(c => { const it = 'car_' + c.id, p = carPrice(c), pf = G.carPerf(c);
        return `<div class="sitem car"><div class="cprev" data-prev="${c.id}"></div><h3>${esc(c.name)}</h3><div class="chips"><span class="chip">${c.hp} ch</span><span class="chip">${c.kg} kg</span><span class="chip">${({ RWD: 'Propulsion', FWD: 'Traction', AWD: '4x4' })[c.drive]}</span><span class="chip">0-100 ${pf.t100.toFixed(1)} s</span><span class="chip">${Math.round(pf.vmax)} km/h</span>${window.Tuning && Tuning.can(c.id) ? '<span class="chip bn">Préparable</span>' : ''}</div>
        ${owns(it) ? `<span class="own">${p ? 'Débloquée' : 'Offerte'}</span>` : lock ? `<button disabled>🔒 ${COIN}${nf(p)}</button>` : buyBtn(it, p)}</div>`; }).join('') + '</div>';
    }
  } else if (shTab === 'auras') {
    h = `<p class="tag" style="font-size:14px">Une aura entoure ta voiture en course et lui donne un vrai avantage (accélération, vitesse max, grip ou freinage) sur toutes tes voitures. Une seule aura équipée à la fois. Les autres pilotes voient ton aura en ligne.</p><div class="sgrid">` + AURAS.map(a => { const it = 'aura_' + a.id, o = owns(it), eq = eqA === a.id;
      return `<div class="sitem ${eq ? 'eq' : ''}"><div class="aprev ${a.rainbow ? 'rb' : ''}" style="--ac:${a.col}"><s></s><s></s><b></b><i></i></div><h3>${esc(a.name)}</h3><div class="chips">${bonusTxt(a.b).map(t => `<span class="chip bn">${t}</span>`).join('')}</div><p>${esc(a.d)}</p>
      ${o ? `<button data-eq="${a.id}">${eq ? 'Retirer' : 'Équiper'}</button>` : a.pass ? '<span class="own" style="color:#ff9a3c">Race pass · Saison ' + a.pass.slice(1) + '</span>' : buyBtn(it, a.price)}</div>`; }).join('') + '</div>';
  } else if (shTab === 'perf') {
    const lvl = gripLvl();
    h = `<p class="tag" style="font-size:14px">Pneus plus tendres et mieux chauffés : plus d’adhérence en virage et au freinage, sur toutes tes voitures. Se débloque niveau par niveau.</p><div class="sgrid">` + GRIP.map((g, i) => { const o = owns(g.id), can = i === 0 || owns(GRIP[i - 1].id);
      return `<div class="sitem ${o && lvl === i + 1 && gripOn ? 'eq' : ''}"><h3>Grip +${g.pct} %</h3><p>Niveau ${i + 1}${i ? ' (nécessite le niveau ' + i + ')' : ''}</p>${o ? '<span class="own">Acquis</span>' : can ? buyBtn(g.id, g.price) : `<button disabled>${COIN}${nf(g.price)}</button>`}</div>`; }).join('') + '</div>'
      + (lvl ? `<label class="opt" style="max-width:420px">Boost de grip en course<select id="shGrip"><option value="1">Activé (+${GRIP[lvl - 1].pct} %)</option><option value="0">Désactivé</option></select></label>` : '');
  } else {
    h = `<div class="sgrid">` + PACKS.map(p => `<div class="sitem pack">${p.b ? `<span class="bonus">${p.b}</span>` : ''}<div class="big">${COIN}${nf(p.n)}</div><p>speedcoins</p><button disabled>${p.e} · bientôt</button></div>`).join('') + `</div>
    <p class="tag" style="font-size:14px">L’achat en argent réel n’est pas encore ouvert. En attendant, gagne des speedcoins en course :</p>
    <div class="keys" style="font-size:14px"><span>Chaque course</span><span>${sc(GAIN_MIN)} minimum, jusqu’à ${sc(EARN_MAX)} selon ta performance</span>
    <span>Course, touge, rallye</span><span>victoire ${sc(EARN_MAX)}, puis moins selon ta place</span>
    <span>Chrono et drift</span><span>selon ton temps ou ton score, record perso = gros bonus</span>
    <span>En ligne et classé</span><span>bonus de place, et de rang en classé</span><span>Bienvenue</span><span>${sc(WELCOME)} offerts au premier lancement</span></div>`;
  }
  $('shBody').innerHTML = h;
  for (const b of $('shBody').querySelectorAll('[data-sc]')) b.onclick = () => { shCat = b.dataset.sc; ls.set('shCat', shCat); renderShop(); };
  if (window.CarPreview) try { CarPreview.fill($('shBody')); } catch (e) { console.warn(e); }
  for (const b of $('shBody').querySelectorAll('[data-buy]')) b.onclick = async () => {
    const it = b.dataset.buy, p = priceOf(it);
    if (W.c < p) { toast('Il te manque ' + sc(p - W.c) + '. Gagne des courses pour en avoir plus !'); return; }
    if (!b.classList.contains('conf')) { for (const x of $('shBody').querySelectorAll('.conf')) { x.classList.remove('conf'); x.innerHTML = COIN + nf(priceOf(x.dataset.buy)); } b.classList.add('conf'); b.textContent = 'Confirmer l’achat ?'; return; }
    b.disabled = true;
    if (await buy(it)) { toast('Acheté ! ' + sc(-p)); if (it.startsWith('aura_') && !ls.get('aura', '')) ls.set('aura', it.slice(5)); }
    renderShop(); lockUI(); };
  for (const b of $('shBody').querySelectorAll('[data-eq]')) b.onclick = () => { ls.set('aura', ls.get('aura', '') === b.dataset.eq ? '' : b.dataset.eq); renderShop(); pushNet(); };
  if ($('shGrip')) { $('shGrip').value = String(gripOn ? 1 : 0); $('shGrip').onchange = () => { ls.set('gripOn', +$('shGrip').value); renderShop(); }; }
}
function gripLvl() { let l = 0; for (let i = 0; i < GRIP.length; i++) if (owns(GRIP[i].id)) l = i + 1; else break; return l; }
function refresh() { $('scBal').textContent = nf(W.c); if (ov.classList.contains('on')) renderShop(); }
function pushNet() { const N = NETR(); if (N.api && N.nroom) N.api.pushInfo(); }

// ======================= Auras en course =======================
const AV = { list: [], t: 0 };
// AURA-FINE (2026-12-16) : pellicule fine collée à la carrosserie (quelques mm), presque invisible de face,
// liseré coloré sur les contours (fresnel ^3) + très légère teinte d'ensemble. Plus de grosse bulle ni de halos.
const auraVS = `uniform float th; varying float vF; void main(){ vec3 p = position + normal * th; vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec3 n = normalize(normalMatrix * normal); vec3 v = normalize(-mv.xyz); vF = 1.0 - abs(dot(n, v)); gl_Position = projectionMatrix * mv; }`;
const auraFS = `uniform vec3 col; uniform float k; uniform float base; varying float vF; void main(){ float a = clamp(pow(vF, 2.5) * k + base, 0.0, 1.0); gl_FragColor = vec4(col * a, a); }`;
let glowTex = null;
function glow() { if (glowTex) return glowTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return glowTex = new THREE.CanvasTexture(c); }
function attachAura(c, id) {
  const A = AURAS.find(a => a.id === id); if (!A || !c.mesh) return;
  const mesh = c.mesh, pos = mesh.position.clone(), q = mesh.quaternion.clone();
  mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh); mesh.position.copy(pos); mesh.quaternion.copy(q); mesh.updateMatrixWorld(true);
  const col = new THREE.Color(A.col), u = { col: { value: col.clone() }, k: { value: 0.35 }, base: { value: 0.03 } }, _ws = new THREE.Vector3();
  const mkMat = sc => new THREE.ShaderMaterial({ uniforms: { th: { value: 0.006 / sc }, col: u.col, k: u.k, base: u.base }, vertexShader: auraVS, fragmentShader: auraFS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shells = [], body = (mesh.userData.glb && mesh.userData.glb.visible) ? mesh.userData.glb : (mesh.userData.body || mesh);
  const parts = []; body.traverse(o => { if (o.isMesh && !o.userData.aura && o.geometry && o.geometry.attributes.normal && o.visible && o.geometry.attributes.position.count > 20) parts.push(o); });
  for (const o of parts) { o.getWorldScale(_ws); const sc = Math.max(1e-4, (Math.abs(_ws.x) + Math.abs(_ws.y) + Math.abs(_ws.z)) / 3); const s = new THREE.Mesh(o.geometry, mkMat(sc)); s.renderOrder = 5; s.frustumCulled = false; s.userData.aura = 1; o.add(s); shells.push(s); }
  // néon au sol
  const W2 = box.max.x - box.min.x, L = box.max.z - box.min.z;
  const pm = new THREE.MeshBasicMaterial({ map: glow(), color: col.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 1.5, L * 1.15).rotateX(-Math.PI / 2), pm); pad.position.set(0, box.min.y + 0.04, (box.min.z + box.max.z) / 2); pad.renderOrder = 4; mesh.add(pad);
  // flammes d'aura : halos doux autour de la caisse (style anime)
  const fl = [], fm = new THREE.SpriteMaterial({ map: glow(), color: col.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const cx = (box.min.x + box.max.x) / 2, cy = box.min.y + (box.max.y - box.min.y) * 0.55;
  for (let i = 0; i < 0; i++) { const z = box.min.z + (box.max.z - box.min.z) * (i / 6), sp2 = new THREE.Sprite(fm.clone()); const s = (box.max.x - box.min.x) * (1.25 + 0.35 * Math.sin(i * 2.1));
    sp2.position.set(cx + (i % 2 ? 0.25 : -0.25), cy + (i % 3) * 0.12, z); sp2.userData.s = s; sp2.scale.setScalar(s); sp2.renderOrder = 4; mesh.add(sp2); fl.push(sp2); }
  // traînées lumineuses depuis l'arrière (feux et bas de caisse)
  const H = box.max.y - box.min.y, rz = box.min.z + 0.05;
  const anchors = [[box.min.x * 0.7, box.min.y + H * 0.5, rz], [box.max.x * 0.7, box.min.y + H * 0.5, rz]].map(a => new THREE.Vector3(...a));
  const NP = 18, trails = anchors.map((an, i) => {
    const g = new THREE.BufferGeometry(), P = new Float32Array(NP * 2 * 3), C = new Float32Array(NP * 2 * 3), idx = [];
    for (let j = 0; j < NP - 1; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 6; mesh.parent.add(m);
    return { an, m, P, C, pts: [], w: 0.02 };
  });
  // étincelles (auras premium)
  let sp = null;
  if (A.spark) { const n = 40, g = new THREE.BufferGeometry(), P = new Float32Array(n * 3).fill(0), V = new Float32Array(n * 3), life = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glow(), color: col.clone(), size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false; mesh.parent.add(m); sp = { m, P, V, life, n, i: 0, acc: 0 }; }
  AV.list.push({ c: c, A, u, shells, pad, pm, trails, sp, col, box, fl, lastS: 0 });
}
function clearAuras() { for (const a of AV.list) { for (const t of a.trails) { t.m.parent && t.m.parent.remove(t.m); t.m.geometry.dispose(); t.m.material.dispose(); } if (a.sp) { a.sp.m.parent && a.sp.m.parent.remove(a.sp.m); a.sp.m.geometry.dispose(); } } AV.list.length = 0; }
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _up = new THREE.Vector3();
function auraFrame(dt) {
  AV.t += dt; const cam = G.camera;
  for (const a of AV.list) {
    const c = a.c, mesh = c.mesh; if (!mesh || !mesh.parent) continue;
    const v = Math.abs(c.speed || 0), lat = Math.sqrt(Math.max(0, v * v - (c.lon || 0) * (c.lon || 0)));
    const heat = clamp((v - 12) / 35, 0, 1) * 0.75 + clamp(lat / 8, 0, 1) * 0.6;
    a.lastS += (heat - a.lastS) * Math.min(1, dt * 3);
    const h = a.lastS, pulse = 0.94 + 0.06 * Math.sin(AV.t * 4 + c.p.x);
    if (a.A.rainbow) { a.col.setHSL((AV.t * 0.25) % 1, 1, 0.6); a.u.col.value.copy(a.col); a.pm.color.copy(a.col); if (a.sp) a.sp.m.material.color.copy(a.col); }
    // pas de halo quand la caméra est dans la voiture (capot, cockpit)
    const inside = cam.position.distanceTo(mesh.position) < 3.2;
    a.u.k.value = (0.6 + h * 0.45) * pulse; a.u.base.value = 0.05 + h * 0.04;
    for (let i = 0; i < a.fl.length; i++) { const f = a.fl[i], fl = 0.75 + 0.25 * Math.sin(AV.t * (11 + i * 3) + i * 1.7); f.material.opacity = (0.1 + h * 0.4) * fl * (inside ? 0.25 : 1); f.scale.setScalar(f.userData.s * (0.85 + h * 0.5) * fl); if (a.A.rainbow) f.material.color.copy(a.col); }
    for (const s of a.shells) s.visible = !inside;
    a.pm.opacity = (0.16 + h * 0.2) * (inside ? 0.5 : 1);
    // traînées
    mesh.updateMatrixWorld(); _up.set(0, 1, 0).applyQuaternion(mesh.quaternion);
    for (const t of a.trails) {
      _v.copy(t.an).applyMatrix4(mesh.matrixWorld); t.pts.unshift(_v.clone()); if (t.pts.length > 18) t.pts.pop();
      const n = t.pts.length, P = t.P, C = t.C, k = h > 0.05 ? h : 0;
      for (let j = 0; j < 18; j++) { const p = t.pts[Math.min(j, n - 1)], f = (1 - j / 17) * (1 - j / 17) * k * 0.6, w = t.w * (1 - j / 22);
        P[j * 6] = p.x + _up.x * w; P[j * 6 + 1] = p.y + _up.y * w; P[j * 6 + 2] = p.z + _up.z * w; P[j * 6 + 3] = p.x - _up.x * w; P[j * 6 + 4] = p.y - _up.y * w; P[j * 6 + 5] = p.z - _up.z * w;
        for (let q = 0; q < 2; q++) { C[j * 6 + q * 3] = a.col.r * f; C[j * 6 + q * 3 + 1] = a.col.g * f; C[j * 6 + q * 3 + 2] = a.col.b * f; } }
      t.m.geometry.attributes.position.needsUpdate = true; t.m.geometry.attributes.color.needsUpdate = true;
    }
    if (a.sp) { const s = a.sp; s.acc += dt * h * 25;
      while (s.acc > 1) { s.acc--; const i = s.i = (s.i + 1) % s.n; _w.set(a.box.min.x + Math.random() * (a.box.max.x - a.box.min.x), a.box.min.y + 0.1 + Math.random() * 0.4, a.box.min.z).applyMatrix4(mesh.matrixWorld);
        s.P[i * 3] = _w.x; s.P[i * 3 + 1] = _w.y; s.P[i * 3 + 2] = _w.z; s.V[i * 3] = (c.v ? c.v.x : 0) * 0.4 + (Math.random() - 0.5) * 3; s.V[i * 3 + 1] = 1 + Math.random() * 2.5; s.V[i * 3 + 2] = (c.v ? c.v.z : 0) * 0.4 + (Math.random() - 0.5) * 3; s.life[i] = 0.7; }
      for (let i = 0; i < s.n; i++) { if (s.life[i] <= 0) { s.P[i * 3 + 1] = -1e4; continue; } s.life[i] -= dt; s.V[i * 3 + 1] -= 6 * dt; s.P[i * 3] += s.V[i * 3] * dt; s.P[i * 3 + 1] += s.V[i * 3 + 1] * dt; s.P[i * 3 + 2] += s.V[i * 3 + 2] * dt; }
      s.m.geometry.attributes.position.needsUpdate = true; }
  }
}
let lastF = performance.now();
function loop(now) { const dt = Math.min(0.05, (now - lastF) / 1000); lastF = now; if (AV.list.length && (G.state === 'race' || G.state === 'done')) try { auraFrame(dt); } catch (e) { console.warn(e); AV.list.length = 0; } requestAnimationFrame(loop); }
requestAnimationFrame(loop);

// ======================= Bonus des auras =======================
// Appliqué à la voiture du joueur uniquement (chacun simule sa propre voiture, donc ça marche aussi en ligne).
function auraBonus(c, A, ranked) {
  if (!A || !A.b || c.auraB) return; const k = ranked ? RANKED_K : 1, b = A.b, f = n => 1 + (b[n] || 0) * k / 100;
  c.auraB = { id: A.id, k };
  if (b.grip) c.TMU *= f('grip');
  if (b.frein) c.Tbmax *= f('frein');
  if (b.vit) { const v = f('vit'); c.P.CdA /= v * v * v; if (c.vmax) c.vmax *= v; } // P = traînée × v³ : v +x % ⇔ traînée / (1+x)³
  if (b.acc) { const e = c.engineTorque, m = f('acc'); c.engineTorque = function (rpm, thr) { const t = e.call(this, rpm, thr); return t > 0 ? t * m : t; }; }
  if (ranked && k !== 1) toastAura(A, k);
}
function toastAura(A, k) { try { toast(`${esc(A.name)} : bonus ×${k} en classé (${bonusTxt(A.b, k).join(', ')})`); } catch (e) {} }

// ======================= Points d'accroche (appelés par game.js / net.js) =======================
const RS = { id: 0, paid: 0, ranked: false, ai: false, n: 0, rec: null };
window.ECOH = {
  nAI(mode, n) { return M.aiRace ? (mode.id === 'touge' ? 1 : 5) : n; },
  race(cars, player, mode, map) {
    clearAuras(); RS.id++; RS.paid = 0; RS.ai = M.aiRace; M.aiRace = false;
    const N = NETR(); RS.ranked = RS.ai || !!(window.NETH && NETH.active && N.ranked); RS.n = cars.length;
    RS.humans = cars.filter(c => c.isPlayer || c.remote).length;
    RS.best = ls.get('best_' + mode.id + '_' + map.id, null);
    // IA plus féroce selon ton rang (classé contre l'IA)
    if (RS.ai) { const t = tierOf(R.rp); for (const c of cars) if (!c.isPlayer && !c.remote) c.aiSkill = 0.92 + t.k * 0.022 + Math.random() * 0.02; }
    // auras : la tienne (avec son bonus) et celles des autres pilotes en ligne
    const mine = ls.get('aura', ''); if (mine && owns('aura_' + mine)) { try { attachAura(player, mine); } catch (e) { console.warn(e); } auraBonus(player, AURAS.find(a => a.id === mine), RS.ranked); }
    else { const lvl = gripLvl(); if (lvl && ls.get('gripOn', 1)) player.TMU *= 1 + GRIP[lvl - 1].pct / 100; } // ancien boost de grip (plus vendu) : seulement sans aura
    if (N.peers) for (const c of cars) if (c.remote) { const p = N.peers.find(x => x.peer === c.netPeer), a = p && p.presence && p.presence.p && p.presence.p.a; if (typeof a === 'string' && AURAS.some(x => x.id === a)) try { attachAura(c, a); } catch (e) {} }
  },
  info() { const a = ls.get('aura', ''); return { r: R.rp | 0, a: a && owns('aura_' + a) ? a : '' }; },
  result(mode, map, p, order, val) {
    if (RS.paid === RS.id) return; if (!p.done) return; RS.paid = RS.id;
    const N = NETR(), multi = window.NETH && NETH.active && RS.humans > 1;
    // classement réel (en drift : au score)
    let ord = order;
    if (mode.id === 'drift' && order.length > 1) ord = order.slice().sort((a, b) => (b === p ? val : b.netScore || 0) - (a === p ? val : a.netScore || 0));
    const n = ord.length, pos = ord.indexOf(p) + 1;
    // performance s de 0 à 1 → gain de 100 (minimum, quelle que soit la course) à 300 (maximum)
    let s = 0, why = '';
    const rec = n === 1 && RS.best != null && (mode.id === 'drift' ? val > RS.best : val < RS.best);
    if (n > 1) { s = (n - pos) / (n - 1); why = (pos === 1 ? 'Victoire' : pos + 'e place') + (multi ? ' en ligne' : ''); if (multi && pos > 1) s += 0.1; }
    else if (mode.id === 'drift') { s = clamp(val / 50000, 0, 1); why = 'Session de drift'; }
    else { s = RS.best == null ? 0.5 : clamp((RS.best / val - 0.85) / 0.15, 0, 1) * 0.75; why = 'Arrivée'; }
    if (rec) { s = mode.id === 'drift' ? s + 0.3 : 1; why += ' + record perso'; }
    let rpD = null, rpSt = null, rpB = 0;
    if (RS.ranked && n > 1) {
      const t = tierOf(R.rp); s += 0.15 + (pos === 1 ? t.k * 0.02 : 0); why += ' · classé';
      let opp = 0, no = 0; for (const c of ord) if (c !== p) { let r = R.rp; if (c.remote && N.peers) { const pp = N.peers.find(x => x.peer === c.netPeer); r = pp && pp.presence && pp.presence.p && +pp.presence.p.r || R.rp; } else if (RS.ai) r = R.rp; opp += r; no++; }
      opp = no ? opp / no : R.rp;
      let d = (pos === 1 ? 50 : 30 * (1 - 2 * (pos - 1) / (n - 1))) + clamp((opp - R.rp) / 20, -10, 10);
      if (RS.ai) d *= pos === 1 ? 0.9 : 0.75;
      if (pos === 1) { rpSt = R.st + 1; rpB = streakBonus(rpSt); d = Math.max(RP_WIN_MIN, d) + rpB; s += Math.min(0.25, 0.05 * (rpSt - 1)); if (rpSt > 1) why += ' · série ×' + rpSt; } else rpSt = 0;
      rpD = clamp(Math.round(d), -RP_MAX, RP_MAX);
    }
    let coins = clamp(GAIN_MIN + Math.round(clamp(s, 0, 1) * (EARN_MAX - GAIN_MIN) / 5) * 5, GAIN_MIN, EARN_MAX);
    if (mode.id === 'libre') { coins = Math.max(50, Math.round(coins / 2 / 5) * 5); why += ' · course libre (÷2)'; } /*LIBRE-ECO*/
    earn(coins);
    const box = document.createElement('div'); box.className = 'ecoEarn';
    box.innerHTML = `${sc(coins, 1)}<small>${esc(why)}</small><span class="spacer"></span><span id="ecoRP"></span>`;
    const eb = $('eBody'); eb.insertBefore(box, eb.firstChild);
    if (rpD != null) { const before = tierOf(R.rp).k;
      addRP(rpD, rpSt).then(dd => { const t = tierOf(R.rp), el = $('ecoRP'); if (!el) return;
        el.innerHTML = `<span style="color:${t.col};font-weight:700">${dd >= 0 ? '+' : ''}${dd} RP · ${esc(t.name)}</span>${rpB ? ` · <b style="color:#ff8a3d">🔥 série de ${rpSt} : +${rpB} RP</b>` : ''}${t.k > before ? ' · <b style="color:#ffcc33">PROMOTION !</b>' : t.k < before ? ' · rétrogradé' : ''}`; }); }
  }
};
// en classé, après la course : retour à l'écran Multijoueur (pas de « Rejouer » qui relancerait la même course)
for (const id of ['eRestart', 'pRestart', 'eMenu', 'pQuit']) {
  const orig = $(id).onclick;
  $(id).onclick = () => {
    const N = NETR();
    if (RS.ai && G.state !== 'menu') { RS.ai = false; G.quitToMenu(); openMulti(); return; }
    if (window.NETH && NETH.active && document.body.classList.contains('mmRoom')) { G.quitToMenu(); stopSearch(); if (N.api) N.api.leave(); document.body.classList.remove('mmRoom'); openMulti(); return; }
    orig();
  };
}
// salon : « Retour » ramène au Multijoueur ; le salon privé n'est pas de la recherche
{ const nb = $('nBack'); if (nb) { const o = nb.onclick; nb.onclick = () => { stopSearch(); o && o(); document.body.classList.remove('mmRoom'); openMulti(); }; } }

// règles Firebase complètes (classement + porte-monnaie + rang + recherche) : ECO.rules() dans la console
function rules() {
  const base = JSON.parse(LB.rules()).rules;
  const items = [...inventoryCars.filter(c => carPrice(c) > 0).map(c => ['car_' + c.id, carPrice(c)]), ...AURAS.filter(a => a.price).map(a => ['aura_' + a.id, a.price]), ...GRIP.map(g => [g.id, g.price]), ...(window.Custo ? window.Custo.ruleItems() : [])];
  const PX = window.RacePass ? RacePass.rules() : null; if (PX) items.push(...PX.items);
  const nd = k => `newData.child('${k}').val()`, od = k => `data.child('${k}').val()`;
  const need = i => { const c = i.startsWith('car_') && inventoryCars.find(x => 'car_' + x.id === i); const r = c ? clsOf(c).r || 0 : 0; return r ? ` && root.child('rk').child($uid).child('r').val() >= ${r * TIER_W}` : ''; };
  const tune = window.Tuning ? Tuning.ruleItems() : [];
  const priceOk = '(' + items.map(([i, p]) => `(${nd('i')} === '${i}' && ${od('c')} - ${nd('c')} === ${p}${need(i)})`).concat(tune.map(([rx, p]) => `(${nd('i')}.matches(/^${rx}$/) && ${od('c')} - ${nd('c')} === ${p})`)).join(' || ') + ')';
  const init = `(!data.exists() && ${nd('k')} === 'init' && ${nd('c')} === ${WELCOME} && ${nd('e')} === 0 && ${nd('w')} === 0 && ${nd('s')} === now)`;
  const earnR = `(data.exists() && ${nd('k')} === 'earn' && ${nd('e')} === now && now >= ${od('e')} + ${EARN_GAP} && ${nd('c')} > ${od('c')} && ${nd('c')} - ${od('c')} <= ${EARN_MAX} && ${nd('w')} <= ${DAY_MAX} && ((now < ${od('s')} + 86400000 && ${nd('s')} === ${od('s')} && ${nd('w')} === ${od('w')} + ${nd('c')} - ${od('c')}) || (now >= ${od('s')} + 86400000 && ${nd('s')} === now && ${nd('w')} === ${nd('c')} - ${od('c')})))`;
  const buyR = `(data.exists() && ${nd('k')} === 'buy' && ${nd('e')} === ${od('e')} && ${nd('s')} === ${od('s')} && ${nd('w')} === ${od('w')} && newData.child('i').isString() && newData.parent().parent().child('inv').child($uid).child(${nd('i')}).val() === true && !root.child('inv').child($uid).child(${nd('i')}).exists() && ${priceOk})`;
  const wal = { $uid: { '.read': 'auth != null && auth.uid === $uid', '.write': 'auth != null && auth.uid === $uid && newData.exists()',
    '.validate': `newData.hasChildren(['c','e','w','s','k']) && ${nd('c')} >= 0 && (${init} || ${earnR} || ${buyR}${PX ? ' || ' + PX.wal : ''})`,
    c: { '.validate': 'newData.isNumber() && newData.val() % 1 === 0' }, e: { '.validate': 'newData.isNumber()' }, w: { '.validate': 'newData.isNumber()' }, s: { '.validate': 'newData.isNumber()' },
    k: { '.validate': 'newData.isString()' }, i: { '.validate': `newData.isString() && newData.val().matches(/^(${items.map(x => x[0]).concat(tune.map(x => x[0])).concat(PX ? PX.ids : []).join('|')})$/)` }, $other: { '.validate': false } } };
  const inv = { $uid: { '.read': 'auth != null && auth.uid === $uid', $item: { '.write': 'auth != null && auth.uid === $uid && newData.exists() && !data.exists()',
    '.validate': `newData.val() === true && newData.parent().parent().parent().child('wal').child($uid).child('k').val() === 'buy' && newData.parent().parent().parent().child('wal').child($uid).child('i').val() === $item${PX ? ' || ' + PX.inv : ''}` } } };
  const rk = { '.read': true, '.indexOn': ['r'], $uid: { '.write': 'auth != null && auth.uid === $uid && newData.exists()',
    '.validate': `newData.hasChildren(['r','g','n','e']) && ${nd('e')} === now && ((!data.exists() && ${nd('g')} === 1 && ${nd('r')} <= 120) || (data.exists() && now >= ${od('e')} + 30000 && ${nd('g')} === ${od('g')} + 1 && ${nd('r')} - ${od('r')} <= 120 && ${od('r')} - ${nd('r')} <= 120))`,
    r: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() % 1 === 0' }, g: { '.validate': 'newData.isNumber()' }, e: { '.validate': 'newData.isNumber()' }, s: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() % 1 === 0' },
    n: { '.validate': 'newData.isString() && newData.val().length >= 2 && newData.val().length <= 16' }, $other: { '.validate': false } } };
  const mm = { '.read': true, $q: { '.indexOn': ['t'], $uid: { '.write': 'auth != null && auth.uid === $uid',
    '.validate': `$q.matches(/^[ru]_(${MODES.map(m => m.id).join('|')})(_[a-z0-9]{1,8})?$/) && newData.hasChildren(['c','r','n','t']) && ${nd('t')} === now`,
    c: { '.validate': 'newData.isString() && newData.val().matches(/^[A-Z0-9]{4}$/)' }, r: { '.validate': 'newData.isNumber()' }, n: { '.validate': 'newData.isNumber() && newData.val() >= 1 && newData.val() <= 8' }, t: { '.validate': 'newData.isNumber()' }, $other: { '.validate': false } } } };
  return JSON.stringify({ rules: Object.assign({}, base, { wal, inv, rk, mm }, PX ? PX.nodes : {}) }, null, 1);
}
window.ECO = { reload: loadRemote, save: saveLocal, refresh, toast, COIN, sc, W, R, rules, openShop, earn, buy, owns, carPrice, tierOf, AURAS, M, rankOk, clsLocked, TIERS };

// démarrage : écran d'accueil
G.show('sHome'); refresh(); loadRemote(); loadRank();
})();
