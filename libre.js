// Asphalte & Poussière — mode « Course libre » : n'importe quelle carte, n'importe quelle voiture.
// Chargé après lobby.js et AVANT game.js : ajoute le mode à GAME_DATA.MODES et à toutes les cartes,
// puis fournit à game.js les réglages de la course (adversaires, plateau, tours) via window.CourseLibre.
(() => {
'use strict';
const D = window.GAME_DATA; if (!D) return;
const ID = 'libre', ACC = '#2bd96b';
if (!D.MODES.some(m => m.id === ID)) {
  const k = D.MODES.findIndex(m => m.id === 'chrono');
  D.MODES.splice(k < 0 ? D.MODES.length : k, 0, { id: ID, name: 'Course libre', desc: 'N\'importe quelle carte, n\'importe quelle voiture. Tu choisis les adversaires et le nombre de tours.' });
}
const addMaps = () => { for (const m of D.MAPS) if (m.modes && !m.modes.includes(ID)) m.modes.push(ID); };
addMaps();
if (window.Lobby3D && window.Lobby3D.ACCENT) window.Lobby3D.ACCENT[ID] = ACC;

// réglages (gardés d'une partie à l'autre)
const KEY = 'ap_libre';
let S = { n: 5, mix: 'cls', laps: 0 };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const N_OPTS = [0, 1, 3, 5, 7], LAP_OPTS = [0, 1, 2, 3, 5, 10];
const MIX = [['cls', 'Même classe'], ['cat', 'Même discipline'], ['all', 'Toutes les voitures']];

function nAI() { return N_OPTS.includes(S.n) ? S.n : 5; }
function laps(map) { return S.laps > 0 ? S.laps : (map && map.laps) || 3; }
function pool(CARS, car) { // voitures possibles pour l'IA
  const ok = c => c.id !== car.id && !c.rocket;
  if (S.mix === 'all') return CARS.filter(ok);
  if (car.rocket) return CARS.filter(c => ok(c) && c.cat === 'street');
  if (S.mix === 'cat') return CARS.filter(c => ok(c) && c.cat === car.cat);
  return CARS.filter(c => ok(c) && c.cat === car.cat && c.cls === car.cls);
}

// panneau de réglages dans le garage (écran sCar), seulement en course libre
const css = document.createElement('style');
css.textContent = `#libreOpts{display:grid;gap:6px;margin:8px 0 2px;padding:10px 12px;border:1px solid rgba(43,217,107,.35);border-radius:10px;background:rgba(43,217,107,.06)}
#libreOpts .lr{display:flex;align-items:center;gap:6px;flex-wrap:wrap}#libreOpts .lr>span{min-width:96px;font-size:13px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em}
#libreOpts button{padding:4px 10px;min-height:32px;font-size:14px}#libreOpts button.sel{background:${ACC};border-color:${ACC};color:#06140b;font-weight:700}
#libreOpts small{font-size:12px;color:var(--mute)}`;
document.head.appendChild(css);
let el = null;
function ui(mode, map) {
  const host = document.getElementById('sCar'); if (!host) return;
  if (!mode || mode.id !== ID) { if (el) el.style.display = 'none'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'libreOpts'; const sp = host.querySelector('.side > .spacer'); sp ? sp.before(el) : host.querySelector('.side').appendChild(el); }
  el.style.display = '';
  const net = !!(window.NETH && window.NETH.active) || document.body.classList.contains('mmRoom');
  const row = (lab, opts, cur, key) => `<div class="lr"><span>${lab}</span>${opts.map(([v, t]) => `<button data-k="${key}" data-v="${v}" class="${String(cur) === String(v) ? 'sel' : ''}">${t}</button>`).join('')}</div>`;
  let h = '';
  if (!net) {
    h += row('Adversaires', N_OPTS.map(v => [v, v === 0 ? 'Seul' : String(v)]), nAI(), 'n');
    h += row('Plateau IA', MIX, S.mix, 'mix');
  }
  if (map && map.closed) h += row('Tours', LAP_OPTS.map(v => [v, v === 0 ? 'Normal (' + (map.laps || 3) + ')' : String(v)]), S.laps, 'laps');
  h += `<small>${net ? 'En ligne : tours de la carte, pas d\'IA. ' : ''}Course non classée · speedcoins et XP du Race pass divisés par 2.</small>`;
  el.innerHTML = h;
  for (const b of el.querySelectorAll('button')) b.onclick = () => { const k = b.dataset.k; S[k] = k === 'mix' ? b.dataset.v : +b.dataset.v; save(); ui(mode, map); };
}

window.CourseLibre = { ID, nAI, laps, pool, ui, addMaps, get settings() { return Object.assign({}, S); } };
})();
