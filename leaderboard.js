// Asphalte & Poussière — classement mondial par circuit (Firebase Realtime Database en REST, sans SDK)
// Un tableau par couple mode + carte (ex. chrono_valmont). Chaque joueur (compte anonyme Firebase, un par navigateur)
// a UNE ligne par tableau : son meilleur temps (ou meilleur score en drift). Le serveur refuse les temps impossibles
// (règles générées par patches/classement.py) ; ici on écarte en plus les tours coupés, hors piste ou trafiqués.
(function () {
'use strict';
// ---- À remplir avec la config du projet Firebase (Paramètres du projet > Vos applications > Web) ----
const LB_CONFIG = Object.assign({
  apiKey: 'AIzaSyClnW97oovaiVGnJF_ugF-oXjB3dKki4AE', // clé web publique (normal qu'elle soit visible) ; la sécurité vient des règles
  databaseURL: 'https://asphalte-classement-default-rtdb.europe-west1.firebasedatabase.app'
}, window.LB_CONFIG || {});
const ON = !!(LB_CONFIG.apiKey && LB_CONFIG.databaseURL) && !/claude\.ai$|claudeusercontent\.com$/.test(location.hostname); // la version claude.ai bloque les connexions externes
const AUTH = LB_CONFIG.authBase || 'https://identitytoolkit.googleapis.com';
const TOKEN = LB_CONFIG.tokenBase || 'https://securetoken.googleapis.com';
const DB = (LB_CONFIG.databaseURL || '').replace(/\/+$/, '');
const NS = LB_CONFIG.ns ? '&ns=' + encodeURIComponent(LB_CONFIG.ns) : ''; // émulateur local uniquement

const { CARS, MAPS, MODES } = window.GAME_DATA;
const $ = id => document.getElementById(id);
const ls = { get(k, d) { try { const v = localStorage.getItem('ap_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ap_' + k, JSON.stringify(v)); } catch (e) {} } };
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const fmt = t => { if (!isFinite(t)) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };
const isScore = mid => mid === 'drift';
const fmtV = (mid, v) => isScore(mid) ? Math.round(v).toLocaleString('fr-FR') + ' pts' : fmt(v);
const better = (mid, a, b) => b == null || (isScore(mid) ? a > b : a < b);
const boardId = (mid, mp) => mid + '_' + mp;
const carName = id => (CARS.find(c => c.id === id) || {}).name || id;
const ordinal = r => r === 1 ? '1er' : r + 'e';
// rangs selon le pourcentage du classement
function tier(r, n) {
  if (!r || !n) return null;
  const p = r / n;
  if (r === 1) return { name: 'Champion du monde', col: '#ffcc33' };
  if (r <= 3 || p <= 0.01) return { name: 'Légende', col: '#ffcc33' };
  if (r <= 10 || p <= 0.05) return { name: 'Élite', col: '#e8322b' };
  if (p <= 0.15) return { name: 'Pro', col: '#b46cff' };
  if (p <= 0.40) return { name: 'Confirmé', col: '#2f9fe0' };
  if (p <= 0.70) return { name: 'Amateur', col: '#1f8a70' };
  return { name: 'Débutant', col: '#9aa0a8' };
}

// ---- Réseau ----
async function http(url, opt = {}) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 9000);
  try { const r = await fetch(url, Object.assign({ signal: ac.signal }, opt)); const j = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((j && (j.error && (j.error.message || j.error))) || ('HTTP ' + r.status)); e.status = r.status; throw e; } return j; }
  finally { clearTimeout(to); }
}
let auth = ls.get('lbauth', null), authP = null;
async function token() {
  if (auth && auth.exp > Date.now() + 60000) return auth;
  if (authP) return authP;
  authP = (async () => {
    try {
      if (auth && auth.rt) {
        const j = await http(`${TOKEN}/v1/token?key=${LB_CONFIG.apiKey}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(auth.rt) });
        auth = { uid: j.user_id, id: j.id_token, rt: j.refresh_token, exp: Date.now() + (+j.expires_in || 3600) * 1000 };
      } else throw 0;
    } catch (e) {
      if (e && e.status && e.status !== 400 && e.status !== 403) throw e; // panne réseau : on garde le compte
      const j = await http(`${AUTH}/v1/accounts:signUp?key=${LB_CONFIG.apiKey}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
      auth = { uid: j.localId, id: j.idToken, rt: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000 };
    }
    ls.set('lbauth', auth); return auth;
  })();
  try { return await authP; } finally { authP = null; }
}
const q = o => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(typeof v === 'string' && k !== 'auth' && k !== 'shallow' ? JSON.stringify(v) : v)).join('&');
const dbGet = (path, params = {}) => http(`${DB}/${path}.json?${q(params)}${NS}`);
async function dbPut(path, val) { const a = await token(); return http(`${DB}/${path}.json?auth=${a.id}${NS}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(val) }); }

// ---- Pseudo ----
function nick() { let n = String(ls.get('nick', '') || '').trim().slice(0, 16); if (n.length < 2) { n = 'Pilote ' + (100 + Math.floor(Math.random() * 900)); ls.set('nick', n); } return n; }

// ---- Contrôles anti-triche côté jeu ----
// empreinte des fiches voitures au chargement : si on les trafique ensuite (puissance, grip…), plus d'envoi
const specHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hash0 = specHash(JSON.stringify(CARS));
const run = { car: null, lap: true, all: true, why: '', offT: 0, lastS: null, vmax: 0, maxLap: 0 };
function bad(why) { run.lap = false; run.all = false; run.why = run.why || why; }
const LBH = window.LBH = {
  // appelé à chaque image par raceLogic, avant la détection de tour
  tick(c, T, dt) {
    if (c !== run.car) { Object.assign(run, { car: c, lap: true, all: true, why: '', offT: 0, lastS: T.S[c.ti], maxLap: c.lap || 0 });
      try { const g = window.__game; run.vmax = g && g.carPerf ? g.carPerf(c.spec).vmax / 3.6 : 0; } catch (e) { run.vmax = 0; } }
    if ((c.lap || 0) > run.maxLap) { run.maxLap = c.lap; run.lap = true; } // nouveau tour lancé (le 1er passage de ligne n'appelle pas lap())
    const s = T.S[c.ti]; let d = s - run.lastS; if (T.closed) { if (d > T.len / 2) d -= T.len; else if (d < -T.len / 2) d += T.len; }
    run.lastS = s;
    if (d > 80) bad('raccourci'); // saut de plus de 80 m le long du tracé en une image
    if (Math.abs(c.lat) > T.edge + 15) { run.offT += dt; if (run.offT > 1) bad('hors piste'); } else run.offT = Math.max(0, run.offT - dt * 0.5);
    if (run.vmax && c.speed > run.vmax * 1.25 + 8 && !c.air) bad('vitesse anormale');
    if (window.__aiPlayer) bad('pilote auto');
    if (c.spec && c.spec.rocket) bad('voiture-fusée hors classement');
  },
  lap(lt, mode, map, p) { // tour bouclé (contre-la-montre sur circuit : le classement garde le meilleur tour)
    const ok = run.lap; run.lap = true;
    if (mode.id !== 'chrono' || !map.closed) return;
    if (!ok) { note('Tour non retenu pour le classement (' + run.why + ')'); run.why = ''; return; }
    submit('chrono', map.id, p, lt).then(r => r && r.improved && note('Classement mondial : ' + ordinal(r.rank) + ' sur ' + r.total));
  },
  result(mode, map, p, v, nCars) { if (mode.id === 'libre') return; /*LIBRE-LB*/ // arrivée (course, touge, rallye, chrono sur route, drift)
    if (mode.id === 'chrono' && map.closed) return;
    if (!p.done || (isScore(mode.id) && !(v > 0))) return; // pas d'arrivée ou zéro point : rien à classer
    const box = document.createElement('div'); box.className = 'lbEnd'; $('eBody').appendChild(box);
    const link = `<button class="lbOpen" data-m="${mode.id}" data-p="${map.id}">Voir le classement</button>`;
    if (!ON) return;
    if (!run.all) { box.innerHTML = `<p class="tag">Classement mondial : course non retenue (${esc(run.why)}).</p>` + link; return; }
    box.innerHTML = '<p class="tag">Classement mondial : envoi…</p>';
    submit(mode.id, map.id, p, v, p.finishT).then(r => {
      if (!r) { box.innerHTML = '<p class="tag">Classement mondial indisponible pour le moment (ton temps sera renvoyé plus tard).</p>' + link; return; }
      const t = tier(r.rank, r.total);
      box.innerHTML = `<p class="lbRank">${r.improved ? 'Nouveau record mondial perso ! ' : ''}<b>${ordinal(r.rank)}</b> sur ${r.total} au monde${t ? ` · <span style="color:${t.col}">${t.name}</span>` : ''}</p>` +
        (r.improved ? '' : `<p class="tag">Ton record : ${fmtV(mode.id, r.mine)}</p>`) + link;
    });
  }
};
function note(t) { const el = $('sub'); if (el) { setTimeout(() => { el.textContent = t; setTimeout(() => { if (el.textContent === t) el.textContent = ''; }, 2600); }, 1900); } }

// ---- Envoi ----
const mineKey = b => 'lbme_' + b;
async function submit(mid, mp, p, v, dur) {
  if (!ON) return null;
  if (specHash(JSON.stringify(CARS)) !== hash0) return null;
  v = isScore(mid) ? Math.round(v) : Math.round(v * 1000) / 1000;
  const b = boardId(mid, mp), prev = ls.get(mineKey(b), null);
  const opts = ls.get('opts', {}), entry = { n: nick(), t: v, c: p.spec.id, a: +opts.assist === 0 ? 0 : +opts.assist === 0.5 ? 0.5 : 1, d: { '.sv': 'timestamp' } };
  if (isScore(mid)) entry.u = Math.round((dur || 0) * 10) / 10;
  let improved = false;
  try {
    const a = await token();
    const cur = await dbGet(`lb/${b}/${a.uid}`);
    const best = cur ? cur.t : null;
    if (better(mid, v, best)) { await dbPut(`lb/${b}/${a.uid}`, entry); improved = true; ls.set(mineKey(b), v); dropPending(b); }
    else ls.set(mineKey(b), best);
    const r = await rankOf(mid, b, improved ? v : best, a.uid); ls.set('lbrank_' + b, { r: r.rank, n: r.total });
    return Object.assign(r, { improved, mine: improved ? v : best });
  } catch (e) {
    console.warn('[classement]', e.message || e);
    if (better(mid, v, prev)) addPending(b, mid, mp, p.spec.id, v, dur);
    return null;
  }
}
async function rankOf(mid, b, v, uid) {
  const sc = isScore(mid);
  const [ahead, all] = await Promise.all([dbGet(`lb/${b}`, sc ? { orderBy: 't', startAt: v } : { orderBy: 't', endAt: v }), dbGet(`lb/${b}`, { shallow: 'true' })]);
  const n = Object.entries(ahead || {}).filter(([k, e]) => k !== uid && (sc ? e.t > v : e.t < v)).length;
  return { rank: n + 1, total: Object.keys(all || {}).length || 1 };
}
// temps non envoyés (hors ligne) : renvoyés au prochain chargement
function addPending(b, mid, mp, car, v, dur) { const P = ls.get('lbq', {}); P[b] = { mid, mp, car, v, dur }; ls.set('lbq', P); }
function dropPending(b) { const P = ls.get('lbq', {}); if (P[b]) { delete P[b]; ls.set('lbq', P); } }
async function flushPending() { const P = ls.get('lbq', {}); for (const b in P) { const x = P[b]; await submit(x.mid, x.mp, { spec: { id: x.car } }, x.v, x.dur); } }

// ---- Fenêtre du classement ----
const css = document.createElement('style');
css.textContent = `#oLB .box{width:min(640px,100%)}#oLB .lbtop{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#oLB select,#oLB input{font:16px Barlow,sans-serif;background:#26282e;color:var(--ink);border:1px solid var(--line);border-radius:6px;min-height:44px;padding:0 10px}
#oLB select{flex:1}#oLB table td:nth-child(1){width:3em;font:800 italic 20px "Barlow Condensed",sans-serif}
#oLB .pod td:nth-child(1){color:#ffcc33}#oLB small{color:var(--mute)}#oLB .lbScroll{max-height:46vh;overflow:auto}
.lbMe{padding:10px 14px;background:#26282e;border-left:4px solid var(--red);border-radius:4px}.lbMe b{font:800 italic 26px "Barlow Condensed",sans-serif}
.lbRank{margin:0;font-size:18px}.lbRank b{font:800 italic 30px "Barlow Condensed",sans-serif;color:var(--red)}
.lbr{display:inline-block;margin-left:8px;color:#ffcc33;font:600 normal 15px Barlow,sans-serif;vertical-align:middle}
button.lbBtn{border-color:#ffcc33}`;
document.head.appendChild(css);
const ov = document.createElement('div'); ov.className = 'over'; ov.id = 'oLB';
ov.innerHTML = `<div class="box"><h2 style="font-size:40px">Classement mondial</h2>
<div class="tabs" id="lbModes"></div>
<div class="lbtop"><select id="lbMap" aria-label="Carte"></select><button id="lbRefresh" aria-label="Actualiser">↻</button></div>
<div id="lbMe"></div><div class="lbScroll" id="lbList"></div>
<div class="lbtop"><label for="lbNick" class="tag">Ton pseudo</label><input id="lbNick" maxlength="16" style="flex:1"><span class="spacer"></span><button class="go" id="lbClose">Fermer</button></div>
<p class="tag" style="font-size:13px">Un classement par mode et par carte. Seul ton meilleur temps compte. Les tours coupés, hors piste ou trafiqués ne sont pas retenus.</p></div>`;
document.body.appendChild(ov);
let cur = { mid: 'chrono', mp: null }, loadTok = 0;
function open(mid, mp) {
  cur.mid = mid !== 'libre' /*LIBRE-LBO*/ && MODES.some(m => m.id === mid) ? mid : 'chrono';
  const maps = MAPS.filter(m => m.modes.includes(cur.mid)); cur.mp = maps.some(m => m.id === mp) ? mp : maps[0].id;
  $('lbNick').value = nick(); ov.classList.add('on'); render();
}
function render() {
  $('lbModes').innerHTML = MODES.filter(m => m.id !== 'libre' /*LIBRE-LBM*/).map(m => `<button data-m="${m.id}" class="${m.id === cur.mid ? 'sel' : ''}">${esc(m.name)}</button>`).join('');
  const maps = MAPS.filter(m => m.modes.includes(cur.mid));
  if (!maps.some(m => m.id === cur.mp)) cur.mp = maps[0].id;
  $('lbMap').innerHTML = maps.map(m => `<option value="${m.id}" ${m.id === cur.mp ? 'selected' : ''}>${esc(m.name)}${cur.mid === 'chrono' && m.closed ? ' (meilleur tour)' : ''}</option>`).join('');
  load();
}
async function load() {
  const mid = cur.mid, b = boardId(mid, cur.mp), tok = ++loadTok, sc = isScore(mid);
  if (!ON) { $('lbMe').innerHTML = ''; $('lbList').innerHTML = '<p class="tag">Le classement mondial n\'est pas encore activé sur cette version du jeu.</p>'; return; }
  $('lbList').innerHTML = '<p class="tag">Chargement…</p>'; $('lbMe').innerHTML = '';
  try {
    const uid = auth && auth.uid;
    const [top, all, me] = await Promise.all([dbGet(`lb/${b}`, sc ? { orderBy: 't', limitToLast: 100 } : { orderBy: 't', limitToFirst: 100 }), dbGet(`lb/${b}`, { shallow: 'true' }), uid ? dbGet(`lb/${b}/${uid}`) : null]);
    if (tok !== loadTok) return;
    const total = Object.keys(all || {}).length;
    const rows = Object.entries(top || {}).sort((x, y) => sc ? y[1].t - x[1].t : x[1].t - y[1].t);
    const aide = a => a === 0 ? 'sans aide' : a === 0.5 ? 'aide légère' : 'aide forte';
    $('lbList').innerHTML = rows.length ? '<table>' + rows.map(([k, e], i) => `<tr class="${k === uid ? 'me' : ''} ${i < 3 ? 'pod' : ''}"><td>${i + 1}</td><td>${esc(e.n)}${k === uid ? ' (toi)' : ''}<br><small>${esc(carName(e.c))} · ${aide(e.a)}${e.d ? ' · ' + new Date(e.d).toLocaleDateString('fr-FR') : ''}</small></td><td class="r">${fmtV(mid, e.t)}</td></tr>`).join('') + '</table>'
      : '<p class="tag">Personne n\'a encore de temps ici. Sois le premier !</p>';
    if (me) {
      const i = rows.findIndex(([k]) => k === uid); const r = i >= 0 ? { rank: i + 1 } : await rankOf(mid, b, me.t, uid); if (tok !== loadTok) return;
      const t = tier(r.rank, total); ls.set('lbrank_' + b, { r: r.rank, n: total }); ls.set(mineKey(b), me.t);
      $('lbMe').innerHTML = `<div class="lbMe">Ton rang : <b>${ordinal(r.rank)}</b> sur ${total}${t ? ` · <span style="color:${t.col};font-weight:600">${t.name}</span>` : ''}<br><small>Ton record : ${fmtV(mid, me.t)} avec ${esc(carName(me.c))}</small></div>`;
    } else $('lbMe').innerHTML = `<div class="lbMe"><small>Tu n'as pas encore de temps sur ce classement${total ? ' (' + total + ' pilote' + (total > 1 ? 's' : '') + ')' : ''}.</small></div>`;
  } catch (e) { if (tok === loadTok) $('lbList').innerHTML = '<p class="tag">Classement injoignable pour le moment. Réessaie dans un instant.</p>'; }
}
ov.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) { if (e.target === ov) close(); return; }
  if (t.id === 'lbClose') close(); else if (t.id === 'lbRefresh') load(); else if (t.dataset.m) { cur.mid = t.dataset.m; render(); }
});
$('lbMap').onchange = () => { cur.mp = $('lbMap').value; load(); };
$('lbNick').onchange = () => { const v = $('lbNick').value.trim().slice(0, 16); if (v.length >= 2) { ls.set('nick', v); renameAll(v); } else $('lbNick').value = nick(); };
function close() { ov.classList.remove('on'); }
document.addEventListener('keydown', e => { if (ov.classList.contains('on') && e.key === 'Escape') { e.stopImmediatePropagation(); close(); } }, true);
// changement de pseudo : on réécrit ses lignes existantes (même temps, nouveau nom)
async function renameAll(n) {
  if (!ON) return; try { const a = await token();
    for (const m of MODES) for (const mp of MAPS) { const b = boardId(m.id, mp.id); if (ls.get(mineKey(b), null) == null) continue;
      const e = await dbGet(`lb/${b}/${a.uid}`); if (e && e.n !== n) { e.n = n; e.d = { '.sv': 'timestamp' }; await dbPut(`lb/${b}/${a.uid}`, e).catch(() => {}); } }
    load(); } catch (e) {}
}

// ---- Points d'entrée dans les menus (injectés sans toucher au code du menu) ----
document.addEventListener('click', e => { const t = e.target.closest('.lbOpen'); if (t) { e.preventDefault(); e.stopPropagation(); const sl = window.__game && window.__game.sel(); open(t.dataset.m || (sl && sl.mode ? sl.mode.id : 'chrono'), t.dataset.p || null); } }, true);
function decorate() {
  const g = window.__game, sl = g && g.sel ? g.sel() : null, sel = sl && sl.mode ? sl : null;
  const ml = $('mapList');
  if (ml && !document.querySelector('#lbMapBtn')) { const bt = document.createElement('button'); bt.id = 'lbMapBtn'; bt.className = 'lbOpen lbBtn'; bt.textContent = '🏆 Classement mondial'; bt.style.alignSelf = 'flex-start'; ml.insertAdjacentElement('beforebegin', bt); }
  const mb = $('lbMapBtn'); if (mb && sel) { mb.dataset.m = sel.mode.id; mb.dataset.p = ''; }
  const main = $('sMain'); if (main && !document.querySelector('#lbMainBtn')) { const anchor = $('bOpts'); const bt = document.createElement('button'); bt.id = 'lbMainBtn'; bt.className = 'lbOpen lbBtn'; bt.textContent = '🏆 Classement mondial'; bt.dataset.m = 'chrono';
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(bt, anchor); else (main.querySelector('.side') || main).appendChild(bt); }
  if (ml && sel) for (const card of ml.querySelectorAll('[data-m]')) { // ton rang mondial sur chaque carte
    const r = ls.get('lbrank_' + boardId(sel.mode.id, card.dataset.m), null); let s = card.querySelector('.lbr');
    const txt = r ? '🌍 ' + ordinal(r.r) + ' mondial' : '';
    if (!txt) { if (s) s.remove(); continue; }
    if (!s) { s = document.createElement('span'); s.className = 'lbr'; (card.querySelector('h3') || card).appendChild(s); }
    if (s.textContent !== txt) s.textContent = txt;
  }
}
const mo = new MutationObserver(() => { mo.disconnect(); try { decorate(); } finally { observe(); } });
const observe = () => { const ws = ['sMain', 'sMap'].map($).filter(Boolean); mo.observe(document.body, { childList: true }); for (const w of ws) mo.observe(w, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); };
decorate(); observe();
// Règles de sécurité Firebase générées depuis les cartes du jeu : LB.rules() dans la console, à coller dans
// Realtime Database > Règles. Temps minimum = distance / 60 m/s (216 km/h de moyenne, impossible sur ces tracés) ;
// drift : score ≤ 3000 pts/s de session. Une seule ligne par joueur, qui ne peut que s'améliorer, 4 s mini entre deux envois.
function rules() {
  const g = window.__game, V = 60, lb = { '.read': true };
  for (const m of MAPS) { const T = new g.Track(m), len = T.closed ? T.len : T.S[T.finishI] - T.S[T.startI], laps = m.laps || 3;
    for (const mid of m.modes) {
      const dist = !T.closed || (mid === 'chrono') ? len : len * laps, min = Math.floor(dist / V * 10) / 10, sc = isScore(mid);
      const keys = sc ? "['n','t','c','a','d','u']" : "['n','t','c','a','d']";
      const nt = "newData.child('t').val()", ot = "data.child('t').val()";
      lb[boardId(mid, m.id)] = { '.indexOn': ['t'], $uid: {
        '.write': 'auth != null && auth.uid === $uid && newData.exists()',
        '.validate': `newData.hasChildren(${keys}) && newData.child('d').val() === now && (!data.exists() || (newData.child('d').val() > data.child('d').val() + 4000 && (${nt} ${sc ? '>' : '<'} ${ot} || (${nt} === ${ot} && newData.child('c').val() === data.child('c').val()))))`,
        n: { '.validate': 'newData.isString() && newData.val().length >= 2 && newData.val().length <= 16' },
        t: { '.validate': sc ? "newData.isNumber() && newData.val() >= 0 && newData.val() <= newData.parent().child('u').val() * 3000" : `newData.isNumber() && newData.val() >= ${min} && newData.val() < 3600` },
        c: { '.validate': `newData.isString() && newData.val().matches(/^(${CARS.map(c => c.id.replace(/[^\w-]/g, '')).join('|')})$/)` },
        a: { '.validate': 'newData.isNumber() && (newData.val() === 0 || newData.val() === 0.5 || newData.val() === 1)' },
        d: { '.validate': 'newData.isNumber()' },
        ...(sc ? { u: { '.validate': `newData.isNumber() && newData.val() >= ${min} && newData.val() < 3600` } } : {}),
        $other: { '.validate': false } } };
    } }
  return JSON.stringify({ rules: { lb } }, null, 1);
}
window.LB = { open, submit, rules, on: ON, api: { token, dbGet, dbPut, http, nick, DB, NS, authInfo: () => auth } };
if (ON) setTimeout(() => flushPending().catch(() => {}), 3000);
})();
